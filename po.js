const express = require('express');
const db = require('../db');
const { logMutasi } = require('../db/mutasi');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

const SELECT_JOINED = `
  SELECT p.id, p.no_po, p.status, p.tanggal, p.qty, p.harga, p.total,
         sup.nama AS supplier, sup.id AS supplier_id,
         b.kode AS barang_kode, b.nama AS barang_nama, b.id AS barang_id, b.stok AS barang_stok, b.min_stok AS barang_min_stok
  FROM po p
  LEFT JOIN supplier sup ON p.supplier_id = sup.id
  LEFT JOIN barang b ON p.barang_id = b.id
`;

router.get('/', requireAuth, (req, res) => {
  const rows = db.prepare(`${SELECT_JOINED} ORDER BY p.id DESC`).all();
  res.json(rows);
});

function nextPONo() {
  const rows = db.prepare("SELECT no_po FROM po").all();
  const nums = rows.map((r) => Number(r.no_po.split('-')[1]) || 0);
  const next = (nums.length ? Math.max(...nums) : 186) + 1;
  return 'PO-' + String(next).padStart(4, '0');
}

router.post('/', requireAuth, (req, res) => {
  const { barang_id, qty } = req.body;
  const qtyNum = Number(qty);
  if (!barang_id || !qtyNum || qtyNum <= 0) {
    return res.status(400).json({ error: 'Qty harus lebih dari 0' });
  }
  const item = db.prepare('SELECT * FROM barang WHERE id = ?').get(barang_id);
  if (!item) return res.status(404).json({ error: 'Barang tidak ditemukan' });

  const no_po = nextPONo();
  const total = qtyNum * item.harga;
  const info = db
    .prepare(
      `INSERT INTO po (no_po, supplier_id, barang_id, qty, harga, total, status, created_by)
       VALUES (?,?,?,?,?,?,'Draft',?)`
    )
    .run(no_po, item.supplier_id, barang_id, qtyNum, item.harga, total, req.session.user.id);
  res.status(201).json({ id: info.lastInsertRowid, no_po });
});

function transitionPO(req, res, from, to) {
  const po = db.prepare('SELECT * FROM po WHERE id = ?').get(req.params.id);
  if (!po) return res.status(404).json({ error: 'PO tidak ditemukan' });
  if (po.status !== from) {
    return res.status(400).json({ error: `PO harus berstatus ${from} untuk aksi ini` });
  }
  db.prepare('UPDATE po SET status = ? WHERE id = ?').run(to, req.params.id);
  res.json({ ok: true, status: to });
}

router.patch('/:id/ajukan', requireAuth, (req, res) => transitionPO(req, res, 'Draft', 'Menunggu'));

// Approving a PO is an admin-only action
router.patch('/:id/setujui', requireRole('admin'), (req, res) => transitionPO(req, res, 'Menunggu', 'Disetujui'));

router.patch('/:id/terima', requireAuth, (req, res) => {
  const po = db.prepare('SELECT * FROM po WHERE id = ?').get(req.params.id);
  if (!po) return res.status(404).json({ error: 'PO tidak ditemukan' });
  if (po.status !== 'Disetujui') {
    return res.status(400).json({ error: 'PO harus berstatus Disetujui untuk diterima' });
  }
  const item = db.prepare('SELECT * FROM barang WHERE id = ?').get(po.barang_id);
  const supplier = db.prepare('SELECT * FROM supplier WHERE id = ?').get(po.supplier_id);

  const txn = db.transaction(() => {
    const newStok = item.stok + po.qty;
    db.prepare('UPDATE barang SET stok = ? WHERE id = ?').run(newStok, item.id);
    logMutasi({
      barangId: item.id,
      jenis: 'Masuk',
      qty: po.qty,
      sisa: newStok,
      keterangan: `Receiving ${po.no_po} dari ${supplier ? supplier.nama : ''}`,
      userId: req.session.user.id,
    });
    db.prepare("UPDATE po SET status = 'Diterima' WHERE id = ?").run(po.id);
  });
  txn();

  res.json({ ok: true, item_nama: item.nama });
});

module.exports = router;

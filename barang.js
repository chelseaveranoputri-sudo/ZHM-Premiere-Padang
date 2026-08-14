const express = require('express');
const db = require('../db');
const { logMutasi } = require('../db/mutasi');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

const SELECT_JOINED = `
  SELECT b.id, b.kode, b.nama,
         k.nama AS kategori, k.id AS kategori_id,
         s.nama AS satuan, s.id AS satuan_id,
         l.nama AS lokasi, l.id AS lokasi_id,
         b.stok, b.min_stok, b.harga,
         sup.nama AS supplier, sup.id AS supplier_id
  FROM barang b
  LEFT JOIN kategori k ON b.kategori_id = k.id
  LEFT JOIN satuan s ON b.satuan_id = s.id
  LEFT JOIN lokasi l ON b.lokasi_id = l.id
  LEFT JOIN supplier sup ON b.supplier_id = sup.id
`;

router.get('/', requireAuth, (req, res) => {
  const rows = db.prepare(`${SELECT_JOINED} ORDER BY b.kode`).all();
  res.json(rows);
});

router.post('/', requireAuth, (req, res) => {
  const { kode, nama, kategori_id, satuan_id, lokasi_id, stok, min_stok, harga, supplier_id } = req.body;
  if (!kode || !nama || stok === undefined || min_stok === undefined) {
    return res.status(400).json({ error: 'Semua field wajib diisi' });
  }
  const stokNum = Number(stok), minNum = Number(min_stok);
  if (isNaN(stokNum) || stokNum < 0 || isNaN(minNum) || minNum < 0) {
    return res.status(400).json({ error: 'Stok dan Min. Stok harus angka dan tidak boleh minus' });
  }
  try {
    const info = db
      .prepare(
        `INSERT INTO barang (kode, nama, kategori_id, satuan_id, lokasi_id, stok, min_stok, harga, supplier_id)
         VALUES (?,?,?,?,?,?,?,?,?)`
      )
      .run(kode, nama, kategori_id || null, satuan_id || null, lokasi_id || null, stokNum, minNum, harga || 0, supplier_id || null);
    if (stokNum > 0) {
      logMutasi({ barangId: info.lastInsertRowid, jenis: 'Masuk', qty: stokNum, sisa: stokNum, keterangan: 'Barang baru ditambahkan', userId: req.session.user.id });
    }
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (e) {
    res.status(400).json({ error: 'Gagal menambah barang (kode mungkin sudah dipakai)' });
  }
});

router.put('/:id', requireAuth, (req, res) => {
  const { kode, nama, kategori_id, satuan_id, lokasi_id, stok, min_stok, harga, supplier_id } = req.body;
  if (!kode || !nama || stok === undefined || min_stok === undefined) {
    return res.status(400).json({ error: 'Semua field wajib diisi' });
  }
  const stokNum = Number(stok), minNum = Number(min_stok);
  if (isNaN(stokNum) || stokNum < 0 || isNaN(minNum) || minNum < 0) {
    return res.status(400).json({ error: 'Stok dan Min. Stok harus angka dan tidak boleh minus' });
  }
  const existing = db.prepare('SELECT * FROM barang WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Barang tidak ditemukan' });

  try {
    db.prepare(
      `UPDATE barang SET kode=?, nama=?, kategori_id=?, satuan_id=?, lokasi_id=?, stok=?, min_stok=?, harga=?, supplier_id=?
       WHERE id=?`
    ).run(kode, nama, kategori_id || null, satuan_id || null, lokasi_id || null, stokNum, minNum, harga || 0, supplier_id || null, req.params.id);

    const diff = stokNum - existing.stok;
    if (diff !== 0) {
      logMutasi({
        barangId: req.params.id,
        jenis: diff > 0 ? 'Masuk' : 'Keluar',
        qty: Math.abs(diff),
        sisa: stokNum,
        keterangan: 'Edit via form',
        userId: req.session.user.id,
      });
    }
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: 'Gagal mengubah barang' });
  }
});

// Quick single-cell edit (used by the spreadsheet-style formula bar)
router.patch('/:id/cell', requireAuth, (req, res) => {
  const { field, value } = req.body;
  const allowed = ['kode', 'nama', 'kategori_id', 'satuan_id', 'lokasi_id', 'stok', 'min_stok', 'harga', 'supplier_id'];
  if (!allowed.includes(field)) return res.status(400).json({ error: 'Field tidak valid' });

  const existing = db.prepare('SELECT * FROM barang WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Barang tidak ditemukan' });

  let val = value;
  if (field === 'stok' || field === 'min_stok') {
    const num = Number(value);
    if (value === '' || isNaN(num) || num < 0) {
      return res.status(400).json({ error: 'Nilai harus angka dan tidak boleh minus' });
    }
    val = num;
  } else if (String(value).trim() === '') {
    return res.status(400).json({ error: 'Nilai tidak boleh kosong' });
  }

  db.prepare(`UPDATE barang SET ${field} = ? WHERE id = ?`).run(val, req.params.id);

  if (field === 'stok') {
    const diff = val - existing.stok;
    if (diff !== 0) {
      logMutasi({
        barangId: req.params.id,
        jenis: diff > 0 ? 'Masuk' : 'Keluar',
        qty: Math.abs(diff),
        sisa: val,
        keterangan: 'Edit sel manual',
        userId: req.session.user.id,
      });
    }
  }
  res.json({ ok: true });
});

// Stok Opname - submit hasil hitung fisik, update stok + log ke Kartu Stok
// hanya untuk item yang stok fisiknya berbeda dari stok sistem
router.post('/opname', requireAuth, (req, res) => {
  const { items } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Tidak ada data opname untuk disimpan' });
  }

  const getBarang = db.prepare('SELECT * FROM barang WHERE id = ?');
  const updateStok = db.prepare('UPDATE barang SET stok = ? WHERE id = ?');

  let updated = 0;
  const errors = [];

  const txn = db.transaction(() => {
    for (const it of items) {
      const stokFisik = Number(it.stok_fisik);
      if (isNaN(stokFisik) || stokFisik < 0) {
        errors.push(`Barang ID ${it.id}: stok fisik tidak valid`);
        continue;
      }
      const existing = getBarang.get(it.id);
      if (!existing) {
        errors.push(`Barang ID ${it.id}: tidak ditemukan`);
        continue;
      }
      const diff = stokFisik - existing.stok;
      if (diff === 0) continue; // sama persis, tidak perlu dicatat

      updateStok.run(stokFisik, existing.id);
      logMutasi({
        barangId: existing.id,
        jenis: diff > 0 ? 'Masuk' : 'Keluar',
        qty: Math.abs(diff),
        sisa: stokFisik,
        keterangan: 'Stok Opname',
        userId: req.session.user.id,
      });
      updated++;
    }
  });
  txn();

  res.json({ ok: true, updated, errors });
});

router.delete('/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM barang WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Barang tidak ditemukan' });
  if (existing.stok > 0) {
    logMutasi({ barangId: existing.id, jenis: 'Keluar', qty: existing.stok, sisa: 0, keterangan: 'Barang dihapus dari master data', userId: req.session.user.id });
  }
  db.prepare('DELETE FROM barang WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;

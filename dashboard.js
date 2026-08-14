const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const barang = db.prepare('SELECT * FROM barang').all();
  const skuCount = barang.length;
  const low = barang.filter((b) => b.stok < b.min_stok);
  const nilaiStok = barang.reduce((sum, b) => sum + b.stok * b.harga, 0);

  const poBerjalan = db.prepare("SELECT COUNT(*) c FROM po WHERE status != 'Diterima'").get().c;
  const poMenunggu = db.prepare("SELECT COUNT(*) c FROM po WHERE status = 'Menunggu'").get().c;

  const lowList = low
    .sort((a, b) => a.stok - b.stok)
    .slice(0, 5)
    .map((b) => ({ nama: b.nama, stok: b.stok, min_stok: b.min_stok }));

  const activity = db
    .prepare(
      `SELECT m.tanggal, b.nama, m.jenis, m.qty, m.keterangan
       FROM mutasi m LEFT JOIN barang b ON m.barang_id = b.id
       ORDER BY m.id DESC LIMIT 5`
    )
    .all();

  res.json({
    skuCount,
    lowStockCount: low.length,
    nilaiStok,
    poBerjalan,
    poMenunggu,
    lowStock: lowList,
    aktivitasTerakhir: activity,
  });
});

module.exports = router;

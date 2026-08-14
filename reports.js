const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function toCSV(headers, rows) {
  const esc = (v) => `"${String(v).replaceAll('"', '""')}"`;
  return [headers, ...rows].map((r) => r.map(esc).join(',')).join('\n');
}

function sendCSV(res, filename, csv) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send('\uFEFF' + csv); // BOM so Excel opens UTF-8 correctly
}

router.get('/stok', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT b.kode, b.nama, k.nama AS kategori, s.nama AS satuan, l.nama AS lokasi, b.stok, b.min_stok, b.harga, sup.nama AS supplier
       FROM barang b
       LEFT JOIN kategori k ON b.kategori_id = k.id
       LEFT JOIN satuan s ON b.satuan_id = s.id
       LEFT JOIN lokasi l ON b.lokasi_id = l.id
       LEFT JOIN supplier sup ON b.supplier_id = sup.id
       ORDER BY b.kode`
    )
    .all();
  const headers = ['KODE', 'NAMA BARANG', 'KATEGORI', 'SATUAN', 'LOKASI', 'STOK', 'MIN. STOK', 'HARGA', 'SUPPLIER'];
  const data = rows.map((r) => [r.kode, r.nama, r.kategori, r.satuan, r.lokasi, r.stok, r.min_stok, r.harga, r.supplier]);
  sendCSV(res, 'ZHM-Laporan-Stok.csv', toCSV(headers, data));
});

router.get('/pembelian', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT p.no_po, sup.nama AS supplier, p.tanggal, b.kode, b.nama, p.qty, p.harga, p.total, p.status
       FROM po p
       LEFT JOIN supplier sup ON p.supplier_id = sup.id
       LEFT JOIN barang b ON p.barang_id = b.id
       ORDER BY p.id DESC`
    )
    .all();
  const headers = ['PO', 'SUPPLIER', 'TANGGAL', 'KODE', 'ITEM', 'QTY', 'HARGA', 'NILAI', 'STATUS'];
  const data = rows.map((r) => [r.no_po, r.supplier, r.tanggal, r.kode, r.nama, r.qty, r.harga, r.total, r.status]);
  sendCSV(res, 'ZHM-Laporan-Pembelian.csv', toCSV(headers, data));
});

router.get('/receiving', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT p.no_po, sup.nama AS supplier, b.nama AS barang, p.qty, p.status
       FROM po p
       LEFT JOIN supplier sup ON p.supplier_id = sup.id
       LEFT JOIN barang b ON p.barang_id = b.id
       WHERE p.status IN ('Disetujui','Diterima')
       ORDER BY p.id DESC`
    )
    .all();
  if (!rows.length) return res.status(404).json({ error: 'Belum ada data receiving untuk diekspor' });
  const headers = ['NO RECEIVING', 'PO', 'SUPPLIER', 'ITEM', 'QTY', 'STATUS'];
  const data = rows.map((r) => ['RCV-' + r.no_po.split('-')[1], r.no_po, r.supplier, r.barang, r.qty, r.status]);
  sendCSV(res, 'ZHM-Laporan-Receiving.csv', toCSV(headers, data));
});

module.exports = router;

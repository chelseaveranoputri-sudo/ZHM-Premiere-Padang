const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

// Generic CRUD factory for simple reference tables.
// table: table name, fields: column names besides id (order matters for insert/update)
function buildRouter(table, fields) {
  const router = express.Router();

  router.get('/', requireAuth, (req, res) => {
    const rows = db.prepare(`SELECT * FROM ${table} ORDER BY id`).all();
    res.json(rows);
  });

  router.post('/', requireRole('admin'), (req, res) => {
    const values = fields.map((f) => req.body[f]);
    if (values.some((v) => v === undefined || v === null || String(v).trim() === '')) {
      return res.status(400).json({ error: 'Semua field wajib diisi' });
    }
    try {
      const placeholders = fields.map(() => '?').join(',');
      const info = db
        .prepare(`INSERT INTO ${table} (${fields.join(',')}) VALUES (${placeholders})`)
        .run(...values);
      res.status(201).json({ id: info.lastInsertRowid });
    } catch (e) {
      res.status(400).json({ error: 'Gagal menambah data (kode mungkin sudah dipakai)' });
    }
  });

  router.put('/:id', requireRole('admin'), (req, res) => {
    const values = fields.map((f) => req.body[f]);
    if (values.some((v) => v === undefined || v === null || String(v).trim() === '')) {
      return res.status(400).json({ error: 'Semua field wajib diisi' });
    }
    const setClause = fields.map((f) => `${f} = ?`).join(',');
    try {
      db.prepare(`UPDATE ${table} SET ${setClause} WHERE id = ?`).run(...values, req.params.id);
      res.json({ ok: true });
    } catch (e) {
      res.status(400).json({ error: 'Gagal mengubah data' });
    }
  });

  router.delete('/:id', requireRole('admin'), (req, res) => {
    try {
      db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(req.params.id);
      res.json({ ok: true });
    } catch (e) {
      res.status(400).json({ error: 'Gagal menghapus (mungkin masih dipakai barang lain)' });
    }
  });

  return router;
}

module.exports = {
  kategori: buildRouter('kategori', ['kode', 'nama', 'keterangan']),
  satuan: buildRouter('satuan', ['kode', 'nama', 'keterangan']),
  lokasi: buildRouter('lokasi', ['kode', 'nama', 'departemen']),
  supplier: buildRouter('supplier', ['kode', 'nama', 'kota', 'telepon']),
};

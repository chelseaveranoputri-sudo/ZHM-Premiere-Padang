const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireRole('admin'), (req, res) => {
  const rows = db.prepare('SELECT id, username, nama, role, created_at FROM users ORDER BY id').all();
  res.json(rows);
});

router.post('/', requireRole('admin'), (req, res) => {
  const { username, password, nama, role } = req.body;
  if (!username || !password || !nama || !role) {
    return res.status(400).json({ error: 'Semua field wajib diisi' });
  }
  if (!['admin', 'staff_gudang'].includes(role)) {
    return res.status(400).json({ error: 'Role tidak valid' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password minimal 6 karakter' });
  }
  try {
    const hash = bcrypt.hashSync(password, 10);
    const info = db
      .prepare('INSERT INTO users (username, password_hash, nama, role) VALUES (?,?,?,?)')
      .run(username.trim(), hash, nama.trim(), role);
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (e) {
    res.status(400).json({ error: 'Gagal menambah user (username mungkin sudah dipakai)' });
  }
});

router.put('/:id', requireRole('admin'), (req, res) => {
  const { nama, role } = req.body;
  if (!nama || !role) {
    return res.status(400).json({ error: 'Nama dan role wajib diisi' });
  }
  if (!['admin', 'staff_gudang'].includes(role)) {
    return res.status(400).json({ error: 'Role tidak valid' });
  }
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'User tidak ditemukan' });

  if (existing.role === 'admin' && role !== 'admin') {
    const adminCount = db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'admin'").get().c;
    if (adminCount <= 1) {
      return res.status(400).json({ error: 'Tidak bisa mengubah role Admin terakhir' });
    }
  }

  db.prepare('UPDATE users SET nama = ?, role = ? WHERE id = ?').run(nama.trim(), role, req.params.id);
  res.json({ ok: true });
});

router.patch('/:id/password', requireRole('admin'), (req, res) => {
  const { password } = req.body;
  if (!password || String(password).length < 6) {
    return res.status(400).json({ error: 'Password minimal 6 karakter' });
  }
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'User tidak ditemukan' });

  const hash = bcrypt.hashSync(password, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.params.id);
  res.json({ ok: true });
});

router.delete('/:id', requireRole('admin'), (req, res) => {
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'User tidak ditemukan' });

  if (Number(req.params.id) === req.session.user.id) {
    return res.status(400).json({ error: 'Tidak bisa menghapus akun sendiri' });
  }
  if (existing.role === 'admin') {
    const adminCount = db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'admin'").get().c;
    if (adminCount <= 1) {
      return res.status(400).json({ error: 'Tidak bisa menghapus Admin terakhir' });
    }
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;

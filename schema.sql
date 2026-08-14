-- ZHM Premiere Padang - Hotel Inventory Management
-- Database schema (SQLite)

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  nama TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','staff_gudang')),
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS kategori (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kode TEXT UNIQUE NOT NULL,
  nama TEXT NOT NULL,
  keterangan TEXT
);

CREATE TABLE IF NOT EXISTS satuan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kode TEXT UNIQUE NOT NULL,
  nama TEXT NOT NULL,
  keterangan TEXT
);

CREATE TABLE IF NOT EXISTS lokasi (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kode TEXT UNIQUE NOT NULL,
  nama TEXT NOT NULL,
  departemen TEXT
);

CREATE TABLE IF NOT EXISTS supplier (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kode TEXT UNIQUE NOT NULL,
  nama TEXT NOT NULL,
  kota TEXT,
  telepon TEXT
);

CREATE TABLE IF NOT EXISTS barang (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kode TEXT UNIQUE NOT NULL,
  nama TEXT NOT NULL,
  kategori_id INTEGER REFERENCES kategori(id),
  satuan_id INTEGER REFERENCES satuan(id),
  lokasi_id INTEGER REFERENCES lokasi(id),
  stok INTEGER NOT NULL DEFAULT 0 CHECK(stok >= 0),
  min_stok INTEGER NOT NULL DEFAULT 0 CHECK(min_stok >= 0),
  harga INTEGER NOT NULL DEFAULT 0,
  supplier_id INTEGER REFERENCES supplier(id)
);

CREATE TABLE IF NOT EXISTS po (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  no_po TEXT UNIQUE NOT NULL,
  supplier_id INTEGER REFERENCES supplier(id),
  barang_id INTEGER REFERENCES barang(id),
  qty INTEGER NOT NULL,
  harga INTEGER NOT NULL,
  total INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft','Menunggu','Disetujui','Diterima')),
  tanggal TEXT DEFAULT (datetime('now')),
  created_by INTEGER REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS mutasi (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  barang_id INTEGER REFERENCES barang(id),
  jenis TEXT NOT NULL CHECK(jenis IN ('Masuk','Keluar')),
  qty INTEGER NOT NULL,
  sisa INTEGER NOT NULL,
  keterangan TEXT,
  tanggal TEXT DEFAULT (datetime('now')),
  user_id INTEGER REFERENCES users(id)
);

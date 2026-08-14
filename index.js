const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, 'inventory.db');
const isNewDb = !fs.existsSync(DB_PATH);

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Apply schema (idempotent - uses IF NOT EXISTS)
const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

// Seed initial data only on first run
if (isNewDb) {
  console.log('Database baru terdeteksi, mengisi data awal (seed)...');

  const insertUser = db.prepare(
    'INSERT INTO users (username, password_hash, nama, role) VALUES (?,?,?,?)'
  );
  insertUser.run('admin', bcrypt.hashSync('admin123', 10), 'Administrator', 'admin');
  insertUser.run('gudang', bcrypt.hashSync('gudang123', 10), 'Staff Gudang', 'staff_gudang');

  const kategori = [
    ['K01', 'Housekeeping', 'Perlengkapan kamar dan kebersihan'],
    ['K02', 'F&B', 'Food and Beverage'],
    ['K03', 'Guest Amenities', 'Kebutuhan tamu'],
    ['K04', 'Laundry', 'Kebutuhan laundry'],
    ['K05', 'Engineering', 'Peralatan engineering'],
  ];
  const insertKategori = db.prepare('INSERT INTO kategori (kode, nama, keterangan) VALUES (?,?,?)');
  kategori.forEach((r) => insertKategori.run(...r));

  const satuan = [
    ['I01', 'Pcs', 'Pieces'],
    ['I02', 'Kg', 'Kilogram'],
    ['I03', 'Box', 'Kotak'],
    ['I04', 'Btl', 'Botol'],
    ['I05', 'Roll', 'Gulungan'],
  ];
  const insertSatuan = db.prepare('INSERT INTO satuan (kode, nama, keterangan) VALUES (?,?,?)');
  satuan.forEach((r) => insertSatuan.run(...r));

  const lokasi = [
    ['LOC01', 'Gudang Utama', 'General Store'],
    ['LOC02', 'Main Store', 'F&B'],
    ['LOC03', 'HK Store', 'Housekeeping'],
    ['LOC04', 'Laundry Store', 'Laundry'],
    ['LOC05', 'Engineering Store', 'Engineering'],
  ];
  const insertLokasi = db.prepare('INSERT INTO lokasi (kode, nama, departemen) VALUES (?,?,?)');
  lokasi.forEach((r) => insertLokasi.run(...r));

  const supplier = [
    ['SUP01', 'PT Linen Jaya', 'Jakarta', '0812-555-0188'],
    ['SUP02', 'PT Nusantara Supply', 'Jakarta', '0813-440-9921'],
    ['SUP03', 'CV Hotel Makmur', 'Padang', '0811-770-1223'],
    ['SUP04', 'PT Cleanindo', 'Padang', '0821-993-1144'],
    ['SUP05', 'PT Cahaya Abadi', 'Padang', '0822-110-3345'],
  ];
  const insertSupplier = db.prepare('INSERT INTO supplier (kode, nama, kota, telepon) VALUES (?,?,?,?)');
  supplier.forEach((r) => insertSupplier.run(...r));

  const katMap = Object.fromEntries(db.prepare('SELECT nama, id FROM kategori').all().map((r) => [r.nama, r.id]));
  const satMap = Object.fromEntries(db.prepare('SELECT nama, id FROM satuan').all().map((r) => [r.nama, r.id]));
  const lokMap = Object.fromEntries(db.prepare('SELECT nama, id FROM lokasi').all().map((r) => [r.nama, r.id]));
  const supMap = Object.fromEntries(db.prepare('SELECT nama, id FROM supplier').all().map((r) => [r.nama, r.id]));

  const barang = [
    ['BRG-001', 'Bath Towel 70×140', 'Housekeeping', 'Pcs', 'Gudang Utama', 18, 30, 42000, 'PT Linen Jaya'],
    ['BRG-002', 'Hand Towel', 'Housekeeping', 'Pcs', 'Gudang Utama', 86, 50, 25000, 'PT Linen Jaya'],
    ['BRG-003', 'Shampoo 30ml', 'Guest Amenities', 'Pcs', 'HK Store', 42, 100, 6500, 'PT Nusantara Supply'],
    ['BRG-004', 'Mineral Water 600ml', 'F&B', 'Btl', 'Main Store', 86, 120, 4000, 'CV Hotel Makmur'],
    ['BRG-005', 'Bed Sheet King', 'Housekeeping', 'Pcs', 'Linen Store', 55, 25, 185000, 'PT Linen Jaya'],
    ['BRG-006', 'Laundry Detergent', 'Laundry', 'Kg', 'Laundry Store', 124, 60, 28000, 'PT Cleanindo'],
    ['BRG-007', 'Tissue Roll', 'Housekeeping', 'Roll', 'Gudang Utama', 14, 40, 18500, 'PT Nusantara Supply'],
    ['BRG-008', 'Coffee Arabica', 'F&B', 'Kg', 'Main Store', 32, 20, 145000, 'CV Hotel Makmur'],
    ['BRG-009', 'Hand Soap', 'Guest Amenities', 'Pcs', 'HK Store', 160, 80, 5500, 'PT Nusantara Supply'],
    ['BRG-010', 'Lamp LED 12W', 'Engineering', 'Pcs', 'Engineering Store', 8, 15, 38000, 'PT Cahaya Abadi'],
    ['BRG-011', 'Glass Tumbler', 'F&B', 'Pcs', 'Main Store', 96, 40, 22000, 'CV Hotel Makmur'],
    ['BRG-012', 'Trash Bag 60L', 'Housekeeping', 'Roll', 'Gudang Utama', 6, 20, 34000, 'PT Cleanindo'],
  ];
  // 'Linen Store' and 'Laundry Store' aren't in the original lokasi list distinctly - map fallback
  lokMap['Linen Store'] = lokMap['Gudang Utama'];

  const insertBarang = db.prepare(
    `INSERT INTO barang (kode, nama, kategori_id, satuan_id, lokasi_id, stok, min_stok, harga, supplier_id)
     VALUES (?,?,?,?,?,?,?,?,?)`
  );
  barang.forEach((r) => {
    insertBarang.run(
      r[0], r[1], katMap[r[2]], satMap[r[3]], lokMap[r[4]] || null, r[5], r[6], r[7], supMap[r[8]]
    );
  });

  const barangMap = Object.fromEntries(db.prepare('SELECT kode, id FROM barang').all().map((r) => [r.kode, r.id]));
  const supByNama = Object.fromEntries(db.prepare('SELECT nama, id FROM supplier').all().map((r) => [r.nama, r.id]));

  const po = [
    ['PO-0187', 'PT Nusantara Supply', 'BRG-003', 100, 6500, 650000, 'Menunggu'],
    ['PO-0186', 'CV Hotel Makmur', 'BRG-008', 20, 145000, 2900000, 'Disetujui'],
    ['PO-0185', 'PT Cleanindo', 'BRG-012', 50, 34000, 1700000, 'Draft'],
  ];
  const insertPo = db.prepare(
    `INSERT INTO po (no_po, supplier_id, barang_id, qty, harga, total, status, created_by)
     VALUES (?,?,?,?,?,?,?,?)`
  );
  const adminId = db.prepare("SELECT id FROM users WHERE username='admin'").get().id;
  po.forEach((r) => {
    insertPo.run(r[0], supByNama[r[1]], barangMap[r[2]], r[3], r[4], r[5], r[6], adminId);
  });

  console.log('Seed data selesai. Login default: admin/admin123 (Admin), gudang/gudang123 (Staff Gudang)');
}

module.exports = db;

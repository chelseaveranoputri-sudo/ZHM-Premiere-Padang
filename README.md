# ZHM Premiere Padang — Hotel Inventory Management (Tier 3)

## Stack
Node.js + Express + SQLite (better-sqlite3). Single server yang sekaligus
menyajikan API dan frontend (`public/`).

## Cara menjalankan (lokal / server hotel)

```bash
cd backend
npm install
node server.js
```

Server jalan di `http://localhost:3000` (atau set `PORT=xxxx` di environment
kalau perlu port lain).

Database SQLite (`db/inventory.db`) otomatis dibuat dan diisi data awal (seed)
saat pertama kali server dijalankan. Setelah itu data tersimpan permanen di
file tersebut — cukup di-backup dengan menyalin file `.db`.

## Login default (seed)

| Username | Password  | Role          |
|----------|-----------|---------------|
| admin    | admin123  | Admin         |
| gudang   | gudang123 | Staff Gudang  |

**PENTING:** ganti password default ini sebelum dipakai di server produksi
hotel (lihat bagian "Menambah / mengubah user" di bawah).

## Role & permission

- **Admin**: akses penuh — kelola barang, kelola data referensi (kategori,
  satuan, lokasi, supplier), buat & ajukan PO, **approve PO**, terima barang.
- **Staff Gudang**: kelola barang, buat & ajukan PO, terima barang (receiving).
  Tidak bisa approve PO dan tidak bisa mengubah data referensi master
  (kategori/satuan/lokasi/supplier) — tombol terkait otomatis disembunyikan/
  ditolak di sisi server.

## Menambah / mengubah user

Sekarang bisa lewat UI: login sebagai **Admin** → menu **Manajemen User** di
navbar. Bisa tambah user, ubah nama/role, reset password, dan hapus user
(dengan proteksi: tidak bisa hapus akun sendiri atau menghapus/menurunkan
role Admin terakhir di sistem).

Kalau butuh akses langsung ke database (misal server belum bisa diakses
UI-nya), masih bisa juga lewat script node seperti sebelumnya:

```js
const bcrypt = require('bcryptjs');
const db = require('./db');
db.prepare('INSERT INTO users (username,password_hash,nama,role) VALUES (?,?,?,?)')
  .run('rafi', bcrypt.hashSync('password_baru', 10), 'Rafi', 'admin');
```

## Fitur Tier 3

- **Badge stok menipis**: nomor merah di tombol "Dashboard" pada navbar,
  tampil di semua halaman (bukan cuma pas buka Dashboard/Inventory), jadi
  staff langsung tahu ada barang yang perlu dipesan ulang tanpa harus pindah
  halaman.
- **Manajemen User** (khusus Admin): lihat di atas.
- **Cetak PO & Receiving**: tombol "⎙ Cetak" di halaman Purchasing (semua
  status PO) dan Receiving (khusus yang sudah selesai diterima). Membuka
  dokumen siap cetak di jendela baru — kop ZHM, detail transaksi, tabel
  item, dan area tanda tangan (cocok buat diprint dan ditandatangani manual
  sebagai bukti fisik).
- **Stok Opname**: halaman baru untuk mencocokkan stok sistem dengan hasil
  hitung fisik gudang. Input stok fisik per barang, selisih dihitung
  otomatis, dan saat disimpan sistem update stok + catat ke Kartu Stok
  dengan keterangan "Stok Opname" — hanya barang yang selisihnya beda dari
  0 yang diproses dan tercatat.

## Struktur folder

```
backend/
  server.js          # entry point Express
  db/
    schema.sql        # definisi tabel
    index.js           # koneksi + seed data awal
    mutasi.js           # helper logging kartu stok
    inventory.db        # (dibuat otomatis, jangan commit ke git)
  routes/              # semua endpoint API (auth, barang, po, users, dst)
  middleware/auth.js    # cek login & role
  public/               # frontend (index.html, app.js, style.css)
```

## Deploy ke server hotel

1. Copy folder `backend/` ke server (tanpa `node_modules` dan `db/inventory.db`).
2. `npm install` di server.
3. Jalankan dengan process manager biar tetap hidup, misalnya **pm2**:
   ```bash
   npm install -g pm2
   pm2 start server.js --name zhm-inventory
   pm2 save
   ```
4. Kalau perlu diakses dari domain/HTTPS, taruh di belakang reverse proxy
   (nginx) dan aktifkan `cookie.secure = true` di `server.js`.
5. Ganti `SESSION_SECRET` (environment variable) dengan string acak yang aman.

## Backup

Backup = copy file `db/inventory.db`. Bisa dijadwalkan otomatis (cron) tiap
akhir shift, sesuai rencana Tier 2 di catatan project.

## Catatan migrasi dari Tier 1

Semua fitur Tier 1 (dashboard auto-calc, Kartu Stok, alur Purchasing→
Receiving→Inventory, laporan CSV, validasi form) tetap ada — sekarang jalan
lewat API + database sungguhan, bukan lagi variabel JavaScript yang hilang
tiap refresh. Login sekarang juga nyata (bukan `confirm()` placeholder).

## Status testing Tier 3

Fitur-fitur Tier 3 (badge stok menipis, Manajemen User, Cetak PO/Receiving,
Stok Opname) sudah diimplementasi tapi **belum ditest jalan langsung** di
environment pengembangan. Sebelum dipakai di server produksi hotel, testing
manual berikut disarankan:

- Login sebagai Admin & Staff Gudang, cek badge stok menipis muncul di semua
  halaman dengan angka yang benar.
- Sebagai Admin: tambah user baru, edit role, reset password, hapus user;
  cek juga tidak bisa hapus akun sendiri atau Admin terakhir.
- Login sebagai Staff Gudang, pastikan menu Manajemen User tidak muncul dan
  akses langsung ke endpoint-nya ditolak (403).
- Di Purchasing, cetak PO pada beberapa status berbeda (Draft, Menunggu,
  Disetujui, Diterima) — cek popup tidak diblokir browser dan dokumen
  tampil benar.
- Di Receiving, cetak bukti penerimaan untuk PO yang sudah selesai diterima.
- Di Stok Opname, ubah beberapa nilai stok fisik, simpan, lalu cek stok
  barang dan Kartu Stok ter-update sesuai selisih yang diinput.

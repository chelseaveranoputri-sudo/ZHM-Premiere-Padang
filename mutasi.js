const db = require('./index');

const insertMutasi = db.prepare(
  `INSERT INTO mutasi (barang_id, jenis, qty, sisa, keterangan, user_id)
   VALUES (?,?,?,?,?,?)`
);

function logMutasi({ barangId, jenis, qty, sisa, keterangan, userId }) {
  insertMutasi.run(barangId, jenis, qty, sisa, keterangan, userId || null);
}

module.exports = { logMutasi };

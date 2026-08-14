const express = require('express');
const session = require('express-session');
const path = require('path');

const authRoutes = require('./routes/auth');
const barangRoutes = require('./routes/barang');
const poRoutes = require('./routes/po');
const mutasiRoutes = require('./routes/mutasi');
const dashboardRoutes = require('./routes/dashboard');
const reportsRoutes = require('./routes/reports');
const usersRoutes = require('./routes/users');
const { kategori, satuan, lokasi, supplier } = require('./routes/referensi');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'zhm-premiere-padang-inventory-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      maxAge: 8 * 60 * 60 * 1000, // 8 jam
      // secure: true, // aktifkan kalau sudah pakai HTTPS di server hotel
    },
  })
);

app.use('/api/auth', authRoutes);
app.use('/api/barang', barangRoutes);
app.use('/api/po', poRoutes);
app.use('/api/mutasi', mutasiRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/kategori', kategori);
app.use('/api/satuan', satuan);
app.use('/api/lokasi', lokasi);
app.use('/api/supplier', supplier);

// Serve frontend
app.use(express.static(path.join(__dirname, 'public')));
app.get('/{*splat}', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`ZHM Inventory server jalan di http://localhost:${PORT}`);
});

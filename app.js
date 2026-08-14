// ZHM Premiere Padang - Hotel Inventory (Tier 2: backend + DB)
let currentUser = null;
let tab = 'barang';
let selected = null; // {id, field}
const state = { barang: [], kategori: [], satuan: [], lokasi: [], supplier: [], po: [], mutasi: [], users: [] };

const tabConfig = {
  barang: {
    api: 'barang',
    headers: ['KODE', 'NAMA BARANG', 'KATEGORI', 'SATUAN', 'LOKASI', 'STOK', 'MIN. STOK', 'HARGA', 'SUPPLIER'],
    display: (r) => [r.kode, r.nama, r.kategori || '-', r.satuan || '-', r.lokasi || '-', r.stok, r.min_stok, rupiah(r.harga), r.supplier || '-'],
    editableCols: { 0: 'kode', 1: 'nama', 5: 'stok', 6: 'min_stok', 7: 'harga' },
    rawValue: (r, field) => r[field],
    formFields: [
      { key: 'kode', label: 'KODE', type: 'text' },
      { key: 'nama', label: 'NAMA BARANG', type: 'text' },
      { key: 'kategori_id', label: 'KATEGORI', type: 'select', source: 'kategori' },
      { key: 'satuan_id', label: 'SATUAN', type: 'select', source: 'satuan' },
      { key: 'lokasi_id', label: 'LOKASI', type: 'select', source: 'lokasi' },
      { key: 'stok', label: 'STOK', type: 'number' },
      { key: 'min_stok', label: 'MIN. STOK', type: 'number' },
      { key: 'harga', label: 'HARGA', type: 'number' },
      { key: 'supplier_id', label: 'SUPPLIER', type: 'select', source: 'supplier' },
    ],
  },
  satuan: refTab('satuan', ['KODE', 'SATUAN', 'KETERANGAN'], ['kode', 'nama', 'keterangan']),
  kategori: refTab('kategori', ['KODE', 'NAMA KATEGORI', 'KETERANGAN'], ['kode', 'nama', 'keterangan']),
  supplier: refTab('supplier', ['KODE', 'NAMA SUPPLIER', 'KOTA', 'TELEPON'], ['kode', 'nama', 'kota', 'telepon']),
  lokasi: refTab('lokasi', ['KODE', 'NAMA LOKASI', 'DEPARTEMEN'], ['kode', 'nama', 'departemen']),
};

function refTab(api, headers, fields) {
  return {
    api,
    headers,
    display: (r) => fields.map((f) => r[f] ?? ''),
    editableCols: Object.fromEntries(fields.map((f, i) => [i, f])),
    rawValue: (r, field) => r[field],
    formFields: fields.map((f, i) => ({ key: f, label: headers[i], type: 'text' })),
  };
}

// ---------- helpers ----------
function toast(x, type = 'success') {
  const t = document.getElementById('toast');
  t.textContent = x;
  t.className = 'toast show ' + type;
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
function toNumber(v) { return Number(String(v).replace(/[^0-9-]/g, '')) || 0; }
function rupiah(n) { return 'Rp ' + Math.round(n || 0).toLocaleString('id-ID'); }
function isAdmin() { return currentUser && currentUser.role === 'admin'; }

async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  let data = null;
  try { data = await res.json(); } catch (e) { /* no body (e.g. CSV handled separately) */ }
  if (!res.ok) {
    const msg = (data && data.error) || 'Terjadi kesalahan';
    if (res.status === 401) showLogin();
    throw new Error(msg);
  }
  return data;
}

// ---------- auth ----------
function showLogin() {
  document.getElementById('appRoot').classList.add('hidden');
  document.getElementById('loginScreen').classList.remove('hidden');
}
function showApp() {
  document.getElementById('loginScreen').classList.add('hidden');
  document.getElementById('appRoot').classList.remove('hidden');
  document.getElementById('userName').textContent = currentUser.nama;
  document.getElementById('userRole').textContent = currentUser.role === 'admin' ? 'Admin' : 'Staff Gudang';
  document.getElementById('navUsers').classList.toggle('hidden', !isAdmin());
}

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;
  const errEl = document.getElementById('loginError');
  errEl.textContent = '';
  try {
    const data = await api('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) });
    currentUser = data.user;
    showApp();
    await loadAll();
    show('dashboard');
  } catch (e) {
    errEl.textContent = e.message;
  }
});

document.getElementById('logout').onclick = async () => {
  if (!confirm('Keluar dari sistem?')) return;
  await api('/auth/logout', { method: 'POST' });
  currentUser = null;
  showLogin();
};

async function checkSession() {
  const data = await api('/auth/me');
  if (data.user) {
    currentUser = data.user;
    showApp();
    await loadAll();
    show('dashboard');
  } else {
    showLogin();
  }
}

// ---------- data loading ----------
async function loadAll() {
  const [barang, kategori, satuan, lokasi, supplier, po, mutasi] = await Promise.all([
    api('/barang'), api('/kategori'), api('/satuan'), api('/lokasi'), api('/supplier'), api('/po'), api('/mutasi'),
  ]);
  state.barang = barang; state.kategori = kategori; state.satuan = satuan;
  state.lokasi = lokasi; state.supplier = supplier; state.po = po; state.mutasi = mutasi;
  populateCategoryFilter();
  render(); renderPO(); renderReceiving(); renderMutasi(); await updateDashboard();
  if (isAdmin()) {
    state.users = await api('/users');
    renderUsers();
  }
}

function populateCategoryFilter() {
  const sel = document.getElementById('category');
  const current = sel.value;
  sel.innerHTML = '<option value="">Semua Kategori</option>' + state.kategori.map((k) => `<option>${k.nama}</option>`).join('');
  sel.value = current;
}

// ---------- dashboard ----------
async function updateDashboard() {
  const d = await api('/dashboard');
  document.getElementById('skuCount').textContent = d.skuCount;
  document.getElementById('lowStockCount').textContent = d.lowStockCount;
  document.getElementById('stockValue').textContent = rupiah(d.nilaiStok);
  document.getElementById('poCount').textContent = d.poBerjalan;
  document.getElementById('poWaiting').textContent = d.poMenunggu + ' menunggu approval';
  const navBadge = document.getElementById('navLowStockBadge');
  if (d.lowStockCount > 0) {
    navBadge.textContent = d.lowStockCount > 99 ? '99+' : d.lowStockCount;
    navBadge.classList.remove('hidden');
  } else {
    navBadge.classList.add('hidden');
  }
  document.getElementById('lowStock').innerHTML = d.lowStock.length
    ? d.lowStock.map((r) => `<div class="low"><b>${r.nama}</b><span>${r.stok} / min ${r.min_stok}</span></div>`).join('')
    : '<div class="low"><b>Tidak ada stok menipis</b></div>';
  document.getElementById('activityList').innerHTML = d.aktivitasTerakhir.length
    ? d.aktivitasTerakhir.map((a) => `<div class="activity"><b>${a.jenis} - ${a.nama || ''}</b><span>${a.keterangan || ''} (${a.qty})</span><time>${formatTime(a.tanggal)}</time></div>`).join('')
    : '<div class="activity"><b>Belum ada aktivitas</b></div>';
}
function formatTime(sqlDate) {
  if (!sqlDate) return '';
  const d = new Date(sqlDate.replace(' ', 'T') + 'Z');
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

// ---------- inventory grid ----------
function render() {
  const cfg = tabConfig[tab];
  const rows = state[tab];
  const q = document.getElementById('search').value.toLowerCase();
  const cat = document.getElementById('category').value;
  const sf = document.getElementById('stockFilter').value;

  let filtered = rows.filter((r) => cfg.display(r).join(' ').toLowerCase().includes(q));
  if (tab === 'barang' && cat) filtered = filtered.filter((r) => r.kategori === cat);
  if (tab === 'barang' && sf) filtered = filtered.filter((r) => (sf === 'aman' ? r.stok >= r.min_stok : sf === 'menipis' ? r.stok > 0 && r.stok < r.min_stok : r.stok === 0));

  document.querySelector('#table thead').innerHTML = '<tr>' + cfg.headers.map((h, i) => `<th>${String.fromCharCode(65 + i)}<br><span>${h}</span></th>`).join('') + '<th>AKSI</th></tr>';
  document.querySelector('#table tbody').innerHTML = filtered.map((r) => {
    const vals = cfg.display(r);
    const cells = vals.map((v, i) => {
      if (tab === 'barang' && i === 5) {
        const cl = r.stok === 0 ? 'stock-out' : r.stok < r.min_stok ? 'stock-low' : 'stock-ok';
        return `<td class="${cl}" ondblclick="handleCellDblClick(${r.id},${i})"><b>${v}</b></td>`;
      }
      return `<td ondblclick="handleCellDblClick(${r.id},${i})">${v}</td>`;
    }).join('');
    return `<tr>${cells}<td><button class="cellbtn" onclick="editRow(${r.id})">Edit</button><button class="cellbtn red" onclick="delRow(${r.id})">Hapus</button></td></tr>`;
  }).join('');
  document.getElementById('count').textContent = `${filtered.length} data ditampilkan`;
}

function handleCellDblClick(id, colIndex) {
  const cfg = tabConfig[tab];
  const field = cfg.editableCols[colIndex];
  if (!field) { editRow(id); return; } // FK columns -> open full edit modal
  const row = state[tab].find((r) => r.id === id);
  selected = { id, field };
  document.getElementById('namebox').textContent = String.fromCharCode(65 + colIndex) + id;
  document.getElementById('formula').value = cfg.rawValue(row, field);
  document.getElementById('formula').focus();
}

document.getElementById('formula').addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter' || !selected) return;
  const newVal = e.target.value;
  const cfg = tabConfig[tab];
  try {
    if (tab === 'barang') {
      await api(`/barang/${selected.id}/cell`, { method: 'PATCH', body: JSON.stringify({ field: selected.field, value: selected.field === 'stok' || selected.field === 'min_stok' || selected.field === 'harga' ? toNumber(newVal) : newVal }) });
    } else {
      const row = state[tab].find((r) => r.id === selected.id);
      const payload = {}; cfg.formFields.forEach((f) => { payload[f.key] = f.key === selected.field ? newVal : row[f.key]; });
      await api(`/${cfg.api}/${selected.id}`, { method: 'PUT', body: JSON.stringify(payload) });
    }
    toast('Perubahan sel disimpan');
    await loadAll();
  } catch (err) {
    toast(err.message, 'error');
  }
});

async function delRow(id) {
  if (!confirm('Hapus data ini?')) return;
  const cfg = tabConfig[tab];
  try {
    await api(`/${cfg.api}/${id}`, { method: 'DELETE' });
    toast('Data dihapus');
    await loadAll();
  } catch (err) { toast(err.message, 'error'); }
}

function editRow(id) { openModal(id); }

function fkOptions(source, selectedId) {
  return '<option value="">-</option>' + state[source].map((r) => `<option value="${r.id}" ${r.id === selectedId ? 'selected' : ''}>${r.nama}</option>`).join('');
}

function openModal(id = null) {
  const cfg = tabConfig[tab];
  const row = id !== null ? state[tab].find((r) => r.id === id) : null;
  document.getElementById('modalTitle').textContent = id === null ? 'Tambah Data' : 'Edit Data';
  document.getElementById('form').innerHTML = cfg.formFields.map((f) => {
    if (f.type === 'select') {
      const curId = row ? row[f.key] : null;
      return `<label>${f.label}<select id="f_${f.key}" style="display:block;width:100%;height:35px;margin-top:5px;border:1px solid #d5dde5;border-radius:5px;padding:0 9px">${fkOptions(f.source, curId)}</select></label>`;
    }
    const val = row ? (row[f.key] ?? '') : '';
    return `<label>${f.label}<input id="f_${f.key}" type="${f.type === 'number' ? 'number' : 'text'}" value="${val}"></label>`;
  }).join('');
  document.getElementById('modal').classList.remove('hidden');
  document.getElementById('modalSave').onclick = () => submitModal(id);
}

async function submitModal(id) {
  const cfg = tabConfig[tab];
  const payload = {};
  for (const f of cfg.formFields) {
    const el = document.getElementById('f_' + f.key);
    payload[f.key] = (f.type === 'number' || f.type === 'select') ? Number(el.value) || (f.type === 'select' ? null : 0) : el.value.trim();
  }
  try {
    if (id === null) {
      await api(`/${cfg.api}`, { method: 'POST', body: JSON.stringify(payload) });
    } else {
      await api(`/${cfg.api}/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    }
    document.getElementById('modal').classList.add('hidden');
    toast('Data berhasil disimpan');
    await loadAll();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- purchasing / receiving ----------
function renderPO() {
  document.getElementById('poBody').innerHTML = state.po.map((p) => {
    const cl = p.status === 'Diterima' ? 'ok' : p.status === 'Disetujui' ? 'blue' : p.status === 'Menunggu' ? 'warn' : 'blue';
    let aksi = '<span style="color:#8793a1;font-size:9px">Selesai</span>';
    if (p.status === 'Draft') aksi = `<button class="textbtn" onclick="ajukanPO(${p.id})">Ajukan</button>`;
    else if (p.status === 'Menunggu') aksi = isAdmin() ? `<button class="textbtn" onclick="setujuiPO(${p.id})">Setujui</button>` : '<span style="color:#8793a1;font-size:9px">Menunggu approval Admin</span>';
    else if (p.status === 'Disetujui') aksi = `<button class="textbtn" onclick="terimaPO(${p.id})">Terima Barang</button>`;
    aksi += ` <button class="textbtn" onclick="printPO(${p.id})">⎙ Cetak</button>`;
    return `<tr><td>${p.no_po}</td><td>${p.supplier || '-'}</td><td>${formatDate(p.tanggal)}</td><td>${p.barang_nama} ×${p.qty}</td><td>${rupiah(p.total)}</td><td><span class="badge ${cl}">${p.status}</span></td><td>${aksi}</td></tr>`;
  }).join('');
}
function formatDate(sqlDate) {
  if (!sqlDate) return '';
  const d = new Date(sqlDate.replace(' ', 'T') + 'Z');
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function renderReceiving() {
  const relevant = state.po.filter((p) => p.status === 'Disetujui' || p.status === 'Diterima');
  document.getElementById('recvBody').innerHTML = relevant.length ? relevant.map((p) => {
    const rcvNo = 'RCV-' + p.no_po.split('-')[1];
    const selesai = p.status === 'Diterima';
    const badge = selesai ? '<span class="badge ok">Selesai</span>' : '<span class="badge warn">Menunggu Diterima</span>';
    const aksi = selesai
      ? `<button class="textbtn" onclick="printReceiving(${p.id})">⎙ Cetak</button>`
      : `<button class="textbtn" onclick="terimaPO(${p.id})">Terima Barang</button>`;
    return `<tr><td>${rcvNo}</td><td>${p.no_po}</td><td>${p.supplier || '-'}</td><td>${p.barang_nama} ×${p.qty}</td><td>${badge}</td><td>${aksi}</td></tr>`;
  }).join('') : '<tr><td colspan="6" style="text-align:center;color:#8793a1">Belum ada PO yang disetujui untuk diterima</td></tr>';
}

async function ajukanPO(id) { try { await api(`/po/${id}/ajukan`, { method: 'PATCH' }); toast('PO diajukan untuk approval'); await loadAll(); } catch (e) { toast(e.message, 'error'); } }
async function setujuiPO(id) { try { await api(`/po/${id}/setujui`, { method: 'PATCH' }); toast('PO disetujui, siap diterima'); await loadAll(); } catch (e) { toast(e.message, 'error'); } }
async function terimaPO(id) { try { const r = await api(`/po/${id}/terima`, { method: 'PATCH' }); toast('Barang diterima, stok ' + r.item_nama + ' diperbarui'); await loadAll(); } catch (e) { toast(e.message, 'error'); } }

function openPOModal() {
  document.getElementById('modalTitle').textContent = 'Buat Purchase Order';
  const sorted = [...state.barang].sort((a, b) => (a.stok < a.min_stok ? 0 : 1) - (b.stok < b.min_stok ? 0 : 1));
  const opsi = sorted.map((r) => `<option value="${r.id}">${r.kode} - ${r.nama}${r.stok < r.min_stok ? ' (Stok Menipis)' : ''}</option>`).join('');
  document.getElementById('form').innerHTML = `<label style="grid-column:1/3">Pilih Barang<select id="poItem" style="display:block;width:100%;height:35px;margin-top:5px;border:1px solid #d5dde5;border-radius:5px;padding:0 9px">${opsi}</select></label><label>Qty Pesan<input id="poQty" type="number" min="1" value="10"></label><label>Supplier<input id="poSupplier" readonly></label>`;
  const upd = () => { const item = state.barang.find((r) => r.id == document.getElementById('poItem').value); document.getElementById('poSupplier').value = item ? (item.supplier || '-') : ''; };
  document.getElementById('poItem').onchange = upd; upd();
  document.getElementById('modal').classList.remove('hidden');
  document.getElementById('modalSave').onclick = async () => {
    const barang_id = Number(document.getElementById('poItem').value);
    const qty = Number(document.getElementById('poQty').value) || 0;
    try {
      const r = await api('/po', { method: 'POST', body: JSON.stringify({ barang_id, qty }) });
      document.getElementById('modal').classList.add('hidden');
      toast('PO ' + r.no_po + ' berhasil dibuat, silakan Ajukan untuk approval');
      await loadAll();
    } catch (e) { toast(e.message, 'error'); }
  };
}

// ---------- cetak dokumen (PO / Receiving) ----------
function docStyles() {
  return `
    body{font-family:Arial,Helvetica,sans-serif;color:#1c2733;padding:34px;font-size:13px}
    .doc-head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #17314a;padding-bottom:14px;margin-bottom:20px}
    .doc-head h1{font-size:16px;margin:0;color:#17314a}
    .doc-head small{color:#667586}
    .doc-title{text-align:right}
    .doc-title b{font-size:18px;display:block;letter-spacing:1px}
    .doc-title span{font-size:11px;color:#667586}
    .doc-meta{display:grid;grid-template-columns:1fr 1fr;gap:6px 20px;margin-bottom:18px;font-size:12px}
    .doc-meta div b{display:inline-block;width:110px;color:#586778}
    table{width:100%;border-collapse:collapse;margin-bottom:22px}
    th,td{border:1px solid #ccd4dc;padding:8px 10px;text-align:left;font-size:12px}
    th{background:#eef2f6;color:#3a4756}
    td.num,th.num{text-align:right}
    tfoot td{font-weight:700;background:#f8fafb}
    .sign-row{display:flex;justify-content:space-between;margin-top:50px}
    .sign-box{width:30%;text-align:center;font-size:12px}
    .sign-box .line{border-top:1px solid #333;margin-top:60px;padding-top:6px}
    .status-badge{display:inline-block;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;background:#eef2f6}
    @media print{body{padding:0}}
  `;
}

function openDocWindow(title, bodyHtml) {
  const w = window.open('', '_blank', 'width=850,height=1000');
  if (!w) { toast('Popup diblokir browser — izinkan popup untuk mencetak', 'error'); return; }
  w.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${title}</title><style>${docStyles()}</style></head><body>${bodyHtml}</body></html>`);
  w.document.close();
  w.onload = () => { w.focus(); w.print(); };
}

function printPO(id) {
  const p = state.po.find((r) => r.id === id);
  if (!p) return;
  const body = `
    <div class="doc-head">
      <div><h1>ZHM PREMIERE PADANG</h1><small>Hotel Inventory Management</small></div>
      <div class="doc-title"><b>PURCHASE ORDER</b><span>${p.no_po}</span></div>
    </div>
    <div class="doc-meta">
      <div><b>No. PO</b>${p.no_po}</div>
      <div><b>Status</b><span class="status-badge">${p.status}</span></div>
      <div><b>Tanggal</b>${formatDate(p.tanggal)}</div>
      <div><b>Supplier</b>${p.supplier || '-'}</div>
    </div>
    <table>
      <thead><tr><th>Kode</th><th>Nama Barang</th><th class="num">Qty</th><th class="num">Harga Satuan</th><th class="num">Total</th></tr></thead>
      <tbody><tr><td>${p.barang_kode || '-'}</td><td>${p.barang_nama || '-'}</td><td class="num">${p.qty}</td><td class="num">${rupiah(p.harga)}</td><td class="num">${rupiah(p.total)}</td></tr></tbody>
      <tfoot><tr><td colspan="4" class="num">TOTAL</td><td class="num">${rupiah(p.total)}</td></tr></tfoot>
    </table>
    <div class="sign-row">
      <div class="sign-box">Dibuat oleh<div class="line">Staff Gudang</div></div>
      <div class="sign-box">Disetujui oleh<div class="line">Admin</div></div>
      <div class="sign-box">Diterima oleh<div class="line">Gudang</div></div>
    </div>
  `;
  openDocWindow(p.no_po + ' - Purchase Order', body);
}

function printReceiving(id) {
  const p = state.po.find((r) => r.id === id);
  if (!p) return;
  const rcvNo = 'RCV-' + p.no_po.split('-')[1];
  const logEntry = state.mutasi.find((m) => m.keterangan && m.keterangan.includes(p.no_po));
  const tanggalTerima = logEntry ? formatDate(logEntry.tanggal) : formatDate(p.tanggal);
  const body = `
    <div class="doc-head">
      <div><h1>ZHM PREMIERE PADANG</h1><small>Hotel Inventory Management</small></div>
      <div class="doc-title"><b>BUKTI PENERIMAAN BARANG</b><span>${rcvNo}</span></div>
    </div>
    <div class="doc-meta">
      <div><b>No. Receiving</b>${rcvNo}</div>
      <div><b>Referensi PO</b>${p.no_po}</div>
      <div><b>Tanggal Diterima</b>${tanggalTerima}</div>
      <div><b>Supplier</b>${p.supplier || '-'}</div>
    </div>
    <table>
      <thead><tr><th>Kode</th><th>Nama Barang</th><th class="num">Qty Diterima</th><th class="num">Harga Satuan</th><th class="num">Total</th></tr></thead>
      <tbody><tr><td>${p.barang_kode || '-'}</td><td>${p.barang_nama || '-'}</td><td class="num">${p.qty}</td><td class="num">${rupiah(p.harga)}</td><td class="num">${rupiah(p.total)}</td></tr></tbody>
      <tfoot><tr><td colspan="4" class="num">TOTAL</td><td class="num">${rupiah(p.total)}</td></tr></tfoot>
    </table>
    <div class="sign-row">
      <div class="sign-box">Diserahkan oleh<div class="line">Supplier</div></div>
      <div class="sign-box">Diterima oleh<div class="line">Staff Gudang</div></div>
      <div class="sign-box">Diketahui oleh<div class="line">Admin</div></div>
    </div>
  `;
  openDocWindow(rcvNo + ' - Bukti Penerimaan', body);
}

// ---------- stok opname ----------
const opnameValues = {}; // { barangId: stokFisikInput }

function renderOpname() {
  const q = (document.getElementById('opnameSearch').value || '').toLowerCase();
  const rows = state.barang.filter((r) => `${r.kode} ${r.nama}`.toLowerCase().includes(q));
  document.getElementById('opnameBody').innerHTML = rows.length ? rows.map((r) => {
    const val = opnameValues[r.id] !== undefined ? opnameValues[r.id] : r.stok;
    return `<tr>
      <td>${r.kode}</td><td>${r.nama}</td><td>${r.lokasi || '-'}</td>
      <td>${r.stok}</td>
      <td><input type="number" min="0" class="opname-input" data-id="${r.id}" value="${val}" oninput="handleOpnameInput(${r.id}, this.value)" style="width:80px;border:1px solid #d5dde5;border-radius:5px;padding:5px 7px"></td>
      <td id="selisih_${r.id}">${renderSelisih(val - r.stok)}</td>
    </tr>`;
  }).join('') : '<tr><td colspan="6" style="text-align:center;color:#8793a1">Tidak ada barang ditemukan</td></tr>';
  updateOpnameCount();
}

function renderSelisih(diff) {
  if (diff === 0) return '<span style="color:#8793a1">0</span>';
  const cl = diff > 0 ? '#278c67' : '#d14949';
  const sign = diff > 0 ? '+' : '';
  return `<b style="color:${cl}">${sign}${diff}</b>`;
}

function handleOpnameInput(id, value) {
  const num = Number(value);
  opnameValues[id] = isNaN(num) || value === '' ? 0 : num;
  const row = state.barang.find((r) => r.id === id);
  document.getElementById('selisih_' + id).innerHTML = renderSelisih(opnameValues[id] - row.stok);
  updateOpnameCount();
}

function updateOpnameCount() {
  const changed = state.barang.filter((r) => opnameValues[r.id] !== undefined && opnameValues[r.id] !== r.stok).length;
  document.getElementById('opnameCount').textContent = changed > 0 ? `${changed} barang punya selisih` : 'Belum ada selisih';
}

async function submitOpname() {
  const items = state.barang
    .filter((r) => opnameValues[r.id] !== undefined && opnameValues[r.id] !== r.stok)
    .map((r) => ({ id: r.id, stok_fisik: opnameValues[r.id] }));

  if (items.length === 0) {
    toast('Tidak ada selisih stok untuk disimpan', 'error');
    return;
  }
  if (!confirm(`Simpan hasil opname untuk ${items.length} barang yang berbeda dari stok sistem? Stok akan diperbarui dan tercatat di Kartu Stok.`)) return;

  try {
    const r = await api('/barang/opname', { method: 'POST', body: JSON.stringify({ items }) });
    toast(`Opname tersimpan, ${r.updated} barang diperbarui`);
    Object.keys(opnameValues).forEach((k) => delete opnameValues[k]);
    await loadAll();
    renderOpname();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- kartu stok ----------
function renderMutasi() {
  const q = (document.getElementById('mutasiSearch').value || '').toLowerCase();
  const rows = state.mutasi.filter((r) => `${r.kode} ${r.nama}`.toLowerCase().includes(q));
  document.getElementById('mutasiBody').innerHTML = rows.length ? rows.map((r) => `<tr><td>${formatDate(r.tanggal)}</td><td>${r.kode || '-'}</td><td>${r.nama || '-'}</td><td><span class="badge ${r.jenis === 'Masuk' ? 'ok' : 'warn'}">${r.jenis}</span></td><td>${r.qty}</td><td>${r.sisa}</td><td>${r.keterangan || ''}</td></tr>`).join('') : '<tr><td colspan="7" style="text-align:center;color:#8793a1">Belum ada riwayat mutasi</td></tr>';
}

// ---------- manajemen user (admin only) ----------
function renderUsers() {
  document.getElementById('usersBody').innerHTML = state.users.length ? state.users.map((u) => {
    const roleLabel = u.role === 'admin' ? 'Admin' : 'Staff Gudang';
    const isMe = currentUser && u.id === currentUser.id;
    return `<tr><td>${u.username}</td><td>${u.nama}</td><td><span class="badge blue">${roleLabel}</span></td><td>${formatDate(u.created_at)}</td><td>
      <button class="textbtn" onclick="openUserModal(${u.id})">Edit</button>
      <button class="textbtn" onclick="openResetPasswordModal(${u.id})">Reset Password</button>
      ${isMe ? '' : `<button class="textbtn" style="color:#d14949" onclick="delUser(${u.id})">Hapus</button>`}
    </td></tr>`;
  }).join('') : '<tr><td colspan="5" style="text-align:center;color:#8793a1">Belum ada user</td></tr>';
}

function openUserModal(id = null) {
  const row = id !== null ? state.users.find((u) => u.id === id) : null;
  document.getElementById('modalTitle').textContent = id === null ? 'Tambah User' : 'Edit User';
  const fields = id === null
    ? `<label>Username<input id="u_username" type="text"></label>
       <label>Password<input id="u_password" type="password" placeholder="Minimal 6 karakter"></label>
       <label>Nama<input id="u_nama" type="text"></label>
       <label>Role<select id="u_role" style="display:block;width:100%;height:35px;margin-top:5px;border:1px solid #d5dde5;border-radius:5px;padding:0 9px"><option value="staff_gudang">Staff Gudang</option><option value="admin">Admin</option></select></label>`
    : `<label>Username<input id="u_username" type="text" value="${row.username}" disabled></label>
       <label>Nama<input id="u_nama" type="text" value="${row.nama}"></label>
       <label>Role<select id="u_role" style="display:block;width:100%;height:35px;margin-top:5px;border:1px solid #d5dde5;border-radius:5px;padding:0 9px"><option value="staff_gudang" ${row.role === 'staff_gudang' ? 'selected' : ''}>Staff Gudang</option><option value="admin" ${row.role === 'admin' ? 'selected' : ''}>Admin</option></select></label>`;
  document.getElementById('form').innerHTML = fields;
  document.getElementById('modal').classList.remove('hidden');
  document.getElementById('modalSave').onclick = async () => {
    try {
      if (id === null) {
        const payload = {
          username: document.getElementById('u_username').value.trim(),
          password: document.getElementById('u_password').value,
          nama: document.getElementById('u_nama').value.trim(),
          role: document.getElementById('u_role').value,
        };
        await api('/users', { method: 'POST', body: JSON.stringify(payload) });
      } else {
        const payload = {
          nama: document.getElementById('u_nama').value.trim(),
          role: document.getElementById('u_role').value,
        };
        await api(`/users/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      }
      document.getElementById('modal').classList.add('hidden');
      toast('Data user berhasil disimpan');
      await loadAll();
    } catch (err) { toast(err.message, 'error'); }
  };
}

function openResetPasswordModal(id) {
  const row = state.users.find((u) => u.id === id);
  document.getElementById('modalTitle').textContent = 'Reset Password — ' + row.username;
  document.getElementById('form').innerHTML = `<label style="grid-column:1/3">Password Baru<input id="u_newpass" type="password" placeholder="Minimal 6 karakter"></label>`;
  document.getElementById('modal').classList.remove('hidden');
  document.getElementById('modalSave').onclick = async () => {
    try {
      const password = document.getElementById('u_newpass').value;
      await api(`/users/${id}/password`, { method: 'PATCH', body: JSON.stringify({ password }) });
      document.getElementById('modal').classList.add('hidden');
      toast('Password berhasil direset');
    } catch (err) { toast(err.message, 'error'); }
  };
}

async function delUser(id) {
  if (!confirm('Hapus user ini?')) return;
  try {
    await api(`/users/${id}`, { method: 'DELETE' });
    toast('User dihapus');
    await loadAll();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- reports ----------
function downloadCSV(url) { window.open(url, '_blank'); }
function laporanStok() { downloadCSV('/api/reports/stok'); toast('Laporan Stok sedang diunduh'); }
function laporanPembelian() { downloadCSV('/api/reports/pembelian'); toast('Laporan Pembelian sedang diunduh'); }
async function laporanReceiving() {
  const res = await fetch('/api/reports/receiving');
  if (res.status === 404) { toast('Belum ada data receiving untuk diekspor'); return; }
  downloadCSV('/api/reports/receiving');
  toast('Laporan Receiving sedang diunduh');
}

// ---------- navigation ----------
function show(page) {
  document.querySelectorAll('.page').forEach((p) => p.classList.add('hidden'));
  document.getElementById(page).classList.remove('hidden');
  document.querySelectorAll('.navicon-btn').forEach((b) => b.classList.toggle('active', b.dataset.page === page));
  const crumbs = { inventory: 'Inventory / Data Barang', kartustok: 'Kartu Stok', dashboard: 'Dashboard', purchasing: 'Purchasing', receiving: 'Receiving', reports: 'Reports', users: 'Manajemen User', opname: 'Stok Opname' };
  document.getElementById('crumb').textContent = crumbs[page] || page;
  const toolbar = document.querySelector('.toolbar');
  toolbar.style.display = page === 'inventory' ? 'flex' : 'none';
  if (page === 'kartustok') renderMutasi();
  if (page === 'opname') renderOpname();
}

document.querySelectorAll('.navicon-btn').forEach((b) => b.onclick = () => show(b.dataset.page));
document.querySelectorAll('.sheet-tabs button').forEach((b) => b.onclick = () => {
  tab = b.dataset.tab;
  document.querySelectorAll('.sheet-tabs button').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  document.getElementById('search').value = '';
  document.getElementById('category').closest('.search') // noop
  render();
});
document.getElementById('search').oninput = render;
document.getElementById('category').onchange = render;
document.getElementById('stockFilter').onchange = render;
document.getElementById('mutasiSearch').oninput = renderMutasi;
document.getElementById('opnameSearch').oninput = renderOpname;
document.getElementById('saveOpname').onclick = () => submitOpname();
document.getElementById('refresh').onclick = async () => { document.getElementById('search').value = ''; document.getElementById('category').value = ''; document.getElementById('stockFilter').value = ''; await loadAll(); toast('Data diperbarui'); };
document.getElementById('add').onclick = () => { if (tab !== 'barang' && !isAdmin()) { toast('Hanya Admin yang bisa menambah data referensi', 'error'); return; } openModal(); };
document.getElementById('export').onclick = () => { if (tab === 'barang') downloadCSV('/api/reports/stok'); else toast('Export tersedia untuk data Barang di halaman Reports'); };
document.getElementById('print').onclick = () => window.print();
document.getElementById('selectAll').onclick = () => toast('Mode seleksi aktif — gunakan klik pada sel');
document.getElementById('close').onclick = document.getElementById('cancel').onclick = () => document.getElementById('modal').classList.add('hidden');
document.getElementById('newPO').onclick = () => openPOModal();
document.getElementById('newUser').onclick = () => openUserModal();

checkSession();

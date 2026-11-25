'use strict';
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vietqr = require('./lib/vietqr');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
// Chỉ tin header X-Forwarded-* khi chạy sau reverse proxy (Caddy/Nginx). Chạy trực tiếp thì để false,
// nếu không kẻ xấu có thể giả IP để lách giới hạn đăng nhập sai.
const TRUST_PROXY = /^(1|true|yes)$/i.test(process.env.TRUST_PROXY || '');
const WEAK_PASSWORD = ADMIN_PASSWORD.length > 0 && (ADMIN_PASSWORD.length < 8 || /^(\d+|password|admin|matkhau|doi-mat-khau-nay)$/i.test(ADMIN_PASSWORD));

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/* ------------------------------------------------------------------ */
/* Lưu trữ JSON đơn giản (ghi nguyên tử: ghi file tạm rồi đổi tên)      */
/* ------------------------------------------------------------------ */
const DEFAULT_CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, 'defaults/config.json'), 'utf8'));
const FIELDS = JSON.parse(fs.readFileSync(path.join(__dirname, 'defaults/fields.json'), 'utf8'));
const TEMPLATE = fs.readFileSync(path.join(__dirname, 'views/invitation.html'), 'utf8');

function readJson(name, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8')); }
  catch { return structuredClone(fallback); }
}
function writeJson(name, value) {
  const file = path.join(DATA_DIR, name);
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}
function loadConfig() {
  const saved = readJson('config.json', {});
  // gộp với mặc định để các trường mới luôn có giá trị
  return {
    ...DEFAULT_CONFIG, ...saved,
    texts: { ...DEFAULT_CONFIG.texts, ...(saved.texts || {}) },
    images: { ...DEFAULT_CONFIG.images, ...(saved.images || {}) },
  };
}

/* ------------------------------------------------------------------ */
/* Tiện ích                                                           */
/* ------------------------------------------------------------------ */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n) => String(s ?? '').trim().slice(0, n);
const fill = (tpl, ten) => tpl.split('{ten}').join(ten);

function slugify(name) {
  return String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'khach';
}

function baseUrl(req) {
  return PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
}

/** Chuẩn hoá danh sách khách: mỗi khách có slug duy nhất, ổn định. */
function normalizeGuests(list) {
  const used = new Set();
  return (Array.isArray(list) ? list : []).map((g) => {
    const ten = clip(typeof g === 'string' ? g : g.ten, 80);
    if (!ten) return null;
    let slug = clip(g.slug, 50) || slugify(ten);
    let base = slug, i = 2;
    while (used.has(slug)) slug = `${base}-${i++}`;
    used.add(slug);
    return { ten, slug };
  }).filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* Dựng trang thiệp                                                   */
/* ------------------------------------------------------------------ */
function renderInvitation(req, guestName) {
  const c = loadConfig();
  const ten = clip(guestName, 60);
  const texts = { ...c.texts };
  if (ten) texts.t03 = fill(c.loiMoiCoTen || 'Trân trọng kính mời {ten}', ten);

  const title = ten ? fill(c.tieuDeCoTen || c.tieuDeTrang, ten) : c.tieuDeTrang;
  const ogSlot = c.images[c.anhChiaSe] || c.images['anh-bia'];
  const pub = {
    thoiGianCuoi: c.thoiGianCuoi, nhacNen: c.nhacNen, khach: ten,
    hopQua: c.hopQua.map((g, i) => {
      // Ảnh QR tự tải lên được ưu tiên; nếu không có thì tự tạo VietQR từ ngân hàng + số tài khoản
      const payload = g.qr ? '' : vietqr.payloadFor(g);
      const qr = g.qr || (payload ? `/qr/${i}.png?v=${crypto.createHash('sha1').update(payload).digest('hex').slice(0, 10)}` : '');
      return { tieuDe: g.tieuDe, nganHang: g.nganHang, soTaiKhoan: g.soTaiKhoan, chuTaiKhoan: g.chuTaiKhoan, qr };
    }),
  };
  // Thoát "<" để JSON nhúng trong <script> không thể đóng thẻ sớm
  const json = JSON.stringify(pub).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, '');

  return TEMPLATE.replace(/\{\{(\w+)(?::([\w-]+))?\}\}/g, (m, kind, key) => {
    switch (kind) {
      case 't': return esc(texts[key] ?? '');
      case 'img': return esc(c.images[key] || DEFAULT_CONFIG.images[key] || '');
      case 'title': return esc(title);
      case 'description': return esc(c.moTaChiaSe);
      case 'og_image': return esc(baseUrl(req) + ogSlot);
      case 'og_url': return esc(baseUrl(req) + req.originalUrl);
      case 'config_json': return json;
      default: return m;
    }
  });
}

/* ------------------------------------------------------------------ */
/* App                                                                */
/* ------------------------------------------------------------------ */
const app = express();
app.set('trust proxy', TRUST_PROXY);
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('X-Frame-Options', 'SAMEORIGIN'); // chống nhúng trang vào web khác (clickjacking)
  next();
});

app.use('/static', express.static(path.join(__dirname, 'public'), { maxAge: '7d' }));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true }));

app.get('/', (req, res) => res.type('html').send(renderInvitation(req, req.query.to)));
app.get('/m/:slug', (req, res) => {
  const g = loadConfig().khachMoi.find((x) => x.slug === req.params.slug);
  if (!g) return res.redirect('/');
  res.type('html').send(renderInvitation(req, g.ten));
});
app.get('/healthz', (req, res) => res.send('ok'));

/* ---------- Mã VietQR tự tạo cho hộp quà ---------- */
async function sendQr(res, payload, cache) {
  if (!payload) return res.status(404).type('text').send('Chưa đủ thông tin để tạo mã QR.');
  res.set('Cache-Control', cache).type('png').send(await vietqr.pngFor(payload));
}
app.get('/qr/:i.png', (req, res, next) => {
  const g = loadConfig().hopQua[Number(req.params.i)];
  sendQr(res, g && !g.qr ? vietqr.payloadFor(g) : '', 'public, max-age=3600').catch(next);
});

/* ---------- API công khai: RSVP & lời chúc ---------- */
const hits = new Map();
function rateLimit(max, windowMs) {
  return (req, res, next) => {
    const now = Date.now(), key = req.ip + req.path;
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) return res.status(429).json({ error: 'Bạn gửi quá nhiều lần, vui lòng thử lại sau.' });
    arr.push(now); hits.set(key, arr); next();
  };
}
setInterval(() => hits.clear(), 60 * 60 * 1000).unref();

app.post('/api/rsvp', express.json({ limit: '10kb' }), rateLimit(10, 10 * 60 * 1000), (req, res) => {
  const ten = clip(req.body?.ten, 80);
  const thamDu = req.body?.thamDu === 'co' ? 'co' : req.body?.thamDu === 'khong' ? 'khong' : '';
  if (!ten || !thamDu) return res.status(400).json({ error: 'Thiếu tên hoặc lựa chọn tham dự.' });
  const list = readJson('rsvp.json', []);
  list.push({ id: crypto.randomUUID(), ten, thamDu, khach: clip(req.body?.khach, 80), luc: new Date().toISOString() });
  writeJson('rsvp.json', list);
  res.json({ ok: true });
});

app.post('/api/wishes', express.json({ limit: '20kb' }), rateLimit(10, 10 * 60 * 1000), (req, res) => {
  const ten = clip(req.body?.ten, 80), loiChuc = clip(req.body?.loiChuc, 1000);
  if (!ten || !loiChuc) return res.status(400).json({ error: 'Vui lòng nhập tên và lời chúc.' });
  const list = readJson('wishes.json', []);
  list.push({ id: crypto.randomUUID(), ten, loiChuc, khach: clip(req.body?.khach, 80), luc: new Date().toISOString() });
  writeJson('wishes.json', list);
  res.json({ ok: true });
});

/* ---------- Quản trị: trang đăng nhập + cookie phiên ký HMAC ---------- */
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

// Khoá bí mật ngẫu nhiên lưu trong volume; trộn với mật khẩu để đổi mật khẩu là mọi phiên cũ hết hạn.
const SECRET_FILE = path.join(DATA_DIR, '.session-secret');
if (!fs.existsSync(SECRET_FILE)) fs.writeFileSync(SECRET_FILE, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
const SESSION_KEY = crypto.createHash('sha256').update(fs.readFileSync(SECRET_FILE, 'utf8') + '|' + ADMIN_USER + '|' + ADMIN_PASSWORD).digest();
const COOKIE = 'tc_admin';
const SESSION_DAYS = 30;

function sign(payload) { return crypto.createHmac('sha256', SESSION_KEY).update(payload).digest('base64url'); }
function makeToken(days) {
  const exp = Date.now() + days * 864e5;
  const payload = `${exp}.${crypto.randomBytes(8).toString('hex')}`;
  return `${payload}.${sign(payload)}`;
}
function validToken(tok) {
  const parts = String(tok || '').split('.');
  if (parts.length !== 3) return false;
  const payload = parts[0] + '.' + parts[1];
  return safeEqual(parts[2], sign(payload)) && Number(parts[0]) > Date.now();
}
function getCookie(req, name) {
  for (const part of (req.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}
function setSessionCookie(req, res, value, maxAgeSec) {
  const attrs = [`${COOKIE}=${value}`, 'Path=/admin', 'HttpOnly', 'SameSite=Lax'];
  if (req.secure) attrs.push('Secure');
  if (maxAgeSec != null) attrs.push(`Max-Age=${maxAgeSec}`);
  res.append('Set-Cookie', attrs.join('; '));
}
const isLoggedIn = (req) => validToken(getCookie(req, COOKIE));
const safeNext = (n) => (typeof n === 'string' && /^\/admin(\/[\w\-./?=&%]*)?$/.test(n) && !n.startsWith('//') ? n : '/admin/');

// Chặn yêu cầu ghi đến từ trang web khác (ngoài SameSite=Lax)
function sameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (origin && origin !== `${req.protocol}://${req.get('host')}` && origin !== PUBLIC_URL) {
    return res.status(403).json({ error: 'Yêu cầu không hợp lệ.' });
  }
  next();
}

function loginPage({ error = '', next = '/admin/', user = '' } = {}) {
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Đăng nhập — Quản trị thiệp cưới</title>
<link rel="icon" href="data:,"><link rel="stylesheet" href="/static/css/fonts.css"><link rel="stylesheet" href="/admin/login.css"></head>
<body><main class="card">
  <div class="logo">♡</div>
  <h1>Quản trị thiệp cưới</h1>
  <p class="sub">Đăng nhập để sửa thiệp, quản lý khách mời</p>
  ${error ? `<div class="error">${esc(error)}</div>` : ''}
  ${!ADMIN_PASSWORD ? '<div class="error">Chưa đặt ADMIN_PASSWORD trong file .env — hãy đặt rồi chạy lại docker compose up -d.</div>' : ''}
  <form method="post" action="/admin/login">
    <input type="hidden" name="next" value="${esc(next)}">
    <label>Tên đăng nhập<input name="user" autocomplete="username" value="${esc(user || ADMIN_USER)}" required></label>
    <label>Mật khẩu<input name="password" type="password" autocomplete="current-password" required autofocus></label>
    <label class="check"><input type="checkbox" name="remember" value="1" checked> Nhớ đăng nhập ${SESSION_DAYS} ngày</label>
    <button type="submit">Đăng nhập</button>
  </form>
  <a class="back" href="/">← Xem thiệp</a>
</main></body></html>`;
}

// Giới hạn sai mật khẩu: theo từng IP (10 lần / khoá 15 phút) và tổng toàn hệ thống (50 lần / 15 phút)
const failed = new Map();
const globalFails = [];
function globallyLocked() {
  const now = Date.now();
  while (globalFails.length && now - globalFails[0] > 15 * 60 * 1000) globalFails.shift();
  return globalFails.length >= 50;
}
app.get('/admin/login.css', (req, res) => res.sendFile(path.join(__dirname, 'admin/login.css')));
app.get('/admin/login', (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (isLoggedIn(req)) return res.redirect(safeNext(req.query.next));
  res.type('html').send(loginPage({ next: safeNext(req.query.next) }));
});
app.post('/admin/login', express.urlencoded({ extended: false, limit: '4kb' }), sameOrigin, (req, res) => {
  res.set('Cache-Control', 'no-store');
  const next = safeNext(req.body?.next);
  const user = clip(req.body?.user, 100);
  const f = failed.get(req.ip) || { n: 0, until: 0 };
  if (f.until > Date.now() || globallyLocked()) {
    return res.status(429).type('html').send(loginPage({ error: 'Sai mật khẩu quá nhiều lần. Vui lòng thử lại sau 15 phút.', next, user }));
  }
  const ok = ADMIN_PASSWORD && (safeEqual(user, ADMIN_USER) & safeEqual(String(req.body?.password || ''), ADMIN_PASSWORD));
  if (!ok) {
    f.n += 1; if (f.n >= 10) { f.until = Date.now() + 15 * 60 * 1000; f.n = 0; } failed.set(req.ip, f);
    globalFails.push(Date.now());
    return res.status(401).type('html').send(loginPage({ error: 'Sai tên đăng nhập hoặc mật khẩu.', next, user }));
  }
  failed.delete(req.ip);
  const remember = req.body?.remember === '1';
  setSessionCookie(req, res, makeToken(remember ? SESSION_DAYS : 1), remember ? SESSION_DAYS * 86400 : null);
  res.redirect(303, next);
});
app.post('/admin/logout', sameOrigin, (req, res) => {
  setSessionCookie(req, res, '', 0);
  res.redirect(303, '/admin/login');
});

function adminAuth(req, res, next) {
  if (isLoggedIn(req)) return next();
  if (req.path.startsWith('/api/') && !req.path.endsWith('.csv')) return res.status(401).json({ error: 'Phiên đăng nhập đã hết, vui lòng đăng nhập lại.' });
  res.redirect('/admin/login?next=' + encodeURIComponent(safeNext(req.originalUrl)));
}

const admin = express.Router();
admin.use(adminAuth);
admin.use(sameOrigin);
admin.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
admin.get('/', (req, res) => res.sendFile(path.join(__dirname, 'admin/index.html')));
admin.use('/assets', express.static(path.join(__dirname, 'admin')));

admin.get('/api/config', (req, res) => res.json({
  config: loadConfig(), fields: FIELDS, defaults: DEFAULT_CONFIG,
  banks: vietqr.BANKS.map((b) => ({ ten: b.ten, code: b.code, tenDay: b.tenDay })),
  warnings: WEAK_PASSWORD ? ['Mật khẩu quản trị đang quá yếu. Hãy đổi ADMIN_PASSWORD trong file .env (ít nhất 8 ký tự, có chữ và số) rồi chạy lại: docker compose up -d'] : [],
}));

admin.put('/api/config', express.json({ limit: '1mb' }), (req, res) => {
  const b = req.body || {};
  const cur = loadConfig();
  const isAsset = (u) => typeof u === 'string' && (u === '' || /^\/(static|uploads)\/[\w\-./]+$/.test(u)) && !u.includes('..');
  const texts = {};
  for (const f of FIELDS.texts) texts[f.key] = String(b.texts?.[f.key] ?? cur.texts[f.key]).slice(0, 3000);
  const images = {};
  for (const im of FIELDS.images) {
    const u = b.images?.[im.slot];
    images[im.slot] = isAsset(u) && u ? u : cur.images[im.slot];
  }
  const next = {
    tieuDeTrang: clip(b.tieuDeTrang ?? cur.tieuDeTrang, 200),
    tieuDeCoTen: clip(b.tieuDeCoTen ?? cur.tieuDeCoTen, 200),
    moTaChiaSe: clip(b.moTaChiaSe ?? cur.moTaChiaSe, 500),
    loiMoiCoTen: clip(b.loiMoiCoTen ?? cur.loiMoiCoTen, 200),
    thoiGianCuoi: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.thoiGianCuoi) ? b.thoiGianCuoi : cur.thoiGianCuoi,
    nhacNen: isAsset(b.nhacNen) && b.nhacNen ? b.nhacNen : cur.nhacNen,
    anhChiaSe: FIELDS.images.some((i) => i.slot === b.anhChiaSe) ? b.anhChiaSe : cur.anhChiaSe,
    images, texts,
    hopQua: (Array.isArray(b.hopQua) ? b.hopQua : cur.hopQua).slice(0, 4).map((g) => ({
      tieuDe: clip(g.tieuDe, 80), nganHang: clip(g.nganHang, 80), soTaiKhoan: clip(g.soTaiKhoan, 40),
      chuTaiKhoan: clip(g.chuTaiKhoan, 80), noiDung: vietqr.cleanInfo(g.noiDung), qr: isAsset(g.qr) ? g.qr : '',
    })),
    khachMoi: normalizeGuests(b.khachMoi ?? cur.khachMoi).slice(0, 2000),
  };
  writeJson('config.json', next);
  cleanupUploads(next);
  res.json({ ok: true, config: next });
});

admin.post('/api/reset', (req, res) => {
  const cur = loadConfig();
  const next = { ...structuredClone(DEFAULT_CONFIG), khachMoi: cur.khachMoi };
  writeJson('config.json', next);
  cleanupUploads(next);
  res.json({ ok: true, config: next });
});

// Xem trước mã QR trong trang quản trị khi chưa bấm lưu
admin.get('/api/qr.png', (req, res, next) => {
  sendQr(res, vietqr.payloadFor({ nganHang: req.query.nh, soTaiKhoan: req.query.stk, noiDung: req.query.nd }), 'no-store').catch(next);
});

const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a', 'audio/ogg': '.ogg', 'audio/wav': '.wav' };
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex') + ALLOWED[file.mimetype]),
  }),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => cb(null, Boolean(ALLOWED[file.mimetype])),
});
admin.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File không hợp lệ (chỉ nhận ảnh JPG/PNG/WebP/GIF hoặc nhạc MP3/M4A/OGG/WAV, tối đa 25MB).' });
  res.json({ url: '/uploads/' + req.file.filename });
});

/** Xoá file đã tải lên nhưng không còn được dùng (giữ lại file mới tải < 1 giờ chưa kịp lưu). */
function cleanupUploads(cfg) {
  const used = JSON.stringify(cfg);
  for (const f of fs.readdirSync(UPLOAD_DIR)) {
    const p = path.join(UPLOAD_DIR, f);
    if (!used.includes('/uploads/' + f) && Date.now() - fs.statSync(p).mtimeMs > 60 * 60 * 1000) fs.rmSync(p, { force: true });
  }
}

function listRoute(name) {
  admin.get(`/api/${name}`, (req, res) => res.json(readJson(`${name}.json`, [])));
  admin.delete(`/api/${name}/:id`, (req, res) => {
    writeJson(`${name}.json`, readJson(`${name}.json`, []).filter((x) => x.id !== req.params.id));
    res.json({ ok: true });
  });
  admin.get(`/api/${name}.csv`, (req, res) => {
    const rows = readJson(`${name}.json`, []);
    const cols = name === 'rsvp' ? ['luc', 'ten', 'thamDu', 'khach'] : ['luc', 'ten', 'loiChuc', 'khach'];
    const cell = (v) => {
      let s = String(v ?? '');
      if (/^[=+\-@]/.test(s)) s = "'" + s; // chặn công thức khi mở bằng Excel
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const csv = '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
    res.set('Content-Disposition', `attachment; filename="${name}.csv"`).type('text/csv').send(csv);
  });
}
listRoute('rsvp');
listRoute('wishes');

app.use('/admin', admin);
app.use((req, res) => res.status(404).type('text').send('Không tìm thấy trang.'));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File quá lớn (tối đa 25MB).' : 'Lỗi máy chủ.' });
});

const server = app.listen(PORT, () => {
  console.log(`Thiệp cưới đã chạy (cổng ${PORT} bên trong). Trang quản trị: /admin`);
  if (!ADMIN_PASSWORD) console.warn('CẢNH BÁO: chưa đặt ADMIN_PASSWORD — trang /admin sẽ bị khoá.');
  if (WEAK_PASSWORD) console.warn('CẢNH BÁO: ADMIN_PASSWORD quá yếu — hãy đổi trước khi đưa lên mạng.');
});

// Tắt gọn khi Docker dừng container (không bị treo 10 giây rồi mới bị kill)
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}

module.exports = { app, server };

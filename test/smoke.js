'use strict';
/**
 * Kiểm thử nhanh toàn bộ luồng chính — chạy: npm test
 * Tự khởi động server với thư mục dữ liệu tạm, không đụng tới dữ liệu thật.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
const PASSWORD = 'Smoke-Test-123';
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thiep-test-'));

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}

const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, ADMIN_USER: 'admin', ADMIN_PASSWORD: PASSWORD, PUBLIC_URL: '', TRUST_PROXY: 'false' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
srv.stdout.on('data', (d) => (log += d));
srv.stderr.on('data', (d) => (log += d));

async function waitUp() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(BASE + '/healthz')).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Server không khởi động được:\n' + log);
}

const post = (url, body, headers = {}) => fetch(BASE + url, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const form = (url, obj, headers = {}) => fetch(BASE + url, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers }, body: new URLSearchParams(obj) });

(async () => {
  await waitUp();

  console.log('Trang thiệp');
  let r = await fetch(BASE + '/');
  let html = await r.text();
  check('GET / trả 200', r.status === 200);
  check('Không còn ô {{...}} chưa điền', !/\{\{\w+(:[\w-]+)?\}\}/.test(html), html.match(/\{\{\w+(:[\w-]+)?\}\}/)?.[0]);
  check('Có cấu hình nhúng', html.includes('window.CAU_HINH = {'));
  r = await fetch(BASE + '/?to=' + encodeURIComponent('<script>alert(1)</script>'));
  html = await r.text();
  check('Tên khách độc hại bị thoát HTML', !html.includes('<script>alert(1)') && html.includes('&lt;script&gt;'));
  check('Tên khách trong JSON không đóng được thẻ script', !/"khach":"<\/?script/.test(html));
  check('Tài nguyên tĩnh phục vụ được', (await fetch(BASE + '/static/css/template.css')).status === 200);
  check('Trang không tồn tại → 404', (await fetch(BASE + '/khong-co')).status === 404);

  console.log('Xác nhận tham dự & lời chúc');
  check('RSVP hợp lệ → 200', (await post('/api/rsvp', { ten: 'Khách A', thamDu: 'co', khach: 'Anh A' })).status === 200);
  check('RSVP thiếu tên → 400', (await post('/api/rsvp', { ten: '', thamDu: 'co' })).status === 400);
  check('Lời chúc hợp lệ → 200', (await post('/api/wishes', { ten: 'Khách B', loiChuc: '=SUM(A1) chúc mừng' })).status === 200);

  console.log('Đăng nhập quản trị');
  r = await fetch(BASE + '/admin/', { redirect: 'manual' });
  check('Chưa đăng nhập → chuyển tới /admin/login', r.status === 302 && r.headers.get('location').startsWith('/admin/login'));
  check('API chưa đăng nhập → 401', (await fetch(BASE + '/admin/api/config')).status === 401);
  check('Sai mật khẩu → 401', (await form('/admin/login', { user: 'admin', password: 'sai' })).status === 401);
  check('Đăng nhập từ trang web khác → 403', (await form('/admin/login', { user: 'admin', password: PASSWORD }, { Origin: 'https://evil.example' })).status === 403);
  r = await form('/admin/login', { user: 'admin', password: PASSWORD, remember: '1', next: '//evil.example' });
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  check('Đăng nhập đúng → 303 + cookie', r.status === 303 && cookie.startsWith('tc_admin='));
  check('Không chuyển hướng ra ngoài trang', r.headers.get('location') === '/admin/');
  const auth = { Cookie: cookie };
  check('Cookie giả mạo bị từ chối', (await fetch(BASE + '/admin/api/config', { headers: { Cookie: 'tc_admin=9999999999999.abc.def' } })).status === 401);

  console.log('API quản trị');
  r = await fetch(BASE + '/admin/api/config', { headers: auth });
  const j = await r.json();
  check('Đọc cấu hình', r.status === 200 && j.config && j.fields.texts.length === 43 && j.fields.images.length === 9, { status: r.status });
  const cfg = j.config;
  cfg.texts.t05 = 'Huy & Thảo';
  cfg.thoiGianCuoi = '2027-03-08T10:30';
  cfg.khachMoi = [{ ten: 'Anh Tuấn' }, { ten: 'Anh Tuấn' }];
  cfg.images['anh-bia'] = '/../../etc/passwd';
  cfg.hopQua = [
    { tieuDe: 'A', nganHang: 'VCB', soTaiKhoan: '0123 456 789', chuTaiKhoan: 'X', noiDung: 'Mừng cưới Huy & Thảo!', qr: '' },
    { tieuDe: 'B', nganHang: 'Ngân hàng lạ', soTaiKhoan: '123456', chuTaiKhoan: 'Y', qr: '' },
  ];
  r = await fetch(BASE + '/admin/api/config', { method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(cfg) });
  const saved = (await r.json()).config;
  check('Lưu cấu hình', r.status === 200);
  check('Khách trùng tên có link khác nhau', saved.khachMoi.map((g) => g.slug).join() === 'anh-tuan,anh-tuan-2', saved.khachMoi);
  check('Đường dẫn ảnh độc hại bị bỏ qua', saved.images['anh-bia'].startsWith('/static/'), saved.images['anh-bia']);
  r = await fetch(BASE + '/admin/api/config', { method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: '{}' });
  check('Lưu từ trang web khác → 403', r.status === 403);

  html = await (await fetch(BASE + '/m/anh-tuan')).text();
  check('Link khách hiện tên', html.includes('Trân trọng kính mời Anh Tuấn'));
  check('Nội dung đã sửa hiện trên thiệp', html.includes('Huy &amp; Thảo'));
  check('QR tự tạo khi nhận ra ngân hàng', /"qr":"\/qr\/0\.png\?v=[0-9a-f]+"/.test(html));
  check('Không tạo QR khi không nhận ra ngân hàng', /"tieuDe":"B"[^}]*"qr":""/.test(html));
  check('Nội dung chuyển khoản được bỏ dấu', saved.hopQua[0].noiDung === 'Mung cuoi Huy Thao', saved.hopQua[0].noiDung);
  const vq = require('../lib/vietqr');
  check('Mã VietQR đúng chuẩn (CRC + BIN Vietcombank)', vq.crc16('123456789') === '29B1' &&
    vq.payloadFor(saved.hopQua[0]).startsWith('00020101021138540010A00000072701240006970436011001234567890208QRIBFTTA'));
  r = await fetch(BASE + '/qr/0.png');
  check('Ảnh QR công khai là PNG', r.status === 200 && r.headers.get('content-type') === 'image/png' && (await r.arrayBuffer()).byteLength > 500);
  check('QR của tài khoản không hợp lệ → 404', (await fetch(BASE + '/qr/1.png')).status === 404 && (await fetch(BASE + '/qr/9.png')).status === 404);
  check('Xem trước QR trong quản trị', (await fetch(BASE + '/admin/api/qr.png?nh=MBBank&stk=0001234567', { headers: auth })).status === 200);
  check('Xem trước QR cần đăng nhập', (await fetch(BASE + '/admin/api/qr.png?nh=MBBank&stk=0001234567')).status === 401);
  check('Link khách không tồn tại → về trang chủ', (await fetch(BASE + '/m/khong-co', { redirect: 'manual' })).status === 302);

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  let fd = new FormData(); fd.append('file', new Blob([png], { type: 'image/png' }), 'a.png');
  r = await fetch(BASE + '/admin/api/upload', { method: 'POST', headers: auth, body: fd });
  const up = await r.json();
  check('Tải ảnh lên', r.status === 200 && /^\/uploads\/[\w-]+\.png$/.test(up.url), up);
  check('Ảnh tải lên xem được', (await fetch(BASE + up.url)).status === 200);
  fd = new FormData(); fd.append('file', new Blob(['<script>'], { type: 'text/html' }), 'x.html');
  check('Chặn file không phải ảnh/nhạc', (await fetch(BASE + '/admin/api/upload', { method: 'POST', headers: auth, body: fd })).status === 400);

  const rsvp = await (await fetch(BASE + '/admin/api/rsvp', { headers: auth })).json();
  check('Xem danh sách xác nhận', rsvp.length === 1 && rsvp[0].ten === 'Khách A');
  const csv = await (await fetch(BASE + '/admin/api/wishes.csv', { headers: auth })).text();
  check('Xuất CSV chặn công thức Excel', csv.includes(`"'=SUM(A1) chúc mừng"`), csv.slice(0, 200));

  r = await fetch(BASE + '/admin/logout', { method: 'POST', redirect: 'manual', headers: auth });
  check('Đăng xuất xoá cookie', r.status === 303 && /Max-Age=0/.test(r.headers.get('set-cookie') || ''));

  console.log(`\n${passed} đạt, ${failed} lỗi`);
})().catch((e) => { failed++; console.error(e); })
  .finally(() => {
    srv.kill();
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
    process.exitCode = failed ? 1 : 0;
  });

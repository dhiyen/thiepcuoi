'use strict';
/**
 * Tạo mã VietQR (chuẩn EMVCo của Napas) để khách quét bằng app ngân hàng bất kỳ.
 * Chạy hoàn toàn trên server, không gọi dịch vụ bên ngoài.
 */
const QRCode = require('qrcode');
const BANKS = require('../defaults/banks.json');

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Tìm ngân hàng theo tên người dùng nhập: tên ngắn ("Vietcombank"), mã ("VCB") hoặc tên đầy đủ. */
function findBank(name) {
  const n = norm(name);
  if (!n) return null;
  return BANKS.find((b) => norm(b.ten) === n || norm(b.code) === n || norm(b.tenDay) === n) || null;
}

/** Nội dung chuyển khoản: bỏ dấu, chỉ giữ chữ, số, khoảng trắng; tối đa 25 ký tự (giới hạn chuẩn EMV). */
function cleanInfo(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 25).trim();
}

const cleanAccount = (s) => String(s ?? '').replace(/[\s.\-]/g, '');

function crc16(str) {
  let crc = 0xffff;
  for (const byte of Buffer.from(str, 'utf8')) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;

/** Trả về chuỗi VietQR, hoặc '' nếu chưa đủ thông tin (không nhận ra ngân hàng / số tài khoản sai). */
function payloadFor({ nganHang, soTaiKhoan, noiDung }) {
  const bank = findBank(nganHang);
  const acc = cleanAccount(soTaiKhoan);
  if (!bank || !/^[0-9A-Za-z]{4,19}$/.test(acc)) return '';
  const account = tlv('38', tlv('00', 'A000000727') + tlv('01', tlv('00', bank.bin) + tlv('01', acc)) + tlv('02', 'QRIBFTTA'));
  const info = cleanInfo(noiDung);
  let s = tlv('00', '01') + tlv('01', '11') + account + tlv('53', '704') + tlv('58', 'VN');
  if (info) s += tlv('62', tlv('08', info));
  s += '6304';
  return s + crc16(s);
}

const cache = new Map();
/** Ảnh PNG của mã QR (có cache nhỏ trong bộ nhớ). */
async function pngFor(payload) {
  if (cache.has(payload)) return cache.get(payload);
  const buf = await QRCode.toBuffer(payload, { type: 'png', errorCorrectionLevel: 'M', margin: 2, width: 600 });
  if (cache.size > 50) cache.delete(cache.keys().next().value);
  cache.set(payload, buf);
  return buf;
}

module.exports = { BANKS, findBank, cleanInfo, crc16, payloadFor, pngFor };

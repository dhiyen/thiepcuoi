# Thiệp cưới online (tự host bằng Docker)

Thiệp cưới một trang với **2 mẫu** để chọn (*Be vàng thanh lịch*, *Đỏ rượu vang*), kèm trang quản trị để tự sửa chữ, ảnh (có trình cắt/chỉnh ảnh), nhạc, và link mời riêng cho từng khách.

| Địa chỉ | Dùng để |
|---|---|
| `/` | Thiệp chung (ghi "Trân trọng kính mời bạn") |
| `/m/<ten-khach>` | Thiệp riêng cho một khách, ghi tên người đó và tự điền tên vào form xác nhận |
| `/?mau=<id>` | Xem thử một mẫu khác mẫu đang dùng (chỉ khi đã đăng nhập quản trị) |
| `/admin` | Trang quản trị: trang đăng nhập riêng (`ADMIN_USER` / `ADMIN_PASSWORD`), nhớ 30 ngày, có nút Đăng xuất |

## Trang quản trị có gì

- **Mẫu thiệp:** chọn mẫu, xem thử. Mỗi mẫu lưu chữ/ảnh/nhạc riêng; thông tin chung, hộp quà, khách mời dùng chung.
- **Thông tin chung:** tiêu đề, mô tả và ảnh xem trước khi gửi link qua Zalo/Messenger; ngày giờ cưới (dùng cho đồng hồ đếm ngược và lịch).
- **Ảnh & nhạc:** đổi từng ô ảnh của mẫu (mẫu 1: 9 ô, mẫu 2: 18 ô) và nhạc nền. Trình chỉnh ảnh kiểu TikTok/Facebook: khung đúng tỷ lệ ô ảnh, kéo/phóng to/chụm 2 ngón, xoay 90°, chỉnh thẳng, lật, 7 bộ lọc, chỉnh sáng/tương phản/màu. **Không giảm chất lượng:** lưu nguyên ảnh gốc, mỗi lần chỉnh đều cắt lại từ ảnh gốc, xuất đúng độ phân giải vùng cắt (tối đa 2560px, JPEG 92%).
- **Nội dung chữ:** sửa mọi dòng chữ của mẫu (43 / 44 dòng); mỗi dòng có nút "Chữ mẫu" để khôi phục. Mẫu 2 có thêm 2 link bản đồ cho nút "Xem vị trí".
- **Hộp quà:** chọn ngân hàng + số tài khoản là tự tạo mã VietQR (chuẩn Napas, tạo ngay trên server, không gọi dịch vụ ngoài); vẫn có thể tải ảnh QR riêng.
- **Khách mời:** nhập mỗi dòng một tên, bấm lưu là có link riêng; nút "Sao chép tất cả link" để gửi hàng loạt.
- **Xác nhận & lời chúc:** xem ai tham dự hay không, đọc lời chúc, tải về file Excel (CSV).

> Ngày/tháng/năm in trên thiệp là chữ. Khi đổi ngày cưới, nhớ sửa cả trong tab **Nội dung chữ**.

## Chạy thử trên máy

```bash
cp .env.example .env          # rồi sửa ADMIN_PASSWORD
docker compose up -d --build
```

Mở http://localhost:8080 để xem thiệp và http://localhost:8080/admin để quản trị.

## Deploy lên Vercel

1. Tạo Google Sheet, copy Sheet ID từ URL.
2. Mở [apps-script/Code.gs](apps-script/Code.gs), thay `SHEET_ID` bằng Sheet ID và `SHEET_SECRET` bằng chuỗi bí mật.
3. Trong Google Apps Script, tạo project mới, dán nội dung `Code.gs`, chọn **Triển khai → Triển khai dạng mới → Web app**, cho phép **Bất kỳ ai** truy cập.
URL
https://script.google.com/macros/s/AKfycby9jJkkRKwX6dtU4SnNDxTgAHUjjflsbrXmIw75z7YHYjB5JiyEzdjqGu0X4eF0QLqBsA/exec
ID Triển khai: AKfycby9jJkkRKwX6dtU4SnNDxTgAHUjjflsbrXmIw75z7YHYjB5JiyEzdjqGu0X4eF0QLqBsA
4. Tạo **Vercel Blob** trong phần Storage của project và lấy `BLOB_READ_WRITE_TOKEN`.
BLOB_STORE_ID="store_M8TejUhuj8MnTqcx"
BLOB_READ_WRITE_TOKEN="vercel_blob_rw_M8TejUhuj8MnTqcx_dpIkfNnzWhb4iRT9ktaEEoLFLzHHef"
5. Thêm các biến môi trường trên Vercel:
   ```env
   ADMIN_USER=admin
   ADMIN_PASSWORD=<mật khẩu mạnh>
   SESSION_SECRET=<chuỗi ngẫu nhiên dài>
   PUBLIC_URL=https://ten-du-an.vercel.app
   GOOGLE_SHEET_WEBAPP_URL=<URL Google Apps Script Web App>
   GOOGLE_SHEET_SECRET=<chuỗi bí mật giống SHEET_SECRET>
   BLOB_READ_WRITE_TOKEN=<token Vercel Blob>
   TRUST_PROXY=true
   ```
6. Import repository bằng Vercel hoặc chạy `vercel` rồi `vercel --prod`.

Dữ liệu cấu hình, khách mời, RSVP và lời chúc được lưu trong tab `Database` của Google Sheet. Ảnh và nhạc tải lên được lưu trong Vercel Blob. Nếu chưa cấu hình Google Sheet và Blob, dữ liệu chỉ lưu tạm trên máy/Docker.

## Đưa lên server (VPS Linux có Docker)

1. Chép cả thư mục lên server, trừ `node_modules`:
   ```bash
   scp -r thiep-cuoi-web user@IP-SERVER:~/
   ```
2. Trên server:
   ```bash
   cd ~/thiep-cuoi-web
   cp .env.example .env
   nano .env                   # đặt ADMIN_PASSWORD thật mạnh, PUBLIC_URL
   docker compose up -d --build
   ```
3. Mở `http://IP-SERVER:8080` và mở cổng 8080 trên firewall nếu cần (`sudo ufw allow 8080`).

### Có tên miền: bật HTTPS tự động (khuyên dùng)

Link `https://` trông đáng tin hơn khi gửi cho khách, và Zalo/Facebook hiện ảnh xem trước ổn định hơn.

1. Trỏ bản ghi DNS **A** của tên miền (ví dụ `thiepcuoi.tenmien.vn`) về IP server.
2. Trong `.env`:
   ```env
   DOMAIN=thiepcuoi.tenmien.vn
   PUBLIC_URL=https://thiepcuoi.tenmien.vn
   TRUST_PROXY=true
   ```
3. Mở cổng 80 và 443, rồi chạy:
   ```bash
   docker compose --profile https up -d --build
   ```
   Caddy tự lấy và gia hạn chứng chỉ SSL. Sau đó bạn có thể đóng cổng 8080.

## Biến môi trường (`.env`)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `ADMIN_USER` | `admin` | Tên đăng nhập trang quản trị |
| `ADMIN_PASSWORD` | *(bắt buộc)* | Mật khẩu; đổi xong thì mọi phiên đăng nhập cũ hết hiệu lực |
| `PORT` | `8080` | Cổng mở ra ngoài |
| `PUBLIC_URL` | *(trống)* | Địa chỉ công khai, dùng cho ảnh xem trước khi chia sẻ link |
| `DOMAIN` | *(trống)* | Tên miền cho Caddy (chỉ dùng với `--profile https`) |
| `TRUST_PROXY` | `false` | Đặt `true` khi chạy sau Caddy/Nginx; chạy trực tiếp thì giữ `false` |

## Cập nhật, sao lưu, kiểm thử

```bash
# Cập nhật code (dữ liệu nằm trong volume, không mất)
docker compose up -d --build

# Sao lưu toàn bộ dữ liệu (cấu hình, ảnh đã tải, phản hồi khách)
docker run --rm -v thiep-cuoi_thiep-data:/data -v "$PWD":/backup alpine tar czf /backup/thiep-backup.tgz -C /data .

# Khôi phục
docker run --rm -v thiep-cuoi_thiep-data:/data -v "$PWD":/backup alpine sh -c "tar xzf /backup/thiep-backup.tgz -C /data && chown -R 1000:1000 /data"

# Xem log
docker compose logs -f thiep-cuoi

# Kiểm thử tự động (51 bài, chạy trên dữ liệu tạm; cần Node 20+)
npm install && npm test
```

Tài liệu:

- [HUONG-DAN-SU-DUNG.md](HUONG-DAN-SU-DUNG.md): hướng dẫn dùng trang quản trị cho người không rành kỹ thuật, có ảnh minh hoạ
- [BAN-GIAO.md](BAN-GIAO.md): cài đặt, vận hành, sao lưu, xử lý sự cố

## Cấu trúc

```
server.js                 Máy chủ Express: dựng thiệp, API xác nhận/lời chúc, API quản trị
views/layout.html         Khung trang chung (thẻ meta, nút nổi, popup, script)
mau/<id>/view.html        Thân thiệp của từng mẫu ({{t:t01}} = ô chữ, {{img:anh-bia}} = ô ảnh, {{u:ban-do-1}} = link)
mau/<id>/thong-tin.json   Tên mẫu, danh sách ô chữ/ô ảnh (kèm tỷ lệ khung)/link, file CSS
mau/<id>/mac-dinh.json    Nội dung mẫu ban đầu của mẫu đó
defaults/config.json      Thông tin chung mặc định (tiêu đề, ngày cưới, hộp quà, mẫu đang dùng)
defaults/banks.json       Danh sách ngân hàng + mã BIN (Napas) để tạo VietQR
lib/vietqr.js             Tạo mã VietQR
public/                   CSS, font, ảnh trang trí, JS của thiệp (public/mau/<id>/ = tài nguyên riêng từng mẫu)
admin/                    Giao diện trang quản trị (editor.js = trình chỉnh ảnh)
/app/data (volume)        config.json, rsvp.json, wishes.json, uploads/
```

Chạy không cần Docker: `npm install && ADMIN_PASSWORD=... npm start` (Node 20 trở lên).

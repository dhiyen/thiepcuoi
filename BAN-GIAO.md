# Bàn giao — Thiệp cưới online

**Phiên bản:** 1.0.0 · **Ngày bàn giao:** ……/……/……… · **Người nhận:** ………………

Một trang thiệp cưới chạy bằng Docker, kèm trang quản trị để tự sửa toàn bộ nội dung mà không cần biết code.

---

## 1. Thông tin cần bàn giao (điền tay, không gửi qua chat công khai)

| Mục | Giá trị |
|---|---|
| Địa chỉ thiệp | `http(s)://…………………………` |
| Trang quản trị | `http(s)://…………………………/admin` |
| Tên đăng nhập | `admin` (biến `ADMIN_USER` trong `.env`) |
| Mật khẩu | (biến `ADMIN_PASSWORD` trong `.env`, **bàn giao riêng**) |
| Server | IP: ………………  ·  thư mục cài: `~/thiep-cuoi-web` |

---

## 2. Cài đặt lần đầu (người kỹ thuật)

Yêu cầu: server Linux có **Docker** và **Docker Compose** (cài nhanh: `curl -fsSL https://get.docker.com | sh`).

```bash
# 1. Giải nén gói bàn giao lên server
unzip thiep-cuoi-web-v1.0.0.zip -d ~/thiep-cuoi-web && cd ~/thiep-cuoi-web

# 2. Tạo file cấu hình và đặt mật khẩu mạnh
cp .env.example .env
nano .env

# 3. Chạy
docker compose up -d --build
```

Mở `http://IP-SERVER:8080` để xem thiệp và `/admin` để đăng nhập.

**Có tên miền (khuyên dùng, có HTTPS):** trỏ DNS bản ghi A về IP server, rồi trong `.env` đặt:

```env
DOMAIN=thiepcuoi.tenmien.vn
PUBLIC_URL=https://thiepcuoi.tenmien.vn
TRUST_PROXY=true
```

Mở cổng 80 và 443, rồi chạy `docker compose --profile https up -d --build`. Chứng chỉ SSL được cấp và gia hạn tự động.

---

## 3. Sử dụng hằng ngày (người dùng)

1. Vào `/admin` và đăng nhập. Máy sẽ nhớ đăng nhập 30 ngày.
2. Sửa ở các tab:
   - **Mẫu thiệp:** chọn *Be vàng thanh lịch* hoặc *Đỏ rượu vang* (mỗi mẫu lưu nội dung riêng).
   - **Thông tin chung:** tiêu đề khi gửi link, ngày giờ cưới.
   - **Ảnh & nhạc:** bấm "Đổi ảnh" để chọn ảnh, rồi cắt/xoay/lọc màu ngay trên web; bấm vào ảnh để chỉnh lại (luôn từ ảnh gốc, không giảm chất lượng).
   - **Nội dung chữ:** tên cô dâu chú rể, bố mẹ, địa chỉ, lời nhắn.
   - **Hộp quà:** chọn ngân hàng, nhập số tài khoản là thiệp tự tạo mã VietQR (hoặc tải ảnh QR riêng).
3. Bấm **Lưu thay đổi** (hoặc `Ctrl+S`). Khung điện thoại bên phải hiện ngay kết quả.
4. Tab **Khách mời:** nhập mỗi dòng một tên rồi lưu. Bấm "Sao chép" để lấy link riêng gửi qua Zalo/Messenger.
5. Tab **Xác nhận & lời chúc:** xem ai tham dự, đọc lời chúc, tải file Excel.

> Ngày tháng in trên thiệp là chữ. Khi đổi ngày cưới ở tab Thông tin chung, nhớ sửa luôn các dòng "19", "12", "2027"… ở tab Nội dung chữ.

---

## 4. Vận hành

| Việc | Lệnh (chạy trong thư mục cài) |
|---|---|
| Xem trạng thái | `docker compose ps` (cột STATUS phải là `healthy`) |
| Xem log | `docker compose logs -f --tail 100 thiep-cuoi` |
| Khởi động lại | `docker compose restart` |
| Đổi mật khẩu | sửa `ADMIN_PASSWORD` trong `.env` → `docker compose up -d` (mọi máy sẽ phải đăng nhập lại) |
| Cập nhật bản mới | chép code mới đè lên (giữ `.env`) → `docker compose up -d --build` |
| Sao lưu | `docker run --rm -v thiep-cuoi_thiep-data:/data -v "$PWD":/backup alpine tar czf /backup/thiep-backup-$(date +%F).tgz -C /data .` |
| Khôi phục | `docker run --rm -v thiep-cuoi_thiep-data:/data -v "$PWD":/backup alpine sh -c "tar xzf /backup/TEN-FILE.tgz -C /data && chown -R 1000:1000 /data"` |
| Kiểm thử | `npm install && npm test` (cần Node 20+, chạy trên dữ liệu tạm, không ảnh hưởng dữ liệu thật) |

Toàn bộ dữ liệu (nội dung đã sửa, ảnh tải lên, danh sách khách, phản hồi) nằm trong volume Docker `thiep-cuoi_thiep-data`. Build lại hay cập nhật code không làm mất dữ liệu. **Chỉ** lệnh `docker compose down -v` mới xoá nó.

Nên sao lưu trước mỗi lần cập nhật, và định kỳ trong thời gian gửi thiệp.

---

## 5. Xử lý sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| `docker compose up` báo *required variable ADMIN_PASSWORD is missing* | Chưa có file `.env` hoặc chưa đặt mật khẩu → `cp .env.example .env` rồi sửa |
| Trang quản trị hiện dải vàng "Mật khẩu quá yếu" | Đổi `ADMIN_PASSWORD` (≥ 8 ký tự, có chữ và số) → `docker compose up -d` |
| "Sai mật khẩu quá nhiều lần" | Đợi 15 phút, hoặc `docker compose restart` để mở khoá ngay |
| Không vào được `http://IP:8080` | Mở firewall: `sudo ufw allow 8080`; kiểm tra `docker compose ps` |
| Gửi link Zalo/Facebook không hiện ảnh | Đặt `PUBLIC_URL` đúng địa chỉ công khai (nên là https) → `docker compose up -d`. Facebook lưu cache: dùng developers.facebook.com/tools/debug để làm mới |
| HTTPS không lên | DNS chưa trỏ đúng IP, hoặc cổng 80/443 bị chặn. Xem `docker compose logs caddy` |
| Tải ảnh lên báo lỗi | Chỉ nhận JPG/PNG/WebP/GIF và nhạc MP3/M4A/OGG/WAV, tối đa 25MB |
| Chữ trên thiệp bị cắt | Mỗi khối chữ có kích thước cố định như mẫu → rút gọn chữ |

---

## 6. Giới hạn đã biết

- Số ô ảnh và bố cục cố định theo từng mẫu (mẫu 1: album 6 ảnh; mẫu 2: album 7 ảnh + trình chiếu 5 ảnh).
- Ảnh HEIC (iPhone) chỉ mở được trong trình chỉnh ảnh khi chọn từ điện thoại; trên máy tính hãy dùng JPG/PNG/WebP.
- Dữ liệu lưu dạng file JSON, đủ cho vài nghìn khách. Không dùng cho nhiều thiệp cùng lúc.
- Mỗi cài đặt phục vụ **một** thiệp và **một** tài khoản quản trị.
- Nhạc nền chỉ phát sau khi khách chạm vào trang lần đầu (giới hạn của trình duyệt, áp dụng cho mọi web).

---

## 7. Danh sách kiểm tra trước khi bàn giao

- [ ] Đã đổi `ADMIN_PASSWORD` sang mật khẩu mạnh, không còn dải cảnh báo vàng trong trang quản trị
- [ ] `PUBLIC_URL` đúng địa chỉ thật; gửi thử link vào Zalo thấy ảnh xem trước
- [ ] Đã chọn mẫu thiệp; đã thay ảnh, chữ, ngày giờ, tài khoản mừng cưới (và link bản đồ nếu dùng mẫu Đỏ rượu vang) bằng thông tin thật
- [ ] Gửi thử 1 xác nhận tham dự và 1 lời chúc, thấy hiện trong tab "Xác nhận & lời chúc", rồi xoá đi
- [ ] Mở thiệp trên điện thoại (iPhone và Android): ảnh, nhạc, nút bấm đều hoạt động
- [ ] Đã chạy thử lệnh sao lưu, có file `.tgz`
- [ ] Đã bàn giao mật khẩu qua kênh riêng

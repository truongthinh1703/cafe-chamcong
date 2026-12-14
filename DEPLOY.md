# Hướng dẫn Chạy Local & Đưa lên Cloud Miễn Phí (Vercel + Supabase)

## 1. Chạy thử ngay trên máy tính (0 cài đặt Database)
Khi chưa thiết lập `DATABASE_URL`, app tự động chạy PostgreSQL nhúng (`PGlite`) lưu tại `.data/pglite` và lưu ảnh Selfie tại `.data/uploads`.

```bash
cd d:\Download\Appchamcong\cafe-chamcong
npm install
npm run seed      # Tạo sẵn dữ liệu mẫu 1 quán cafe (Chủ quán, Quản lý, 4 NV, lịch tuần...)
npm run dev       # Mở trình duyệt tại http://localhost:3000
```

**Tài khoản mẫu sau khi chạy `npm run seed`:**
- **Chủ quán (Admin):** `0900000001` / `admin123`
- **Quản lý ca (Manager):** `0900000002` / `123456`
- **Nhân viên (Staff):** `0900000003` (hoặc `NV001`) / `123456`
- **Màn hình QR Quầy (`/kiosk`):** Mã PIN mặc định `1234`

---

## 2. Đưa lên chạy thật miễn phí 100% (Vercel + Supabase)

### Bước 1: Tạo Database PostgreSQL & Kho lưu ảnh miễn phí trên Supabase
1. Truy cập [supabase.com](https://supabase.com) → Đăng nhập → **New Project** (chọn Region `Singapore` để truy cập tại Việt Nam nhanh nhất).
2. Vào **Project Settings → Database → Connection string (Transaction pooler / URI)** → copy chuỗi `postgresql://...`.
3. Vào **Storage → New bucket** → tạo bucket tên `attendance-selfies` (bật **Public bucket** để hiển thị ảnh Selfie cho Quản lý).
4. Vào **Project Settings → API** → copy `Project URL` (`SUPABASE_URL`) và `service_role` key (`SUPABASE_SERVICE_ROLE_KEY`).

### Bước 2: Đẩy mã nguồn lên GitHub & Deploy trên Vercel
1. Đẩy thư mục `cafe-chamcong` lên 1 repository GitHub (Private).
2. Vào [vercel.com](https://vercel.com) → **Add New Project** → chọn repo GitHub vừa tạo.
3. Trong mục **Environment Variables**, thêm 5 biến sau:
   - `DATABASE_URL` = chuỗi PostgreSQL từ Supabase
   - `JWT_SECRET` = chuỗi ngẫu nhiên bất kỳ dài ít nhất 32 ký tự
   - `SUPABASE_URL` = Project URL của Supabase
   - `SUPABASE_SERVICE_ROLE_KEY` = `service_role` key của Supabase
   - `SUPABASE_STORAGE_BUCKET` = `attendance-selfies`
   - `CRON_SECRET` = chuỗi bí mật bất kỳ (tùy chọn cho Cron Job)
4. Bấm **Deploy**. Vercel tự cấp chứng chỉ **HTTPS** miễn phí (bắt buộc để điện thoại mở được Camera quét QR & chụp Selfie!).

### Bước 3: Thiết lập sử dụng thực tế tại quán
1. Mở link web vừa deploy (`https://ten-app.vercel.app`) → đăng nhập tài khoản mặc định `0900000001` / `admin123` → **Đổi mật khẩu ngay** và vào **Cài đặt quán** để đổi tên quán, mã PIN Kiosk, mức phạt đi trễ và thêm Telegram Bot (nếu muốn nhận cảnh báo về nhóm Quản lý).
2. **Tại quầy thu ngân (POS / iPad / điện thoại cũ):** Mở trang `/kiosk` → nhập mã PIN → bấm toàn màn hình để hiện mã QR động tự đổi mỗi 30 giây.
3. **Trên điện thoại nhân viên:**
   - **iPhone (Safari):** Mở link quán → bấm nút **Chia sẻ (Share)** → chọn **Thêm vào MH chính (Add to Home Screen)**.
   - **Android (Chrome):** Mở link quán → bấm menu **⋮** → chọn **Cài đặt ứng dụng / Thêm vào màn hình chính**.

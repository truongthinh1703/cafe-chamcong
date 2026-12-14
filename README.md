# CafeTime — Hệ thống Chấm công, Xếp ca & Tính lương Quán Cafe

Ứng dụng Web Mobile-First (PWA) + Màn hình Kiosk QR động xây dựng bằng **Next.js 15 + TypeScript + Tailwind CSS + Drizzle ORM (PostgreSQL)**.

## Tính năng nổi bật
- **Kiosk QR động tại quầy (`/kiosk`):** Mã QR tự đổi mỗi 30 giây (ký `HMAC-SHA256`) kèm mã 6 số dự phòng & khóa PIN Quản lý, chống chụp ảnh gửi qua Zalo chấm hộ.
- **Chấm công Mobile (`/staff`):** 1 chạm mở camera quét QR + chụp ảnh Selfie trực tiếp tự động nén <150KB và gắn watermark (Tên NV • Giờ • Vào/Ra), hỗ trợ tùy chọn kiểm tra GPS.
- **Quản lý Ca & Xếp lịch tuần (`/admin/shifts`):** Mẫu ca linh hoạt (hỗ trợ ca gãy & ca qua đêm), mở Đợt đăng ký ca rảnh có hạn chót, Ma trận xếp lịch tuần kèm cảnh báo thiếu định biên, sao chép tuần trước & công bố lịch.
- **Đơn từ tự động đồng bộ (`/staff/requests`, `/admin/requests`):** Xin nghỉ phép, xin đi muộn/về sớm theo số phút (tự trừ phạt khi duyệt), đổi/nhường ca 2 chiều, giải trình quên check-out.
- **Tính lương Part-time chuẩn thực tế (`/admin/payroll`, `/staff/payroll`):** Hỗ trợ lịch sử tăng lương giữa tháng, hệ số Lễ/Tết (`x2`, `x3`), phụ cấp theo ca/tháng, thưởng, chia tip, phạt đi trễ theo bậc/phút, tạm ứng lương, chốt kỳ lương (khóa snapshot), **Xuất Excel (`.xlsx`)**, **In Phiếu lương PDF** và **Mã VietQR** chuyển khoản từng nhân viên.
- **Giám sát vận hành (`/admin`, `/admin/audit-logs`):** Dashboard realtime ai đang trong ca, lưới ảnh Selfie gần nhất, thông báo In-App + Telegram Bot và Audit Log.

## Khởi chạy nhanh trên máy tính
```bash
npm install
npm run seed      # Tạo dữ liệu mẫu quán cafe (dùng PGlite local, không cần cài Postgres)
npm run dev       # Mở http://localhost:3000
```

## Kiểm thử
```bash
npm run test      # Unit tests cho QR HMAC, Attendance Engine & Payroll Engine
npm run typecheck # Kiểm tra TypeScript
npm run build     # Build bản Production
```

Xem [DEPLOY.md](./DEPLOY.md) để đưa ứng dụng lên chạy thực tế miễn phí trên **Vercel + Supabase**.

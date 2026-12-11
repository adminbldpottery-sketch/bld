# App Nhân sự & Chấm công — Công ty TNHH SX TM Bằng Lăng Đá

Web app chạy trên Cloudflare (Worker + D1 + R2), dùng được trên máy tính, điện thoại và máy tính bảng ở cổng.

## Chạy trên máy khác (nhanh nhất)

1. Cài **Node.js** bản LTS: https://nodejs.org
2. Tải mã về: `git clone https://github.com/adminbldpottery-sketch/bld.git` (hoặc Code → Download ZIP rồi giải nén).
3. (Tuỳ chọn) chép file `du_lieu_that.sql` bằng USB vào thư mục `cloud/` — file này **không có trên GitHub** vì chứa dữ liệu nhân sự & lương thật.
4. Bấm đúp **`chay-app.bat`**. Lần đầu tự cài thư viện + tạo dữ liệu, rồi mở trình duyệt ở http://localhost:8790.
   Không có `du_lieu_that.sql` thì app trống: lần đầu vào sẽ cho tạo tài khoản Giám đốc.

## Chạy thử trên máy (từng lệnh)

```bash
cd cloud
npm run db:tao                 # tạo bảng (lần đầu)
python ../tools/tao_du_lieu.py "C:/Users/Admin/Downloads/Anh Tuấn"   # đọc Excel thật → du_lieu_that.sql
npm run db:du-lieu             # nạp dữ liệu thật
npm run dev                    # http://localhost:8790
```

- App chính: `http://localhost:8790`
- Máy tính bảng chấm công: `http://localhost:8790/kiosk.html`

## Vai trò & quyền

| Vai trò | Được làm |
|---|---|
| **Giám đốc** | Mọi thứ · giao vai trò · **duyệt & phát hành phiếu lương** · xem nhật ký |
| **Quản lý xưởng** | **Toàn quyền sau Giám đốc**: hồ sơ, chấm công & sửa công, lương, cơm, phép, thiết bị, cài đặt, cấp tài khoản, giao vai trò Nhân sự/Kế toán. Riêng Giám đốc: phát hành phiếu lương, xem nhật ký, giao vai trò Giám đốc/Quản lý xưởng |
| **Nhân sự (HCNS)** | Hồ sơ NV, chấm công & sửa công, phép, cơm, máy tính bảng, cài đặt. **Không xem lương** |
| **Kế toán** | Xem công & cơm, nhập bảng lương, gửi duyệt, trả lời thắc mắc lương, in phiếu |
| **Quản lý bộ phận** | Chỉ bộ phận mình: phiếu điểm danh – báo cơm – tăng ca, **đặt cơm thay NV**, duyệt phép, quân số. Không xem lương, không xem CCCD |
| **Nhân viên** | Chấm công điện thoại (nếu được bật), đặt cơm, xem bảng công, xem phiếu lương (nhập lại PIN), xin phép, thắc mắc lương |

Đăng nhập bằng **mã NV**. Nhân viên dùng PIN 6 số; vai trò quản trị dùng mật khẩu ≥ 8 ký tự. Lần đầu: HCNS cấp **mã kích hoạt** → NV tự đặt PIN. Sai 5 lần khóa 15 phút.

## Chấm công 3 kênh

1. **Máy MITA** — tự động: chương trình `agent/` (đóng gói sẵn ở `web/tai/dong-bo-mita.zip`) chạy ngầm trên máy tính phòng nhân sự, cứ 5 phút kéo lượt chấm qua LAN (giao thức ZKTeco, cổng 4370) và gửi lên `/api/mita/day`. Ghép bằng mã trong *Thiết bị chấm công*. Dự phòng: xuất Excel từ phần mềm MITA → *Bảng chấm công → Nhập file máy MITA* (nhận dạng "Van Tay": MSNV/Ngày/Giờ vào/Giờ ra, hoặc dạng log Mã/Thời gian).
2. **Máy tính bảng ở cổng** (`/kiosk.html`) — quét thẻ QR nhân viên hoặc gõ mã, tự chụp ảnh. Mất mạng vẫn ghi, có mạng tự gửi (lượt đó đánh dấu cần duyệt). Màn hình hiện **mã QR đổi mỗi 30 giây**.
3. **Điện thoại** — chỉ người được bật. Phải quét QR động ở cổng, hoặc đang ở WiFi công ty (IP), hoặc GPS trong bán kính (chờ duyệt) + ảnh selfie. Mỗi người gắn 1 điện thoại.

## In ra giấy

Mọi bảng đều có nút **In** và **Xuất Excel**: phiếu lương (3 phiếu/A4, có ký nhận), bảng lương theo bộ phận (cột ký nhận), bảng chấm công tháng (khổ ngang), bảng chấm cơm, báo cơm cho bếp, phiếu điểm danh (in điền sẵn hoặc **in phiếu trắng để ghi tay**), quân số, danh sách NV, thẻ NV có mã QR.

## Công thức (lấy từ file BLD Luong T11.2026)

- Giờ HC theo ca (07:00/07:15/07:30, nghỉ trưa 11:30–12:30, 8 giờ). Chủ nhật: toàn bộ giờ là TC CN.
- TC = giờ ra − hết ca. Làm tròn 0,5 giờ **tắt** (như T11), bật được trong Cài đặt.
- Giờ giải lao: +0,5 giờ ngày đủ 8h, +0,25 giờ ngày 4–8h (tính cả Chủ nhật).
- Chuyên cần theo công thức cột BB. Cơm: số ngày > 4,5 giờ.
- Kiểm tra với bảng lương T11: **khớp 408/441 con số**; phần lệch là "đi sớm được tính TC" — chờ quy định.

## Đưa lên Cloudflare (chưa làm)

```bash
npx wrangler d1 create cham-cong-bld          # chép database_id vào wrangler.toml
npx wrangler r2 bucket create cham-cong-bld-anh
npx wrangler d1 execute cham-cong-bld --remote --file=schema.sql
npx wrangler deploy
```
`du_lieu_that.sql` chứa dữ liệu nhân sự & lương thật — **không đưa lên git**; chỉ nạp lên máy chủ khi Giám đốc đồng ý.

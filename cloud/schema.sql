-- App Nhân sự & Chấm công — Công ty TNHH SX TM Bằng Lăng Đá
-- Cloudflare D1 (SQLite). Chạy: npx wrangler d1 execute cham-cong-bld --local --file=schema.sql

-- ===== Nhân viên (cũng là tài khoản đăng nhập) =====
CREATE TABLE IF NOT EXISTS nhan_vien (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ma TEXT NOT NULL UNIQUE,                 -- mã NV, trùng mã trên máy MITA (vd 00769)
  ho_ten TEXT NOT NULL,
  bo_phan TEXT DEFAULT '',               -- bộ phận lớn (Đúc 1, Mài, Ra khuôn...) — quản lý theo cấp này
  to_nhom TEXT DEFAULT '',                 -- tổ/hồ chi tiết (Đúc 1 - Hồ 1)
  cong_ty TEXT DEFAULT 'Bằng Lăng Đá',     -- pháp nhân / chi nhánh
  chuc_vu TEXT DEFAULT '',
  quoc_tich TEXT DEFAULT 'Việt Nam',
  loai_ld TEXT DEFAULT 'chinh_thuc',       -- chinh_thuc | thu_viec | cung_ung
  ngay_vao TEXT, ngay_nghi TEXT, ly_do_nghi TEXT,
  ngay_sinh TEXT, gioi_tinh TEXT,
  cccd TEXT, cccd_ngay_cap TEXT, cccd_noi_cap TEXT,
  dan_toc TEXT, ton_giao TEXT, que_quan TEXT, tam_tru TEXT, sdt TEXT, trinh_do TEXT,
  so_bhxh TEXT, ngay_dong_bh TEXT, luong_bh INTEGER, ghi_chu TEXT,
  ca TEXT DEFAULT 'C0730',                 -- giờ vào ca: C0700 | C0715 | C0730
  -- tài khoản
  vai_tro TEXT DEFAULT 'nhan_vien',        -- giam_doc | nhan_su | ke_toan | quan_ly | nhan_vien
  pham_vi TEXT DEFAULT '[]',               -- quản lý: danh sách bộ phận được quản lý (JSON); có "*" = toàn công ty
  quyen_them TEXT,                         -- quyền kiêm nhiệm ngoài vai trò chính (JSON mảng mã quyền)
  mat_khau TEXT,                           -- băm PBKDF2; NV dùng PIN 6 số, vai trò khác dùng mật khẩu ≥ 8 ký tự
  ma_kich_hoat TEXT,                       -- HCNS cấp để NV tự đặt PIN lần đầu
  sai_so INTEGER DEFAULT 0, khoa_den TEXT,
  -- chấm công điện thoại
  cho_cham_dt INTEGER DEFAULT 0,           -- 1 = được chấm bằng điện thoại
  cham_ngoai INTEGER DEFAULT 0,            -- 1 = được chấm ngoài công ty bằng GPS (tài xế, công tác)
  may_dt TEXT,                             -- mã điện thoại đã gắn
  -- cơm
  mon_mac_dinh TEXT DEFAULT 'khong',       -- cơm trưa đăng ký cố định: man | chay | bun | khong (mặc định không ăn)
  tao_luc TEXT DEFAULT (datetime('now','+7 hours'))
);
CREATE INDEX IF NOT EXISTS ix_nv_bp ON nhan_vien(bo_phan);

CREATE TABLE IF NOT EXISTS phien (
  token TEXT PRIMARY KEY,                  -- SHA-256 của token trong cookie
  nv_id INTEGER NOT NULL, het_han TEXT NOT NULL
);

-- ===== Chấm công =====
CREATE TABLE IF NOT EXISTS luot_cham (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nv_id INTEGER NOT NULL,
  luc TEXT NOT NULL,                       -- 'YYYY-MM-DD HH:MM:SS' giờ VN
  nguon TEXT NOT NULL,                     -- mita | kiosk | dien_thoai | sua_tay
  thiet_bi TEXT, anh TEXT,                 -- khóa ảnh trên R2
  lat REAL, lng REAL, ip TEXT,
  xac_thuc TEXT,                           -- qr | wifi | gps | the | mita
  can_duyet INTEGER DEFAULT 0,
  UNIQUE(nv_id, luc, nguon)
);
CREATE INDEX IF NOT EXISTS ix_lc_ngay ON luot_cham(luc);
CREATE INDEX IF NOT EXISTS ix_lc_nv ON luot_cham(nv_id, luc);

CREATE TABLE IF NOT EXISTS ca_lam (
  ma TEXT PRIMARY KEY, ten TEXT,
  gio_vao TEXT DEFAULT '07:30', gio_ra TEXT DEFAULT '16:30',
  nghi_tu TEXT DEFAULT '11:30', nghi_den TEXT DEFAULT '12:30',
  gio_hc REAL DEFAULT 8,
  tc_som_phut INTEGER DEFAULT 0            -- > 0: đến sớm từ bấy nhiêu phút trước giờ vào ca thì tính tăng ca (chờ GĐ chốt)
);
INSERT OR IGNORE INTO ca_lam(ma, ten, gio_vao, gio_ra) VALUES
 ('C0700', 'Ca 7h00 (7h00–16h00)', '07:00', '16:00'),
 ('C0715', 'Ca 7h15 (7h15–16h15)', '07:15', '16:15'),
 ('C0730', 'Ca 7h30 (7h30–16h30)', '07:30', '16:30');

-- sửa công tay (quên chấm, chấm sai)
CREATE TABLE IF NOT EXISTS cong_sua (
  nv_id INTEGER NOT NULL, ngay TEXT NOT NULL,
  vao TEXT, ra TEXT, ghi_chu TEXT, nguoi_sua INTEGER, luc TEXT,
  PRIMARY KEY (nv_id, ngay)
);

-- nghỉ: PN, PN2, CP, CP2, KP, KP2, BN (báo nghỉ), QBT, OM (ốm), L (lễ)
CREATE TABLE IF NOT EXISTS nghi (
  nv_id INTEGER NOT NULL, ngay TEXT NOT NULL, ma TEXT NOT NULL,
  don_id INTEGER, nguoi_nhap INTEGER,
  PRIMARY KEY (nv_id, ngay)
);

CREATE TABLE IF NOT EXISTS don_phep (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nv_id INTEGER NOT NULL, tu_ngay TEXT NOT NULL, den_ngay TEXT NOT NULL,
  ma TEXT NOT NULL, ly_do TEXT,
  trang_thai TEXT DEFAULT 'cho',           -- cho | duyet | tu_choi
  nguoi_duyet INTEGER, luc_duyet TEXT,
  tao_luc TEXT DEFAULT (datetime('now','+7 hours'))
);

-- máy tính bảng chấm công (kiosk)
CREATE TABLE IF NOT EXISTS kiosk (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ten TEXT NOT NULL, token TEXT,           -- SHA-256 của token máy
  ma_ghep TEXT,                            -- mã dùng 1 lần để ghép máy
  bi_mat TEXT NOT NULL,                    -- khóa ký mã QR động
  tao_luc TEXT DEFAULT (datetime('now','+7 hours')),
  loai TEXT DEFAULT 'kiosk',               -- kiosk (máy tính bảng) | mita (chương trình đồng bộ máy vân tay)
  lan_cuoi TEXT,                           -- lần cuối thiết bị liên lạc
  tinh_trang TEXT,                         -- thông báo gần nhất (đã gửi bao nhiêu lượt / lỗi gì)
  yeu_cau TEXT                             -- lúc có người bấm "Cập nhật ngay" (chương trình đồng bộ thấy thì chạy ngay)
);

-- ===== Cơm =====
CREATE TABLE IF NOT EXISTS dat_com (
  ngay TEXT NOT NULL, bua TEXT NOT NULL, nv_id INTEGER NOT NULL,
  mon TEXT NOT NULL,                       -- man | chay | bun | khong
  nguoi_dat INTEGER, luc TEXT,
  PRIMARY KEY (ngay, bua, nv_id)
);
CREATE TABLE IF NOT EXISTS com_khach (
  ngay TEXT NOT NULL, bua TEXT NOT NULL, bo_phan TEXT NOT NULL, mon TEXT NOT NULL,
  so_luong INTEGER DEFAULT 0, ghi_chu TEXT,
  PRIMARY KEY (ngay, bua, bo_phan, mon)
);

-- đăng ký tăng ca theo ngày (tổ trưởng đánh dấu trên phiếu điểm danh)
CREATE TABLE IF NOT EXISTS dang_ky_tc (
  ngay TEXT NOT NULL, nv_id INTEGER NOT NULL, gio REAL DEFAULT 0, nguoi INTEGER, luc TEXT,
  PRIMARY KEY (ngay, nv_id)
);
-- ghi chú điểm danh của tổ trưởng: T (trễ), S (về sớm), XC (xuống ca)
CREATE TABLE IF NOT EXISTS diem_danh (
  ngay TEXT NOT NULL, nv_id INTEGER NOT NULL, ma TEXT, ghi_chu TEXT, nguoi INTEGER, luc TEXT,
  PRIMARY KEY (ngay, nv_id)
);

-- ===== Lương =====
CREATE TABLE IF NOT EXISTS phieu_luong (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thang TEXT NOT NULL, nv_id INTEGER NOT NULL,
  du_lieu TEXT NOT NULL,                   -- JSON các khoản
  thuc_lanh INTEGER DEFAULT 0,
  trang_thai TEXT DEFAULT 'nhap',          -- nhap | cho_duyet | phat_hanh
  da_xem TEXT, dong_y TEXT,
  UNIQUE(thang, nv_id)
);
CREATE TABLE IF NOT EXISTS thac_mac (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phieu_id INTEGER NOT NULL, nv_id INTEGER NOT NULL,
  noi_dung TEXT NOT NULL, tra_loi TEXT, nguoi_tra_loi INTEGER,
  tao_luc TEXT DEFAULT (datetime('now','+7 hours')), luc_tra_loi TEXT
);

-- Thông báo công ty gửi nhân viên
CREATE TABLE IF NOT EXISTS thong_bao (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tieu_de TEXT NOT NULL, noi_dung TEXT,
  gui_cho TEXT,                            -- null = toàn công ty; JSON mảng bộ phận
  quan_trong INTEGER DEFAULT 0,            -- 1 = bật hộp nhắc khi mở app
  nguoi INTEGER, tao_luc TEXT DEFAULT (datetime('now','+7 hours')),
  thu_hoi INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS thong_bao_doc (
  tb_id INTEGER NOT NULL, nv_id INTEGER NOT NULL, luc TEXT DEFAULT (datetime('now','+7 hours')),
  PRIMARY KEY (tb_id, nv_id)
);

-- ===== Cấu hình & nhật ký =====
CREATE TABLE IF NOT EXISTS cau_hinh (khoa TEXT PRIMARY KEY, gia_tri TEXT);
INSERT OR IGNORE INTO cau_hinh VALUES
 ('ten_cong_ty', '"CÔNG TY TNHH SẢN XUẤT THƯƠNG MẠI BẰNG LĂNG ĐÁ"'),
 ('ip_cong_ty', '[]'),
 ('dia_diem', '[]'),                       -- [{ten, lat, lng, ban_kinh}]
 ('bua_an', '[{"ma":"trua","ten":"Trưa","chot":"09:30"},{"ma":"chieu","ten":"Chiều (tăng ca)","chot":"14:00"}]'),
 ('ngay_chay', '[]'),                      -- ngày ăn chay chung (mùng 1, rằm...)
 ('tien_com', '28000'),
 ('luu_anh_ngay', '90'),
 ('lam_tron_tc', 'false'),
 ('muc_chuyen_can', '1200000');                 -- true = làm tròn giờ TC 0,5 (cách cũ T04); false = giờ thực (cách T11)

CREATE TABLE IF NOT EXISTS nhat_ky (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nv_id INTEGER, viec TEXT, chi_tiet TEXT,
  luc TEXT DEFAULT (datetime('now','+7 hours'))
);
-- Hợp đồng lao động + đào tạo người mới
CREATE TABLE IF NOT EXISTS hop_dong (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nv_id INTEGER NOT NULL,
  so_hd TEXT,
  loai TEXT NOT NULL,                      -- thu_viec | xac_dinh | khong_xac_dinh
  ngay_ky TEXT, tu_ngay TEXT NOT NULL, den_ngay TEXT,   -- den_ngay trống = không xác định thời hạn
  cong_viec TEXT, luong_cb INTEGER, phu_cap TEXT, ghi_chu TEXT,
  cham_dut TEXT,                           -- ngày chấm dứt trước hạn (nếu có)
  nguoi_tao INTEGER, tao_luc TEXT DEFAULT (datetime('now','+7 hours'))
);
CREATE INDEX IF NOT EXISTS ix_hd_nv ON hop_dong(nv_id);

CREATE TABLE IF NOT EXISTS dao_tao_muc (       -- danh mục việc đào tạo / hội nhập cho người mới
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nhom TEXT NOT NULL, ten TEXT NOT NULL,
  han_ngay INTEGER DEFAULT 7,              -- phải xong trong N ngày kể từ ngày vào
  bo_phan TEXT,                            -- trống = áp cho mọi bộ phận
  thu_tu INTEGER DEFAULT 0, an INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS dao_tao (           -- tiến độ từng người
  nv_id INTEGER NOT NULL, muc_id INTEGER NOT NULL,
  xong_luc TEXT, nguoi_xac_nhan INTEGER, ghi_chu TEXT,
  PRIMARY KEY (nv_id, muc_id)
);
INSERT INTO dao_tao_muc(nhom, ten, han_ngay, thu_tu)
SELECT * FROM (VALUES
  ('Hội nhập', 'Nộp đủ hồ sơ: CCCD, sơ yếu lý lịch, ảnh, số tài khoản', 3, 1),
  ('Hội nhập', 'Ký hợp đồng thử việc', 1, 2),
  ('Hội nhập', 'Phổ biến nội quy công ty, giờ làm, chế độ lương – thưởng chuyên cần', 1, 3),
  ('Hội nhập', 'Đăng ký vân tay máy chấm công, cài app và đổi mật khẩu', 1, 4),
  ('Hội nhập', 'Giới thiệu sơ đồ nhà máy, bộ phận, tổ trưởng phụ trách', 1, 5),
  ('An toàn', 'Huấn luyện an toàn lao động và phòng cháy chữa cháy, lối thoát hiểm', 3, 6),
  ('An toàn', 'Cấp phát đồ bảo hộ (khẩu trang, găng tay, kính, giày)', 1, 7),
  ('An toàn', 'Hướng dẫn an toàn hoá chất, bụi đá, máy móc tại vị trí làm việc', 7, 8),
  ('Tay nghề', 'Tổ trưởng kèm cặp tuần đầu tại vị trí làm việc', 7, 9),
  ('Tay nghề', 'Đánh giá tay nghề sau 1 tháng', 30, 10),
  ('Tay nghề', 'Đánh giá kết thúc thử việc – đề xuất ký hợp đồng chính thức', 60, 11)
) WHERE NOT EXISTS (SELECT 1 FROM dao_tao_muc);
-- Bảo hiểm xã hội: mức đóng hiện tại, biến động tăng/giảm, chế độ ốm đau – thai sản
CREATE TABLE IF NOT EXISTS bh_bien_dong (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nv_id INTEGER NOT NULL,
  loai TEXT NOT NULL,       -- khoi_tao | tang | tang_lai | dieu_chinh | giam | giam_kl | giam_ts | giam_om
  tu_thang TEXT NOT NULL,   -- YYYY-MM
  muc_luong INTEGER, ly_do TEXT, ghi_chu TEXT,
  trang_thai TEXT DEFAULT 'can_nop',   -- can_nop | da_nop
  ngay_nop TEXT, nguoi_tao INTEGER, tao_luc TEXT DEFAULT (datetime('now','+7 hours'))
);
CREATE INDEX IF NOT EXISTS ix_bhbd_nv ON bh_bien_dong(nv_id);
CREATE TABLE IF NOT EXISTS che_do (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nv_id INTEGER NOT NULL,
  loai TEXT NOT NULL,       -- om | con_om | thai_san | kham_thai | duong_suc
  tu_ngay TEXT NOT NULL, den_ngay TEXT NOT NULL, so_ngay REAL,
  seri TEXT, ngay_sinh_con TEXT, so_con INTEGER,
  muc_luong INTEGER, tien_du_kien INTEGER,
  dot TEXT,                 -- YYYY-MM đợt nộp
  trang_thai TEXT DEFAULT 'cho_nop',   -- cho_nop | da_nop | da_nhan
  ghi_chu TEXT, nguoi_tao INTEGER, tao_luc TEXT DEFAULT (datetime('now','+7 hours'))
);
CREATE INDEX IF NOT EXISTS ix_chedo_nv ON che_do(nv_id);

-- 008: lượt chấm của mã chưa có hồ sơ (chờ thêm nhân viên)
CREATE TABLE IF NOT EXISTS luot_cho (
  ma TEXT NOT NULL, luc TEXT NOT NULL, thiet_bi TEXT,
  PRIMARY KEY (ma, luc)
);

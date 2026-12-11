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

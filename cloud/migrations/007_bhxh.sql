-- Bảo hiểm xã hội: mức đóng hiện tại, biến động tăng/giảm, chế độ ốm đau – thai sản
ALTER TABLE nhan_vien ADD COLUMN luong_bh INTEGER;      -- mức lương đóng BHXH hiện tại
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

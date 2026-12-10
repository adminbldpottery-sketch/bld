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

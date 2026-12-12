-- Lượt chấm của mã vân tay chưa có hồ sơ trong app: giữ lại, thêm hồ sơ thì tự gắn vào bảng công
CREATE TABLE IF NOT EXISTS luot_cho (
  ma TEXT NOT NULL,                        -- mã trên máy vân tay / MitaPro
  luc TEXT NOT NULL,
  thiet_bi TEXT,
  PRIMARY KEY (ma, luc)
);

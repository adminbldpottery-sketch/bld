-- 2026-12-10: thiết bị loại "mita" (chương trình đồng bộ máy vân tay trên máy tính phòng nhân sự)
ALTER TABLE kiosk ADD COLUMN loai TEXT DEFAULT 'kiosk';
ALTER TABLE kiosk ADD COLUMN lan_cuoi TEXT;
ALTER TABLE kiosk ADD COLUMN tinh_trang TEXT;

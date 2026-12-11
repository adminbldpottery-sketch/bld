-- Nút "Cập nhật ngay" trên app: ghi thời điểm yêu cầu, chương trình đồng bộ hỏi 30 giây/lần thấy thì lấy dữ liệu ngay
ALTER TABLE kiosk ADD COLUMN yeu_cau TEXT;

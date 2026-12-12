// App Nhân sự & Chấm công — Bằng Lăng Đá. Giao diện một trang, menu theo vai trò.
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tien = n => (n === null || n === undefined || n === '') ? '' : Math.round(+n).toLocaleString('vi-VN');
const so = n => (n === null || n === undefined) ? '' : (Math.round(+n * 100) / 100).toLocaleString('vi-VN');
const homNay = () => { const d = new Date(Date.now() + 7 * 3600e3); return d.toISOString().slice(0, 10); };
const bayGioVN = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 19);
const thangNay = () => homNay().slice(0, 7);
const ngayVN = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '';
const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const thu = iso => THU[new Date(iso + 'T00:00:00Z').getUTCDay()];
const MON = { man: 'Mặn', chay: 'Chay', bun: 'Bún', khong: 'Không ăn' };
const MA_NGHI = { PN: 'Phép năm', PN2: 'Phép năm ½', CP: 'Có phép', CP2: 'Có phép ½', KP: 'Không phép', KP2: 'Không phép ½', BN: 'Báo nghỉ', QBT: 'Quên bấm thẻ', OM: 'Ốm', L: 'Lễ', HH: 'Tang / cưới (hiếu hỷ)' };
const VAI = { giam_doc: 'Giám đốc', quan_ly_xuong: 'Quản lý xưởng', nhan_su: 'Nhân sự (HCNS)', ke_toan: 'Kế toán', quan_ly: 'Quản lý bộ phận', nhan_vien: 'Nhân viên' };
let TOI = null, CTY = '', BUA = [], TB_MOI = 0, VAI_Q = {}, CH_CC = 1200000;

// ---------------- gọi máy chủ ----------------
async function api(duong, du_lieu) {
  const r = await fetch('/api/' + duong, du_lieu === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(du_lieu) });
  if (r.headers.get('Content-Type')?.includes('image')) return r.blob();
  const j = await r.json().catch(() => ({ loi: 'Máy chủ không trả lời' }));
  if (r.status === 401 && duong !== 'toi') { batDau(); throw new Error(j.loi); }
  if (!r.ok) throw new Error(j.loi || 'Lỗi ' + r.status);
  return j;
}
function bao(msg, loi = false) { const b = $('#bao'); b.textContent = msg; b.className = loi ? 'loi' : ''; clearTimeout(bao.t); bao.t = setTimeout(() => b.className = 'an', loi ? 5000 : 2500); }
const thu_ = fn => async (...a) => { try { return await fn(...a); } catch (e) { bao(e.message, true); } };
const co = q => TOI && (TOI.quyen.includes('*') || TOI.quyen.includes(q));
let XLSX_NAP = null;
const napXLSX = () => XLSX_NAP ||= new Promise((ok, loi) => { const s = document.createElement('script'); s.src = 'lib/xlsx.full.min.js'; s.onload = ok; s.onerror = loi; document.head.appendChild(s); });
function hop(html, khiMo) {
  const d = document.createElement('div'); d.className = 'phu'; d.innerHTML = `<div class="hop">${html}</div>`;
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-dong]')) d.remove(); });
  document.body.appendChild(d); khiMo?.(d); return d;
}
const chonFile = (accept = '.xlsx,.xls') => new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => ok(i.files[0]); i.click(); });
async function docExcel(file) { await napXLSX(); return XLSX.read(await file.arrayBuffer(), { cellDates: true }); }
function xuatExcel(ten, hang) { napXLSX().then(() => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(hang), 'Sheet1'); XLSX.writeFile(wb, ten); }); }
const tieuDeIn = (ten, phu = '') => `<div class="chi-in tieu-de-in"><div style="text-align:left;font-size:11px">${esc(CTY)}</div><b>${esc(ten)}</b>${phu ? `<div>${esc(phu)}</div>` : ''}</div>`;

// ---------------- cài app lên điện thoại (PWA) ----------------
let nhacCai = null;
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
addEventListener('beforeinstallprompt', e => { e.preventDefault(); nhacCai = e; document.querySelectorAll('.nut-cai-ngay').forEach(b => b.classList.remove('an')); });
addEventListener('appinstalled', () => { nhacCai = null; document.querySelectorAll('.the-cai-app').forEach(x => x.remove()); bao('Đã cài app — mở bằng biểu tượng "Chấm công BLĐ" ngoài màn hình chính'); });
const daCaiApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const loaiMay = () => { const u = navigator.userAgent; return /Zalo|FBAN|FBAV|FB_IAB|Instagram|Messenger/i.test(u) ? 'trong_app' : /iPhone|iPad|iPod/i.test(u) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/i.test(u) ? 'android' : 'may_tinh'; };
const BUOC_CAI = {
  trong_app: ['Bạn đang mở link trong <b>Zalo/Facebook</b> — ở đây không cài được.', 'Bấm nút <b>⋯</b> (hoặc ⋮) góc trên bên phải → chọn <b>Mở bằng trình duyệt</b> (Chrome hoặc Safari).', 'Rồi làm lại theo hướng dẫn cài.'],
  ios: ['Mở link bằng <b>Safari</b> (trình duyệt la bàn xanh).', 'Bấm nút <b>Chia sẻ</b> (ô vuông có mũi tên chỉ lên) ở thanh dưới cùng.', 'Kéo xuống, chọn <b>Thêm vào MH chính</b> (Add to Home Screen) → bấm <b>Thêm</b>.', 'Ra màn hình chính, mở biểu tượng <b>Chấm công BLĐ</b>.'],
  android: ['Mở link bằng <b>Chrome</b>.', 'Bấm nút <b>Cài app</b> bên dưới — hoặc bấm <b>⋮</b> góc trên phải → <b>Cài đặt ứng dụng</b> / <b>Thêm vào màn hình chính</b>.', 'Bấm <b>Cài đặt</b>. Biểu tượng <b>Chấm công BLĐ</b> sẽ hiện ngoài màn hình chính.'],
  may_tinh: ['Trên Chrome/Edge: bấm biểu tượng <b>Cài đặt</b> ở cuối thanh địa chỉ (hình màn hình có mũi tên).', 'Trên điện thoại: mở cùng địa chỉ này rồi làm theo hướng dẫn.'],
};
function hopCaiApp() {
  const m = loaiMay();
  hop(`<h2>📲 Cài app lên điện thoại</h2><p class="mo" style="margin-top:0">Cài một lần, sau đó mở như app bình thường — không cần tải từ CH Play / App Store, không tốn dung lượng.</p>
    <ol style="padding-left:20px;line-height:1.7">${BUOC_CAI[m].map(b => `<li>${b}</li>`).join('')}</ol>
    <div class="hang"><button class="nut" onclick="hienQR()">Hiện QR cho người khác quét</button><button class="nut chinh nut-cai-ngay ${nhacCai && m !== 'ios' ? '' : 'an'}">Cài app ngay</button><button class="nut" data-dong>Đóng</button></div>`,
    d => d.querySelector('.nut-cai-ngay').onclick = async () => { if (!nhacCai) return; nhacCai.prompt(); await nhacCai.userChoice; nhacCai = null; d.remove(); });
}
const theCaiApp = () => daCaiApp() ? '' : `<div class="the the-cai-app khong-in" style="display:flex;gap:12px;align-items:center;background:var(--chinh-nhat);border-color:#bcd8c7">
  <img src="/icon/icon-192.png" alt="" style="width:44px;height:44px;border-radius:10px"><div class="gian"><b>Cài app lên điện thoại</b><div class="mo">Mở nhanh để chấm công, đặt cơm, xem lương</div></div>
  <button class="nut chinh" onclick="hopCaiApp()">Cài app</button></div>`;
function hienQR() {
  const url = location.origin, q = qrcode(0, 'M'); q.addData(url); q.make(); const anh = q.createDataURL(10, 2);
  hop(`<div style="text-align:center"><h2>Quét để mở app chấm công</h2><img src="${anh}" style="width:min(78vw,360px);image-rendering:pixelated;border:1px solid var(--vien);border-radius:10px">
    <div style="font-weight:700;font-size:17px;margin:8px 0 2px">${esc(url)}</div><div class="mo">Mở camera điện thoại → hướng vào mã → bấm vào đường link hiện ra</div>
    <div class="hang" style="justify-content:center;margin-top:14px"><a class="nut chinh" href="${anh}" download="QR-app-cham-cong-BLD.png" style="text-decoration:none">Tải ảnh QR</a><button class="nut" id="in-qr">In tờ hướng dẫn</button><button class="nut" id="chep">Chép link</button><button class="nut" data-dong>Đóng</button></div></div>`, d => {
    d.querySelector('#in-qr').onclick = inHuongDanCai;
    d.querySelector('#chep').onclick = thu_(async () => { await navigator.clipboard.writeText(url); bao('Đã chép link — dán vào nhóm Zalo'); });
  });
}
function inHuongDanCai() {
  const w = open('', '_blank'), url = location.origin, q = qrcode(0, 'M'); q.addData(url); q.make();
  const khoi = (t, ds) => `<div class="k"><h3>${t}</h3><ol>${ds.map(b => `<li>${b}</li>`).join('')}</ol></div>`;
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Hướng dẫn cài app chấm công</title><style>@page{size:A4;margin:12mm}body{font-family:system-ui;margin:0;color:#111}h1{text-align:center;margin:0 0 4px;font-size:30px}.c{text-align:center;font-size:15px;margin-bottom:10px}.qr{text-align:center}.qr img{width:70mm;height:70mm}.u{text-align:center;font-size:17px;font-weight:700;margin:4px 0 14px}.l{display:grid;grid-template-columns:1fr 1fr;gap:6mm}.k{border:2px solid #1f3a2d;border-radius:4mm;padding:2mm 5mm;font-size:14.5px;line-height:1.55}.k h3{margin:2mm 0;color:#1f3a2d}.k ol{padding-left:18px;margin:0 0 2mm}.d{grid-column:1/-1}</style>
    <div class="c">${esc(CTY)}</div><h1>APP CHẤM CÔNG – ĐẶT CƠM – PHIẾU LƯƠNG</h1><div class="c">Quét mã QR bằng camera điện thoại để mở app</div>
    <div class="qr"><img src="${q.createDataURL(8, 0)}"></div><div class="u">${esc(url)}</div>
    <div class="l">${khoi('📱 Điện thoại Android', BUOC_CAI.android.map(s => s.replace('bên dưới', 'trên màn hình')))}${khoi('🍎 iPhone', BUOC_CAI.ios)}
    <div class="d">${khoi('🔑 Lần đầu đăng nhập', ['Mở app → chọn tab <b>Lần đầu sử dụng</b>.', 'Nhập <b>Mã nhân viên</b> và <b>Mã kích hoạt</b> (6 số, tổ trưởng / quản lý xưởng phát).', 'Tự đặt <b>mã PIN 6 số</b> — nhớ kỹ, không cho người khác biết. Lần sau chỉ cần Mã NV + PIN.'])}</div>
    <div class="d">${khoi('⚠️ Mở link từ Zalo / Facebook', BUOC_CAI.trong_app)}</div></div><script>onload=()=>print()<\/script>`);
  w.document.close();
}

// ---------------- đăng nhập ----------------
async function batDau() {
  try { const j = await api('toi'); TOI = j.toi; CTY = j.cong_ty; BUA = j.bua_an; TB_MOI = j.tb_moi || 0; DIA_DIEM = j.dia_diem || []; VAI_Q = j.vai_quyen || {}; CH_CC = j.muc_cc ?? 1200000; } catch { TOI = null; }
  if (!TOI) return manDangNhap();
  $('#dang-nhap').innerHTML = ''; $('#khung').classList.remove('an'); $('#dau-dt').style.removeProperty('display');
  veMenu(); diToi(); nhacThongBao();
}
async function manDangNhap() {
  $('#khung').classList.add('an'); $('#dau-dt').style.display = 'none';
  const kt = await api('khoi-tao').catch(() => ({}));
  const el = $('#dang-nhap');
  if (kt.can_khoi_tao) {
    el.innerHTML = `<div class="dang-nhap"><div class="the"><h1>Khởi tạo hệ thống</h1><p class="mo">Tạo tài khoản Giám đốc đầu tiên. Sau đó Giám đốc giao vai trò cho Nhân sự, Kế toán, Quản lý.</p>
      <form id="f" class="hang" style="flex-direction:column;align-items:stretch">
      <label class="o">Mã nhân viên<input name="ma" required></label><label class="o">Họ tên<input name="ho_ten" required></label>
      <label class="o">Mật khẩu (≥ 8 ký tự)<input name="mat_khau" type="password" minlength="8" required></label><button class="nut chinh">Tạo tài khoản</button></form></div></div>`;
    el.querySelector('#f').onsubmit = thu_(async e => { e.preventDefault(); await api('khoi-tao', Object.fromEntries(new FormData(e.target))); const f = new FormData(e.target); await api('dang-nhap', { ma: f.get('ma'), mat_khau: f.get('mat_khau') }); batDau(); });
    return;
  }
  el.innerHTML = `<div class="dang-nhap"><div class="the"><h1 style="margin-bottom:2px">Chấm công · Nhân sự</h1><div class="mo" style="margin-bottom:14px">Công ty TNHH SX TM Bằng Lăng Đá</div>
    <div class="tab"><button class="dang" data-t="dn">Đăng nhập</button><button data-t="kh">Lần đầu sử dụng</button></div>
    <form id="dn" class="hang" style="flex-direction:column;align-items:stretch">
      <label class="o">Mã nhân viên<input name="ma" inputmode="numeric" autocomplete="username" required></label>
      <label class="o">Mã PIN / mật khẩu<input name="mat_khau" type="password" autocomplete="current-password" required></label>
      <button class="nut chinh to">Đăng nhập</button></form>
    <form id="kh" class="an hang" style="flex-direction:column;align-items:stretch">
      <p class="mo" style="margin:0">Phòng nhân sự cấp cho bạn <b>mã kích hoạt</b> 6 số. Nhập vào đây rồi tự đặt mã PIN.</p>
      <label class="o">Mã nhân viên<input name="ma" inputmode="numeric" required></label>
      <label class="o">Mã kích hoạt<input name="ma_kich_hoat" inputmode="numeric" required></label>
      <label class="o">Mã PIN mới (6 số — quản lý/nhân sự/kế toán dùng mật khẩu ≥ 8 ký tự)<input name="mat_khau" type="password" required></label>
      <button class="nut chinh to">Kích hoạt</button></form></div>${theCaiApp()}</div>`;
  el.querySelectorAll('.tab button').forEach(b => b.onclick = () => { el.querySelectorAll('.tab button').forEach(x => x.classList.toggle('dang', x === b)); el.querySelector('#dn').classList.toggle('an', b.dataset.t !== 'dn'); el.querySelector('#kh').classList.toggle('an', b.dataset.t !== 'kh'); });
  el.querySelector('#dn').onsubmit = thu_(async e => { e.preventDefault(); await api('dang-nhap', Object.fromEntries(new FormData(e.target))); batDau(); });
  el.querySelector('#kh').onsubmit = thu_(async e => { e.preventDefault(); await api('kich-hoat', Object.fromEntries(new FormData(e.target))); history.replaceState(null, '', location.pathname); batDau(); });
  const m = location.hash.match(/^#kh=([^.]+)\.(\d+)$/);   // quét QR riêng trên phiếu kích hoạt
  if (m) {
    el.querySelector('[data-t=kh]').click(); const f = el.querySelector('#kh');
    f.ma.value = decodeURIComponent(m[1]); f.ma_kich_hoat.value = m[2];
    f.querySelector('p').innerHTML = `Xin chào! Mã NV <b>${esc(f.ma.value)}</b> đã được điền sẵn. Bạn chỉ cần <b>tự đặt mã PIN</b> rồi bấm Kích hoạt.`;
    f.mat_khau.focus();
  }
}

// ---------------- menu theo phân hệ (nhà máy) ----------------
// sap: phân hệ chưa làm — chỉ Giám đốc / Quản lý xưởng thấy, mở ra là trang giới thiệu dự kiến
const PHAN_HE = [
  { id: 'ca-nhan', ten: 'Cá nhân', bieu: '👤' },
  { id: 'hcns', ten: 'Hành chính – Nhân sự', bieu: '👥' },
  { id: 'san-xuat', ten: 'Sản xuất', bieu: '🏭', sap: ['Lệnh sản xuất theo đơn hàng', 'Theo dõi công đoạn: đúc → ra khuôn, vành miệng → mài → bắn cát → phun sơn → bao bì', 'Sản lượng theo tổ / theo người mỗi ngày', 'Hàng lỗi, hư hỏng theo công đoạn', 'Khoán sản phẩm → chuyển sang tính lương'] },
  { id: 'kho', ten: 'Kho', bieu: '📦', sap: ['Nguyên vật liệu, bán thành phẩm, thành phẩm', 'Phiếu nhập – xuất – chuyển kho, tồn kho tức thời', 'Kiểm kê, cảnh báo tồn tối thiểu', 'Mã QR trên kệ / pallet, quét bằng điện thoại'] },
  { id: 'mua-hang', ten: 'Mua hàng', bieu: '🛒', sap: ['Đề nghị mua → duyệt', 'Đơn mua, nhà cung cấp, bảng giá', 'Theo dõi nhận hàng → nhập kho', 'Công nợ phải trả'] },
  { id: 'ban-hang', ten: 'Bán hàng', bieu: '🤝', sap: ['Khách hàng, báo giá', 'Đơn hàng và tiến độ sản xuất của từng đơn', 'Xuất hàng, chứng từ', 'Công nợ phải thu'] },
  { id: 'van-chuyen', ten: 'Vận chuyển', bieu: '🚚', sap: ['Lịch giao hàng / đóng container', 'Xe, tài xế, chuyến đi', 'Chi phí vận chuyển theo chuyến', 'Biên bản giao nhận có ảnh'] },
  { id: 'ke-toan', ten: 'Kế toán', bieu: '💰', sap: ['Thu – chi, quỹ, ngân hàng', 'Công nợ khách hàng / nhà cung cấp', 'Hóa đơn điện tử', 'Giá thành sản phẩm (vật tư + nhân công + chi phí chung)', 'Báo cáo cho Ban giám đốc'] },
  { id: 'he-thong', ten: 'Hệ thống', bieu: '⚙️' },
];
function trangSapCo(el, p) {
  el.innerHTML = `<h1>${p.bieu} ${esc(p.ten)} <span class="nhan vang" style="vertical-align:middle">Sắp có</span></h1>
   <p class="mo" style="margin-top:0">Phân hệ này đang được lên kế hoạch. Dùng chung tài khoản, phân quyền, danh sách nhân viên và bộ phận với phần Hành chính – Nhân sự.</p>
   <div class="the"><b>Dự kiến gồm</b><ul style="line-height:1.8;margin:8px 0 0;padding-left:20px">${p.sap.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
   <p class="mo">Anh/chị muốn ưu tiên phần nào, hoặc đang quản lý phần này bằng file Excel nào — gửi mẫu để làm sát thực tế.</p>`;
}
const TRANG = [
  { id: 'nha', ten: 'Trang chủ', phan: 'ca-nhan', nhom: '', hien: () => true, ve: trangNha },
  { id: 'cham', ten: 'Chấm công', phan: 'ca-nhan', nhom: '', hien: () => TOI.cho_cham_dt, ve: trangCham },
  { id: 'thong-bao', ten: 'Thông báo', phan: 'ca-nhan', nhom: '', hien: () => true, ve: trangThongBao },
  { id: 'com', ten: 'Đặt cơm', phan: 'ca-nhan', nhom: '', hien: () => true, ve: trangComToi },
  { id: 'cong-toi', ten: 'Bảng công của tôi', phan: 'ca-nhan', nhom: '', hien: () => true, ve: trangCongToi },
  { id: 'luong-toi', ten: 'Phiếu lương', phan: 'ca-nhan', nhom: '', hien: () => true, ve: trangLuongToi },
  { id: 'phep-toi', ten: 'Xin nghỉ phép', phan: 'ca-nhan', nhom: '', hien: () => true, ve: trangPhepToi },
  { id: 'cai-app', ten: 'Cài app lên điện thoại', phan: 'ca-nhan', nhom: '', hien: () => !daCaiApp(), ve: el => { el.innerHTML = '<h1>Cài app lên điện thoại</h1>' + theCaiApp(); hopCaiApp(); } },
  { id: 'tong-quan', ten: 'Tổng quan điều hành', phan: 'hcns', nhom: 'Điều hành hằng ngày', hien: () => co('ns_xem') && co('cong_xem'), ve: trangTongQuan },
  { id: 'suc-khoe', ten: 'Sức khoẻ dữ liệu', phan: 'hcns', nhom: 'Điều hành hằng ngày', hien: () => co('cong_xem') || co('ns_xem'), ve: trangSucKhoe },
  { id: 'diem-danh', ten: 'Điểm danh · Báo cơm · Tăng ca', phan: 'hcns', nhom: 'Điều hành hằng ngày', hien: () => co('cong_xem'), ve: trangDiemDanh },
  { id: 'quan-so', ten: 'Quân số hôm nay', phan: 'hcns', nhom: 'Điều hành hằng ngày', hien: () => co('cong_xem'), ve: trangQuanSo },
  { id: 'duyet-phep', ten: 'Duyệt nghỉ phép', phan: 'hcns', nhom: 'Điều hành hằng ngày', hien: () => co('phep_duyet'), ve: trangDuyetPhep },
  { id: 'gui-tb', ten: 'Gửi thông báo', phan: 'hcns', nhom: 'Điều hành hằng ngày', hien: () => co('tb_gui'), ve: trangGuiTB },
  { id: 'qr-app', ten: 'Mã QR vào app', phan: 'hcns', nhom: 'Điều hành hằng ngày', hien: () => co('cong_xem'), ve: el => { el.innerHTML = '<h1>Mã QR vào app</h1><p class="mo">Cho công nhân quét để mở app. Phiếu kích hoạt riêng từng người: mục Tài khoản & phân quyền.</p>'; hienQR(); } },
  { id: 'nhan-vien', ten: 'Hồ sơ nhân viên', phan: 'hcns', nhom: 'Nhân sự & chấm công', hien: () => co('ns_xem'), ve: trangNhanVien },
  { id: 'hop-dong', ten: 'Hợp đồng lao động', phan: 'hcns', nhom: 'Nhân sự & chấm công', hien: () => co('ns_xem'), ve: trangHopDong },
  { id: 'dao-tao', ten: 'Đào tạo người mới', phan: 'hcns', nhom: 'Nhân sự & chấm công', hien: () => co('ns_xem'), ve: trangDaoTao },
  { id: 'bang-cong', ten: 'Bảng chấm công', phan: 'hcns', nhom: 'Nhân sự & chấm công', hien: () => co('cong_xem'), ve: trangBangCong },
  { id: 'kiosk', ten: 'Kết nối máy chấm công', phan: 'hcns', nhom: 'Nhân sự & chấm công', hien: () => co('kiosk'), ve: trangKiosk },
  { id: 'may-cong', ten: 'Máy chấm công cổng (tablet)', phan: 'hcns', nhom: 'Nhân sự & chấm công', hien: () => co('kiosk'), ve: trangMayCong },
  { id: 'luot', ten: 'Lượt quẹt & ảnh', phan: 'hcns', nhom: 'Nhân sự & chấm công', hien: () => co('cong_xem'), ve: trangLuot },
  { id: 'com-tong', ten: 'Cơm — tổng cho bếp', phan: 'hcns', nhom: 'Cơm', hien: () => co('com_xem'), ve: trangComTong },
  { id: 'com-thang', ten: 'Bảng chấm cơm tháng', phan: 'hcns', nhom: 'Cơm', hien: () => co('com_xem'), ve: trangComThang },
  { id: 'luong', ten: 'Bảng lương', phan: 'hcns', nhom: 'Tiền lương', hien: () => co('luong_xem'), ve: trangLuong },
  { id: 'thac-mac', ten: 'Thắc mắc lương', phan: 'hcns', nhom: 'Tiền lương', hien: () => co('luong_xem'), ve: trangThacMac },
  { id: 'bhxh', ten: 'Báo tăng / giảm BHXH', phan: 'hcns', nhom: 'Bảo hiểm xã hội', hien: () => co('ns_sua') || co('luong_sua'), ve: trangBHXH },
  { id: 'che-do', ten: 'Chế độ ốm đau, thai sản', phan: 'hcns', nhom: 'Bảo hiểm xã hội', hien: () => co('ns_sua') || co('luong_sua'), ve: trangCheDo },
  { id: 'tai-khoan', ten: 'Tài khoản & phân quyền', phan: 'he-thong', nhom: '', hien: () => co('tk_sua'), ve: trangTaiKhoan },
  { id: 'cau-hinh', ten: 'Cài đặt', phan: 'he-thong', nhom: '', hien: () => co('cau_hinh'), ve: trangCauHinh },
  { id: 'nhat-ky', ten: 'Nhật ký thao tác', phan: 'he-thong', nhom: '', hien: () => TOI.vai_tro === 'giam_doc', ve: trangNhatKy },
  ...PHAN_HE.filter(p => p.sap).map(p => ({ id: p.id, ten: p.ten, phan: p.id, nhom: '', sap: true, hien: () => ['giam_doc', 'quan_ly_xuong'].includes(TOI.vai_tro), ve: el => trangSapCo(el, p) })),
];
// phân hệ đang mở trong menu (nhớ trên máy); lần đầu: mở Cá nhân + Hành chính – Nhân sự
const menuMo = () => { try { return new Set(JSON.parse(localStorage.menu_mo)); } catch { return new Set(['ca-nhan', 'hcns', 'he-thong']); } };
function veMenu() {
  let html = `<div class="logo">Bằng Lăng Đá</div><div class="cty">Quản lý nhà máy</div>`;
  const mo = menuMo();
  for (const p of PHAN_HE) {
    const ds = TRANG.filter(t => t.phan === p.id && t.hien()); if (!ds.length) continue;
    if (p.sap) { html += `<a class="phan-he sap" href="#${p.id}" data-id="${p.id}"><span>${p.bieu}</span> ${esc(p.ten)} <small>Sắp có</small></a>`; continue; }
    html += `<div class="phan-he ${mo.has(p.id) ? 'mo' : ''}" data-ph="${p.id}"><span>${p.bieu}</span> ${esc(p.ten)}<i>›</i></div><div class="trong-ph">`;
    let nhom = '';
    for (const t of ds) { if (t.nhom && t.nhom !== nhom) { nhom = t.nhom; html += `<div class="nhom">${esc(nhom)}</div>`; } html += `<a href="#${t.id}" data-id="${t.id}">${t.ten}${t.id === 'thong-bao' ? '<span class="dem an"></span>' : ''}</a>`; }
    html += '</div>';
  }
  html += `<div class="toi"><b>${esc(TOI.ho_ten)}</b><br>${esc(TOI.ma)} · ${esc(VAI[TOI.vai_tro])}<br><a href="#" id="doi-mk" style="color:#cfe3d7">${TOI.vai_tro === 'nhan_vien' ? 'Đổi mã PIN' : 'Đổi mật khẩu'}</a> · <a href="#" id="dx" style="color:#cfe3d7">Đăng xuất</a></div>`;
  $('#menu').innerHTML = html;
  $('#menu').querySelectorAll('[data-ph]').forEach(h => h.onclick = () => { h.classList.toggle('mo'); const m = menuMo(); h.classList.contains('mo') ? m.add(h.dataset.ph) : m.delete(h.dataset.ph); localStorage.menu_mo = JSON.stringify([...m]); });
  $('#dx').onclick = thu_(async e => { e.preventDefault(); await api('dang-xuat', {}); location.hash = ''; batDau(); });
  $('#doi-mk').onclick = e => { e.preventDefault(); doiMK(); };
  $('#nut-menu').onclick = () => $('#menu').classList.toggle('mo-ra');
  datDem(TB_MOI);
}
function diToi() {
  const h = location.hash.slice(1), [id] = h.split('?');
  if (h.startsWith('kh=')) { history.replaceState(null, '', '#nha'); bao(`Điện thoại này đang đăng nhập tài khoản ${TOI.ma}. Muốn kích hoạt tài khoản khác thì Đăng xuất rồi quét lại mã.`, true); return diToi(); }
  if (h.startsWith('qr=')) { sessionStorage.qr = h.slice(3); history.replaceState(null, '', '#cham'); return diToi(); }
  const t = TRANG.find(x => x.id === id && x.hien()) || TRANG[0];
  document.querySelectorAll('#menu a[data-id]').forEach(a => a.classList.toggle('dang', a.dataset.id === t.id));
  document.querySelector(`#menu [data-ph="${t.phan}"]`)?.classList.add('mo');
  $('#menu').classList.remove('mo-ra'); $('#tieu-de-dt').textContent = t.ten;
  $('#noi').innerHTML = '<p class="mo">Đang tải…</p>';
  thu_(t.ve)($('#noi')).then(banCanhBao);
}
window.addEventListener('hashchange', () => TOI && diToi());
function doiMK() {
  const pin = TOI.vai_tro === 'nhan_vien', ten = pin ? 'mã PIN' : 'mật khẩu';
  hop(`<h2>Đổi ${ten}</h2><p class="mo" style="margin-top:0">${pin ? 'PIN gồm 6 chữ số.' : 'Mật khẩu từ 8 ký tự trở lên.'}</p><form class="hang" style="flex-direction:column;align-items:stretch"><label class="o">${pin ? 'PIN' : 'Mật khẩu'} hiện tại<input name="cu" type="password" required></label><label class="o">${pin ? 'PIN' : 'Mật khẩu'} mới<input name="moi" type="password" required ${pin ? 'inputmode="numeric" maxlength="6"' : 'minlength="8"'}></label><label class="o">Nhập lại ${ten} mới<input name="lai" type="password" required></label><div class="hang"><button class="nut chinh">Lưu</button><button type="button" class="nut" data-dong>Đóng</button></div></form>`,
    d => d.querySelector('form').onsubmit = thu_(async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); if (f.moi !== f.lai) throw new Error(`Hai lần nhập ${ten} mới không khớp`); await api('doi-mat-khau', { cu: f.cu, moi: f.moi }); d.remove(); bao(`Đã đổi ${ten}`); }));
}
const oThang = (id, gt = thangNay()) => `<input type="month" id="${id}" value="${gt}">`;
const oNgay = (id, gt = homNay()) => `<input type="date" id="${id}" value="${gt}">`;
async function oBoPhan(id, tatCa = true) {
  const ds = await api('bo-phan');
  return `<select id="${id}">${tatCa ? '<option value="">Tất cả bộ phận</option>' : ''}${ds.map(b => `<option>${esc(b.bo_phan)}</option>`).join('')}</select>`;
}

// ---------------- thông báo ----------------
const ngayGio = s => s ? `${s.slice(11, 16)} ${ngayVN(s.slice(0, 10))}` : '';
const guiCho = gc => { const bp = gc ? JSON.parse(gc) : []; return bp.length ? bp.join(', ') : 'Toàn công ty'; };
function datDem(n) {
  TB_MOI = n;
  document.querySelectorAll('.dem').forEach(x => { x.textContent = n > 99 ? '99+' : n; x.classList.toggle('an', !n); });
  try { n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.(); } catch {}
}
async function nhacThongBao() {   // mở app: thông báo QUAN TRỌNG chưa đọc thì bật hộp lên
  if (!TB_MOI) return;
  const t = (await api('toi/thong-bao').catch(() => [])).find(x => x.quan_trong && !x.da_doc);
  if (!t) return;
  hop(`<span class="nhan do">Thông báo quan trọng</span><h2 style="margin:8px 0 2px">${esc(t.tieu_de)}</h2><div class="mo">${esc(t.nguoi_gui || '')} · ${esc(ngayGio(t.tao_luc))}</div>
    <div class="tb-nd">${esc(t.noi_dung || '')}</div><div class="hang"><span class="gian"></span><button class="nut chinh" id="da-doc">Tôi đã đọc</button></div>`,
    d => d.querySelector('#da-doc').onclick = thu_(async () => { await api('toi/thong-bao/doc', { id: t.id }); d.remove(); datDem(Math.max(0, TB_MOI - 1)); nhacThongBao(); }));
}
setInterval(() => { if (TOI && document.visibilityState === 'visible') api('toi').then(j => { if (j.tb_moi > TB_MOI) bao('🔔 Có thông báo mới của công ty'); datDem(j.tb_moi || 0); }).catch(() => {}); }, 3 * 60e3);
document.addEventListener('visibilitychange', () => { if (TOI && document.visibilityState === 'visible') api('toi').then(j => datDem(j.tb_moi || 0)).catch(() => {}); });

async function trangThongBao(el) {
  const ds = await api('toi/thong-bao'), chua = ds.filter(t => !t.da_doc).length;
  el.innerHTML = `<h1>Thông báo</h1><div class="hang" style="margin-bottom:12px"><span class="mo gian">${chua ? `${chua} thông báo mới` : ''}</span></div>
   ${ds.length ? ds.map(t => `<div class="the tb ${t.da_doc ? '' : 'chua-doc'}" data-id="${t.id}">
     <div class="hang">${t.da_doc ? '' : '<span class="cham-moi"></span>'}${t.quan_trong ? '<span class="nhan do">Quan trọng</span>' : ''}<b class="gian">${esc(t.tieu_de)}</b></div>
     <div class="mo" style="font-size:13px">${esc(t.nguoi_gui || 'Công ty')} · ${esc(ngayGio(t.tao_luc))}${t.gui_cho ? ' · ' + esc(guiCho(t.gui_cho)) : ''}</div>
     ${t.noi_dung ? `<div class="tb-nd">${esc(t.noi_dung)}</div>` : ''}</div>`).join('') : '<div class="the mo">Chưa có thông báo nào.</div>'}`;
  // mở trang là coi như đã đọc những thông báo đang hiện
  if (chua) { await api('toi/thong-bao/doc', { tat_ca: true }); datDem(0); }
}

async function trangGuiTB(el) {
  const bp = (await api('bo-phan')).map(b => b.bo_phan).filter(Boolean), qlbp = TOI.vai_tro === 'quan_ly' && !TOI.pham_vi.includes('*');
  const dsBP = qlbp ? bp.filter(b => TOI.pham_vi.includes(b)) : bp;
  el.innerHTML = `<h1>Gửi thông báo</h1>
   <form class="the" id="f"><div class="hang" style="flex-direction:column;align-items:stretch">
    <label class="o">Tiêu đề<input name="tieu_de" maxlength="200" required placeholder="VD: Nghỉ Tết Dương lịch 01/01"></label>
    <label class="o">Nội dung<textarea name="noi_dung" rows="6" maxlength="5000" placeholder="Viết nội dung thông báo…"></textarea></label>
    <div><b>Gửi cho</b><div class="hang" style="margin-top:6px">
      ${qlbp ? '' : '<label><input type="radio" name="pham" value="all" checked> Toàn công ty</label>'}
      <label><input type="radio" name="pham" value="bp" ${qlbp ? 'checked' : ''}> Chọn bộ phận</label></div>
      <div id="chon-bp" class="hang ${qlbp ? '' : 'an'}" style="margin-top:6px;flex-wrap:wrap;gap:6px 14px">${dsBP.map(b => `<label><input type="checkbox" name="bp" value="${esc(b)}" ${qlbp && dsBP.length === 1 ? 'checked' : ''}> ${esc(b)}</label>`).join('') || '<span class="mo">Bạn chưa được giao bộ phận nào</span>'}</div></div>
    <label><input type="checkbox" name="quan_trong"> <b>Quan trọng</b> — bật hộp nhắc ngay khi nhân viên mở app, phải bấm "Tôi đã đọc"</label>
    <div class="hang"><span class="gian"></span><button class="nut chinh to">Gửi thông báo</button></div></div></form>
   <h2>Đã gửi</h2><div id="ds"><p class="mo">Đang tải…</p></div>`;
  const f = el.querySelector('#f');
  f.querySelectorAll('[name=pham]').forEach(r => r.onchange = () => el.querySelector('#chon-bp').classList.toggle('an', f.pham.value !== 'bp'));
  f.onsubmit = thu_(async e => {
    e.preventDefault();
    const chon = [...f.querySelectorAll('[name=bp]:checked')].map(x => x.value), tatCa = f.pham.value === 'all';
    if (!tatCa && !chon.length) throw new Error('Chọn ít nhất một bộ phận');
    if (!confirm(`Gửi thông báo "${f.tieu_de.value}" cho ${tatCa ? 'TOÀN CÔNG TY' : chon.join(', ')}?`)) return;
    await api('thong-bao', { tieu_de: f.tieu_de.value, noi_dung: f.noi_dung.value, bo_phan: tatCa ? [] : chon, quan_trong: f.quan_trong.checked });
    f.reset(); el.querySelector('#chon-bp').classList.toggle('an', !qlbp); bao('Đã gửi thông báo'); veDS();
  });
  const veDS = async () => {
    const ds = await api('thong-bao');
    el.querySelector('#ds').innerHTML = ds.length ? `<div class="cuon"><table><tr><th>Lúc gửi</th><th>Tiêu đề</th><th>Gửi cho</th><th>Người gửi</th><th class="so">Đã xem</th><th></th></tr>
      ${ds.map(t => `<tr style="${t.thu_hoi ? 'opacity:.5' : ''}"><td>${esc(ngayGio(t.tao_luc))}</td><td>${t.quan_trong ? '<span class="nhan do">!</span> ' : ''}${esc(t.tieu_de)}${t.thu_hoi ? ' <span class="nhan">Đã thu hồi</span>' : ''}</td>
        <td>${esc(guiCho(t.gui_cho))}</td><td>${esc(t.nguoi_gui || '')}</td><td class="so"><a href="#" data-xem="${t.id}">${t.so_doc}/${t.so_nhan}</a></td>
        <td>${t.nguoi === TOI.id || ['giam_doc', 'quan_ly_xuong'].includes(TOI.vai_tro) ? `<button class="nut nho" data-th="${t.id}" data-kp="${t.thu_hoi ? 1 : ''}">${t.thu_hoi ? 'Khôi phục' : 'Thu hồi'}</button>` : ''}</td></tr>`).join('')}</table></div>` : '<p class="mo">Chưa gửi thông báo nào.</p>';
    el.querySelectorAll('[data-th]').forEach(b => b.onclick = thu_(async () => {
      if (!b.dataset.kp && !confirm('Thu hồi thông báo này? Nhân viên sẽ không thấy nữa.')) return;
      await api('thong-bao/thu-hoi', { id: +b.dataset.th, khoi_phuc: !!b.dataset.kp }); veDS();
    }));
    el.querySelectorAll('[data-xem]').forEach(a => a.onclick = thu_(async e => {
      e.preventDefault(); const t = ds.find(x => x.id === +a.dataset.xem), ng = await api('thong-bao/nguoi-doc?id=' + t.id), chua = ng.filter(x => !x.luc);
      hop(`<h2 style="margin-bottom:2px">${esc(t.tieu_de)}</h2><p class="mo" style="margin-top:0">Đã xem ${ng.length - chua.length}/${ng.length} · <b>${chua.length} người chưa xem</b></p>
        <div class="cuon" style="max-height:60vh"><table><tr><th>Mã</th><th>Họ tên</th><th>Bộ phận</th><th>Đã xem lúc</th></tr>
        ${ng.map(x => `<tr><td>${esc(x.ma)}</td><td>${esc(x.ho_ten)}</td><td>${esc(x.bo_phan || '')}</td><td>${x.luc ? esc(ngayGio(x.luc)) : '<span class="nhan vang">Chưa xem</span>'}</td></tr>`).join('')}</table></div>
        <div class="hang" style="margin-top:10px"><button class="nut" id="xx">Xuất Excel</button><span class="gian"></span><button class="nut" data-dong>Đóng</button></div>`,
        d => d.querySelector('#xx').onclick = () => xuatExcel(`da-xem-thong-bao-${t.id}.xlsx`, [['Mã', 'Họ tên', 'Bộ phận', 'Đã xem lúc'], ...ng.map(x => [x.ma, x.ho_ten, x.bo_phan, x.luc || 'Chưa xem'])]));
    }));
  };
  await veDS();
}

// =============== CÁ NHÂN ===============
async function trangNha(el) {
  const c = await api('toi/cong?thang=' + thangNay()), hn = c.ngay.indexOf(homNay()), d = c.dong.ngay[hn] || {};
  const com = await api('toi/com');
  const tbMoi = TB_MOI ? (await api('toi/thong-bao')).filter(t => !t.da_doc).slice(0, 3) : [];
  el.innerHTML = `${theCaiApp()}<h1>Xin chào, ${esc(TOI.ho_ten)}</h1>
   ${tbMoi.map(t => `<a class="the tb-moi" href="#thong-bao"><span class="nhan ${t.quan_trong ? 'do' : 'xanh'}">${t.quan_trong ? 'Quan trọng' : 'Mới'}</span> <b>${esc(t.tieu_de)}</b><div class="mo">${esc(ngayGio(t.tao_luc))} · bấm để đọc</div></a>`).join('')}
   <div class="luoi" style="margin-bottom:14px">
    <div class="o-so"><div class="mo">Hôm nay ${ngayVN(homNay())}</div><div class="so-lon">${d.v ? esc(d.v) + (d.r ? ' – ' + esc(d.r) : '') : '—'}</div><div class="mo">${d.v ? 'giờ vào – giờ ra' : 'chưa có lượt chấm'}</div></div>
    <div class="o-so"><div class="mo">Công tháng này</div><div class="so-lon">${so(c.dong.ngay_cong)}</div><div class="mo">ngày · TC ${so(c.dong.gio_tc)} giờ</div></div>
    <div class="o-so"><div class="mo">Cơm trưa hôm nay</div><div class="so-lon" style="font-size:20px">${esc(MON[com.bua[0]?.mon] || 'Chưa đặt')}</div><a href="#com">Đặt / đổi món →</a></div>
   </div>
   ${TOI.cho_cham_dt ? '<a class="nut chinh to" href="#cham" style="display:block;text-align:center;text-decoration:none;margin-bottom:14px">Chấm công bằng điện thoại</a>' : '<div class="the mo">Bạn chấm công ở máy vân tay MITA hoặc máy tính bảng ở cổng.</div>'}
   <div class="luoi"><a class="o-so" href="#luong-toi">Phiếu lương →</a><a class="o-so" href="#phep-toi">Xin nghỉ phép →</a><a class="o-so" href="#cong-toi">Bảng công →</a></div>`;
}

let LUONG_CAM = null, DIA_DIEM = [];
const kcGPS = (a, b, c, d) => { const R = 6371000, r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const docKC = m => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';
const tatCam = () => { LUONG_CAM?.getTracks().forEach(t => t.stop()); LUONG_CAM = null; };
window.addEventListener('hashchange', tatCam);
function chupAnh(video, rong = 480, dong = []) {
  const c = document.createElement('canvas'), tl = video.videoHeight / video.videoWidth, g = c.getContext('2d');
  c.width = rong; c.height = Math.round(rong * tl); g.drawImage(video, 0, 0, c.width, c.height);
  if (dong.length) {   // in giờ + vị trí lên ảnh (kiểu camera timestamp)
    const h = 20 * dong.length + 12; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, c.height - h, c.width, h);
    g.fillStyle = '#fff'; g.font = '600 15px system-ui,sans-serif'; dong.forEach((t, i) => g.fillText(t, 10, c.height - h + 22 + i * 20));
  }
  return c.toDataURL('image/jpeg', 0.7);
}
// bản đồ nhỏ OpenStreetMap (không cần key)
const banDo = (lat, lng, cao = 220) => { const d = 0.003; return `<iframe class="ban-do" style="height:${cao}px" loading="lazy" src="https://www.openstreetmap.org/export/embed.html?bbox=${lng - d},${lat - d},${+lng + d},${+lat + d}&layer=mapnik&marker=${lat},${lng}"></iframe><div class="mo" style="font-size:12px"><a target="_blank" href="https://maps.google.com/?q=${lat},${lng}">Mở Google Maps</a> · ${(+lat).toFixed(5)}, ${(+lng).toFixed(5)}</div>`; };
const maMay = () => localStorage.ma_may ||= crypto.getRandomValues(new Uint32Array(4)).join('-');
async function trangCham(el) {
  const qr = sessionStorage.qr || '';
  el.innerHTML = `<h1>Chấm công</h1><div class="the" style="text-align:center">
   <p class="mo" style="margin-top:0">Chỉ chấm được khi bạn <b>đang ở trong khu vực xưởng</b>. Bật Vị trí (GPS) trên điện thoại.</p>
   <div class="cam"><video id="v" playsinline autoplay muted></video></div>
   <p class="mo" id="tt">Đang mở camera…</p><p class="mo" id="vt" style="margin-top:-6px">📍 Đang lấy vị trí…</p><div id="bd" style="max-width:360px;margin:0 auto 10px"></div>
   <button class="nut chinh to" id="bam" disabled style="max-width:360px">Chụp & chấm công</button></div>`;
  try { LUONG_CAM = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640 } }); $('#v').srcObject = LUONG_CAM; $('#tt').textContent = 'Nhìn thẳng vào camera'; $('#bam').disabled = false; }
  catch { $('#tt').textContent = 'Không mở được camera — cho phép trình duyệt dùng camera rồi tải lại trang.'; return; }
  let viTri = null, loiVT = '', daVe = false;
  const capVT = p => {
    viTri = p.coords; loiVT = '';
    const vt = $('#vt'); if (!vt) return;
    const gan = DIA_DIEM.map(d => ({ ...d, kc: kcGPS(d.lat, d.lng, viTri.latitude, viTri.longitude) })).sort((x, y) => x.kc - y.kc)[0];
    const trong = gan && gan.kc <= (gan.ban_kinh || 150), mo = viTri.accuracy > 100 ? ` · sai số ±${Math.round(viTri.accuracy)} m, đang chờ chính xác hơn…` : '';
    vt.innerHTML = !gan ? `📍 Đã có vị trí (±${Math.round(viTri.accuracy)} m)`
      : trong ? `<span class="nhan xanh">✓ Đang ở trong ${esc(gan.ten || 'xưởng')}</span>${mo}`
      : `<span class="nhan ${TOI.cham_ngoai ? 'vang' : 'do'}">Ngoài khu vực xưởng · cách ${docKC(gan.kc)}</span>${TOI.cham_ngoai ? ' — lượt chấm sẽ chờ duyệt' : ''}${mo}`;
    $('#bam').disabled = !LUONG_CAM || (gan && !trong && !TOI.cham_ngoai);
    if (!daVe) { daVe = true; $('#bd').innerHTML = banDo(viTri.latitude, viTri.longitude, 160); }
  };
  const loiGPS = e => { loiVT = e.code === 1 ? 'Bạn đã chặn định vị. Vào cài đặt trình duyệt → cho phép Vị trí cho trang này rồi tải lại.' : 'Chưa lấy được vị trí — bật GPS/Vị trí trên điện thoại.'; const vt = $('#vt'); if (vt && !viTri) vt.innerHTML = `<span style="color:#c0392b">📍 ${loiVT}</span>`; };
  const theo = navigator.geolocation?.watchPosition(capVT, loiGPS, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  if (theo == null) loiGPS({ code: 2 });
  window.addEventListener('hashchange', () => navigator.geolocation?.clearWatch(theo), { once: true });
  const choVT = async () => { for (let i = 0; i < 20 && !viTri; i++) await new Promise(r => setTimeout(r, 500)); return viTri; };
  $('#bam').onclick = thu_(async () => {
    $('#bam').disabled = true; $('#tt').textContent = viTri ? 'Đang gửi…' : 'Đang chờ vị trí GPS…';
    try {
      if (!await choVT()) throw new Error(loiVT || 'Chưa lấy được vị trí GPS. Bật Vị trí trên điện thoại rồi bấm lại.');
      $('#tt').textContent = 'Đang gửi…';
      const gio = new Date().toLocaleString('vi-VN', { hour12: false });
      const anh = chupAnh($('#v'), 480, [`${TOI.ma} · ${gio}`, `${viTri.latitude.toFixed(5)}, ${viTri.longitude.toFixed(5)} (±${Math.round(viTri.accuracy)}m)`]);
      const kq = await api('toi/cham', { anh, may: maMay(), qr, lat: viTri.latitude, lng: viTri.longitude, acc: viTri.accuracy });
      sessionStorage.removeItem('qr'); tatCam(); navigator.geolocation?.clearWatch(theo);
      el.querySelector('.the').innerHTML = `<div style="font-size:48px">✓</div><div class="so-lon">${esc(kq.luc.slice(11, 16))}</div><p>${kq.trung ? 'Bạn vừa chấm rồi — giữ lượt trước.' : 'Đã chấm công'} · ${{ qr: 'trong xưởng', wifi: 'trong xưởng', gps: 'trong xưởng', gps_ngoai: 'ngoài xưởng (chờ duyệt)' }[kq.xac_thuc] || ''}</p><a class="nut" href="#nha">Về trang chủ</a>`;
    } catch (e) { $('#bam').disabled = false; $('#tt').textContent = ''; throw e; }
  });
}

async function trangComToi(el) {
  const ve = async () => {
    const ngay = $('#ng').value, d = await api('toi/com?ngay=' + ngay);
    $('#ds').innerHTML = d.bua.map(b => `<div class="the"><div class="hang" style="margin-bottom:10px"><b>${esc(b.ten)}</b><span class="mo">chốt ${esc(b.chot)}</span><span class="gian"></span>${b.khoa ? '<span class="nhan">Đã chốt</span>' : ''}</div>
      <div class="chon-mon" data-bua="${b.ma}">${Object.entries(MON).map(([k, v]) => `<button ${b.khoa ? 'disabled' : ''} class="${b.mon === k ? 'dang' : ''}" data-mon="${k}">${v}</button>`).join('')}</div>
      ${b.tu_dong && b.mon !== 'khong' ? '<p class="mo" style="margin:8px 0 0">Theo món đăng ký cố định của bạn</p>' : ''}</div>`).join('');
    $('#ds').querySelectorAll('[data-mon]').forEach(n => n.onclick = thu_(async () => { await api('toi/com', { ngay, bua: n.parentElement.dataset.bua, mon: n.dataset.mon }); bao('Đã lưu'); ve(); }));
    $('#mmd').value = d.mon_mac_dinh;
  };
  el.innerHTML = `<h1>Đặt cơm</h1><div class="hang" style="margin-bottom:12px"><label class="o">Ngày<input type="date" id="ng" value="${homNay()}" min="${homNay()}"></label></div><div id="ds"></div>
   <div class="the"><b>Đăng ký cơm trưa cố định</b><p class="mo" style="margin:4px 0 8px">Ngày nào đi làm, app tự báo bếp món này. Ngày không ăn thì bấm "Không ăn" ở trên trước giờ chốt.</p>
   <select id="mmd">${Object.entries(MON).map(([k, v]) => `<option value="${k}">${k === 'khong' ? 'Không đăng ký' : v}</option>`).join('')}</select></div>`;
  $('#ng').onchange = thu_(ve);
  $('#mmd').onchange = thu_(async e => { await api('toi/mon-mac-dinh', { mon: e.target.value }); bao('Đã lưu'); ve(); });
  await ve();
}

function bangNgayCong(d, ngay, luot = []) {
  return `<div class="cuon"><table><tr><th>Ngày</th><th>Thứ</th><th>Vào</th><th>Ra</th><th class="so">Giờ HC</th><th class="so">Giờ TC</th><th>Ghi chú</th></tr>
   ${ngay.map((n, i) => { const x = d.ngay[i]; return `<tr data-j="${i}" style="${thu(n) === 'CN' ? 'background:#fdf1ef' : ''}"><td>${n.slice(8)}</td><td>${thu(n)}</td><td>${esc(x.v || '')}</td><td>${esc(x.r || '')}</td><td class="so">${x.hc || ''}</td><td class="so">${x.tc || ''}</td>
     <td>${x.n ? `<span class="nhan lam">${esc(x.n)}</span>` : ''}${x.l.includes('tre') ? ' <span class="nhan vang">Trễ</span>' : ''}${x.l.includes('thieu_ra') ? ' <span class="nhan do">Thiếu giờ ra</span>' : ''}</td></tr>`; }).join('')}
   <tr class="nhom"><td colspan="4">Cộng: ${so(d.ngay_cong)} ngày công</td><td class="so">${so(d.gio_hc)}</td><td class="so">${so(d.gio_tc + d.gio_tc_cn)}</td><td>TC CN ${so(d.gio_tc_cn)} · trễ ${d.lan_tre} lần</td></tr></table></div>`;
}
async function trangCongToi(el) {
  el.innerHTML = `<h1>Bảng công của tôi</h1><div class="hang khong-in" style="margin-bottom:12px">${oThang('th')}<button class="nut" onclick="print()">In</button></div><div id="kq"></div>`;
  const ve = async () => { const t = await api('toi/cong?thang=' + $('#th').value); $('#kq').innerHTML = tieuDeIn('BẢNG CÔNG THÁNG ' + $('#th').value, TOI.ma + ' – ' + TOI.ho_ten) + bangNgayCong(t.dong, t.ngay); };
  $('#th').onchange = thu_(ve); await ve();
}

// ----- phiếu lương -----
const LA_GIO = k => /giờ|số ngày|năm thâm|thâm niên$/i.test(k) && !/tiền/i.test(k);
function vePhieu(nv, thang, du, thucLanh, coKy = true) {
  const dong = Object.entries(du).filter(([k, v]) => v !== 0 && v !== null && k !== 'Thực lãnh');
  return `<div class="phieu"><div style="font-size:11px">${esc(CTY)}</div><h3>PHIẾU LƯƠNG THÁNG ${esc(thang.slice(5))}/${esc(thang.slice(0, 4))}</h3>
   <div style="margin-bottom:6px">MSNV: <b>${esc(nv.ma)}</b> · Họ tên: <b>${esc(nv.ho_ten)}</b> · Bộ phận: ${esc(nv.bo_phan || '')}</div>
   <table>${dong.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="so">${LA_GIO(k) ? so(v) : tien(v)}</td></tr>`).join('')}
   <tr class="tl"><td>THỰC LÃNH</td><td class="so">${tien(thucLanh)} đ</td></tr></table>
   ${coKy ? '<div class="ky"><div>Người lập</div><div>Người nhận<br><span class="mo">(ký, ghi rõ họ tên)</span></div></div>' : ''}</div>`;
}
async function trangLuongToi(el) {
  const ds = await api('toi/phieu-luong');
  el.innerHTML = `<h1>Phiếu lương</h1>${ds.length ? '' : '<div class="the mo">Chưa có phiếu lương nào được phát hành.</div>'}
   <div class="luoi">${ds.map(p => `<button class="o-so" style="text-align:left;cursor:pointer" data-th="${p.thang}"><div class="mo">Tháng ${p.thang.slice(5)}/${p.thang.slice(0, 4)}</div><b>Bấm để xem</b><div>${p.dong_y ? '<span class="nhan xanh">Đã xác nhận</span>' : p.da_xem ? '<span class="nhan">Đã xem</span>' : '<span class="nhan vang">Mới</span>'}</div></button>`).join('')}</div><div id="ct"></div>`;
  el.querySelectorAll('[data-th]').forEach(b => b.onclick = () => hop(`<h2>Nhập mã PIN để xem lương</h2><form class="hang"><input name="pin" type="password" inputmode="numeric" autofocus required><button class="nut chinh">Xem</button></form>`,
    d => d.querySelector('form').onsubmit = thu_(async e => {
      e.preventDefault(); const p = await api('toi/phieu-luong', { thang: b.dataset.th, pin: new FormData(e.target).get('pin') }); d.remove();
      $('#ct').innerHTML = `<div style="max-width:520px;margin-top:14px">${vePhieu(TOI, p.thang, p.du_lieu, p.thuc_lanh)}
        <div class="hang khong-in" style="margin-top:10px">${p.dong_y ? '<span class="nhan xanh">Bạn đã xác nhận lúc ' + esc(p.dong_y) + '</span>' : '<button class="nut chinh" id="dy">Đã xem, đồng ý</button>'}<button class="nut" id="tm">Thắc mắc</button><button class="nut" onclick="print()">In</button></div>
        ${p.thac_mac.map(t => `<div class="the" style="margin-top:10px"><b>Bạn hỏi:</b> ${esc(t.noi_dung)}<br>${t.tra_loi ? '<b>Trả lời:</b> ' + esc(t.tra_loi) : '<span class="mo">Đang chờ trả lời</span>'}</div>`).join('')}</div>`;
      $('#dy') && ($('#dy').onclick = thu_(async () => { await api('toi/phieu-luong/dong-y', { id: p.id }); bao('Cảm ơn bạn đã xác nhận'); trangLuongToi(el); }));
      $('#tm').onclick = () => hop(`<h2>Thắc mắc lương tháng ${p.thang.slice(5)}</h2><form><textarea name="noi_dung" rows="4" style="width:100%" placeholder="Ví dụ: ngày 12 tôi đi làm nhưng bị tính nghỉ" required></textarea><div class="hang" style="margin-top:10px"><button class="nut chinh">Gửi</button><button type="button" class="nut" data-dong>Hủy</button></div></form>`,
        d2 => d2.querySelector('form').onsubmit = thu_(async e2 => { e2.preventDefault(); await api('toi/thac-mac', { phieu_id: p.id, noi_dung: new FormData(e2.target).get('noi_dung') }); d2.remove(); bao('Đã gửi, kế toán sẽ trả lời'); }));
    })));
}

async function trangPhepToi(el) {
  const ds = await api('toi/don-phep');
  el.innerHTML = `<h1>Xin nghỉ phép</h1><div class="the"><form class="form" id="f">
    <label class="o">Loại<select name="ma">${['PN', 'PN2', 'CP', 'CP2', 'OM', 'HH'].map(k => `<option value="${k}">${MA_NGHI[k]}</option>`).join('')}</select></label>
    <label class="o">Từ ngày<input type="date" name="tu_ngay" required value="${homNay()}"></label><label class="o">Đến ngày<input type="date" name="den_ngay"></label>
    <label class="o">Lý do<input name="ly_do"></label><div style="align-self:end"><button class="nut chinh">Gửi đơn</button></div></form></div>
    <div class="cuon"><table><tr><th>Ngày gửi</th><th>Loại</th><th>Từ</th><th>Đến</th><th>Lý do</th><th>Trạng thái</th></tr>
    ${ds.map(d => `<tr><td>${ngayVN(d.tao_luc)}</td><td>${esc(MA_NGHI[d.ma] || d.ma)}</td><td>${ngayVN(d.tu_ngay)}</td><td>${ngayVN(d.den_ngay)}</td><td>${esc(d.ly_do)}</td><td>${{ cho: '<span class="nhan vang">Chờ duyệt</span>', duyet: '<span class="nhan xanh">Đã duyệt</span>', tu_choi: '<span class="nhan do">Từ chối</span>' }[d.trang_thai]}</td></tr>`).join('') || '<tr><td colspan="6" class="mo">Chưa có đơn</td></tr>'}</table></div>`;
  $('#f').onsubmit = thu_(async e => { e.preventDefault(); await api('toi/don-phep', Object.fromEntries(new FormData(e.target))); bao('Đã gửi đơn'); trangPhepToi(el); });
}

// =============== QUẢN LÝ ===============
async function trangDiemDanh(el) {
  el.innerHTML = `<h1>Điểm danh · Báo cơm · Theo dõi tăng ca</h1>
   <div class="hang khong-in" style="margin-bottom:12px">${oNgay('ng')}${await oBoPhan('bp')}<span class="gian"></span><button class="nut" id="in">In phiếu</button><button class="nut" id="in-trang">In phiếu trắng (ghi tay)</button></div>
   <p class="mo khong-in" style="margin-top:0">Cột "Sáng" lấy tự động từ máy chấm công. Tổ trưởng chỉ cần chọn lý do cho người vắng, tick cơm và tăng ca.</p><div id="kq"></div>`;
  const ve = async (trang = false) => {
    const ngay = $('#ng').value, bp = $('#bp').value, d = await api(`diem-danh?ngay=${ngay}&bo_phan=${encodeURIComponent(bp)}`);
    const nhomBP = {}; for (const r of d.dong) (nhomBP[r.bo_phan] ||= []).push(r);
    const chonMon = (truong, gt, khoa) => trang ? '' : `<select data-t="${truong}" ${khoa ? 'disabled' : ''}><option value="">–</option>${['man', 'chay', 'bun'].map(k => `<option value="${k}" ${gt === k ? 'selected' : ''}>${MON[k]}</option>`).join('')}</select>`;
    let html = '';
    for (const [b, ds] of Object.entries(nhomBP)) {
      const dem = { trua: { man: 0, chay: 0, bun: 0 }, tc: { man: 0, chay: 0, bun: 0 } }; let coMat = 0, dkTc = 0;
      let to = null, stt = 0, the_ = '';
      const dong = ds.map(r => {
        if (r.com_trua && dem.trua[r.com_trua] !== undefined) dem.trua[r.com_trua]++; if (r.com_tc && dem.tc[r.com_tc] !== undefined) dem.tc[r.com_tc]++;
        if (r.vao) coMat++; if (r.dk_tc) dkTc++;
        const dauTo = r.to_nhom && r.to_nhom !== to ? `<tr class="nhom"><td colspan="9">${esc(r.to_nhom)}</td></tr>` : ''; to = r.to_nhom || to;
        const sang = trang ? '' : r.vao ? `<span class="nhan ${r.tre ? 'vang' : 'xanh'}">${r.tre ? 'T ' : '✓ '}${esc(r.vao)}</span>`
          : `<select data-t="nghi"><option value="">chưa chấm</option>${['BN', 'CP', 'KP', 'PN', 'OM', 'HH', 'CP2', 'KP2', 'PN2', 'QBT'].map(k => `<option ${r.nghi === k ? 'selected' : ''} value="${k}">${k}</option>`).join('')}</select>`;
        the_ += (dauTo ? `<div class="to-dt">${esc(r.to_nhom)}</div>` : '') + `<div class="the-dt" data-id="${r.id}"><div class="hang"><b>${esc(r.ho_ten)}</b><span class="mo">${esc(r.ma)} · ca ${esc(r.ca)}</span><span class="gian"></span>${sang}</div>
          <div class="hang" style="margin-top:8px"><label class="o">Cơm trưa${chonMon('com_trua', r.com_trua, d.khoa.trua)}</label><label class="o">Tăng ca<span style="padding:8px 0"><input type="checkbox" data-t="tc" ${r.dk_tc ? 'checked' : ''} style="width:22px;height:22px"></span></label><label class="o">Cơm TC${chonMon('com_tc', r.com_tc, d.khoa.chieu)}</label>${r.ra ? `<span class="mo" style="align-self:end">ra ${esc(r.ra)}${r.tc_gio ? ' · TC ' + so(r.tc_gio) + 'h' : ''}</span>` : ''}</div></div>`;
        return dauTo + `<tr data-id="${r.id}"><td>${++stt}</td><td>${esc(r.ma)}</td><td>${esc(r.ho_ten)}</td><td>${esc(r.ca)}</td><td>${sang}</td>
          <td>${chonMon('com_trua', r.com_trua, d.khoa.trua)}</td><td style="text-align:center">${trang ? '' : `<input type="checkbox" data-t="tc" ${r.dk_tc ? 'checked' : ''}>`}</td>
          <td>${chonMon('com_tc', r.com_tc, d.khoa.chieu)}</td><td>${trang ? '' : esc(r.ra || '')}${!trang && r.tc_gio ? ` <span class="mo">(${so(r.tc_gio)}h)</span>` : ''}</td></tr>`;
      }).join('');
      const tong = o => trang ? '' : `M ${o.man} · C ${o.chay} · B ${o.bun}`;
      html += `<div class="the ngat"><div class="chi-in tieu-de-in"><b>BẢNG ĐIỂM DANH – BÁO CƠM – THEO DÕI TĂNG CA</b><div>Bộ phận: ${esc(b)} · Ngày ${ngayVN(ngay)}</div><div style="font-size:11px">Có mặt ✓ · Báo nghỉ BN · Không phép KP · Có phép CP · Vào trễ T · Về sớm S · Xuống ca XC</div></div>
        <h2 class="khong-in" style="margin-top:0">${esc(b)} <span class="mo">· có mặt ${coMat}/${ds.length} · tăng ca ${dkTc}</span></h2>
        ${trang ? '' : `<div class="chi-dt">${the_}<div class="the-dt" style="background:#eef3ef"><b>Tổng:</b> có mặt ${coMat} · cơm trưa ${tong(dem.trua)} · tăng ca ${dkTc} · cơm TC ${tong(dem.tc)}</div></div>`}
        <div class="cuon ${trang ? '' : 'an-dt'}"><table><tr><th>STT</th><th>MSNV</th><th>Họ và tên</th><th>Ca</th><th>Sáng</th><th>Cơm trưa</th><th>Tăng ca</th><th>Cơm TC</th><th>Giờ ra · TC</th></tr>${dong}
        <tr class="nhom"><td colspan="5">TỔNG CỘNG ${trang ? '' : `— có mặt ${coMat}`}</td><td>${tong(dem.trua)}</td><td style="text-align:center">${trang ? '' : dkTc}</td><td>${tong(dem.tc)}</td><td></td></tr></table></div>
        <div class="chi-in ky"><div>Tổ trưởng</div><div>Phòng nhân sự</div></div></div>`;
    }
    $('#kq').innerHTML = html || '<div class="the mo">Không có nhân viên.</div>';
    $('#kq').querySelectorAll('[data-t]').forEach(o => o.onchange = thu_(async () => {
      const id = +o.closest('[data-id]').dataset.id, t = o.dataset.t;
      await api('diem-danh', { ngay, nv_id: id, truong: t, gia_tri: o.type === 'checkbox' ? (o.checked ? 1 : null) : (o.value || null) });
      bao('Đã lưu'); ve();
    }));
  };
  $('#ng').onchange = $('#bp').onchange = thu_(() => ve());
  $('#in').onclick = () => print();
  $('#in-trang').onclick = thu_(async () => { await ve(true); print(); ve(); });
  await ve();
}

// ----- TỔNG QUAN ĐIỀU HÀNH (bảng điều khiển ban giám đốc) -----
// bộ màu phân loại đã kiểm tra an toàn cho người mù màu (thứ tự cố định); luôn có nhãn chữ + số đi kèm
const MAU = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'], MAU_XAM = '#9aa0a6';
function vongTron(phan, to, nho, dv = x => x) {
  phan = phan.filter(x => x.gt > 0); const tong = phan.reduce((s, x) => s + x.gt, 0) || 1, R = 70, C = 2 * Math.PI * R; let da = 0;
  const pt = x => Math.round(x / tong * 100) + '%';
  const cung = phan.map(x => { const dai = x.gt / tong * C, s = `<circle r="${R}" cx="90" cy="90" fill="none" stroke="${x.mau}" stroke-width="26" stroke-dasharray="${Math.max(dai - (phan.length > 1 ? 2 : 0), 0.1)} ${C}" stroke-dashoffset="${-da}" transform="rotate(-90 90 90)" data-tip="<b>${esc(x.ten)}</b>: ${dv(x.gt)} (${pt(x.gt)})"/>`; da += dai; return s; }).join('');
  return `<div class="bd-tron"><svg viewBox="0 0 180 180" width="160" height="160" role="img">${cung || `<circle r="${R}" cx="90" cy="90" fill="none" stroke="#eee" stroke-width="26"/>`}
    <text x="90" y="88" text-anchor="middle" font-size="24" font-weight="700" fill="#191919">${to}</text><text x="90" y="108" text-anchor="middle" font-size="12" fill="#666">${nho}</text></svg>
    <div>${phan.map(x => `<div class="bd-ct"><i style="background:${x.mau}"></i>${esc(x.ten)}<b>${dv(x.gt)}</b><span class="mo">${pt(x.gt)}</span></div>`).join('') || '<span class="mo">Chưa có dữ liệu</span>'}</div></div>`;
}
function cotNgang(dong, mau = MAU[0]) {
  const max = Math.max(1, ...dong.map(d => d.gt));
  return dong.map(d => `<div class="bd-dong rong"><div class="bd-ten" title="${esc(d.ten)}">${esc(d.ten)}</div><div class="bd-ray"><div class="bd-thanh" style="width:${d.gt / max * 100}%"><span style="flex:1;background:${mau}" data-tip="${d.tip}"></span></div></div><div class="bd-so">${d.so}</div></div>`).join('') || '<div class="mo">Chưa có dữ liệu</div>';
}
function cotDung(cot, { cao = 180, chuoi = null } = {}) {   // chuoi: [[tên, màu], ...] => mỗi cột có nhiều giá trị (cột nhóm)
  const ds = chuoi || [['', MAU[0]]], max = Math.max(1, ...cot.flatMap(c => chuoi ? c.gt : [c.gt]));
  return `${chuoi ? `<div class="bd-ct-ngang">${chuoi.map(([t, m]) => `<span><i style="background:${m}"></i>${t}</span>`).join('')}</div>` : ''}
    <div class="bd-cot ${cot.length > 15 ? 'nhieu' : ''}" style="height:${cao}px;gap:${cot.length > 20 ? 3 : 10}px">${cot.map(c => `<div class="bd-cot-o" data-tip="${c.tip}">
      <div class="bd-cot-nhom">${ds.map(([, m], i) => { const v = chuoi ? c.gt[i] : c.gt; return `<div class="bd-cot-ray">${c.an_so ? '' : `<div class="bd-cot-so">${Array.isArray(c.nhan) ? c.nhan[i] : c.nhan ?? (v || '')}</div>`}<span style="height:${v / max * 85}%;background:${c.mau || m}"></span></div>`; }).join('')}</div>
      <div class="bd-cot-ten">${c.ten}</div></div>`).join('')}</div>`;
}
async function trangTongQuan(el) {
  const namNay = +thangNay().slice(0, 4);
  el.innerHTML = `<h1>Tổng quan điều hành</h1><div class="hang khong-in" style="margin-bottom:10px">
    <select id="kieu"><option value="30">30 ngày gần nhất</option><option value="thang">Theo tháng</option><option value="nam">Theo năm</option></select>
    <input type="month" id="thang" value="${thangNay()}" style="display:none">
    <select id="nam" style="display:none">${[0, 1, 2, 3].map(i => `<option>${namNay - i}</option>`).join('')}</select>
    <button class="nut" onclick="print()">In</button><span class="mo" style="font-size:13px">Đưa chuột vào biểu đồ để xem chi tiết</span></div><div id="kq"><div class="mo">Đang tải…</div></div>`;
  const ve = async () => {
    const kieu = $('#kieu').value; $('#thang').style.display = kieu === 'thang' ? '' : 'none'; $('#nam').style.display = kieu === 'nam' ? '' : 'none';
    const ky = kieu === 'thang' ? $('#thang').value : kieu === 'nam' ? $('#nam').value : '30';
    const d = await api('tong-quan?ky=' + ky), nay = d.hom_nay, den = d.den, laNam = kieu === 'nam';
    const tenKy = kieu === 'thang' ? 'tháng ' + ky.slice(5) + '/' + ky.slice(0, 4) : laNam ? 'năm ' + ky : '30 ngày gần nhất';
    const thangVN = t => t.slice(5) + '/' + t.slice(2, 4);
    const conLamNgay = (n, ng) => (!n.ngay_vao || n.ngay_vao <= ng) && (!n.ngay_nghi || n.ngay_nghi > ng);
    const soNguoi = ng => d.nv.filter(n => conLamNgay(n, ng)).length;
    const dangLam = d.nv.filter(n => conLamNgay(n, den));
    // ---- có mặt ----
    const cmMap = new Map(d.co_mat.map(r => [r.ngay, r.n])), ngay = [];
    for (let g = d.tu; g <= den; g = congNgayJS(g, 1)) if (thu(g) !== 'CN') { const tong = soNguoi(g), cm = cmMap.get(g) || 0; ngay.push({ g, tong, cm, pt: tong ? Math.round(cm / tong * 100) : 0 }); }
    const coDL = ngay.filter(x => x.cm), tb = coDL.length ? Math.round(coDL.reduce((s, x) => s + x.pt, 0) / coDL.length) : 0;
    let cotCM;
    if (laNam) {
      const th = {}; for (const x of ngay) (th[x.g.slice(0, 7)] ||= []).push(x);
      cotCM = Object.entries(th).map(([t, ds]) => { const c = ds.filter(x => x.cm), p = c.length ? Math.round(c.reduce((s, x) => s + x.pt, 0) / c.length) : 0;
        return { ten: 'T' + +t.slice(5), gt: p, nhan: c.length ? p : '', mau: c.length ? (p < tb - 10 ? MAU[1] : MAU[0]) : '#dde1dc', tip: `<b>Tháng ${thangVN(t)}</b><br>${c.length ? `Có mặt bình quân ${p}%<br>${c.length}/${ds.length} ngày có dữ liệu` : 'Chưa có dữ liệu chấm công'}` }; });
    } else cotCM = ngay.map(x => ({ ten: x.g.slice(8) + '<span class="an-dt-nho">/' + x.g.slice(5, 7) + '</span>', gt: x.pt, nhan: x.cm ? x.pt : '', mau: x.cm ? (x.pt < tb - 10 ? MAU[1] : MAU[0]) : '#dde1dc', tip: `<b>${thu(x.g)} ${ngayVN(x.g)}</b><br>${x.cm ? `Có mặt ${x.cm}/${x.tong} người (${x.pt}%)` : 'Chưa có dữ liệu chấm công'}` }));
    // ---- biến động ----
    const cuoiT = den.slice(0, 7), dsT = [];
    if (laNam) for (let i = 1; i <= +cuoiT.slice(5); i++) dsT.push(ky + '-' + String(i).padStart(2, '0'));
    else for (let i = 11; i >= 0; i--) dsT.push(new Date(Date.UTC(+cuoiT.slice(0, 4), +cuoiT.slice(5) - 1 - i, 1)).toISOString().slice(0, 7));
    const bd = dsT.map(t => ({ t, vao: d.nv.filter(n => n.ngay_vao?.slice(0, 7) === t).length, nghi: d.nv.filter(n => n.ngay_nghi?.slice(0, 7) === t).length }));
    const vaoKy = d.nv.filter(n => n.ngay_vao >= d.tu && n.ngay_vao <= den).length, nghiKy = d.nv.filter(n => n.ngay_nghi >= d.tu && n.ngay_nghi <= den).length;
    const bqNguoi = (soNguoi(d.tu) + soNguoi(den)) / 2, tyLeNghi = bqNguoi ? Math.round(nghiKy / bqNguoi * 1000) / 10 : 0;
    // ---- cơ cấu (tại cuối kỳ) ----
    const dem = (ds, f) => { const m = new Map(); for (const x of ds) { const k = f(x) || '(chưa ghi)'; m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); };
    const gom = (cap, toiDa = 5) => { const r = cap.slice(0, toiDa).map(([ten, gt], i) => ({ ten, gt, mau: MAU[i] })); const con = cap.slice(toiDa).reduce((s, x) => s + x[1], 0); if (con) r.push({ ten: 'Khác', gt: con, mau: MAU_XAM }); return r; };
    const loai = dem(dangLam, n => LOAI_LD[n.loai_ld || 'chinh_thuc']), qt = dem(dangLam, n => n.quoc_tich || 'Việt Nam'), gt = dem(dangLam, n => n.gioi_tinh), bp = dem(dangLam, n => n.bo_phan);
    const TN = [['Dưới 3 tháng', 0, 3], ['3–12 tháng', 3, 12], ['1–3 năm', 12, 36], ['3–5 năm', 36, 60], ['Trên 5 năm', 60, 1e9]];
    const thangLam = n => n.ngay_vao ? (Date.parse(den) - Date.parse(n.ngay_vao)) / (30.44 * 864e5) : null;
    const tn = TN.map(([ten, a, b]) => ({ ten, gt: dangLam.filter(n => { const m = thangLam(n); return m !== null && m >= a && m < b; }).length }));
    const TEN_NGHI = { CP: 'Có phép', CP2: 'Có phép', KP: 'Không phép', KP2: 'Không phép', PN: 'Phép năm', PN2: 'Phép năm', OM: 'Ốm', BN: 'Báo nghỉ', L: 'Lễ', QBT: 'Quên bấm thẻ', HH: 'Tang / cưới' };
    const vm = new Map(); for (const x of d.nghi) { const k = TEN_NGHI[x.ma] || x.ma; vm.set(k, (vm.get(k) || 0) + x.n); }
    const vang = gom([...vm].sort((a, b) => b[1] - a[1]));
    const hdMoi = new Map(); for (const h of d.hd) if (h.tu_ngay <= den) hdMoi.set(h.nv_id, h);
    const ttHD = { hl: 0, sap_het: 0, het: 0, chua_co: 0 }; for (const n of dangLam) { const t = tinhTrangHD(hdMoi.get(n.id), den).ma; ttHD[t === 'sap_hl' ? 'hl' : t]++; }
    // ---- lương ----
    const ltAll = d.luong_thang || [], lt = laNam ? ltAll.filter(x => x.thang.startsWith(ky)) : ltAll.slice(-12);
    const lk = d.luong_ky, luongKy = lk ? ltAll.filter(x => lk.thang.includes(x.thang)) : [], tongLuongKy = luongKy.reduce((s, x) => s + x.tong, 0);
    const tTruoc = lk?.thang.length === 1 ? ltAll[ltAll.findIndex(x => x.thang === lk.thang[0]) - 1] : null;
    const tang = tTruoc && luongKy[0] ? Math.round((luongKy[0].tong - tTruoc.tong) / tTruoc.tong * 1000) / 10 : null;
    const tcBP = lk ? Object.values(lk.ds.reduce((m, x) => { const b = m[x.bo_phan || '(chưa có)'] ||= { ten: x.bo_phan || '(chưa có)', tc: 0, n: 0 }; b.tc += x.tc; b.n++; return m; }, {})).map(b => ({ ...b, bq: b.tc / b.n })).sort((a, b) => b.bq - a.bq) : [];
    const tenLuongKy = lk?.thang.length ? (lk.thang.length === 1 ? 'tháng ' + thangVN(lk.thang[0]) : `${lk.thang.length} tháng năm ${ky}`) : '';
    $('#kq').innerHTML = tieuDeIn('TỔNG QUAN ĐIỀU HÀNH', tenKy[0].toUpperCase() + tenKy.slice(1) + ` (${ngayVN(d.tu)} – ${ngayVN(den)})`) + `<div class="luoi" style="margin-bottom:14px">
      <div class="o-so"><div class="mo">Nhân sự cuối kỳ</div><div class="so-lon">${dangLam.length}</div><div class="mo">trong kỳ: +${vaoKy} vào · −${nghiKy} nghỉ</div></div>
      <div class="o-so"><div class="mo">Tỷ lệ nghỉ việc trong kỳ</div><div class="so-lon" style="color:${tyLeNghi > (laNam ? 30 : 5) ? 'var(--do)' : 'inherit'}">${tyLeNghi}%</div><div class="mo">${nghiKy} người / bình quân ${Math.round(bqNguoi)}</div></div>
      <div class="o-so"><div class="mo">Có mặt bình quân</div><div class="so-lon" style="color:var(--chinh)">${coDL.length ? tb + '%' : '—'}</div><div class="mo">${coDL.length} ngày có dữ liệu chấm công</div></div>
      <div class="o-so" style="cursor:pointer" onclick="location.hash='#hop-dong'"><div class="mo">Hợp đồng cần xử lý</div><div class="so-lon" style="color:${ttHD.het + ttHD.sap_het ? 'var(--do)' : 'inherit'}">${ttHD.het + ttHD.sap_het}</div><div class="mo">${ttHD.sap_het} sắp hết · ${ttHD.het} đã hết · ${ttHD.chua_co} chưa có</div></div>
      <div class="o-so" style="cursor:pointer" onclick="location.hash='#duyet-phep'"><div class="mo">Đơn phép chờ duyệt</div><div class="so-lon" style="color:${d.don_cho ? 'var(--vang)' : 'inherit'}">${d.don_cho}</div></div>
      ${lk ? `<div class="o-so" style="cursor:pointer" onclick="location.hash='#luong'"><div class="mo">Quỹ lương ${tenLuongKy || tenKy}</div><div class="so-lon">${luongKy.length ? trieu(tongLuongKy) : '—'}</div><div class="mo">${luongKy.length ? (tang !== null ? `${tang >= 0 ? '▲' : '▼'} ${Math.abs(tang)}% so tháng trước` : `${luongKy.length} tháng có bảng lương`) : 'chưa có bảng lương'}</div></div>` : ''}</div>
    <div class="bd-luoi" style="grid-template-columns:1fr"><div class="the bd-o"><div class="bd-tieu">Tỷ lệ có mặt ${laNam ? 'theo tháng' : 'theo ngày'} — ${tenKy} <span class="mo">(% người đang làm có chấm công; không tính Chủ nhật · bình quân ${tb}%)</span></div>
      ${cotDung(cotCM, { cao: 190 })}<p class="mo" style="margin:8px 0 0;font-size:13px">Cột cam: thấp hơn bình quân trên 10 điểm. Cột xám: chưa có dữ liệu từ máy chấm công.</p></div></div>
    <div class="bd-luoi" style="grid-template-columns:1.4fr 1fr">
      <div class="the bd-o"><div class="bd-tieu">Biến động nhân sự ${laNam ? 'năm ' + ky : '12 tháng'}</div>${cotDung(bd.map(x => ({ ten: thangVN(x.t), gt: [x.vao, x.nghi], tip: `<b>Tháng ${thangVN(x.t)}</b><br>Vào mới: ${x.vao}<br>Nghỉ việc: ${x.nghi}` })), { cao: 190, chuoi: [['Vào mới', MAU[0]], ['Nghỉ việc', MAU[1]]] })}</div>
      <div class="the bd-o"><div class="bd-tieu">Lý do vắng — ${tenKy} <span class="mo">(lượt ngày)</span></div>${vongTron(vang, vang.reduce((s, x) => s + x.gt, 0), 'lượt vắng')}</div></div>
    <div class="bd-luoi" style="grid-template-columns:1fr 1fr 1fr">
      <div class="the bd-o"><div class="bd-tieu">Loại lao động <span class="mo">(cuối kỳ)</span></div>${vongTron(gom(loai), dangLam.length, 'người')}</div>
      <div class="the bd-o"><div class="bd-tieu">Quốc tịch <span class="mo">(cuối kỳ)</span></div>${vongTron(gom(qt), dangLam.length, 'người')}</div>
      <div class="the bd-o"><div class="bd-tieu">Tình trạng hợp đồng <span class="mo">(cuối kỳ)</span></div>${vongTron([{ ten: 'Đang hiệu lực', gt: ttHD.hl, mau: '#00b894' }, { ten: 'Sắp hết hạn', gt: ttHD.sap_het, mau: '#f2a600' }, { ten: 'Đã hết hạn', gt: ttHD.het, mau: '#dc3c3d' }, { ten: 'Chưa có HĐ', gt: ttHD.chua_co, mau: MAU_XAM }], dangLam.length, 'người')}</div></div>
    <div class="bd-luoi" style="grid-template-columns:1fr 1fr">
      <div class="the bd-o"><div class="bd-tieu">Nhân sự theo bộ phận <span class="mo">(cuối kỳ)</span></div>${cotNgang(bp.map(([ten, gt]) => ({ ten, gt, so: `<b>${gt}</b> <span class="mo">người</span>`, tip: `<b>${esc(ten)}</b>: ${gt} người (${Math.round(gt / (dangLam.length || 1) * 100)}%)` })))}</div>
      <div class="the bd-o"><div class="bd-tieu">Thâm niên làm việc <span class="mo">(cuối kỳ)</span></div>${cotDung(tn.map(x => ({ ten: x.ten, gt: x.gt, tip: `<b>${x.ten}</b>: ${x.gt} người` })), { cao: 200 })}
        <p class="mo" style="margin:8px 0 0;font-size:13px">Giới tính: ${gt.map(([k, v]) => `${esc(k)} ${v}`).join(' · ')}</p></div></div>
    ${lk ? `<div class="bd-luoi" style="grid-template-columns:1fr 1fr">
      <div class="the bd-o"><div class="bd-tieu">Quỹ lương (thực lãnh) theo tháng${laNam ? ' — năm ' + ky : ''}</div>${lt.length ? cotDung(lt.map(x => ({ ten: thangVN(x.thang), gt: x.tong, nhan: trieu(x.tong), mau: lk.thang.includes(x.thang) && !laNam && lt.length > 1 ? MAU[2] : MAU[0], tip: `<b>Tháng ${thangVN(x.thang)}</b><br>Tổng thực lãnh: ${tien(x.tong)} đ<br>${x.so} người · bình quân ${tien(x.tong / x.so)} đ` })), { cao: 200 }) : '<div class="mo">Chưa có bảng lương trong kỳ này</div>'}</div>
      <div class="the bd-o"><div class="bd-tieu">Giờ tăng ca bình quân / người / tháng${tenLuongKy ? ' — ' + tenLuongKy : ''}</div>${cotNgang(tcBP.map(b => ({ ten: b.ten, gt: b.bq, so: `<b>${Math.round(b.bq)}</b> <span class="mo">giờ</span>`, tip: `<b>${esc(b.ten)}</b><br>Bình quân ${Math.round(b.bq)} giờ/người/tháng<br>Tổng ${Math.round(b.tc).toLocaleString('vi-VN')} giờ · ${b.n} phiếu lương` })), MAU[1])}</div></div>` : ''}`;
  };
  $('#kieu').onchange = $('#thang').onchange = $('#nam').onchange = thu_(ve);
  await ve(); ganTip(el);
}

async function trangQuanSo(el) {
  el.innerHTML = `<h1>Quân số</h1><div class="hang khong-in" style="margin-bottom:12px">${oNgay('ng')}<button class="nut" onclick="print()">In</button></div><div id="kq"></div>`;
  const ve = async () => {
    const d = await api('quan-so?ngay=' + $('#ng').value), t = { tong: 0, co_mat: 0, co_phep: 0, khong_phep: 0, chua_cham: 0, tre: 0 };
    for (const b of d.bo_phan) for (const k in t) t[k] += b[k];
    $('#kq').innerHTML = tieuDeIn('TỔNG QUAN QUÂN SỐ', 'Ngày ' + ngayVN(d.ngay)) + `<div class="luoi khong-in" style="margin-bottom:14px">
      <div class="o-so"><div class="mo">Tổng nhân sự</div><div class="so-lon">${t.tong}</div></div>
      <div class="o-so"><div class="mo">Có mặt</div><div class="so-lon" style="color:var(--chinh)">${t.co_mat}</div><div class="mo">${t.tong ? Math.round(t.co_mat / t.tong * 100) : 0}%</div></div>
      <div class="o-so"><div class="mo">Vắng có phép / không phép</div><div class="so-lon">${t.co_phep} / ${t.khong_phep}</div></div>
      <div class="o-so"><div class="mo">Chưa chấm công</div><div class="so-lon" style="color:var(--vang)">${t.chua_cham}</div></div>
      <div class="o-so"><div class="mo">Đi trễ</div><div class="so-lon">${t.tre}</div></div></div>
     ${bieuDoQuanSo(t, d.bo_phan)}
     <div class="cuon"><table><tr><th>Bộ phận</th><th class="so">Tổng</th><th class="so">Có mặt</th><th class="so">%</th><th class="so">Có phép</th><th class="so">Không phép</th><th class="so">Chưa chấm</th><th class="so">Trễ</th><th>Vắng</th></tr>
     ${d.bo_phan.map(b => `<tr><td>${esc(b.bo_phan)}</td><td class="so">${b.tong}</td><td class="so">${b.co_mat}</td><td class="so">${b.tong ? Math.round(b.co_mat / b.tong * 100) : 0}%</td><td class="so">${b.co_phep}</td><td class="so">${b.khong_phep}</td><td class="so">${b.chua_cham}</td><td class="so">${b.tre}</td>
       <td style="font-size:13px">${b.vang.map(v => `${esc(v.ho_ten)} <span class="mo">(${esc(v.ly_do)})</span>`).join(', ')}</td></tr>`).join('')}
     <tr class="nhom"><td>Tổng</td><td class="so">${t.tong}</td><td class="so">${t.co_mat}</td><td class="so">${t.tong ? Math.round(t.co_mat / t.tong * 100) : 0}%</td><td class="so">${t.co_phep}</td><td class="so">${t.khong_phep}</td><td class="so">${t.chua_cham}</td><td class="so">${t.tre}</td><td></td></tr></table></div>`;
  };
  $('#ng').onchange = thu_(ve); await ve();
  ganTip(el);
}
// tooltip dùng chung cho biểu đồ (phần tử có data-tip)
function ganTip(el) {
  const tip = document.createElement('div'); tip.className = 'bd-tip'; el.appendChild(tip);
  el.addEventListener('mousemove', e => {
    const o = e.target.closest('[data-tip]');
    if (!o) { tip.style.display = 'none'; return; }
    tip.innerHTML = o.dataset.tip; tip.style.display = 'block';
    const w = tip.offsetWidth; tip.style.left = Math.min(e.clientX + 14, innerWidth - w - 8) + 'px'; tip.style.top = (e.clientY + 14) + 'px';
  });
  el.addEventListener('mouseleave', () => tip.style.display = 'none');
}

// Màu đã kiểm tra an toàn cho người mù màu (kèm nhãn chữ, không dùng màu đơn độc)
const NHOM_QS = [['co_mat', 'Có mặt', '#00b894'], ['co_phep', 'Có phép', '#257de0'], ['chua_cham', 'Chưa chấm', '#f2a600'], ['khong_phep', 'Không phép', '#dc3c3d']];
function bieuDoQuanSo(t, bo) {
  const pt = (a, b) => b ? Math.round(a / b * 100) : 0;
  // vòng tròn
  const R = 70, C = 2 * Math.PI * R; let da = 0;
  const cung = NHOM_QS.filter(([k]) => t[k] > 0).map(([k, ten, mau]) => {
    const dai = t[k] / (t.tong || 1) * C, khe = t[k] < t.tong ? Math.min(2, dai / 2) : 0;
    const s = `<circle r="${R}" cx="90" cy="90" fill="none" stroke="${mau}" stroke-width="26" stroke-dasharray="${Math.max(dai - khe, 0.1)} ${C}" stroke-dashoffset="${-da}" transform="rotate(-90 90 90)"
      data-tip="<b>${ten}</b>: ${t[k]} người (${pt(t[k], t.tong)}%)" style="cursor:default"/>`;
    da += dai; return s;
  }).join('');
  const chuThich = NHOM_QS.map(([k, ten, mau]) => `<div class="bd-ct"><i style="background:${mau}"></i>${ten}<b>${t[k]}</b><span class="mo">${pt(t[k], t.tong)}%</span></div>`).join('');
  // cột ngang theo bộ phận
  const ds = [...bo].filter(b => b.tong).sort((a, b) => b.tong - a.tong), max = Math.max(1, ...ds.map(b => b.tong));
  const cot = ds.map(b => `<div class="bd-dong"><div class="bd-ten" title="${esc(b.bo_phan)}">${esc(b.bo_phan)}</div>
    <div class="bd-ray"><div class="bd-thanh" style="width:${b.tong / max * 100}%">${NHOM_QS.filter(([k]) => b[k] > 0).map(([k, ten, mau]) =>
      `<span style="flex:${b[k]};background:${mau}" data-tip="<b>${esc(b.bo_phan)}</b><br>${ten}: ${b[k]} / ${b.tong} người${k === 'co_mat' && b.tre ? `<br>trong đó đi trễ: ${b.tre}` : ''}"></span>`).join('')}</div></div>
    <div class="bd-so"><b>${b.co_mat}</b>/${b.tong} <span class="mo">${pt(b.co_mat, b.tong)}%</span></div></div>`).join('');
  return `<div class="bd-luoi">
    <div class="the bd-o"><div class="bd-tieu">Tỷ lệ có mặt toàn công ty</div>
      <div class="bd-tron"><svg viewBox="0 0 180 180" width="180" height="180" role="img" aria-label="Có mặt ${t.co_mat} trên ${t.tong} người">${cung || `<circle r="${R}" cx="90" cy="90" fill="none" stroke="#eee" stroke-width="26"/>`}
        <text x="90" y="88" text-anchor="middle" font-size="30" font-weight="700" fill="#191919">${pt(t.co_mat, t.tong)}%</text>
        <text x="90" y="110" text-anchor="middle" font-size="12" fill="#666">có mặt</text></svg>
      <div>${chuThich}</div></div></div>
    <div class="the bd-o"><div class="bd-tieu">Quân số theo bộ phận <span class="mo">(có mặt / tổng)</span></div>
      <div class="bd-ct-ngang">${NHOM_QS.map(([, ten, mau]) => `<span><i style="background:${mau}"></i>${ten}</span>`).join('')}</div>
      ${cot || '<div class="mo">Chưa có dữ liệu</div>'}</div></div>`;
}

async function trangDuyetPhep(el) {
  const ds = await api('don-phep?trang_thai=cho');
  el.innerHTML = `<h1>Duyệt nghỉ phép</h1><div class="cuon"><table><tr><th>Nhân viên</th><th>Bộ phận</th><th>Loại</th><th>Từ</th><th>Đến</th><th>Lý do</th><th></th></tr>
   ${ds.map(d => `<tr><td>${esc(d.ma)} – ${esc(d.ho_ten)}</td><td>${esc(d.bo_phan)}</td><td>${esc(MA_NGHI[d.ma] || d.ma)}</td><td>${ngayVN(d.tu_ngay)}</td><td>${ngayVN(d.den_ngay)}</td><td>${esc(d.ly_do)}</td>
     <td><button class="nut nho chinh" data-id="${d.id}" data-ok="1">Duyệt</button> <button class="nut nho do" data-id="${d.id}">Từ chối</button></td></tr>`).join('') || '<tr><td colspan="7" class="mo">Không có đơn chờ duyệt</td></tr>'}</table></div>`;
  el.querySelectorAll('[data-id]').forEach(b => b.onclick = thu_(async () => { await api('don-phep/duyet', { id: +b.dataset.id, dong_y: !!b.dataset.ok }); bao('Đã xử lý'); trangDuyetPhep(el); }));
}

// =============== NHÂN SỰ ===============
const LOAI_LD = { chinh_thuc: 'Chính thức', thoi_vu: 'Thời vụ' };
const chuanLoaiLD = v => { const t = String(v ?? '').toLowerCase().trim(); return !t ? undefined : /thời vụ|thoi vu|thoi_vu|^tv$|mùa vụ|khoán/.test(t) ? 'thoi_vu' : /chính thức|chinh thuc|chinh_thuc|^ct$|hđlđ|không xác định|xác định thời hạn/.test(t) ? 'chinh_thuc' : undefined; };
const TRUONG_NV = [['ma', 'Mã NV'], ['ho_ten', 'Họ tên'], ['bo_phan', 'Bộ phận'], ['to_nhom', 'Tổ / hồ'], ['chuc_vu', 'Chức vụ'], ['ca', 'Ca (C0700/C0715/C0730)'], ['cong_ty', 'Công ty / chi nhánh'],
  ['quoc_tich', 'Quốc tịch'], ['loai_ld', 'Loại lao động', 'loai_ld'], ['ngay_vao', 'Ngày vào', 'date'], ['ngay_nghi', 'Ngày nghỉ việc', 'date'], ['ly_do_nghi', 'Lý do nghỉ'], ['ngay_sinh', 'Ngày sinh', 'date'], ['gioi_tinh', 'Giới tính'],
  ['cccd', 'Số CCCD'], ['cccd_ngay_cap', 'Ngày cấp CCCD', 'date'], ['cccd_noi_cap', 'Nơi cấp'], ['dan_toc', 'Dân tộc'], ['ton_giao', 'Tôn giáo'], ['que_quan', 'Hộ khẩu thường trú'], ['tam_tru', 'Tạm trú'], ['sdt', 'Điện thoại'],
  ['trinh_do', 'Trình độ'], ['so_bhxh', 'Mã số BHXH'], ['ngay_dong_bh', 'Ngày đóng BH', 'date'], ['ghi_chu', 'Ghi chú']];
async function trangNhanVien(el) {
  el.innerHTML = `<h1>Hồ sơ nhân viên</h1><div class="hang khong-in" style="margin-bottom:12px"><input id="tim" placeholder="Tìm mã, tên…">${await oBoPhan('bp')}
   <select id="tt"><option value="">Đang làm</option><option value="nghi">Đã nghỉ</option><option value="tat_ca">Tất cả</option></select>
   <select id="loai"><option value="">Mọi loại lao động</option>${Object.entries(LOAI_LD).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><span class="gian"></span>
   ${co('ns_sua') ? '<button class="nut chinh" id="them">+ Thêm</button><button class="nut" id="nhap">Nhập Excel</button>' : ''}<button class="nut" id="xuat">Xuất Excel</button><button class="nut" onclick="print()">In danh sách</button>${co('ns_sua') || co('tk_sua') ? '<button class="nut" id="the">In thẻ QR</button>' : ''}</div><div id="ma-cho" class="khong-in"></div><div id="kq"></div>`;
  let ds = [];
  // mã vân tay đã chấm nhưng chưa có hồ sơ: lượt chấm đang được giữ, thêm hồ sơ là tự vào bảng công
  const veCho = async () => {
    const c = await api('luot-cho').catch(() => []);
    $('#ma-cho').innerHTML = c.length ? `<div class="the" style="border-color:#e0b84c;background:#fffaf0"><b>⚠️ ${c.length} mã vân tay đã chấm công nhưng chưa có hồ sơ</b>
      <div class="mo" style="margin:2px 0 8px">Lượt chấm của họ đang được giữ lại. Bấm <b>+ Thêm hồ sơ</b> (đúng mã như trên máy vân tay) → công các ngày đã chấm tự vào bảng công.</div>
      <div class="cuon"><table><tr><th>Mã trên máy vân tay</th><th class="so">Số ngày</th><th class="so">Số lượt</th><th>Từ – đến</th><th></th></tr>
      ${c.map(x => `<tr><td><b>${esc(x.ma)}</b></td><td class="so">${x.so_ngay}</td><td class="so">${x.so_luot}</td><td>${ngayVN(x.tu.slice(0, 10))} – ${ngayVN(x.den.slice(0, 10))}</td><td>${co('ns_sua') ? `<button class="nut nho chinh" data-ma-cho="${esc(x.ma)}" data-tu="${esc(x.tu.slice(0, 10))}">+ Thêm hồ sơ</button>` : ''}</td></tr>`).join('')}</table></div></div>` : '';
    $('#ma-cho').querySelectorAll('[data-ma-cho]').forEach(b => b.onclick = () => { const m = b.dataset.maCho; suaNV({ ma: /^\d+$/.test(m) ? m.padStart(5, '0') : m, ngay_vao: b.dataset.tu }, tai); });
  };
  const ve = () => {
    const t = $('#tim').value.toLowerCase(), lo = $('#loai').value, l = ds.filter(x => (!t || (x.ma + ' ' + x.ho_ten).toLowerCase().includes(t)) && (!lo || (x.loai_ld || 'chinh_thuc') === lo));
    const dem = k => ds.filter(x => (x.loai_ld || 'chinh_thuc') === k).length;
    $('#kq').innerHTML = tieuDeIn('DANH SÁCH NHÂN VIÊN', $('#bp').value) + `<div class="hang khong-in" style="margin-bottom:6px"><span class="mo">${l.length} người · Chính thức ${dem('chinh_thuc')} · Thời vụ ${dem('thoi_vu')}</span><span class="gian"></span>${co('ns_sua') ? '<span class="mo" id="so-chon"></span><button class="nut nho" id="dat-loai" disabled>Đổi loại lao động người đã tích…</button>' : ''}</div><div class="cuon"><table><tr>${co('ns_sua') ? '<th class="khong-in"><input type="checkbox" id="chon-het" title="Tích tất cả"></th>' : ''}<th>Mã</th><th>Họ tên</th><th>Loại</th><th>Bộ phận</th><th>Tổ</th><th>Ca</th><th>Ngày vào</th><th>Quốc tịch</th><th class="khong-in">Tài khoản</th></tr>
     ${l.map(x => `<tr data-id="${x.id}" style="cursor:pointer">${co('ns_sua') ? `<td class="khong-in"><input type="checkbox" class="chon" value="${x.id}"></td>` : ''}<td>${esc(x.ma)}</td><td>${esc(x.ho_ten)}</td><td style="white-space:nowrap">${x.loai_ld === 'thoi_vu' ? '<span class="nhan vang">Thời vụ</span>' : '<span class="mo">Chính thức</span>'}</td><td>${esc(x.bo_phan)}</td><td>${esc(x.to_nhom || '')}</td><td>${esc((x.ca || '').replace(/^C(\d\d)(\d\d)$/, '$1:$2'))}</td><td>${ngayVN(x.ngay_vao)}</td><td>${esc(x.quoc_tich || '')}</td>
       <td class="khong-in">${x.vai_tro !== 'nhan_vien' ? `<span class="nhan lam">${esc(VAI[x.vai_tro])}</span> ` : ''}${x.da_kich_hoat ? '<span class="nhan xanh">Đã kích hoạt</span>' : '<span class="nhan">Chưa</span>'}${x.cho_cham_dt ? ' <span class="nhan">ĐT</span>' : ''}</td></tr>`).join('')}</table></div>`;
    $('#kq').querySelectorAll('tr[data-id]').forEach(r => r.onclick = e => { if (e.target.closest('td')?.querySelector('.chon')) return; suaNV(ds.find(x => x.id === +r.dataset.id), tai); });
    const capNhatChon = () => { const n = $('#kq').querySelectorAll('.chon:checked').length; if ($('#dat-loai')) { $('#dat-loai').disabled = !n; $('#so-chon').textContent = n ? `Đã tích ${n}` : ''; } };
    $('#kq').querySelectorAll('.chon').forEach(c => c.onchange = capNhatChon);
    $('#chon-het') && ($('#chon-het').onchange = e => { $('#kq').querySelectorAll('.chon').forEach(c => c.checked = e.target.checked); capNhatChon(); });
    $('#dat-loai') && ($('#dat-loai').onclick = () => {
      const ids = [...$('#kq').querySelectorAll('.chon:checked')].map(c => +c.value);
      hop(`<h2>Đổi loại lao động cho ${ids.length} người</h2><div class="hang">${Object.entries(LOAI_LD).map(([k, v]) => `<button class="nut ${k === 'thoi_vu' ? 'chinh' : ''}" data-loai="${k}">${v}</button>`).join('')}<span class="gian"></span><button class="nut" data-dong>Hủy</button></div><p class="mo" id="tien-do"></p>`, d =>
        d.querySelectorAll('[data-loai]').forEach(b => b.onclick = thu_(async () => {
          d.querySelectorAll('button').forEach(x => x.disabled = true);
          for (let i = 0; i < ids.length; i++) { d.querySelector('#tien-do').textContent = `Đang lưu ${i + 1}/${ids.length}…`; await api('nhan-vien', { id: ids[i], loai_ld: b.dataset.loai }); }
          d.remove(); bao(`Đã đổi ${ids.length} người sang ${LOAI_LD[b.dataset.loai]}`); tai();
        })));
    });
  };
  const tai = async () => { ds = await api(`nhan-vien?bo_phan=${encodeURIComponent($('#bp').value)}&trang_thai=${$('#tt').value}`); ve(); veCho(); };
  $('#tim').oninput = $('#loai').onchange = ve; $('#bp').onchange = $('#tt').onchange = thu_(tai);
  $('#them') && ($('#them').onclick = () => suaNV({}, tai));
  $('#nhap') && ($('#nhap').onclick = thu_(() => nhapNV(tai)));
  $('#xuat').onclick = () => xuatExcel('nhan-vien.xlsx', [TRUONG_NV.map(t => t[1]), ...ds.map(x => TRUONG_NV.map(t => t[0] === 'loai_ld' ? LOAI_LD[x.loai_ld || 'chinh_thuc'] : x[t[0]] ?? ''))]);
  $('#the') && ($('#the').onclick = () => inThe(ds));
  await tai();
}
function suaNV(nv, xong) {
  const sua = co('ns_sua'), tk = co('tk_sua') && nv.id;
  hop(`<h2>${nv.id ? esc(nv.ma + ' – ' + nv.ho_ten) : 'Thêm nhân viên'}</h2><form id="f" class="form">${TRUONG_NV.map(([k, t, kieu]) => kieu === 'loai_ld' ? `<label class="o">${t}<select name="${k}" ${sua ? '' : 'disabled'}>${Object.entries(LOAI_LD).map(([v, ten]) => `<option value="${v}" ${(nv[k] || 'chinh_thuc') === v ? 'selected' : ''}>${ten}</option>`).join('')}</select></label>` : `<label class="o">${t}<input name="${k}" type="${kieu || 'text'}" value="${esc(nv[k] ?? '')}" ${sua ? '' : 'readonly'}></label>`).join('')}</form>
   ${tk ? `<h2>Tài khoản & chấm công</h2><div class="form" id="tk">
     <label class="o">Vai trò<select name="vai_tro">${Object.entries(VAI).map(([k, v]) => `<option value="${k}" ${nv.vai_tro === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
     <label class="o">Bộ phận quản lý (cho Quản lý, cách nhau dấu phẩy)<input name="pham_vi" value="${esc(JSON.parse(nv.pham_vi || '[]').join(', '))}"></label>
     <label class="o"><span><input type="checkbox" name="cho_cham_dt" ${nv.cho_cham_dt ? 'checked' : ''}> Được chấm công bằng điện thoại</span></label>
     <label class="o"><span><input type="checkbox" name="cham_ngoai" ${nv.cham_ngoai ? 'checked' : ''}> Được chấm ngoài công ty (GPS, chờ duyệt)</span></label></div>
     <div class="hang" style="margin-top:10px"><button class="nut" id="luu-tk">Lưu tài khoản</button><button class="nut" id="cap">Cấp lại mã kích hoạt</button>${nv.may_dt ? '<button class="nut" id="go">Gỡ điện thoại đã gắn</button>' : ''}
     <span class="mo">${nv.ma_kich_hoat ? 'Mã kích hoạt hiện tại: <b>' + esc(nv.ma_kich_hoat) + '</b>' : nv.da_kich_hoat ? 'Đã kích hoạt' : ''}</span></div>` : ''}
   <div class="hang" style="margin-top:16px">${sua ? '<button class="nut chinh" id="luu">Lưu hồ sơ</button>' : ''}<button class="nut" data-dong>Đóng</button></div>`, d => {
    const q = s => d.querySelector(s);
    q('#luu') && (q('#luu').onclick = thu_(async () => { const v = Object.fromEntries(new FormData(q('#f'))); if (nv.id) v.id = nv.id; const r = await api('nhan-vien', v); bao(r.gan_luot ? `Đã lưu · gắn ${r.gan_luot} lượt chấm vào bảng công` : 'Đã lưu'); d.remove(); xong(); }));
    const guiTK = async them => { const f = new FormData(q('#tk')); const r = await api('nhan-vien/tai-khoan', { id: nv.id, vai_tro: f.get('vai_tro'), pham_vi: String(f.get('pham_vi') || '').split(',').map(s => s.trim()).filter(Boolean), cho_cham_dt: !!f.get('cho_cham_dt'), cham_ngoai: !!f.get('cham_ngoai'), ...them }); if (r.ma_kich_hoat) hop(`<h2>Mã kích hoạt mới</h2><p>Đưa cho <b>${esc(nv.ho_ten)}</b>: <span class="so-lon">${r.ma_kich_hoat}</span></p><button class="nut" data-dong>Đóng</button>`); bao('Đã lưu'); d.remove(); xong(); };
    q('#luu-tk') && (q('#luu-tk').onclick = thu_(() => guiTK({})));
    q('#cap') && (q('#cap').onclick = thu_(() => guiTK({ cap_lai: true })));
    q('#go') && (q('#go').onclick = thu_(() => guiTK({ go_may: true })));
  });
}
// ----- in ra cửa sổ riêng (hợp đồng, phiếu đào tạo) -----
function inCuaSo(tieuDe, than) {
  const w = open('', '_blank'); if (!w) throw new Error('Trình duyệt chặn cửa sổ in — cho phép popup rồi thử lại');
  w.document.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${esc(tieuDe)}</title><style>
    @page{size:A4;margin:18mm 18mm 16mm 22mm} body{font-family:"Times New Roman",serif;font-size:13pt;line-height:1.5;color:#000;margin:0}
    .giua{text-align:center} h1{font-size:15pt;text-align:center;margin:14px 0 2px} p{margin:4px 0} .dieu{font-weight:bold;margin-top:10px}
    table{border-collapse:collapse;width:100%} td,th{border:1px solid #000;padding:5px 6px;vertical-align:top;font-size:12pt} .ky td{border:0;text-align:center;width:50%;padding-top:14px}
    .k td{border:0;padding:1px 4px}.dong{border-bottom:1px dotted #000;display:inline-block;min-width:180px}
    @media screen{body{max-width:800px;margin:20px auto;padding:0 20px}}</style></head><body>${than}<script>setTimeout(()=>print(),300)<\/script></body></html>`);
  w.document.close();
}
// đọc số tiền bằng chữ
function docSo(n) {
  n = Math.round(+n || 0); if (!n) return 'Không đồng';
  const cs = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  const ba = (x, du) => { const tr = Math.floor(x / 100), ch = Math.floor(x % 100 / 10), dv = x % 10, r = [];
    if (du || tr) r.push(cs[tr] + ' trăm');
    if (ch > 1) r.push(cs[ch] + ' mươi'); else if (ch === 1) r.push('mười'); else if (dv && (du || tr)) r.push('lẻ');
    if (dv) r.push(dv === 1 && ch > 1 ? 'mốt' : dv === 5 && ch ? 'lăm' : dv === 4 && ch > 1 ? 'tư' : cs[dv]);
    return r.join(' '); };
  const dv = ['', ' nghìn', ' triệu', ' tỷ'], nhom = []; let x = n; while (x) { nhom.push(x % 1000); x = Math.floor(x / 1000); }
  const r = []; for (let i = nhom.length - 1; i >= 0; i--) if (nhom[i]) r.push(ba(nhom[i], i < nhom.length - 1) + dv[i % 4] + (i >= 4 && i % 4 === 0 ? ' tỷ' : ''));
  const s = r.join(' ').trim(); return s[0].toUpperCase() + s.slice(1) + ' đồng';
}
const themThang = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
const ngayCach = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// ----- HỢP ĐỒNG LAO ĐỘNG -----
const LOAI_HD = { thu_viec: 'Thử việc', xac_dinh: 'Xác định thời hạn', khong_xac_dinh: 'Không xác định thời hạn' };
function tinhTrangHD(h, nay) {
  if (!h) return { ma: 'chua_co', ten: 'Chưa có HĐ', lop: 'do' };
  if (h.cham_dut && h.cham_dut <= nay) return { ma: 'het', ten: 'Đã chấm dứt', lop: 'do' };
  if (h.tu_ngay > nay) return { ma: 'sap_hl', ten: 'Chưa hiệu lực', lop: 'xanh' };
  if (!h.den_ngay) return { ma: 'hl', ten: 'Đang hiệu lực', lop: 'xanh' };
  const con = ngayCach(nay, h.den_ngay);
  if (con < 0) return { ma: 'het', ten: `Hết hạn ${-con} ngày`, lop: 'do', con };
  if (con <= 30) return { ma: 'sap_het', ten: `Còn ${con} ngày`, lop: 'vang', con };
  return { ma: 'hl', ten: `Còn ${con} ngày`, lop: 'xanh', con };
}
async function trangHopDong(el) {
  el.innerHTML = `<h1>Hợp đồng lao động</h1><div class="hang khong-in" style="margin-bottom:12px"><input id="tim" placeholder="Tìm mã, tên…">${await oBoPhan('bp')}
    <select id="loc"><option value="">Tất cả</option><option value="sap_het">Sắp hết hạn (≤ 30 ngày)</option><option value="het">Đã hết hạn / chấm dứt</option><option value="chua_co">Chưa có hợp đồng</option><option value="thu_viec">Đang thử việc</option></select>
    <button class="nut" id="xuat">Xuất Excel</button>${co('ns_sua') ? '<button class="nut" id="cty">Thông tin công ty trên HĐ</button>' : ''}</div><div id="kq"></div>`;
  let d;
  const ve = () => {
    const nay = d.hom_nay, moiNhat = new Map();
    for (const h of d.hd) if (!moiNhat.has(h.nv_id)) moiNhat.set(h.nv_id, h);
    const tim = $('#tim').value.trim().toLowerCase(), bp = $('#bp').value, loc = $('#loc').value;
    const dong = d.nv.map(n => ({ n, h: moiNhat.get(n.id), t: tinhTrangHD(moiNhat.get(n.id), nay) }));
    const dem = { hl: 0, sap_het: 0, het: 0, chua_co: 0 }; for (const x of dong) dem[x.t.ma === 'sap_hl' ? 'hl' : x.t.ma]++;
    const ds = dong.filter(({ n, h, t }) => (!tim || (n.ma + ' ' + n.ho_ten).toLowerCase().includes(tim)) && (!bp || n.bo_phan === bp)
      && (!loc || (loc === 'thu_viec' ? h?.loai === 'thu_viec' && t.ma !== 'het' : t.ma === loc)));
    ds.sort((a, b) => (a.t.ma === 'het' ? -2 : a.t.ma === 'sap_het' ? -1 : 0) - (b.t.ma === 'het' ? -2 : b.t.ma === 'sap_het' ? -1 : 0) || (a.t.con ?? 1e9) - (b.t.con ?? 1e9));
    ve.ds = ds;
    $('#kq').innerHTML = `<div class="luoi" style="margin-bottom:14px">
      <div class="o-so"><div class="mo">Đang hiệu lực</div><div class="so-lon" style="color:var(--chinh)">${dem.hl}</div></div>
      <div class="o-so" data-loc="sap_het" style="cursor:pointer"><div class="mo">Sắp hết hạn (≤ 30 ngày)</div><div class="so-lon" style="color:var(--vang)">${dem.sap_het}</div></div>
      <div class="o-so" data-loc="het" style="cursor:pointer"><div class="mo">Đã hết hạn / chấm dứt</div><div class="so-lon" style="color:var(--do)">${dem.het}</div></div>
      <div class="o-so" data-loc="chua_co" style="cursor:pointer"><div class="mo">Chưa có hợp đồng</div><div class="so-lon">${dem.chua_co}</div></div></div>
     <div class="cuon"><table><tr><th>Mã</th><th>Họ tên</th><th>Bộ phận</th><th>Loại HĐ</th><th>Số HĐ</th><th>Từ ngày</th><th>Đến ngày</th><th>Tình trạng</th><th></th></tr>
     ${ds.map(({ n, h, t }) => `<tr><td>${esc(n.ma)}</td><td><a href="#" data-nv="${n.id}">${esc(n.ho_ten)}</a></td><td>${esc(n.bo_phan)}</td>
       <td>${h ? LOAI_HD[h.loai] : ''}</td><td>${esc(h?.so_hd || '')}</td><td>${ngayVN(h?.tu_ngay)}</td><td>${h ? (h.den_ngay ? ngayVN(h.den_ngay) : 'Không thời hạn') : ''}</td>
       <td><span class="nhan ${t.lop}">${t.ten}</span></td><td><button class="nut nho" data-nv="${n.id}">${h ? 'Xem' : co('ns_sua') ? '+ Ký HĐ' : 'Xem'}</button></td></tr>`).join('') || '<tr><td colspan="9" class="mo">Không có nhân viên phù hợp</td></tr>'}</table></div>`;
    $('#kq').querySelectorAll('[data-loc]').forEach(o => o.onclick = () => { $('#loc').value = o.dataset.loc; ve(); });
    $('#kq').querySelectorAll('[data-nv]').forEach(o => o.onclick = e => { e.preventDefault(); moHD(d.nv.find(n => n.id === +o.dataset.nv)); });
  };
  const tai = async () => { d = await api('hop-dong'); ve(); };
  const moHD = nv => {
    const ds = d.hd.filter(h => h.nv_id === nv.id), nay = d.hom_nay, sua = co('ns_sua');
    const soXD = ds.filter(h => h.loai === 'xac_dinh').length;
    const p = hop(`<h2>${esc(nv.ma + ' – ' + nv.ho_ten)}</h2><p class="mo" style="margin-top:0">${esc(nv.bo_phan)}${nv.chuc_vu ? ' · ' + esc(nv.chuc_vu) : ''} · vào làm ${ngayVN(nv.ngay_vao)}</p>
      ${soXD >= 2 ? `<div class="the" style="background:var(--vang-nhat);margin-bottom:10px">Đã ký ${soXD} hợp đồng xác định thời hạn. Theo Bộ luật Lao động 2019 (Điều 20), nếu tiếp tục làm việc thì lần tới phải ký <b>hợp đồng không xác định thời hạn</b>.</div>` : ''}
      <div class="cuon"><table><tr><th>Số HĐ</th><th>Loại</th><th>Từ</th><th>Đến</th>${d.xem_luong ? '<th class="so">Lương CB</th>' : ''}<th>Tình trạng</th><th></th></tr>
      ${ds.map(h => { const t = tinhTrangHD(h, nay); return `<tr><td>${esc(h.so_hd || '')}</td><td>${LOAI_HD[h.loai]}</td><td>${ngayVN(h.tu_ngay)}</td><td>${h.den_ngay ? ngayVN(h.den_ngay) : '—'}</td>${d.xem_luong ? `<td class="so">${tien(h.luong_cb)}</td>` : ''}
        <td><span class="nhan ${t.lop}">${t.ten}</span></td><td style="white-space:nowrap">${sua ? `<button class="nut nho" data-in="${h.id}">In</button> <button class="nut nho" data-sua="${h.id}">Sửa</button>` : ''}</td></tr>`; }).join('') || `<tr><td colspan="7" class="mo">Chưa có hợp đồng nào</td></tr>`}</table></div>
      <div class="hang" style="margin-top:14px">${sua ? '<button class="nut chinh" id="moi">+ Ký hợp đồng mới</button>' : ''}<button class="nut" data-dong>Đóng</button></div>`, dd => {
      dd.querySelector('#moi') && (dd.querySelector('#moi').onclick = () => { dd.remove(); formHD(nv, null, ds[0]); });
      dd.querySelectorAll('[data-sua]').forEach(b => b.onclick = () => { dd.remove(); formHD(nv, ds.find(h => h.id === +b.dataset.sua)); });
      dd.querySelectorAll('[data-in]').forEach(b => b.onclick = thu_(() => inHopDong(+b.dataset.in)));
    });
  };
  const formHD = (nv, h, truoc) => {
    // gợi ý hợp đồng kế tiếp
    let goi = { loai: 'thu_viec', tu_ngay: nv.ngay_vao || homNay() };
    if (truoc) {
      const tiep = truoc.den_ngay ? new Date(Date.parse(truoc.den_ngay) + 864e5).toISOString().slice(0, 10) : homNay();
      const soXD = d.hd.filter(x => x.nv_id === nv.id && x.loai === 'xac_dinh').length;
      goi = { loai: soXD >= 2 ? 'khong_xac_dinh' : 'xac_dinh', tu_ngay: tiep, luong_cb: truoc.luong_cb, phu_cap: truoc.phu_cap, cong_viec: truoc.cong_viec };
      if (goi.loai === 'xac_dinh') goi.den_ngay = themThang(tiep, 12);
    } else goi.den_ngay = themThang(goi.tu_ngay, 2);
    const v = h || { ...goi, ngay_ky: goi.tu_ngay, cong_viec: goi.cong_viec || nv.chuc_vu || ('Công nhân ' + (nv.bo_phan || '')) };
    hop(`<h2>${h ? 'Sửa hợp đồng' : 'Ký hợp đồng mới'} — ${esc(nv.ho_ten)}</h2><form id="f" class="form">
      <label class="o">Loại hợp đồng<select name="loai">${Object.entries(LOAI_HD).map(([k, t]) => `<option value="${k}" ${v.loai === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="o">Số hợp đồng<input name="so_hd" value="${esc(v.so_hd || '')}" placeholder="Để trống: tự đánh số"></label>
      <label class="o">Ngày ký<input type="date" name="ngay_ky" value="${v.ngay_ky || ''}"></label>
      <label class="o">Từ ngày<input type="date" name="tu_ngay" value="${v.tu_ngay || ''}"></label>
      <label class="o" id="o-den">Đến ngày<input type="date" name="den_ngay" value="${v.den_ngay || ''}">
        <span class="hang" style="gap:4px;margin-top:4px">${[1, 2, 6, 12, 24, 36].map(t => `<button type="button" class="nut nho" data-th="${t}">${t} th</button>`).join('')}</span></label>
      <label class="o">Công việc / chức danh<input name="cong_viec" value="${esc(v.cong_viec || '')}"></label>
      ${d.xem_luong ? `<label class="o">Lương cơ bản (đồng/tháng)<input name="luong_cb" type="number" value="${v.luong_cb ?? ''}"></label>
      <label class="o">Phụ cấp (ghi rõ từng khoản)<input name="phu_cap" value="${esc(v.phu_cap || '')}" placeholder="vd: Độc hại 1.200.000; Tay nghề 400.000"></label>` : ''}
      <label class="o">Ghi chú<input name="ghi_chu" value="${esc(v.ghi_chu || '')}"></label>
      ${h ? `<label class="o">Chấm dứt trước hạn ngày<input type="date" name="cham_dut" value="${v.cham_dut || ''}"></label>` : ''}</form>
      <p class="mo" id="nhac" style="font-size:13px"></p>
      <div class="hang" style="margin-top:12px"><button class="nut chinh" id="luu">Lưu</button>${h ? '<button class="nut do" id="xoa">Xoá</button>' : ''}<button class="nut" data-dong>Huỷ</button></div>`, p => {
      const f = p.querySelector('#f'), loai = f.loai, nhac = p.querySelector('#nhac');
      const cap = () => { p.querySelector('#o-den').style.display = loai.value === 'khong_xac_dinh' ? 'none' : '';
        nhac.textContent = loai.value === 'thu_viec' ? 'Thử việc: tối đa 60 ngày (cần trình độ cao đẳng trở lên), 30 ngày (trung cấp, kỹ thuật), 6 ngày làm việc (công việc khác). Lương thử việc ít nhất 85% lương chính thức.'
          : loai.value === 'xac_dinh' ? 'Hợp đồng xác định thời hạn: tối đa 36 tháng, chỉ được ký thêm 1 lần; sau đó phải ký không xác định thời hạn.' : ''; };
      loai.onchange = cap; cap();
      p.querySelectorAll('[data-th]').forEach(b => b.onclick = () => { if (f.tu_ngay.value) f.den_ngay.value = themThang(f.tu_ngay.value, +b.dataset.th); });
      p.querySelector('#luu').onclick = thu_(async () => { const x = Object.fromEntries(new FormData(f)); if (h) x.id = h.id; else x.nv_id = nv.id;
        const r = await api('hop-dong', x); bao(r.so_hd ? 'Đã lưu — số HĐ ' + r.so_hd : 'Đã lưu'); p.remove(); await tai(); });
      p.querySelector('#xoa') && (p.querySelector('#xoa').onclick = thu_(async () => { if (!confirm('Xoá hợp đồng này?')) return; await api('hop-dong', { id: h.id, xoa: 1 }); bao('Đã xoá'); p.remove(); await tai(); }));
    });
  };
  $('#cty') && ($('#cty').onclick = thu_(async () => {
    const c = await api('hop-dong/cty');
    const T = [['ten', 'Tên công ty'], ['dia_chi', 'Địa chỉ'], ['mst', 'Mã số thuế'], ['dien_thoai', 'Điện thoại'], ['dai_dien', 'Người đại diện ký HĐ'], ['chuc_vu', 'Chức vụ người đại diện'],
      ['gio_lam', 'Thời giờ làm việc (in trong HĐ)'], ['tra_luong', 'Hình thức & thời hạn trả lương']];
    hop(`<h2>Thông tin công ty in trên hợp đồng</h2><form id="f" class="form">${T.map(([k, t]) => `<label class="o">${t}<input name="${k}" value="${esc(c[k] || '')}"></label>`).join('')}</form>
      <p class="mo" style="font-size:13px">Để trống "Thời giờ làm việc" và "Trả lương" thì hợp đồng in câu mặc định.</p>
      <div class="hang"><button class="nut chinh" id="luu">Lưu</button><button class="nut" data-dong>Huỷ</button></div>`, p => {
      p.querySelector('#luu').onclick = thu_(async () => { await api('hop-dong/cty', Object.fromEntries(new FormData(p.querySelector('#f')))); bao('Đã lưu'); p.remove(); });
    });
  }));
  $('#xuat').onclick = () => xuatExcel('hop-dong-lao-dong.xlsx', [['Mã', 'Họ tên', 'Bộ phận', 'Loại HĐ', 'Số HĐ', 'Từ ngày', 'Đến ngày', 'Tình trạng'],
    ...ve.ds.map(({ n, h, t }) => [n.ma, n.ho_ten, n.bo_phan, h ? LOAI_HD[h.loai] : '', h?.so_hd || '', ngayVN(h?.tu_ngay), h ? (h.den_ngay ? ngayVN(h.den_ngay) : 'Không thời hạn') : '', t.ten])]);
  $('#tim').oninput = $('#bp').onchange = $('#loc').onchange = () => ve();
  await tai();
}
async function inHopDong(id) {
  const { hd: h, nv: n, cty: c } = await api('hop-dong/in?id=' + id);
  const ch = s => s ? esc(s) : '<span class="dong"></span>', ngayDai = iso => iso ? `ngày ${iso.slice(8, 10)} tháng ${iso.slice(5, 7)} năm ${iso.slice(0, 4)}` : 'ngày …… tháng …… năm ……';
  const tv = h.loai === 'thu_viec';
  const than = `<table class="k"><tr><td class="giua" style="width:42%"><b>${ch(c.ten).toUpperCase()}</b><br>Số: ${ch(h.so_hd)}</td>
      <td class="giua"><b>CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br><b><u>Độc lập – Tự do – Hạnh phúc</u></b><br><i>${ngayDai(h.ngay_ky)}</i></td></tr></table>
    <h1>${tv ? 'HỢP ĐỒNG THỬ VIỆC' : 'HỢP ĐỒNG LAO ĐỘNG'}</h1><p class="giua"><i>Căn cứ Bộ luật Lao động số 45/2019/QH14 và các văn bản hướng dẫn thi hành</i></p>
    <p><b>Bên A (Người sử dụng lao động):</b> ${ch(c.ten)}</p>
    <p>Địa chỉ: ${ch(c.dia_chi)}</p><p>Mã số thuế: ${ch(c.mst)} &nbsp; Điện thoại: ${ch(c.dien_thoai)}</p>
    <p>Đại diện: ${ch(c.dai_dien)} &nbsp; Chức vụ: ${ch(c.chuc_vu)}</p>
    <p style="margin-top:8px"><b>Bên B (Người lao động):</b> ${ch(n.ho_ten)} &nbsp; Giới tính: ${ch(n.gioi_tinh)}</p>
    <p>Ngày sinh: ${ch(ngayVN(n.ngay_sinh))} &nbsp; Quốc tịch: ${ch(n.quoc_tich || 'Việt Nam')}</p>
    <p>Số CCCD/Hộ chiếu: ${ch(n.cccd)} &nbsp; Cấp ngày: ${ch(ngayVN(n.cccd_ngay_cap))} &nbsp; Tại: ${ch(n.cccd_noi_cap)}</p>
    <p>Nơi thường trú: ${ch(n.que_quan)}</p><p>Chỗ ở hiện tại: ${ch(n.tam_tru)} &nbsp; Điện thoại: ${ch(n.sdt)}</p>
    <p>Hai bên thoả thuận ký kết hợp đồng với các điều khoản sau:</p>
    <p class="dieu">Điều 1. Loại hợp đồng, thời hạn và công việc</p>
    <p>– Loại hợp đồng: <b>${tv ? 'Thử việc' : 'Hợp đồng lao động ' + LOAI_HD[h.loai].toLowerCase()}</b>.</p>
    <p>– Thời hạn: từ ${ngayDai(h.tu_ngay)}${h.den_ngay ? ` đến ${ngayDai(h.den_ngay)}` : ' (không xác định thời hạn)'}.</p>
    <p>– Địa điểm làm việc: tại nhà máy ${ch(c.ten)}${c.dia_chi ? ', ' + esc(c.dia_chi) : ''}.</p>
    <p>– Bộ phận: ${ch(n.bo_phan)}. Công việc / chức danh: ${ch(h.cong_viec || n.chuc_vu)}.</p>
    <p class="dieu">Điều 2. Chế độ làm việc</p>
    <p>– Thời giờ làm việc: ${c.gio_lam ? esc(c.gio_lam) : '08 giờ/ngày, 06 ngày/tuần theo ca được bố trí. Làm thêm giờ theo nhu cầu sản xuất khi người lao động đồng ý, không vượt giới hạn pháp luật cho phép'}.</p>
    <p>– Được cấp phát dụng cụ làm việc và trang bị bảo hộ lao động theo yêu cầu công việc.</p>
    <p class="dieu">Điều 3. Quyền lợi của người lao động</p>
    <p>– Mức lương${tv ? ' thử việc' : ' cơ bản'}: ${h.luong_cb ? `<b>${tien(h.luong_cb)} đồng/tháng</b> (${docSo(h.luong_cb)})` : '<span class="dong"></span> đồng/tháng'}.</p>
    <p>– Phụ cấp: ${h.phu_cap ? esc(h.phu_cap) : 'theo quy chế lương và phụ cấp của công ty'}. Thưởng chuyên cần, hỗ trợ cơm, thâm niên theo quy chế công ty.</p>
    <p>– Tiền làm thêm giờ: ngày thường ít nhất 150%, ngày nghỉ hằng tuần ít nhất 200%, ngày lễ, Tết ít nhất 300% đơn giá tiền lương.</p>
    <p>– Hình thức và thời hạn trả lương: ${c.tra_luong ? esc(c.tra_luong) : 'tiền mặt hoặc chuyển khoản, theo quy chế trả lương của công ty'}.</p>
    ${tv ? '' : '<p>– Được tham gia bảo hiểm xã hội, bảo hiểm y tế, bảo hiểm thất nghiệp theo quy định của pháp luật.</p><p>– Nghỉ hằng năm 12 ngày/năm (làm đủ 12 tháng), nghỉ lễ, Tết và việc riêng theo Bộ luật Lao động.</p>'}
    <p class="dieu">Điều 4. Nghĩa vụ của người lao động</p>
    <p>– Hoàn thành công việc được giao; chấp hành nội quy lao động, an toàn vệ sinh lao động và phòng cháy chữa cháy.</p>
    <p>– Bảo quản tài sản, giữ bí mật sản xuất kinh doanh của công ty; bồi thường thiệt hại do lỗi của mình gây ra theo quy định.</p>
    <p class="dieu">Điều 5. Nghĩa vụ của người sử dụng lao động</p>
    <p>– Bảo đảm việc làm, điều kiện làm việc an toàn; trả lương đầy đủ, đúng hạn; thực hiện các chế độ theo hợp đồng, thoả ước lao động tập thể và nội quy lao động.</p>
    ${tv ? '<p>– Kết thúc thời gian thử việc, thông báo kết quả cho người lao động. Nếu đạt yêu cầu, hai bên giao kết hợp đồng lao động.</p>' : ''}
    <p class="dieu">Điều 6. Điều khoản thi hành</p>
    <p>– Những vấn đề không ghi trong hợp đồng này thực hiện theo nội quy công ty và pháp luật lao động.${h.ghi_chu ? ' ' + esc(h.ghi_chu) : ''}</p>
    <p>– Hợp đồng lập thành 02 bản có giá trị như nhau, mỗi bên giữ 01 bản, có hiệu lực từ ${ngayDai(h.tu_ngay)}.</p>
    <table class="ky"><tr><td><b>NGƯỜI LAO ĐỘNG</b><br><i>(Ký, ghi rõ họ tên)</i><br><br><br><br><br>${esc(n.ho_ten)}</td>
      <td><b>NGƯỜI SỬ DỤNG LAO ĐỘNG</b><br><i>(Ký, ghi rõ họ tên, đóng dấu)</i><br><br><br><br><br>${esc(c.dai_dien || '')}</td></tr></table>`;
  inCuaSo('Hợp đồng ' + (h.so_hd || '') + ' – ' + n.ho_ten, than);
}

// ----- ĐÀO TẠO NGƯỜI MỚI -----
async function trangDaoTao(el) {
  el.innerHTML = `<h1>Đào tạo người mới</h1><div class="hang khong-in" style="margin-bottom:12px">
    <select id="so"><option value="30">Vào làm trong 30 ngày</option><option value="60">Trong 60 ngày</option><option value="90" selected>Trong 90 ngày</option><option value="180">Trong 6 tháng</option><option value="365">Trong 1 năm</option></select>
    ${await oBoPhan('bp')}<select id="loc"><option value="">Tất cả</option><option value="dang">Chưa hoàn thành</option><option value="tre">Có việc quá hạn</option><option value="xong">Đã hoàn thành</option></select>
    <span id="nut-muc"></span></div><div id="kq"></div>`;
  let d;
  const cuaNV = (n) => d.muc.filter(m => !m.bo_phan || m.bo_phan === n.bo_phan);
  const tinh = n => {
    const ds = cuaNV(n), xong = new Map(d.xong.filter(x => x.nv_id === n.id).map(x => [x.muc_id, x]));
    const tre = ds.filter(m => !xong.has(m.id) && ngayCach(n.ngay_vao, d.hom_nay) > m.han_ngay).length;
    const so = ds.filter(m => xong.has(m.id)).length;
    return { ds, xong, tre, so, tong: ds.length };
  };
  const ve = () => {
    const bp = $('#bp').value, loc = $('#loc').value;
    const dong = d.nv.filter(n => !bp || n.bo_phan === bp).map(n => ({ n, t: tinh(n) }));
    const dem = { tong: dong.length, xong: dong.filter(x => x.t.tong && x.t.so === x.t.tong).length, tre: dong.filter(x => x.t.tre).length };
    const ds = dong.filter(({ t }) => !loc || (loc === 'xong' ? t.so === t.tong : loc === 'tre' ? t.tre : t.so < t.tong));
    $('#kq').innerHTML = `<div class="luoi" style="margin-bottom:14px">
      <div class="o-so"><div class="mo">Người mới</div><div class="so-lon">${dem.tong}</div></div>
      <div class="o-so"><div class="mo">Đã hoàn thành</div><div class="so-lon" style="color:var(--chinh)">${dem.xong}</div></div>
      <div class="o-so"><div class="mo">Đang đào tạo</div><div class="so-lon">${dem.tong - dem.xong}</div></div>
      <div class="o-so"><div class="mo">Có việc quá hạn</div><div class="so-lon" style="color:var(--do)">${dem.tre}</div></div></div>
     <div class="cuon"><table><tr><th>Mã</th><th>Họ tên</th><th>Bộ phận</th><th>Ngày vào</th><th style="min-width:180px">Tiến độ</th><th>Quá hạn</th><th></th></tr>
     ${ds.map(({ n, t }) => { const pt = t.tong ? Math.round(t.so / t.tong * 100) : 0; return `<tr><td>${esc(n.ma)}</td><td><a href="#" data-nv="${n.id}">${esc(n.ho_ten)}</a></td><td>${esc(n.bo_phan)}</td>
       <td>${ngayVN(n.ngay_vao)} <span class="mo">(${ngayCach(n.ngay_vao, d.hom_nay)} ngày)</span></td>
       <td><div class="dt-tien"><div class="dt-ray"><span style="width:${pt}%"></span></div><b>${t.so}/${t.tong}</b></div></td>
       <td>${t.tre ? `<span class="nhan do">${t.tre} việc</span>` : t.so === t.tong ? '<span class="nhan xanh">Hoàn thành</span>' : ''}</td><td><button class="nut nho" data-nv="${n.id}">Mở</button></td></tr>`; }).join('')
       || '<tr><td colspan="7" class="mo">Không có người mới trong khoảng thời gian này (theo ngày vào làm trong hồ sơ)</td></tr>'}</table></div>`;
    $('#kq').querySelectorAll('[data-nv]').forEach(o => o.onclick = e => { e.preventDefault(); moNV(d.nv.find(n => n.id === +o.dataset.nv)); });
  };
  const tai = async () => { d = await api('dao-tao?so_ngay=' + $('#so').value); $('#nut-muc').innerHTML = d.sua_muc ? '<button class="nut" id="muc">Danh mục đào tạo</button>' : ''; $('#muc') && ($('#muc').onclick = moMuc); ve(); };
  const moNV = n => {
    const t = tinh(n), nhom = [...new Set(t.ds.map(m => m.nhom))];
    hop(`<h2>${esc(n.ma + ' – ' + n.ho_ten)}</h2><p class="mo" style="margin-top:0">${esc(n.bo_phan)} · vào làm ${ngayVN(n.ngay_vao)} (${ngayCach(n.ngay_vao, d.hom_nay)} ngày) · đã xong ${t.so}/${t.tong}</p>
      ${nhom.map(g => `<h3 style="margin:12px 0 6px">${esc(g)}</h3>${t.ds.filter(m => m.nhom === g).map(m => { const x = t.xong.get(m.id), han = congNgayJS(n.ngay_vao, m.han_ngay), tre = !x && han < d.hom_nay;
        return `<label class="dt-muc ${x ? 'xong' : ''}"><input type="checkbox" data-muc="${m.id}" ${x ? 'checked' : ''} ${d.sua ? '' : 'disabled'}><span><b>${esc(m.ten)}</b><br>
          <span class="mo">Hạn ${ngayVN(han)}${x ? ` · xong ${ngayVN(x.xong_luc)} – ${esc(x.nguoi || '')}` : ''}</span>${tre ? ' <span class="nhan do">Quá hạn</span>' : ''}</span></label>`; }).join('')}`).join('') || '<p class="mo">Chưa có danh mục đào tạo.</p>'}
      <div class="hang" style="margin-top:14px"><button class="nut" id="in">In phiếu đào tạo</button><button class="nut" data-dong>Đóng</button></div>`, p => {
      p.querySelectorAll('[data-muc]').forEach(c => c.onchange = thu_(async () => { await api('dao-tao', { nv_id: n.id, muc_id: +c.dataset.muc, xong: c.checked }); d = await api('dao-tao?so_ngay=' + $('#so').value); ve(); p.remove(); moNV(n); }));
      p.querySelector('#in').onclick = thu_(() => inDaoTao(n, t));
    });
  };
  const inDaoTao = (n, t) => {
    inCuaSo('Phiếu đào tạo – ' + n.ho_ten, `<p><b>${esc(CTY).toUpperCase()}</b></p><h1>PHIẾU THEO DÕI ĐÀO TẠO NGƯỜI MỚI</h1>
      <p>Họ tên: <b>${esc(n.ho_ten)}</b> &nbsp; Mã NV: ${esc(n.ma)} &nbsp; Bộ phận: ${esc(n.bo_phan)} &nbsp; Ngày vào làm: ${ngayVN(n.ngay_vao)}</p>
      <table style="margin-top:10px"><tr><th>STT</th><th>Nội dung</th><th>Hạn</th><th>Ngày hoàn thành</th><th>Người hướng dẫn ký</th><th>Người lao động ký</th></tr>
      ${t.ds.map((m, i) => { const x = t.xong.get(m.id); return `<tr><td>${i + 1}</td><td>${esc(m.nhom)}: ${esc(m.ten)}</td><td>${ngayVN(congNgayJS(n.ngay_vao, m.han_ngay))}</td><td>${x ? ngayVN(x.xong_luc) : ''}</td><td style="min-width:90px"></td><td style="min-width:90px"></td></tr>`; }).join('')}</table>
      <table class="ky"><tr><td><b>NGƯỜI LAO ĐỘNG</b></td><td><b>TỔ TRƯỞNG / PHỤ TRÁCH</b></td></tr></table>`);
  };
  const moMuc = () => {
    const p = hop(`<h2>Danh mục đào tạo người mới</h2><p class="mo" style="margin-top:0">Hạn = số ngày kể từ ngày vào làm. Bộ phận để trống = áp cho mọi người.</p>
      <div class="cuon"><table><tr><th>Nhóm</th><th>Nội dung</th><th class="so">Hạn (ngày)</th><th>Chỉ bộ phận</th><th></th></tr>
      ${d.muc.map(m => `<tr data-id="${m.id}"><td><input name="nhom" value="${esc(m.nhom)}" style="width:110px"></td><td><input name="ten" value="${esc(m.ten)}" style="width:100%;min-width:260px"></td>
        <td><input name="han_ngay" type="number" value="${m.han_ngay}" style="width:70px"></td><td><input name="bo_phan" value="${esc(m.bo_phan || '')}" style="width:120px"></td>
        <td style="white-space:nowrap"><button class="nut nho" data-luu>Lưu</button> <button class="nut nho do" data-xoa>Bỏ</button></td></tr>`).join('')}
      <tr data-id=""><td><input name="nhom" placeholder="vd: Tay nghề" style="width:110px"></td><td><input name="ten" placeholder="Nội dung mới…" style="width:100%;min-width:260px"></td>
        <td><input name="han_ngay" type="number" value="7" style="width:70px"></td><td><input name="bo_phan" placeholder="(tất cả)" style="width:120px"></td><td><button class="nut nho chinh" data-luu>+ Thêm</button></td></tr></table></div>
      <div class="hang" style="margin-top:12px"><button class="nut" data-dong>Đóng</button></div>`, p => {
      const gom = tr => Object.fromEntries([...tr.querySelectorAll('input')].map(i => [i.name, i.value]));
      p.querySelectorAll('[data-luu]').forEach(b => b.onclick = thu_(async () => { const tr = b.closest('tr'); await api('dao-tao/muc', { id: +tr.dataset.id || undefined, ...gom(tr) }); bao('Đã lưu'); p.remove(); await tai(); moMuc(); }));
      p.querySelectorAll('[data-xoa]').forEach(b => b.onclick = thu_(async () => { if (!confirm('Bỏ nội dung này khỏi danh mục?')) return; await api('dao-tao/muc', { id: +b.closest('tr').dataset.id, xoa: 1 }); p.remove(); await tai(); moMuc(); }));
    });
  };
  $('#so').onchange = thu_(tai); $('#bp').onchange = $('#loc').onchange = () => ve();
  await tai();
}
const congNgayJS = (iso, n) => new Date(Date.parse(iso.slice(0, 10) + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// =============== BẢO HIỂM XÃ HỘI ===============
const LOAI_BD = { khoi_tao: 'Đang đóng (khởi tạo)', tang: 'Tăng mới', tang_lai: 'Đi làm lại', dieu_chinh: 'Điều chỉnh mức lương', giam: 'Giảm hẳn (nghỉ việc)', giam_kl: 'Nghỉ không lương', giam_ts: 'Nghỉ thai sản', giam_om: 'Nghỉ ốm' };
const BD_DONG = ['khoi_tao', 'tang', 'tang_lai', 'dieu_chinh'];
const cuoiThang = t => congNgayJS(new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7), 1)).toISOString().slice(0, 10), -1);
const thangSau = (t, n = 1) => new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
const thangVN2 = t => t ? t.slice(5) + '/' + t.slice(0, 4) : '';
async function trangBHXH(el) {
  el.innerHTML = `<h1>Báo tăng / giảm BHXH</h1><div class="hang khong-in" style="margin-bottom:12px">${oThang('th', thangNay())}
    <button class="nut" id="xuat">Xuất file báo tăng/giảm (Excel)</button><button class="nut" id="khoi">Lấy danh sách đang đóng từ bảng lương</button>${co('cau_hinh') ? '<button class="nut" id="ts">Thông số</button>' : ''}</div><div id="kq"><div class="mo">Đang tải…</div></div>`;
  let d;
  const ve = () => {
    const t = d.thang, het = cuoiThang(t), dau = t + '-01';
    const bdNV = new Map(); for (const b of d.bd) (bdNV.get(b.nv_id) || bdNV.set(b.nv_id, []).get(b.nv_id)).push(b);
    const cuoi = id => (bdNV.get(id) || []).filter(b => b.tu_thang <= t).at(-1);
    const thamGia = n => { const c = cuoi(n.id); return !!c && BD_DONG.includes(c.loai); };
    const hdNV = new Map(); for (const h of d.hd) (hdNV.get(h.nv_id) || hdNV.set(h.nv_id, []).get(h.nv_id)).push(h);
    const nghiNV = new Map(); for (const x of d.nghi) { const o = nghiNV.get(x.nv_id) || {}; o[x.ma] = x.n; nghiNV.set(x.nv_id, o); }
    const conLam = n => (!n.ngay_vao || n.ngay_vao <= het) && (!n.ngay_nghi || n.ngay_nghi > dau);
    const daLap = (id, loai) => (bdNV.get(id) || []).some(b => b.loai === loai && b.tu_thang >= thangSau(t, -2));
    const goi = [];
    for (const n of d.nv) {
      const tg = thamGia(n), c = cuoi(n.id), hdM = (hdNV.get(n.id) || []).filter(h => h.tu_ngay <= het).at(-1), ng = nghiNV.get(n.id) || {};
      if (!tg && conLam(n) && !(c && ['giam_kl', 'giam_ts', 'giam_om'].includes(c.loai)) && hdM && hdM.loai !== 'thu_viec' && (!hdM.den_ngay || ngayCach(hdM.tu_ngay, hdM.den_ngay) >= 29))
        goi.push({ n, loai: 'tang', tu_thang: hdM.tu_ngay.slice(0, 7), muc: hdM.luong_cb || '', ly_do: `Hợp đồng ${LOAI_HD[hdM.loai].toLowerCase()} từ ${ngayVN(hdM.tu_ngay)}` });
      if (tg && n.ngay_nghi && n.ngay_nghi <= het && !daLap(n.id, 'giam')) { const tn = n.ngay_nghi.slice(0, 7), dl = ngayLamViec(tn + '-01', congNgayJS(n.ngay_nghi, -1)); goi.push({ n, loai: 'giam', tu_thang: dl >= 14 ? thangSau(tn) : tn, ly_do: `Nghỉ việc ngày ${ngayVN(n.ngay_nghi)}` + (dl >= 14 ? ` (đã làm ${dl} ngày, đóng hết tháng ${thangVN2(tn)})` : '') }); }
      const kl = (ng.KP || 0) + (ng.CP || 0) + (ng.BN || 0) + ((ng.KP2 || 0) + (ng.CP2 || 0)) / 2, om = ng.OM || 0;
      if (tg && !n.ngay_nghi && kl >= 14 && !daLap(n.id, 'giam_kl')) goi.push({ n, loai: 'giam_kl', tu_thang: t, ly_do: `Nghỉ không lương ${kl} ngày làm việc trong tháng` });
      if (tg && !n.ngay_nghi && om >= 14 && !daLap(n.id, 'giam_om')) goi.push({ n, loai: 'giam_om', tu_thang: t, ly_do: `Nghỉ ốm ${om} ngày làm việc trong tháng` });
      const ts = d.ts.filter(x => x.nv_id === n.id && x.tu_ngay <= het && x.den_ngay >= dau).at(-1);
      if (tg && ts && !daLap(n.id, 'giam_ts')) goi.push({ n, loai: 'giam_ts', tu_thang: ts.tu_ngay.slice(0, 7), ly_do: `Nghỉ thai sản ${ngayVN(ts.tu_ngay)} – ${ngayVN(ts.den_ngay)}` });
      if (c && ['giam_kl', 'giam_om'].includes(c.loai) && c.tu_thang < t && conLam(n) && kl < 14 && om < 14) goi.push({ n, loai: 'tang_lai', tu_thang: thangSau(c.tu_thang), muc: n.luong_bh || '', ly_do: `Đã đi làm lại sau ${LOAI_BD[c.loai].toLowerCase()} tháng ${thangVN2(c.tu_thang)}` });
      if (c && c.loai === 'giam_ts') { const tsx = d.ts.filter(x => x.nv_id === n.id).at(-1); if (tsx && tsx.den_ngay < het && conLam(n)) goi.push({ n, loai: 'tang_lai', tu_thang: congNgayJS(tsx.den_ngay, 1).slice(0, 7), muc: n.luong_bh || '', ly_do: `Hết thai sản ${ngayVN(tsx.den_ngay)}` }); }
      if (tg && hdM?.luong_cb && n.luong_bh && hdM.luong_cb !== n.luong_bh && hdM.tu_ngay.slice(0, 7) > (c?.tu_thang || '')) goi.push({ n, loai: 'dieu_chinh', tu_thang: hdM.tu_ngay.slice(0, 7), muc: hdM.luong_cb, ly_do: `HĐ mới lương ${tien(hdM.luong_cb)} (đang đóng ${tien(n.luong_bh)})` });
    }
    // đối chiếu với bảng lương
    const truNV = new Map(d.luong.map(x => [x.nv_id, x.tru_bhxh])), canh = [];
    for (const n of d.nv) {
      const tg = thamGia(n);
      if (tg && conLam(n) && n.luong_bh && n.luong_bh < d.toi_thieu_vung) canh.push([n, `Mức đóng ${tien(n.luong_bh)} thấp hơn lương tối thiểu vùng ${tien(d.toi_thieu_vung)}`]);
      if (!truNV.has(n.id)) continue;
      const tru = truNV.get(n.id);
      if (tru > 0 && !tg) canh.push([n, `Bảng lương ${thangVN2(d.thang_luong)} có trừ BHXH ${tien(tru)} nhưng chưa có trong danh sách tham gia`]);
      else if (tg && !tru) canh.push([n, `Đang tham gia BHXH nhưng bảng lương ${thangVN2(d.thang_luong)} không trừ BHXH`]);
      else if (tg && n.luong_bh && Math.abs(tru - n.luong_bh * 0.105) > 1000) canh.push([n, `Bảng lương trừ ${tien(tru)}, đúng ra 10,5% × ${tien(n.luong_bh)} = ${tien(n.luong_bh * 0.105)}`]);
    }
    const dsTG = d.nv.filter(n => thamGia(n) && conLam(n)), quy = dsTG.reduce((s, n) => s + (n.luong_bh || 0), 0);
    const bdThang = d.bd.filter(b => b.loai !== 'khoi_tao' && (b.tu_thang === t || b.trang_thai === 'can_nop'));
    const nvId = new Map(d.nv.map(n => [n.id, n]));
    ve.bdThang = bdThang; ve.nvId = nvId;
    const chuaDong = d.nv.filter(n => !thamGia(n) && conLam(n) && !(hdNV.get(n.id) || []).length && n.loai_ld !== 'thoi_vu' && n.ngay_vao && ngayCach(n.ngay_vao, het) > 60);
    $('#kq').innerHTML = `<div class="luoi" style="margin-bottom:14px">
      <div class="o-so"><div class="mo">Đang tham gia BHXH</div><div class="so-lon">${dsTG.length}</div><div class="mo">trên ${d.nv.filter(conLam).length} người đang làm</div></div>
      <div class="o-so"><div class="mo">Quỹ lương đóng BHXH</div><div class="so-lon">${trieu(quy)}</div></div>
      <div class="o-so"><div class="mo">Công ty đóng (21,5%)</div><div class="so-lon">${trieu(quy * 0.215)}</div><div class="mo">${tien(quy * 0.215)} đ</div></div>
      <div class="o-so"><div class="mo">Người lao động đóng (10,5%)</div><div class="so-lon">${trieu(quy * 0.105)}</div><div class="mo">${tien(quy * 0.105)} đ · tổng 32%: ${trieu(quy * 0.32)}</div></div>
      <div class="o-so"><div class="mo">Việc cần làm tháng ${thangVN2(t)}</div><div class="so-lon" style="color:${goi.length ? 'var(--do)' : 'var(--chinh)'}">${goi.length}</div><div class="mo">${bdThang.filter(b => b.trang_thai === 'can_nop').length} biến động chưa nộp</div></div></div>
    ${!d.bd.length ? `<div class="the" style="background:var(--vang-nhat);margin-bottom:14px"><b>Chưa có danh sách đang đóng BHXH.</b> Bấm <b>"Lấy danh sách đang đóng từ bảng lương"</b> — app lấy những người có khoản "Trừ BHXH" trong bảng lương${d.thang_luong ? ' tháng ' + thangVN2(d.thang_luong) : ''}, mức đóng = số trừ ÷ 10,5%.</div>` : ''}
    <h2>① Cần báo tháng ${thangVN2(t)} <span class="mo" style="font-weight:400;font-size:14px">(app tự phát hiện)</span></h2>
    <div class="cuon"><table><tr><th>Mã</th><th>Họ tên</th><th>Bộ phận</th><th>Phương án</th><th>Từ tháng</th><th class="so">Mức đóng</th><th>Căn cứ</th><th>${goi.length ? '<button class="nut nho chinh" id="lap-het">Lập tất cả</button>' : ''}</th></tr>
      ${goi.map((g, i) => `<tr><td>${esc(g.n.ma)}</td><td>${esc(g.n.ho_ten)}</td><td>${esc(g.n.bo_phan)}</td><td><span class="nhan ${g.loai.startsWith('giam') ? 'do' : 'xanh'}">${LOAI_BD[g.loai]}</span></td><td>${thangVN2(g.tu_thang)}</td><td class="so">${tien(g.muc)}</td><td style="font-size:13px">${esc(g.ly_do)}</td><td><button class="nut nho" data-goi="${i}">Lập</button></td></tr>`).join('')
        || '<tr><td colspan="8" class="mo">Không có việc cần báo trong tháng này</td></tr>'}</table></div>
    ${chuaDong.length ? `<details style="margin:8px 0 0"><summary class="mo" style="cursor:pointer">${chuaDong.length} người chính thức đã làm trên 2 tháng, chưa đóng BHXH và chưa có hợp đồng trong app — bấm để xem</summary>
      <p class="mo" style="font-size:13px">Người có hợp đồng lao động từ 1 tháng trở lên thuộc diện bắt buộc đóng BHXH. Nhập hợp đồng ở mục <a href="#hop-dong">Hợp đồng lao động</a> là app sẽ nhắc báo tăng.</p>
      <div style="font-size:13px">${chuaDong.map(n => `${esc(n.ma)} ${esc(n.ho_ten)} <span class="mo">(${esc(n.bo_phan)}, vào ${ngayVN(n.ngay_vao)})</span>`).join(' · ')}</div></details>` : ''}
    <h2 style="margin-top:22px">② Biến động đã lập <span class="mo" style="font-weight:400;font-size:14px">(tháng ${thangVN2(t)} + các dòng chưa nộp)</span></h2>
    <div class="hang" style="margin-bottom:8px"><button class="nut" id="da-nop">Đánh dấu đã nộp</button><button class="nut" id="chua-nop">Đánh dấu chưa nộp</button><span class="mo" style="font-size:13px">Tích chọn dòng rồi bấm. Nút "Xuất file" ở trên xuất các dòng đã chọn (không chọn = tất cả dòng chưa nộp).</span></div>
    <div class="cuon"><table><tr><th><input type="checkbox" id="chon-het"></th><th>Mã</th><th>Họ tên</th><th>Mã số BHXH</th><th>Phương án</th><th>Từ tháng</th><th class="so">Mức đóng</th><th>Lý do</th><th>Tình trạng</th><th></th></tr>
      ${bdThang.map(b => { const n = nvId.get(b.nv_id) || {}; return `<tr><td><input type="checkbox" data-chon="${b.id}"></td><td>${esc(n.ma)}</td><td>${esc(n.ho_ten)}</td><td>${n.so_bhxh ? esc(n.so_bhxh) : '<span class="nhan vang">chưa có</span>'}</td><td>${LOAI_BD[b.loai]}</td><td>${thangVN2(b.tu_thang)}</td><td class="so">${tien(b.muc_luong)}</td><td style="font-size:13px">${esc(b.ly_do || '')}</td>
        <td>${b.trang_thai === 'da_nop' ? `<span class="nhan xanh">Đã nộp ${ngayVN(b.ngay_nop)}</span>` : '<span class="nhan vang">Chưa nộp</span>'}</td><td><button class="nut nho" data-sua="${b.id}">Sửa</button></td></tr>`; }).join('') || '<tr><td colspan="10" class="mo">Chưa có</td></tr>'}</table></div>
    <h2 style="margin-top:22px">③ Đối chiếu với bảng lương${d.thang_luong ? ' tháng ' + thangVN2(d.thang_luong) : ''}</h2>
    ${canh.length ? `<div class="cuon"><table><tr><th>Mã</th><th>Họ tên</th><th>Bộ phận</th><th>Cảnh báo</th></tr>${canh.map(([n, s]) => `<tr><td>${esc(n.ma)}</td><td>${esc(n.ho_ten)}</td><td>${esc(n.bo_phan)}</td><td style="font-size:13px">${esc(s)}</td></tr>`).join('')}</table></div>` : `<p class="mo">${d.thang_luong ? 'Khớp — không có chênh lệch.' : 'Chưa có bảng lương để đối chiếu.'}</p>`}
    <details style="margin-top:22px"><summary style="cursor:pointer;font-weight:600">④ Danh sách đang tham gia (${dsTG.length} người) — bấm để mở, nhập mã số BHXH</summary>
      <div class="cuon" style="margin-top:8px"><table><tr><th>Mã</th><th>Họ tên</th><th>Bộ phận</th><th>Mã số BHXH</th><th class="so">Mức đóng</th><th class="so">NLĐ 10,5%</th><th class="so">Công ty 21,5%</th><th>Từ</th></tr>
      ${dsTG.map(n => `<tr><td>${esc(n.ma)}</td><td>${esc(n.ho_ten)}</td><td>${esc(n.bo_phan)}</td><td><input data-so="${n.id}" value="${esc(n.so_bhxh || '')}" placeholder="10 số" style="width:120px"></td><td class="so">${tien(n.luong_bh)}</td><td class="so">${tien((n.luong_bh || 0) * 0.105)}</td><td class="so">${tien((n.luong_bh || 0) * 0.215)}</td><td>${thangVN2((bdNV.get(n.id) || [])[0]?.tu_thang)}</td></tr>`).join('')}</table></div></details>`;
    $('#kq').querySelectorAll('[data-goi]').forEach(b => b.onclick = () => formBD(goi[+b.dataset.goi]));
    $('#lap-het') && ($('#lap-het').onclick = thu_(async () => {
      const thieu = goi.filter(g => ['tang', 'dieu_chinh'].includes(g.loai) && !g.muc); if (thieu.length) throw new Error(`${thieu.length} dòng chưa có mức đóng — bấm "Lập" từng dòng để nhập`);
      for (const g of goi) await api('bhxh', { nv_id: g.n.id, loai: g.loai, tu_thang: g.tu_thang, muc_luong: g.muc, ly_do: g.ly_do });
      bao(`Đã lập ${goi.length} biến động`); await tai(); }));
    $('#kq').querySelectorAll('[data-sua]').forEach(b => b.onclick = () => { const x = d.bd.find(y => y.id === +b.dataset.sua); formBD({ n: nvId.get(x.nv_id), loai: x.loai, tu_thang: x.tu_thang, muc: x.muc_luong, ly_do: x.ly_do, ghi_chu: x.ghi_chu, id: x.id }); });
    $('#chon-het').onchange = e => $('#kq').querySelectorAll('[data-chon]').forEach(c => c.checked = e.target.checked);
    const chon = () => [...$('#kq').querySelectorAll('[data-chon]:checked')].map(c => +c.dataset.chon);
    $('#da-nop').onclick = thu_(async () => { await api('bhxh/nop', { ids: chon(), da_nop: true }); bao('Đã cập nhật'); await tai(); });
    $('#chua-nop').onclick = thu_(async () => { await api('bhxh/nop', { ids: chon(), da_nop: false }); bao('Đã cập nhật'); await tai(); });
    $('#kq').querySelectorAll('[data-so]').forEach(i => i.onchange = thu_(async () => { await api('bhxh', { nv_id: +i.dataset.so, so_bhxh: i.value }); bao('Đã lưu mã số BHXH'); const n = nvId.get(+i.dataset.so); if (n) n.so_bhxh = i.value; }));
    ve.chon = chon;
  };
  const tai = async () => { d = await api('bhxh?thang=' + $('#th').value); ve(); };
  const formBD = g => hop(`<h2>${g.id ? 'Sửa' : 'Lập'} biến động BHXH — ${esc(g.n.ho_ten)}</h2><form id="f" class="form">
      <label class="o">Phương án<select name="loai">${Object.entries(LOAI_BD).map(([k, t]) => `<option value="${k}" ${g.loai === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="o">Từ tháng<input type="month" name="tu_thang" value="${g.tu_thang}"></label>
      <label class="o">Mức lương đóng BHXH (đồng)<input type="number" name="muc_luong" value="${g.muc ?? ''}"></label>
      <label class="o">Lý do / căn cứ<input name="ly_do" value="${esc(g.ly_do || '')}"></label>
      <label class="o">Ghi chú<input name="ghi_chu" value="${esc(g.ghi_chu || '')}"></label></form>
      <p class="mo" style="font-size:13px">Mức đóng thấp nhất = lương tối thiểu vùng (${tien(d.toi_thieu_vung)}đ). Nghỉ không lương hoặc nghỉ ốm từ 14 ngày làm việc trở lên trong tháng thì tháng đó không đóng.</p>
      <div class="hang"><button class="nut chinh" id="luu">Lưu</button>${g.id ? '<button class="nut do" id="xoa">Xoá</button>' : ''}<button class="nut" data-dong>Huỷ</button></div>`, p => {
    p.querySelector('#luu').onclick = thu_(async () => { await api('bhxh', { ...Object.fromEntries(new FormData(p.querySelector('#f'))), nv_id: g.n.id, id: g.id }); bao('Đã lưu'); p.remove(); await tai(); });
    p.querySelector('#xoa') && (p.querySelector('#xoa').onclick = thu_(async () => { if (!confirm('Xoá dòng này?')) return; await api('bhxh', { id: g.id, xoa: 1 }); p.remove(); await tai(); }));
  });
  $('#xuat').onclick = () => {
    const ids = ve.chon(), ds = ids.length ? ve.bdThang.filter(b => ids.includes(b.id)) : ve.bdThang.filter(b => b.trang_thai === 'can_nop');
    if (!ds.length) return bao('Không có dòng nào để xuất', true);
    xuatExcel(`bao-tang-giam-bhxh-${d.thang}.xlsx`, [['DANH SÁCH LAO ĐỘNG THAM GIA BHXH, BHYT, BHTN (báo tăng/giảm) — tháng ' + thangVN2(d.thang)], [CTY], [],
      ['STT', 'Họ và tên', 'Mã số BHXH', 'Ngày sinh', 'Giới tính', 'Số CCCD', 'Chức vụ, chức danh nghề', 'Mức lương đóng', 'Từ tháng', 'Phương án', 'Lý do / ghi chú'],
      ...ds.map((b, i) => { const n = ve.nvId.get(b.nv_id) || {}; return [i + 1, n.ho_ten, n.so_bhxh || '', ngayVN(n.ngay_sinh), n.gioi_tinh || '', n.cccd || '', n.chuc_vu || ('Công nhân ' + (n.bo_phan || '')), b.muc_luong || '', thangVN2(b.tu_thang), LOAI_BD[b.loai], [b.ly_do, b.ghi_chu].filter(Boolean).join('; ')]; })]);
  };
  $('#khoi').onclick = thu_(async () => {
    if (!d.thang_luong) throw new Error('Chưa có bảng lương nào để lấy');
    if (!confirm(`Lấy những người có "Trừ BHXH" trong bảng lương tháng ${thangVN2(d.thang_luong)} làm danh sách đang đóng? (Người đã có trong danh sách sẽ không bị đổi)`)) return;
    const r = await api('bhxh/khoi-tao', { thang: d.thang_luong }); bao(`Đã thêm ${r.so} người`); await tai();
  });
  $('#ts') && ($('#ts').onclick = () => hop(`<h2>Thông số BHXH</h2><form id="f" class="form">
      <label class="o">Lương tối thiểu vùng (đồng/tháng)<input type="number" name="luong_toi_thieu_vung" value="${d.toi_thieu_vung}"></label>
      <label class="o">Lương cơ sở (đồng/tháng)<input type="number" name="luong_co_so" value="${d.luong_co_so}"></label></form>
      <p class="mo" style="font-size:13px">⚠️ Hai mức này Nhà nước điều chỉnh theo từng thời kỳ. Kiểm tra mức đang áp dụng cho vùng của nhà máy và sửa lại cho đúng.</p>
      <div class="hang"><button class="nut chinh" id="luu">Lưu</button><button class="nut" data-dong>Huỷ</button></div>`, p => {
    p.querySelector('#luu').onclick = thu_(async () => { const f = Object.fromEntries(new FormData(p.querySelector('#f'))); await api('cau-hinh', { luong_toi_thieu_vung: +f.luong_toi_thieu_vung, luong_co_so: +f.luong_co_so }); bao('Đã lưu'); p.remove(); await tai(); });
  }));
  $('#th').onchange = thu_(tai);
  await tai();
}

// ----- chế độ ốm đau, thai sản -----
const LOAI_CD = { om: 'Ốm đau (bản thân)', con_om: 'Con ốm', thai_san: 'Thai sản – sinh con', kham_thai: 'Khám thai', duong_suc: 'Dưỡng sức sau ốm/thai sản' };
const TT_CD = { cho_nop: ['Chờ nộp', 'vang'], da_nop: ['Đã nộp', 'xanh'], da_nhan: ['Đã nhận tiền', 'xanh'] };
const ngayLamViec = (a, b) => { let n = 0; for (let g = a; g <= b; g = congNgayJS(g, 1)) if (thu(g) !== 'CN') n++; return n; };
function tienCheDo(loai, muc, soNgay, lcs, soCon) {
  muc = +muc || 0; soNgay = +soNgay || 0;
  if (loai === 'om' || loai === 'con_om') return Math.round(muc / 24 * soNgay * 0.75);
  if (loai === 'kham_thai') return Math.round(muc / 24 * soNgay);
  if (loai === 'thai_san') return Math.round(muc * soNgay / 30 + 2 * lcs * (+soCon || 1));
  if (loai === 'duong_suc') return Math.round(0.3 * lcs * soNgay);
  return 0;
}
async function trangCheDo(el) {
  const namNay = +thangNay().slice(0, 4);
  el.innerHTML = `<h1>Chế độ ốm đau, thai sản</h1><div class="hang khong-in" style="margin-bottom:12px"><select id="nam">${[0, 1, 2].map(i => `<option>${namNay - i}</option>`).join('')}</select>
    <select id="tt"><option value="">Mọi tình trạng</option>${Object.entries(TT_CD).map(([k, [t]]) => `<option value="${k}">${t}</option>`).join('')}</select>
    <button class="nut chinh" id="moi">+ Lập hồ sơ</button><button class="nut" id="xuat">Xuất danh sách đề nghị (Excel)</button></div><div id="kq"><div class="mo">Đang tải…</div></div>`;
  let d;
  const ve = () => {
    const tt = $('#tt').value, ds = d.rows.filter(r => !tt || r.trang_thai === tt), nvId = new Map(d.nv.map(n => [n.id, n]));
    const phu = (id, g) => d.rows.some(r => r.nv_id === id && ['om', 'con_om'].includes(r.loai) && r.tu_ngay <= g && r.den_ngay >= g);
    const omNV = new Map(); for (const x of d.om) if (!phu(x.nv_id, x.ngay)) (omNV.get(x.nv_id) || omNV.set(x.nv_id, []).get(x.nv_id)).push(x.ngay);
    const dungNam = new Map(); for (const r of d.rows) if (r.loai === 'om' && r.tu_ngay.startsWith(d.nam)) dungNam.set(r.nv_id, (dungNam.get(r.nv_id) || 0) + (r.so_ngay || 0));
    const toiDa = n => { const nam = n.ngay_dong_bh ? ngayCach(n.ngay_dong_bh, d.hom_nay) / 365 : 0; return nam >= 30 ? 60 : nam >= 15 ? 40 : 30; };
    const dangTS = d.rows.filter(r => r.loai === 'thai_san' && r.tu_ngay <= d.hom_nay && r.den_ngay >= d.hom_nay);
    const choNhan = d.rows.filter(r => r.trang_thai !== 'da_nhan').reduce((s, r) => s + (r.tien_du_kien || 0), 0);
    ve.ds = ds;
    $('#kq').innerHTML = `<div class="luoi" style="margin-bottom:14px">
      <div class="o-so"><div class="mo">Hồ sơ năm ${d.nam}</div><div class="so-lon">${d.rows.length}</div><div class="mo">${d.rows.filter(r => r.trang_thai === 'cho_nop').length} chờ nộp</div></div>
      <div class="o-so"><div class="mo">Ngày ốm đã lập hồ sơ</div><div class="so-lon">${[...dungNam.values()].reduce((s, x) => s + x, 0)}</div></div>
      <div class="o-so"><div class="mo">Tiền BHXH chưa nhận (dự kiến)</div><div class="so-lon">${trieu(choNhan)}</div><div class="mo">${tien(choNhan)} đ</div></div>
      <div class="o-so"><div class="mo">Đang nghỉ thai sản</div><div class="so-lon">${dangTS.length}</div><div class="mo">${dangTS.map(r => `${esc(r.ho_ten)} → đi làm ${ngayVN(congNgayJS(r.den_ngay, 1))}`).join('<br>')}</div></div></div>
    ${omNV.size ? `<div class="the" style="background:var(--vang-nhat);margin-bottom:14px"><b>Ngày ốm (OM) trong chấm công chưa lập hồ sơ:</b>
      <div style="margin-top:6px">${[...omNV].map(([id, ng]) => { const n = nvId.get(id) || {}; return `<div class="hang" style="gap:8px;margin:4px 0"><span>${esc(n.ma)} ${esc(n.ho_ten)}: ${ng.length} ngày (${ng.map(g => g.slice(8) + '/' + g.slice(5, 7)).join(', ')})</span><button class="nut nho" data-om="${id}">Lập hồ sơ</button></div>`; }).join('')}</div>
      <p class="mo" style="font-size:13px;margin:6px 0 0">Cần giấy chứng nhận nghỉ việc hưởng BHXH (hoặc giấy ra viện) của cơ sở khám chữa bệnh mới được hưởng.</p></div>` : ''}
    <div class="cuon"><table><tr><th><input type="checkbox" id="chon-het"></th><th>Mã</th><th>Họ tên</th><th>Chế độ</th><th>Từ – đến</th><th class="so">Số ngày</th><th>Seri giấy</th><th class="so">Tiền dự kiến</th><th>Đợt</th><th>Tình trạng</th><th></th></tr>
      ${ds.map(r => { const n = nvId.get(r.nv_id) || {}, vuot = r.loai === 'om' && (dungNam.get(r.nv_id) || 0) > toiDa(n);
        return `<tr><td><input type="checkbox" data-chon="${r.id}"></td><td>${esc(r.ma)}</td><td>${esc(r.ho_ten)}</td><td>${LOAI_CD[r.loai]}${vuot ? ` <span class="nhan do">vượt ${toiDa(n)} ngày/năm</span>` : ''}</td>
        <td>${ngayVN(r.tu_ngay)} – ${ngayVN(r.den_ngay)}</td><td class="so">${so(r.so_ngay)}</td><td>${esc(r.seri || '')}</td><td class="so">${tien(r.tien_du_kien)}</td><td>${thangVN2(r.dot)}</td>
        <td><span class="nhan ${TT_CD[r.trang_thai][1]}">${TT_CD[r.trang_thai][0]}</span></td><td><button class="nut nho" data-sua="${r.id}">Sửa</button></td></tr>`; }).join('') || '<tr><td colspan="11" class="mo">Chưa có hồ sơ</td></tr>'}</table></div>
    <div class="hang" style="margin-top:8px">${Object.entries(TT_CD).map(([k, [t]]) => `<button class="nut nho" data-tt="${k}">→ ${t}</button>`).join('')}<span class="mo" style="font-size:13px">Tích chọn rồi bấm để đổi tình trạng</span></div>
    <p class="mo" style="font-size:13px">Cách tính tiền dự kiến (sửa được trong từng hồ sơ): ốm đau, con ốm = 75% × mức đóng ÷ 24 × số ngày · khám thai = 100% × mức đóng ÷ 24 × số ngày ·
      sinh con = 100% × mức đóng × số tháng nghỉ + trợ cấp một lần 2 × lương cơ sở mỗi con · dưỡng sức = 30% × lương cơ sở × số ngày. Ốm đau tối đa 30 ngày/năm (đóng dưới 15 năm), 40 ngày (15–30 năm), 60 ngày (từ 30 năm);
      làm nghề nặng nhọc, độc hại được thêm ngày. ⚠️ Tính theo Luật BHXH 2024 (hiệu lực 01/7/2025). Số tiền chính thức do cơ quan BHXH duyệt.</p>`;
    $('#kq').querySelectorAll('[data-sua]').forEach(b => b.onclick = () => form(d.rows.find(r => r.id === +b.dataset.sua)));
    $('#kq').querySelectorAll('[data-om]').forEach(b => b.onclick = () => { const id = +b.dataset.om, ng = omNV.get(id); form({ nv_id: id, loai: 'om', tu_ngay: ng[0], den_ngay: ng.at(-1), so_ngay: ng.length, moi: true }); });
    $('#chon-het').onchange = e => $('#kq').querySelectorAll('[data-chon]').forEach(c => c.checked = e.target.checked);
    $('#kq').querySelectorAll('[data-tt]').forEach(b => b.onclick = thu_(async () => { const ids = [...$('#kq').querySelectorAll('[data-chon]:checked')].map(c => +c.dataset.chon); await api('che-do', { ids, trang_thai: b.dataset.tt }); bao('Đã cập nhật'); await tai(); }));
  };
  const tai = async () => { d = await api('che-do?nam=' + $('#nam').value); ve(); };
  const form = (r = {}) => {
    const nvId = new Map(d.nv.map(n => [n.id, n]));
    hop(`<h2>${r.id ? 'Sửa hồ sơ' : 'Lập hồ sơ'} chế độ BHXH</h2><form id="f" class="form">
      <label class="o">Nhân viên<select name="nv_id" ${r.id ? 'disabled' : ''}><option value="">— chọn —</option>${d.nv.map(n => `<option value="${n.id}" ${r.nv_id === n.id ? 'selected' : ''}>${esc(n.ma + ' – ' + n.ho_ten)}${n.luong_bh ? '' : ' (chưa có mức đóng)'}</option>`).join('')}</select></label>
      <label class="o">Chế độ<select name="loai">${Object.entries(LOAI_CD).map(([k, t]) => `<option value="${k}" ${(r.loai || 'om') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="o">Từ ngày<input type="date" name="tu_ngay" value="${r.tu_ngay || ''}"></label>
      <label class="o">Đến ngày<input type="date" name="den_ngay" value="${r.den_ngay || ''}"><span class="hang" style="gap:4px;margin-top:4px" id="ts6"><button type="button" class="nut nho">+ 6 tháng (sinh con)</button></span></label>
      <label class="o">Số ngày hưởng<input type="number" step="0.5" name="so_ngay" value="${r.so_ngay ?? ''}"></label>
      <label class="o">Seri giấy chứng nhận / giấy ra viện<input name="seri" value="${esc(r.seri || '')}"></label>
      <label class="o" id="o-sinh">Ngày sinh con<input type="date" name="ngay_sinh_con" value="${r.ngay_sinh_con || ''}"></label>
      <label class="o" id="o-con">Số con<input type="number" name="so_con" value="${r.so_con || 1}"></label>
      <label class="o">Mức lương đóng BHXH (bình quân)<input type="number" name="muc_luong" value="${r.muc_luong ?? ''}"></label>
      <label class="o">Tiền dự kiến (tự tính, sửa được)<input type="number" name="tien_du_kien" value="${r.tien_du_kien ?? ''}"></label>
      <label class="o">Đợt nộp (tháng)<input type="month" name="dot" value="${r.dot || ''}"></label>
      <label class="o">Ghi chú<input name="ghi_chu" value="${esc(r.ghi_chu || '')}"></label></form>
      <p class="mo" style="font-size:13px" id="nhac"></p>
      <div class="hang"><button class="nut chinh" id="luu">Lưu</button>${r.id ? '<button class="nut do" id="xoa">Xoá</button>' : ''}<button class="nut" data-dong>Huỷ</button></div>`, p => {
      const f = p.querySelector('#f'), nhac = p.querySelector('#nhac');
      const tinh = tuDong => {
        const l = f.loai.value, ts = l === 'thai_san';
        p.querySelector('#o-sinh').style.display = p.querySelector('#o-con').style.display = p.querySelector('#ts6').style.display = ts ? '' : 'none';
        const n = nvId.get(+f.nv_id.value);
        if (tuDong && n && !f.muc_luong.value && n.luong_bh) f.muc_luong.value = n.luong_bh;
        if (tuDong === 'ngay' && f.tu_ngay.value && f.den_ngay.value && f.den_ngay.value >= f.tu_ngay.value) f.so_ngay.value = ts ? ngayCach(f.tu_ngay.value, f.den_ngay.value) + 1 : ngayLamViec(f.tu_ngay.value, f.den_ngay.value);
        if (tuDong && f.den_ngay.value && !f.dot.value) f.dot.value = f.den_ngay.value.slice(0, 7);
        if (tuDong) f.tien_du_kien.value = tienCheDo(l, f.muc_luong.value, f.so_ngay.value, d.luong_co_so, f.so_con.value) || '';
        nhac.textContent = ts ? 'Sinh con: nghỉ 6 tháng (sinh đôi trở lên thêm 1 tháng mỗi con). Cần giấy khai sinh hoặc trích lục khai sinh của con. Trong thời gian nghỉ phải báo giảm BHXH (app tự nhắc ở trang Báo tăng/giảm).'
          : l === 'om' ? 'Ốm đau: tính ngày làm việc, không tính Chủ nhật, lễ, Tết. Cần giấy chứng nhận nghỉ việc hưởng BHXH hoặc giấy ra viện.' : l === 'con_om' ? 'Con dưới 7 tuổi ốm: tối đa 20 ngày/năm (con dưới 3 tuổi), 15 ngày/năm (con 3–7 tuổi).' : '';
      };
      ['loai', 'tu_ngay', 'den_ngay'].forEach(k => f[k].addEventListener('change', () => tinh('ngay')));
      ['nv_id', 'so_ngay', 'muc_luong', 'so_con'].forEach(k => f[k].addEventListener('change', () => tinh(true)));
      p.querySelector('#ts6 button').onclick = () => { if (f.tu_ngay.value) { const x = new Date(f.tu_ngay.value + 'T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + 6); x.setUTCDate(x.getUTCDate() - 1); f.den_ngay.value = x.toISOString().slice(0, 10); tinh('ngay'); } };
      tinh(r.id ? false : true);
      p.querySelector('#luu').onclick = thu_(async () => { const v = Object.fromEntries(new FormData(f)); if (r.id) { v.id = r.id; v.nv_id = r.nv_id; } if (!v.nv_id) throw new Error('Chọn nhân viên'); await api('che-do', v); bao('Đã lưu'); p.remove(); await tai(); });
      p.querySelector('#xoa') && (p.querySelector('#xoa').onclick = thu_(async () => { if (!confirm('Xoá hồ sơ này?')) return; await api('che-do', { id: r.id, xoa: 1 }); p.remove(); await tai(); }));
    });
  };
  $('#moi').onclick = () => form();
  $('#xuat').onclick = () => {
    const ids = [...$('#kq').querySelectorAll('[data-chon]:checked')].map(c => +c.dataset.chon), ds = ids.length ? ve.ds.filter(r => ids.includes(r.id)) : ve.ds.filter(r => r.trang_thai === 'cho_nop');
    if (!ds.length) return bao('Không có hồ sơ để xuất', true);
    xuatExcel(`de-nghi-che-do-bhxh-${d.nam}.xlsx`, [['DANH SÁCH ĐỀ NGHỊ GIẢI QUYẾT HƯỞNG CHẾ ĐỘ ỐM ĐAU, THAI SẢN, DƯỠNG SỨC'], [CTY], [],
      ['STT', 'Họ và tên', 'Mã số BHXH', 'Số CCCD', 'Chế độ', 'Từ ngày', 'Đến ngày', 'Số ngày', 'Seri giấy CN / ra viện', 'Ngày sinh con', 'Số con', 'Mức lương đóng', 'Tiền dự kiến', 'Đợt', 'Ghi chú'],
      ...ds.map((r, i) => [i + 1, r.ho_ten, r.so_bhxh || '', r.cccd || '', LOAI_CD[r.loai], ngayVN(r.tu_ngay), ngayVN(r.den_ngay), r.so_ngay, r.seri || '', ngayVN(r.ngay_sinh_con), r.so_con || '', r.muc_luong || '', r.tien_du_kien || '', thangVN2(r.dot), r.ghi_chu || ''])]);
  };
  $('#nam').onchange = $('#tt').onchange = thu_(tai);
  await tai();
}

// ----- tài khoản & phân quyền -----
const VAI_MO = {
  giam_doc: ['Toàn quyền', 'Mọi việc · giao vai trò Nhân sự/Kế toán · duyệt & phát hành phiếu lương · xem nhật ký thao tác'],
  quan_ly_xuong: ['Quản đốc toàn xưởng', 'Toàn quyền sau Giám đốc: hồ sơ NV · chấm công & sửa công · lương · cơm · phép · thiết bị · cài đặt · giao vai trò Nhân sự/Kế toán. Riêng Giám đốc: phát hành phiếu lương, xem nhật ký'],
  nhan_su: ['Phòng HCNS', 'Hồ sơ NV · chấm công & sửa công · nhập máy MITA · duyệt phép · cơm · máy tính bảng · cài đặt. Không xem lương'],
  ke_toan: ['Phòng Kế toán', 'Xem công & cơm · nhập bảng lương · gửi GĐ duyệt · in phiếu lương · trả lời thắc mắc lương. Không sửa công'],
  quan_ly: ['Tổ trưởng / Quản đốc', 'Chỉ bộ phận được giao: điểm danh · báo cơm · đặt cơm thay NV · tăng ca · duyệt phép · quân số · xem bảng công. Không xem lương, CCCD'],
  nhan_vien: ['Công nhân, nhân viên', 'Chỉ dữ liệu của mình: đặt cơm · xem công · xem phiếu lương · xin phép · chấm công điện thoại (nếu bật)'],
};
const VAI_QT = ['giam_doc', 'quan_ly_xuong', 'nhan_su', 'ke_toan'];
const TEN_QUYEN = {
  ns_xem: 'Xem hồ sơ nhân viên', ns_sua: 'Sửa hồ sơ, nhập nhân viên', tk_sua: 'Cấp tài khoản & phân quyền',
  cong_xem: 'Xem chấm công, điểm danh, quân số', cong_sua: 'Sửa công, nhập file MITA', phep_duyet: 'Duyệt nghỉ phép',
  com_xem: 'Xem cơm, bảng cơm', com_sua: 'Báo / sửa cơm thay nhân viên', luong_xem: 'Xem bảng lương, thắc mắc lương', luong_sua: 'Nhập / sửa bảng lương',
  tb_gui: 'Gửi thông báo', kiosk: 'Kết nối máy chấm công', cau_hinh: 'Cài đặt hệ thống',
};
const pvChu = x => { const pv = JSON.parse(x.pham_vi || '[]'); return pv.includes('*') ? 'Toàn công ty' : pv.join(', '); };
async function trangTaiKhoan(el) {
  el.innerHTML = `<h1>Tài khoản & phân quyền</h1>
   <details class="the khong-in"><summary style="cursor:pointer;font-weight:600">Mỗi vai trò được làm gì?</summary><div class="cuon" style="margin-top:10px"><table>${Object.entries(VAI_MO).map(([k, [ai, lam]]) => `<tr><td style="white-space:nowrap"><b>${VAI[k]}</b><div class="mo">${ai}</div></td><td>${lam}</td></tr>`).join('')}</table></div>
   <p class="mo" style="margin-bottom:0">Chỉ Giám đốc và Quản lý xưởng vào được trang này. Giám đốc giao mọi vai trò; Quản lý xưởng giao được Nhân sự, Kế toán, Quản lý bộ phận và Nhân viên. Mọi thay đổi được ghi nhật ký.</p></details>
   <div class="hang khong-in" style="margin-bottom:12px"><input id="tim" placeholder="Tìm mã, tên…"><select id="loc"><option value="qt">Tài khoản quản lý & quản trị</option><option value="">Tất cả nhân viên</option><option value="chua">Chưa kích hoạt</option></select>${await oBoPhan('bp')}<span class="gian"></span>
   <button class="nut chinh" id="cap">+ Cấp tài khoản / giao quyền</button><button class="nut" id="in-kh">In phiếu kích hoạt</button><button class="nut" id="qr-app">Mã QR vào app</button><button class="nut" id="in-hd">In hướng dẫn cài app</button></div><div id="kq"></div>`;
  let ds = [];
  const loc = () => { const t = $('#tim').value.toLowerCase(), k = $('#loc').value; return ds.filter(x => (!t || (x.ma + ' ' + x.ho_ten).toLowerCase().includes(t)) && (k !== 'qt' || x.vai_tro !== 'nhan_vien') && (k !== 'chua' || !x.da_kich_hoat)); };
  const ve = () => {
    const l = loc(); l.sort((a, b) => Object.keys(VAI).indexOf(a.vai_tro) - Object.keys(VAI).indexOf(b.vai_tro) || a.ma.localeCompare(b.ma));
    $('#kq').innerHTML = `<div class="mo" style="margin-bottom:6px">${l.length} người</div><div class="cuon"><table><tr><th>Mã</th><th>Họ tên</th><th>Bộ phận</th><th>Vai trò</th><th>Phạm vi quản lý</th><th>Tài khoản</th><th></th></tr>
     ${l.map(x => `<tr><td>${esc(x.ma)}</td><td>${esc(x.ho_ten)}</td><td>${esc(x.bo_phan || '')}</td><td><span class="nhan ${x.vai_tro === 'nhan_vien' ? '' : VAI_QT.includes(x.vai_tro) ? 'do' : 'lam'}">${esc(VAI[x.vai_tro])}</span>${JSON.parse(x.quyen_them || '[]').length ? ` <span class="nhan vang" title="${esc(JSON.parse(x.quyen_them).map(q => TEN_QUYEN[q] || q).join(', '))}">+${JSON.parse(x.quyen_them).length} quyền kiêm</span>` : ''}</td>
       <td>${x.vai_tro === 'quan_ly' ? (esc(pvChu(x)) || '<span class="nhan vang">Chưa giao bộ phận</span>') : x.vai_tro === 'nhan_vien' ? '' : '<span class="mo">Toàn công ty</span>'}</td>
       <td>${x.da_kich_hoat ? '<span class="nhan xanh">Đang dùng</span>' : x.ma_kich_hoat ? `Mã kích hoạt: <b>${esc(x.ma_kich_hoat)}</b>` : '<span class="nhan">Chưa cấp</span>'}</td>
       <td><button class="nut nho" data-pq="${x.id}">Phân quyền</button></td></tr>`).join('') || '<tr><td colspan="7" class="mo">Không có ai</td></tr>'}</table></div>`;
    $('#kq').querySelectorAll('[data-pq]').forEach(b => b.onclick = () => phanQuyen(ds.find(x => x.id === +b.dataset.pq), tai));
  };
  const tai = async () => { ds = await api(`nhan-vien?bo_phan=${encodeURIComponent($('#bp').value)}`); ve(); };
  $('#tim').oninput = $('#loc').onchange = ve; $('#bp').onchange = thu_(tai);
  $('#cap').onclick = thu_(async () => {
    const tat = await api('nhan-vien');
    hop(`<h2>Cấp tài khoản / giao quyền</h2><p class="mo" style="margin-top:0">Chọn người trong danh sách nhân viên. Người chưa có (ví dụ kế toán thuê ngoài) thì thêm ở <a href="#nhan-vien" data-dong>Hồ sơ nhân viên → + Thêm</a> trước.</p>
      <input id="chon" list="ds-nv" placeholder="Gõ mã hoặc tên…" style="width:100%"><datalist id="ds-nv">${tat.map(x => `<option value="${esc(x.ma)} – ${esc(x.ho_ten)}">${esc(x.bo_phan || '')}</option>`).join('')}</datalist>
      <div class="hang" style="margin-top:12px"><button class="nut chinh" id="tiep">Tiếp</button><button class="nut" data-dong>Hủy</button></div>`, d => {
      d.querySelector('#chon').focus();
      d.querySelector('#tiep').onclick = () => { const ma = d.querySelector('#chon').value.split(' – ')[0].trim(), nv = tat.find(x => x.ma === ma); if (!nv) return bao('Chọn một người trong danh sách', true); d.remove(); phanQuyen(nv, tai); };
    });
  });
  $('#in-hd').onclick = inHuongDanCai; $('#qr-app').onclick = hienQR;
  $('#in-kh').onclick = () => {
    const l = loc().filter(x => !x.da_kich_hoat && x.ma_kich_hoat); if (!l.length) return bao('Không có ai đang chờ kích hoạt trong danh sách đang lọc', true);
    inPhieuKichHoat(l);
  };
  await tai();
}
function phanQuyen(nv, xong) {
  const laGD = TOI.vai_tro === 'giam_doc', pv = JSON.parse(nv.pham_vi || '[]');
  const cao = laGD ? [] : TOI.vai_tro === 'quan_ly_xuong' ? ['giam_doc', 'quan_ly_xuong'] : VAI_QT;
  const duocGiao = k => !cao.includes(k) && !cao.includes(nv.vai_tro);
  hop(`<h2>${esc(nv.ma)} – ${esc(nv.ho_ten)}</h2><div class="mo" style="margin:-6px 0 12px">${esc(nv.bo_phan || '')} · ${nv.da_kich_hoat ? 'Tài khoản đang dùng' : nv.ma_kich_hoat ? 'Chờ kích hoạt, mã ' + esc(nv.ma_kich_hoat) : 'Chưa cấp tài khoản'}</div>
   <form id="pq"><div style="display:grid;gap:8px">${Object.entries(VAI_MO).map(([k, [ai, lam]]) => `<label class="the" style="margin:0;padding:10px 12px;display:flex;gap:10px;cursor:pointer;${duocGiao(k) ? '' : 'opacity:.45'}"><input type="radio" name="vai_tro" value="${k}" ${nv.vai_tro === k ? 'checked' : ''} ${duocGiao(k) ? '' : 'disabled'}><span><b>${VAI[k]}</b> <span class="mo">· ${ai}</span><div class="mo">${lam}</div></span></label>`).join('')}</div>
   <div id="khung-pv" class="the" style="margin-top:10px"><b>Bộ phận được quản lý</b><div class="mo">Quản lý chỉ thấy và thao tác trên nhân viên của các bộ phận được tích.</div><label style="display:block;margin-top:6px"><input type="checkbox" name="pv_tat" ${pv.includes('*') ? 'checked' : ''}> <b>Toàn công ty</b> (mọi bộ phận)</label><div id="ds-bp" class="luoi" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr));margin-top:8px">Đang tải…</div></div>
   <div id="khung-q" class="the" style="margin-top:10px"><b>Quyền kiêm nhiệm</b> <span class="mo">— một người nhiều quyền</span><div class="mo">Tick thêm quyền ngoài vai trò chính. Ô đã tick sẵn và mờ là quyền vai trò chính đã có.</div>
    <div class="hang" style="margin:8px 0;gap:6px"><span class="mo">Tick nhanh:</span>${['nhan_su', 'ke_toan', 'quan_ly_xuong'].map(k => `<button type="button" class="nut nho" data-kiem="${k}">Kiêm ${esc(VAI[k])}</button>`).join('')}<button type="button" class="nut nho" data-kiem="">Bỏ hết</button></div>
    <div class="luoi" style="grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:4px 12px">${Object.entries(TEN_QUYEN).map(([k, t]) => `<label class="o-q"><input type="checkbox" name="qt" value="${k}" ${JSON.parse(nv.quyen_them || '[]').includes(k) ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</div>
    <div class="mo" id="q-ghi" style="margin-top:6px"></div></div>
   <div style="margin-top:10px;display:grid;gap:6px"><label><input type="checkbox" name="cho_cham_dt" ${nv.cho_cham_dt ? 'checked' : ''}> Được chấm công bằng điện thoại</label><label><input type="checkbox" name="cham_ngoai" ${nv.cham_ngoai ? 'checked' : ''}> Được chấm ngoài công ty (GPS, chờ duyệt)</label></div></form>
   <div class="hang" style="margin-top:14px"><button class="nut chinh" id="luu">Lưu phân quyền</button><button class="nut" id="cap">${nv.ma_kich_hoat || nv.da_kich_hoat ? 'Cấp lại mã kích hoạt' : 'Cấp mã kích hoạt'}</button>${nv.may_dt ? '<button class="nut" id="go">Gỡ điện thoại đã gắn</button>' : ''}<span class="gian"></span><button class="nut" data-dong>Đóng</button></div>`, async d => {
    const q = s => d.querySelector(s), f = q('#pq');
    const toiCo = k => co(k), daChon = new Set(JSON.parse(nv.quyen_them || '[]'));
    const vaiCo = k => { const v = VAI_Q[f.vai_tro.value] || []; return v.includes('*') || v.includes(k); };
    const hienPV = () => {
      const vai = f.vai_tro.value;
      q('#khung-pv').classList.toggle('an', vai !== 'quan_ly');
      q('#ds-bp').classList.toggle('an', f.pv_tat.checked);
      const khongKiem = vai === 'nhan_vien' || vai === 'giam_doc' || (vai === 'quan_ly' && !f.pv_tat.checked);
      q('#q-ghi').textContent = vai === 'nhan_vien' ? 'Nhân viên thường (đăng nhập bằng PIN) không kiêm quyền quản lý — đổi vai trò chính sang Quản lý bộ phận trở lên.' : vai === 'giam_doc' ? 'Giám đốc đã có toàn quyền.' : khongKiem ? 'Quản lý bộ phận muốn kiêm quyền thì tích "Toàn công ty" ở trên (lương, sửa công, cài đặt… áp dụng cho cả công ty).' : '';
      f.querySelectorAll('[name=qt]').forEach(c => {
        const coSan = vaiCo(c.value);
        c.checked = coSan || (!khongKiem && daChon.has(c.value));
        c.disabled = coSan || khongKiem || !toiCo(c.value);
        c.parentElement.style.opacity = c.disabled ? '.5' : '';
      });
      q('#khung-q').querySelectorAll('[data-kiem]').forEach(b => b.disabled = khongKiem);
    };
    f.querySelectorAll('[name=qt]').forEach(c => c.onchange = () => c.checked ? daChon.add(c.value) : daChon.delete(c.value));
    q('#khung-q').querySelectorAll('[data-kiem]').forEach(b => b.onclick = () => {
      if (!b.dataset.kiem) daChon.clear(); else (VAI_Q[b.dataset.kiem] || []).forEach(k => toiCo(k) && !vaiCo(k) && daChon.add(k));
      hienPV();
    });
    f.querySelectorAll('[name=vai_tro]').forEach(r => r.onchange = hienPV); f.pv_tat.onchange = hienPV; hienPV();
    const bp = await api('bo-phan'); q('#ds-bp').innerHTML = bp.map(b => `<label><input type="checkbox" name="pv" value="${esc(b.bo_phan)}" ${pv.includes(b.bo_phan) ? 'checked' : ''}> ${esc(b.bo_phan)} <span class="mo">(${b.so})</span></label>`).join('');
    const gui = async them => {
      const vai = f.vai_tro.value, chon = f.pv_tat.checked ? ['*'] : [...f.querySelectorAll('[name=pv]:checked')].map(x => x.value);
      const quyen_them = vai === 'nhan_vien' || vai === 'giam_doc' || (vai === 'quan_ly' && !f.pv_tat.checked) ? [] : [...daChon].filter(k => !vaiCo(k));
      if (vai === 'quan_ly' && !chon.length) throw new Error('Tích ít nhất một bộ phận cho Quản lý');
      if (vai !== nv.vai_tro && (vai === 'nhan_vien') !== (nv.vai_tro === 'nhan_vien') && nv.da_kich_hoat && !confirm(`Đổi giữa nhân viên và quản trị thì ${nv.ho_ten} phải kích hoạt lại (PIN ↔ mật khẩu). Tiếp tục?`)) return;
      const r = await api('nhan-vien/tai-khoan', { id: nv.id, vai_tro: vai, pham_vi: vai === 'quan_ly' ? chon : [], quyen_them, cho_cham_dt: f.cho_cham_dt.checked, cham_ngoai: f.cham_ngoai.checked, ...them });
      d.remove(); bao('Đã lưu'); await xong();
      if (r.ma_kich_hoat) { const moi = { ...nv, vai_tro: vai, ma_kich_hoat: r.ma_kich_hoat };
        hop(`<h2>Mã kích hoạt cho ${esc(nv.ho_ten)}</h2><p>Mã NV: <b>${esc(nv.ma)}</b> · Mã kích hoạt: <span class="so-lon">${r.ma_kich_hoat}</span></p><p class="mo">Người này vào ${esc(location.origin)} → tab <b>Lần đầu sử dụng</b> → nhập mã NV + mã kích hoạt → tự đặt ${vai === 'nhan_vien' ? 'PIN 6 số' : 'mật khẩu (≥ 8 ký tự)'}.</p>
          <div class="hang"><button class="nut chinh" id="in1">In phiếu</button><button class="nut" data-dong>Đóng</button></div>`, h => h.querySelector('#in1').onclick = () => inPhieuKichHoat([moi])); }
    };
    q('#luu').onclick = thu_(() => gui({}));
    q('#cap').onclick = thu_(() => (!nv.da_kich_hoat || confirm('Mật khẩu hiện tại của người này sẽ mất hiệu lực. Tiếp tục?')) && gui({ cap_lai: true }));
    q('#go') && (q('#go').onclick = thu_(() => gui({ go_may: true })));
  });
}
function inPhieuKichHoat(ds) {
  const w = open('', '_blank'), url = location.origin;
  const anh = x => { const q = qrcode(0, 'M'); q.addData(`${url}/#kh=${encodeURIComponent(x.ma)}.${x.ma_kich_hoat}`); q.make(); return q.createDataURL(3, 0); };
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Phiếu kích hoạt tài khoản</title><style>body{font-family:system-ui;margin:8mm}.l{display:grid;grid-template-columns:1fr 1fr;gap:4mm}.t{border:1px dashed #555;padding:4mm;display:flex;gap:4mm;break-inside:avoid;font-size:12px}.t b.m{font-size:20px;letter-spacing:2px}img{width:26mm;height:26mm}</style><div class="l">${ds.map(x => `<div class="t"><img src="${anh(x)}"><div><div>${esc(CTY)}</div><div style="font-size:14px;font-weight:700">${esc(x.ho_ten)}</div><div>Mã NV: <b>${esc(x.ma)}</b> · ${esc(VAI[x.vai_tro])}</div><div>Mã kích hoạt: <b class="m">${esc(x.ma_kich_hoat)}</b></div><div><b>Quét mã QR bằng camera</b> → app mở sẵn mã của bạn → tự đặt ${x.vai_tro === 'nhan_vien' ? 'PIN 6 số' : 'mật khẩu'}. Phiếu này của riêng bạn, không đưa người khác.</div><div style="color:#666">${esc(url)}</div></div></div>`).join('')}</div><script>onload=()=>print()<\/script>`);
  w.document.close();
}
// đọc danh sách nhân sự từ Excel: dò dòng tiêu đề, ghép tiêu đề 2 tầng
const KHOP_NV = [['ma', /^(mã số|mã nv|msnv|mnv|mã|mã nhân viên|mã số nhân viên)$/], ['ho_ten', /^(họ và tên|họ tên|tên nhân viên)/], ['bo_phan', /^bộ phận/], ['ngay_vao', /ngày vào/], ['ngay_sinh', /(ngày tháng năm sinh|ngày sinh)/],
  ['gioi_tinh', /giới tính/], ['cccd', /(cmnd|cccd).*số|^(cmnd|cccd)/], ['cccd_ngay_cap', /(cmnd|cccd).*ngày cấp/], ['cccd_noi_cap', /(cmnd|cccd).*nơi cấp/], ['dan_toc', /dân tộc/], ['ton_giao', /tôn giáo/],
  ['que_quan', /(hộ khẩu|quê quán|thường trú)/], ['tam_tru', /tạm trú/], ['sdt', /(điện thoại|sđt)/], ['trinh_do', /trình độ/], ['so_bhxh', /bảo hiểm.*mã số|số bhxh/], ['ngay_dong_bh', /bảo hiểm.*ngày cấp|ngày đóng/], ['ghi_chu', /ghi chú/], ['loai_ld', /(loại (lao động|hợp đồng|hđ|nhân viên|nv)|hình thức (lao động|làm việc|hợp đồng)|thời vụ)/]];
const giaTriO = v => v instanceof Date ? new Date(v.getTime() - v.getTimezoneOffset() * 60000).toISOString().slice(0, 10) : typeof v === 'string' && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(v.trim()) ? v.trim().split('/').reverse().map(x => x.padStart(2, '0')).join('-') : v;
function docBangCoTieuDe(ws, khop, batBuoc) {
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const r = rows[i].map(x => String(x ?? '').replace(/\s+/g, ' ').trim().toLowerCase());
    if (!batBuoc.every(re => r.some(x => re.test(x)))) continue;
    const duoi = (rows[i + 1] || []).map(x => String(x ?? '').replace(/\s+/g, ' ').trim().toLowerCase());
    let truoc = ''; const tieuDe = r.map((x, j) => { if (x) truoc = x; return duoi[j] && !/^\d+$/.test(duoi[j]) ? `${x || truoc} ${duoi[j]}`.trim() : x; });
    const cot = {}; for (const [k, re] of khop) { const j = tieuDe.findIndex((x, jj) => re.test(x) && !Object.values(cot).includes(jj)); if (j >= 0) cot[k] = j; }
    return { cot, dong: rows.slice(i + 1), tieuDe };
  }
  return null;
}
async function nhapNV(xong) {
  const f = await chonFile(); if (!f) return;
  const wb = await docExcel(f); let ds = [];
  for (const ten of wb.SheetNames) {
    const b = docBangCoTieuDe(wb.Sheets[ten], KHOP_NV, [/^(mã số|mã nv|msnv|mnv|mã|mã nhân viên|mã số nhân viên)$/, /(họ (và )?tên|tên nhân viên)/]); if (!b) continue;
    for (const r of b.dong) { const x = {}; for (const [k, j] of Object.entries(b.cot)) x[k] = giaTriO(r[j]); if ('loai_ld' in x) x.loai_ld = chuanLoaiLD(x.loai_ld); x.ma = String(x.ma ?? '').trim(); if (/^\d+$/.test(x.ma)) x.ma = x.ma.padStart(5, '0'); if (x.ma && x.ho_ten && /^\d+$/.test(x.ma) && x.ma !== '00000') ds.push(x); }
    if (ds.length) break;
  }
  if (!ds.length) throw new Error('Không tìm thấy bảng có cột "Mã" và "Họ tên" trong file');
  hop(`<h2>Nhập ${ds.length} nhân viên</h2><p class="mo">Người đã có mã sẽ được cập nhật thông tin; người mới được thêm và cấp mã kích hoạt.</p><div class="cuon" style="max-height:300px"><table><tr><th>Mã</th><th>Họ tên</th><th>Bộ phận</th><th>Ngày vào</th></tr>${ds.slice(0, 200).map(x => `<tr><td>${esc(x.ma)}</td><td>${esc(x.ho_ten)}</td><td>${esc(x.bo_phan)}</td><td>${esc(x.ngay_vao)}</td></tr>`).join('')}</table></div>
   <div class="hang" style="margin-top:12px"><button class="nut chinh" id="ok">Nhập</button><button class="nut" data-dong>Hủy</button></div>`,
    d => d.querySelector('#ok').onclick = thu_(async () => { const r = await api('nhan-vien/nhap', { ds }); d.remove(); bao(`Đã nhập ${r.so} người`); xong(); }));
}
function inThe(ds) {
  const w = open('', '_blank');
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Thẻ nhân viên</title><style>body{font-family:system-ui;margin:8mm}.l{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm}.t{border:1px solid #333;border-radius:3mm;padding:3mm;display:flex;gap:3mm;align-items:center;height:50mm;break-inside:avoid}.t b{font-size:13px}.t div{font-size:11px}img{width:30mm;height:30mm}</style><div class="l">${ds.map(x => {
    const q = qrcode(0, 'M'); q.addData('BLD:' + x.ma); q.make();
    return `<div class="t"><img src="${q.createDataURL(4, 0)}"><div><div>BẰNG LĂNG ĐÁ</div><b>${esc(x.ho_ten)}</b><div>MSNV: ${esc(x.ma)}</div><div>${esc(x.bo_phan)}</div></div></div>`;
  }).join('')}</div><script>onload=()=>print()<\/script>`);
  w.document.close();
}

// nút "Cập nhật ngay": nhờ chương trình đồng bộ trên máy MitaPro lấy dữ liệu liền (nó hỏi app 30 giây/lần)
async function capNhatNgay(sau) {
  const truoc = await api('mita/tinh-trang'), r = await api('mita/yeu-cau', {});
  // máy im lặng quá 30 phút coi như đang tắt — không chờ nó
  const tat = new Set(truoc.filter(k => !k.lan_cuoi || Date.parse(r.luc.replace(' ', 'T')) - Date.parse(k.lan_cuoi.replace(' ', 'T')) > 30 * 60e3).map(k => k.ten));
  if (!r.so_may) throw new Error('Chưa có máy MitaPro nào được ghép — vào Nhân sự → Kết nối máy chấm công');
  let dung = false;
  const d = hop(`<h2>⟳ Đang cập nhật từ máy chấm công</h2><p id="cn-tt">Đã gửi yêu cầu tới máy tính MitaPro. Thường mất <b>30 giây – 1 phút</b>…</p><div class="mo" id="cn-dem"></div>
    <div class="hang" style="margin-top:12px"><span class="gian"></span><button class="nut" data-dong>Đóng (vẫn chạy tiếp)</button></div>`);
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-dong]')) dung = true; });
  const bd = Date.now();
  while (!dung && Date.now() - bd < 150e3) {
    await new Promise(x => setTimeout(x, 5000));
    d.querySelector('#cn-dem').textContent = `Đã chờ ${Math.round((Date.now() - bd) / 1000)} giây`;
    const ds = await api('mita/tinh-trang').catch(() => []);
    const xong = k => !k.yeu_cau && k.lan_cuoi >= r.luc;
    if (ds.some(xong) && ds.every(k => xong(k) || tat.has(k.ten))) {
      const loi = ds.some(k => xong(k) && /^Lỗi/.test(k.tinh_trang || ''));
      d.querySelector('#cn-tt').innerHTML = (loi ? '<span class="nhan do">Có lỗi</span> ' : '<span class="nhan xanh">Xong</span> ') + ds.map(k => `<b>${esc(k.ten)}</b>: ${xong(k) ? esc(k.tinh_trang || '') : '<span class="mo">không phản hồi (máy tính đang tắt?)</span>'}`).join('<br>');
      d.querySelector('#cn-dem').textContent = ''; d.querySelector('h2').textContent = loi ? '⚠️ Cập nhật có lỗi' : '✓ Đã cập nhật';
      if (!loi) { bao('Đã cập nhật dữ liệu chấm công'); await sau?.(); }
      return;
    }
  }
  if (!dung) { d.querySelector('#cn-tt').innerHTML = '<span class="nhan vang">Chưa thấy phản hồi</span> Máy tính MitaPro có thể đang tắt, mất mạng, hoặc chương trình đồng bộ chưa phải bản mới. Dữ liệu vẫn tự lên khi máy tính chạy lại.'; d.querySelector('#cn-dem').textContent = ''; }
}
async function trangBangCong(el) {
  el.innerHTML = `<h1>Bảng chấm công</h1><div class="hang khong-in" style="margin-bottom:12px">${oThang('th')}${await oBoPhan('bp')}<span class="gian"></span>
   <button class="nut chinh" id="cap-nhat" title="Lấy ngay lượt chấm mới từ MitaPro">⟳ Cập nhật từ máy chấm công</button>${co('cong_sua') ? '<button class="nut" id="phep">+ Nhập phép</button><button class="nut" id="nhap">Nhập file máy MITA</button>' : ''}<button class="nut" id="xuat">Xuất Excel</button><button class="nut" id="in">In</button></div>
   <p class="mo khong-in" style="margin-top:0">Bấm vào một ô ngày để sửa giờ vào/ra hoặc ghi nghỉ phép. Ô đỏ = thiếu giờ ra, vàng = đi trễ.</p><div id="kq"></div>`;
  let t;
  const ve = async () => {
    t = await api(`cham-cong/bang?thang=${$('#th').value}&bo_phan=${encodeURIComponent($('#bp').value)}`);
    const dau = t.ngay.map(n => `<th class="o-ngay" style="${thu(n) === 'CN' ? 'background:#fde8e6' : ''}">${+n.slice(8)}<br><span class="mo">${thu(n)}</span></th>`).join('');
    const cn = n => thu(n) === 'CN' ? 'background:#fdf3f2;' : '';
    $('#kq').innerHTML = `<div class="ngang">${tieuDeIn('BẢNG CHẤM CÔNG THÁNG ' + $('#th').value.slice(5) + '/' + $('#th').value.slice(0, 4), $('#bp').value)}<div class="cuon" style="max-height:72vh"><table class="gon bang-cong"><tr><th>STT</th><th>Mã</th><th>Họ tên</th><th>Ngày vào</th><th>Giờ làm việc</th><th></th>${dau}<th class="so">Tổng</th><th class="so">Ngày công</th><th class="so">TC thường</th><th class="so">TC giờ giải lao</th><th class="so">TC CN</th><th class="so">Cơm</th><th class="so">Phép năm</th><th class="so">Có phép</th><th class="so">Phép tang/ cưới</th><th class="so">Phép bệnh</th><th class="so">Không phép</th><th class="so">Chuyên cần</th></tr>
     ${t.dong.map((d, i) => `<tr class="dau-nv"><td rowspan="3" class="so">${i + 1}</td><td rowspan="3">${esc(d.ma)}</td><td rowspan="3" class="ten-nv" data-nv="${i}" title="Xem tổng thể tháng của người này"><a href="javascript:void 0">${esc(d.ho_ten)}</a><div class="mo">${esc(d.bo_phan)}</div></td>
       <td rowspan="3" class="mo" style="white-space:nowrap">${d.ngay_vao ? ngayVN(d.ngay_vao) : ''}</td><td rowspan="3" class="mo" style="white-space:nowrap">${esc(d.gio_lam || '')}</td><td class="mo">HC</td>
       ${d.ngay.map((x, j) => `<td class="o-ngay" data-i="${i}" data-j="${j}" style="${x.l.includes('thieu_ra') ? 'background:#fbe0dd' : x.l.includes('tre') ? 'background:#fff1cf' : cn(t.ngay[j])}">${x.hc || ''}</td>`).join('')}
       <td class="so"><b>${so(d.gio_hc)}</b></td><td class="so" rowspan="3">${so(d.ngay_cong)}</td><td class="so" rowspan="3">${so(d.gio_tc_thuong)}</td><td class="so" rowspan="3">${so(d.giai_lao)}</td><td class="so" rowspan="3">${so(d.gio_tc_cn)}</td><td class="so" rowspan="3">${d.lan_com}</td><td class="so" rowspan="3">${so(d.phep_nam)}</td><td class="so" rowspan="3">${d.co_phep}</td><td class="so" rowspan="3">${d.phep_tang_cuoi || ''}</td><td class="so" rowspan="3">${d.phep_benh || ''}</td><td class="so" rowspan="3">${d.khong_phep}</td><td class="so" rowspan="3">${tien(d.chuyen_can)}</td></tr>
       <tr><td class="mo">TC</td>${d.ngay.map((x, j) => `<td class="o-ngay mo" data-i="${i}" data-j="${j}" style="${cn(t.ngay[j])}">${x.tc || ''}</td>`).join('')}<td class="so">${so(d.gio_tc + d.gio_tc_cn)}</td></tr>
       <tr class="dong-nghi"><td class="mo">Nghỉ</td>${d.ngay.map((x, j) => `<td class="o-ngay" data-i="${i}" data-j="${j}" style="${cn(t.ngay[j])}">${x.n ? `<b class="ma-nghi">${esc(x.n)}</b>` : ''}</td>`).join('')}<td class="so">${d.ngay.filter(x => x.n).length || ''}</td></tr>`).join('')}</table></div>
     <div class="chi-in ky"><div>Người lập</div><div>Kế toán</div><div>Giám đốc</div></div></div>`;
    if (co('cong_sua')) $('#kq').querySelectorAll('td[data-i]').forEach(o => o.onclick = () => suaCong(t.dong[o.dataset.i], t.ngay[o.dataset.j], t.dong[o.dataset.i].ngay[o.dataset.j], ve));
    $('#kq').querySelectorAll('td[data-nv]').forEach(o => o.onclick = () => xemMotNguoi(t, +o.dataset.nv, ve));
  };
  $('#th').onchange = $('#bp').onchange = thu_(ve);
  $('#in').onclick = () => print();
  // Excel: STT · Mã · Họ tên · Bộ phận · Ngày vào · Giờ làm việc · Dòng (HC/TC/Nghỉ) · từng ngày · Tổng dòng · tổng hợp tháng
  $('#xuat').onclick = () => xuatExcel(`bang-cong-${$('#th').value}.xlsx`, [['STT', 'Mã', 'Họ tên', 'Bộ phận', 'Ngày vào', 'Giờ làm việc', 'Dòng', ...t.ngay.map(n => +n.slice(8)), 'Tổng giờ', 'Ngày công', 'Tổng giờ HC', 'TC thường', 'TC giờ giải lao', 'TC CN', 'Tổng giờ công (HC + TC)', 'Lần cơm', 'Phép năm', 'Có phép', 'Phép tang/cưới', 'Phép bệnh', 'Không phép', 'Chuyên cần'],
    ...t.dong.flatMap((d, i) => [
      [i + 1, d.ma, d.ho_ten, d.bo_phan, d.ngay_vao ? ngayVN(d.ngay_vao) : '', d.gio_lam || '', 'HC', ...d.ngay.map(x => x.hc || ''), d.gio_hc, d.ngay_cong, d.gio_hc, d.gio_tc_thuong, d.giai_lao, d.gio_tc_cn, Math.round((d.gio_hc + d.gio_tc + d.gio_tc_cn) * 100) / 100, d.lan_com, d.phep_nam, d.co_phep, d.phep_tang_cuoi, d.phep_benh, d.khong_phep, d.chuyen_can],
      ['', '', '', '', '', '', 'TC', ...d.ngay.map(x => x.tc || ''), Math.round((d.gio_tc + d.gio_tc_cn) * 100) / 100],
      ['', '', '', '', '', '', 'Nghỉ', ...d.ngay.map(x => x.n || ''), d.ngay.filter(x => x.n).length || '']])]);
  $('#nhap') && ($('#nhap').onclick = thu_(() => nhapMITA(ve)));
  $('#phep') && ($('#phep').onclick = () => nhapPhep(t, ve));
  $('#cap-nhat').onclick = thu_(() => capNhatNgay(ve));
  await ve();
}
// bấm tên → tổng thể cả tháng của một người: số liệu tổng, từng ngày vào/ra, in riêng, chuyển người trước/sau
function xemMotNguoi(t, i, taiLai) {
  const d = t.dong[i], th = t.thang || t.ngay[0].slice(0, 7);
  const o = (ten, gt, mau = '') => `<div class="o-so"${mau ? ` style="border-color:${mau}"` : ''}><div class="mo">${ten}</div><div class="so-lon" style="font-size:21px">${gt}</div></div>`;
  const nd = `<div class="hang khong-in" style="margin-bottom:6px"><h2 style="margin:0">${esc(d.ma)} – ${esc(d.ho_ten)}</h2><span class="gian"></span>
     <button class="nut nho" id="truoc" ${i ? '' : 'disabled'}>‹ Người trước</button><button class="nut nho" id="sau" ${i < t.dong.length - 1 ? '' : 'disabled'}>Người sau ›</button></div>
   <div class="mo" style="margin-bottom:12px">${esc(d.bo_phan || '')}${d.to_nhom ? ' · Tổ ' + esc(d.to_nhom) : ''} · Ca ${esc((d.ca || '').replace(/^C(\d\d)(\d\d)$/, '$1:$2'))} · Tháng ${th.slice(5)}/${th.slice(0, 4)}</div>
   <div class="luoi" style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr));margin-bottom:12px">
     ${o('Ngày công', so(d.ngay_cong))}${o('Giờ HC', so(d.gio_hc))}${o('TC thường', so(d.gio_tc_thuong))}${o('TC giờ giải lao', so(d.giai_lao))}${o('TC Chủ nhật', so(d.gio_tc_cn))}
     ${o('Suất cơm', d.lan_com)}${o('Phép năm', so(d.phep_nam))}${o('Có phép / Không phép', d.co_phep + ' / ' + d.khong_phep, d.khong_phep ? '#e6b8b3' : '')}${o('Phép tang/cưới · Phép bệnh', d.phep_tang_cuoi + ' · ' + d.phep_benh)}
     ${o('Đi trễ', d.lan_tre + ' lần', d.lan_tre ? '#f0d48a' : '')}${o('Thiếu giờ ra', d.thieu_cham + ' ngày', d.thieu_cham ? '#e6b8b3' : '')}${o('Chuyên cần', tien(d.chuyen_can) + (d.vang_chua_ro ? '<div class="mo" style="font-size:12px;font-weight:400">tạm tính</div>' : ''), d.vang_chua_ro ? '#f0d48a' : '')}${d.vang_chua_ro ? o('Vắng chưa ghi lý do', d.vang_chua_ro + ' ngày', '#e6b8b3') : ''}</div>
   ${d.vang_chua_ro ? `<p class="nhan vang" style="display:block;border-radius:8px;padding:8px 10px;font-weight:400">⚠️ Có <b>${d.vang_chua_ro} ngày</b> không có lượt chấm mà chưa ghi lý do. Ghi <b>CP</b> (có phép) / <b>KP</b> (không phép) / <b>PN</b>… cho các ngày đó thì tiền chuyên cần mới đúng.</p>` : ''}
   <details class="khong-in" style="margin:-4px 0 10px"><summary class="mo" style="cursor:pointer">Quy định thưởng chuyên cần</summary><div class="mo" style="line-height:1.7;margin-top:4px">Mức thưởng ${tien(CH_CC)} đ/tháng · Đủ công: 100% · Nghỉ 1 ngày có phép: 100% · Nghỉ 2 ngày có phép: 50% · Nghỉ 1 ngày không phép: 50% · Nghỉ từ 2 ngày không phép: 0 · Tổng nghỉ từ 3 ngày: 0 · Nửa ngày tính 1 lần.</div></details>
   ${co('cong_sua') ? '<p class="mo khong-in" style="margin:0 0 6px">Bấm vào một dòng ngày để sửa giờ hoặc ghi nghỉ.</p>' : ''}
   <div style="max-height:46vh;overflow:auto">${bangNgayCong(d, t.ngay)}</div>
   <div class="hang khong-in" style="margin-top:12px"><button class="nut chinh" id="in1">In bảng công cá nhân</button><button class="nut" id="xuat1">Xuất Excel</button><span class="gian"></span><button class="nut" data-dong>Đóng</button></div>`;
  hop(nd, h => {
    h.querySelector('.hop').style.maxWidth = '900px';
    h.querySelector('#truoc').onclick = () => { h.remove(); xemMotNguoi(t, i - 1, taiLai); };
    h.querySelector('#sau').onclick = () => { h.remove(); xemMotNguoi(t, i + 1, taiLai); };
    if (co('cong_sua')) h.querySelectorAll('tr[data-j]').forEach(r => { r.style.cursor = 'pointer'; r.onclick = () => suaCong(d, t.ngay[r.dataset.j], d.ngay[r.dataset.j], async () => { h.remove(); await taiLai(); }); });
    h.querySelector('#xuat1').onclick = () => xuatExcel(`cong-${d.ma}-${th}.xlsx`, [['Ngày', 'Thứ', 'Vào', 'Ra', 'Giờ HC', 'Giờ TC', 'Nghỉ', 'Ghi chú'],
      ...t.ngay.map((n, j) => { const x = d.ngay[j]; return [ngayVN(n), thu(n), x.v || '', x.r || '', x.hc || '', x.tc || '', x.n || '', [x.l.includes('tre') && 'Trễ', x.l.includes('thieu_ra') && 'Thiếu giờ ra'].filter(Boolean).join(', ')]; }),
      [], ['Ngày công', d.ngay_cong], ['Giờ HC', d.gio_hc], ['TC thường', d.gio_tc_thuong], ['TC giờ giải lao', d.giai_lao], ['TC CN', d.gio_tc_cn], ['Suất cơm', d.lan_com], ['Phép năm', d.phep_nam], ['Có phép', d.co_phep], ['Phép tang/cưới', d.phep_tang_cuoi], ['Phép bệnh', d.phep_benh], ['Không phép', d.khong_phep], ['Chuyên cần', d.chuyen_can]]);
    h.querySelector('#in1').onclick = () => {
      const v = document.createElement('div'); v.className = 'chi-in';
      v.innerHTML = tieuDeIn('BẢNG CÔNG CÁ NHÂN THÁNG ' + th.slice(5) + '/' + th.slice(0, 4), `${d.ma} – ${d.ho_ten} · ${d.bo_phan || ''}`).replace('chi-in ', '')
        + `<p>Ngày công: <b>${so(d.ngay_cong)}</b> · Giờ HC: <b>${so(d.gio_hc)}</b> · TC thường: <b>${so(d.gio_tc_thuong)}</b> · TC giải lao: <b>${so(d.giai_lao)}</b> · TC CN: <b>${so(d.gio_tc_cn)}</b> · Cơm: <b>${d.lan_com}</b> · Phép năm: ${so(d.phep_nam)} · Có phép: ${d.co_phep} · Tang/cưới: ${d.phep_tang_cuoi} · Phép bệnh: ${d.phep_benh} · Không phép: ${d.khong_phep} · Chuyên cần: ${tien(d.chuyen_can)}</p>`
        + bangNgayCong(d, t.ngay) + '<div class="ky"><div>Người lao động</div><div>Tổ trưởng</div><div>Nhân sự</div></div>';
      const an = [$('#kq'), $('#noi h1')]; an.forEach(e => e.classList.add('khong-in')); $('#noi').appendChild(v);
      addEventListener('afterprint', () => { an.forEach(e => e.classList.remove('khong-in')); v.remove(); }, { once: true });
      print();
    };
  });
}
// nhập phép: 1 người nhiều ngày, hoặc nhiều người từ file Excel (Mã NV · Ngày · Loại)
function nhapPhep(t, xong) {
  const LOAI = ['PN', 'PN2', 'CP', 'CP2', 'KP', 'KP2', 'OM', 'HH', 'BN', 'QBT', 'L'];
  const dau = t.ngay[0], cuoi = t.ngay.at(-1);
  hop(`<h2 style="margin-top:0">Nhập phép</h2>
   <div class="the" style="margin:0 0 12px"><b>Cách 1 — Một người, một hoặc nhiều ngày</b>
    <form id="f1" class="form" style="margin-top:8px">
     <label class="o" style="grid-column:1/-1">Nhân viên (gõ mã hoặc tên)<input name="nv" list="ds-nv" required placeholder="vd 00220 hoặc Nam"><datalist id="ds-nv">${t.dong.map(d => `<option value="${esc(d.ma)} – ${esc(d.ho_ten)}">`).join('')}</datalist></label>
     <label class="o">Loại nghỉ<select name="loai">${LOAI.map(k => `<option value="${k}">${k} – ${MA_NGHI[k]}</option>`).join('')}<option value="">(Xoá phép đã nhập)</option></select></label>
     <label class="o">Từ ngày<input type="date" name="tu" value="${homNay() >= dau && homNay() <= cuoi ? homNay() : dau}" required></label>
     <label class="o">Đến ngày<input type="date" name="den" required></label>
     <label style="align-self:end"><input type="checkbox" name="bo_cn" checked> Bỏ qua Chủ nhật</label>
    </form><div class="hang" style="margin-top:8px"><button class="nut chinh" id="l1">Lưu phép</button><span class="mo" id="tt1"></span></div></div>
   <div class="the" style="margin:0"><b>Cách 2 — Nhiều người từ file Excel</b>
    <p class="mo" style="margin:4px 0 8px">File có 3 cột: <b>Mã NV</b> · <b>Ngày</b> (dd/mm/yyyy) · <b>Loại</b> (PN, PN2, CP, CP2, KP, KP2, OM, BN, QBT, L). Mỗi ngày nghỉ một dòng. Để trống cột Loại = xoá phép ngày đó.</p>
    <div class="hang"><button class="nut" id="mau">Tải file mẫu</button><button class="nut chinh" id="chon">Chọn file Excel để nhập</button></div></div>
   <p class="mo" style="font-size:13px">PN = phép năm (cộng 8 giờ HC) · CP = nghỉ có phép · KP = không phép · số 2 = nửa ngày · OM = ốm · BN = báo nghỉ · QBT = quên bấm thẻ · L = lễ.</p>
   <div class="hang"><span class="gian"></span><button class="nut" data-dong>Đóng</button></div>`, d => {
    const f = d.querySelector('#f1');
    f.tu.onchange = () => { if (!f.den.value || f.den.value < f.tu.value) f.den.value = f.tu.value; };
    f.tu.onchange();
    const gui = async (ds, tt) => {
      const r = await api('nghi/lo', { ds });
      const kq = `Đã lưu ${r.so} ngày` + (r.khong_co_ma.length ? ` · mã không có: ${r.khong_co_ma.join(', ')}` : '') + (r.sai_dong.length ? ` · dòng sai: ${r.sai_dong.join(', ')}` : '');
      bao(kq); if (tt) tt.textContent = kq; await xong(); return r;
    };
    d.querySelector('#l1').onclick = thu_(async () => {
      const ma = (f.nv.value.match(/^\s*(\S+)/) || [])[1], nv = t.dong.find(x => x.ma === ma) || t.dong.find(x => x.ho_ten.toLowerCase() === f.nv.value.trim().toLowerCase());
      if (!nv) throw new Error('Chọn nhân viên trong danh sách gợi ý');
      if (!f.tu.value || !f.den.value || f.den.value < f.tu.value) throw new Error('Chọn từ ngày – đến ngày');
      const ngay = []; for (let g = f.tu.value; g <= f.den.value; g = congNgayJS(g, 1)) if (!(f.bo_cn.checked && thu(g) === 'CN')) ngay.push(g);
      if (ngay.length > 62) throw new Error('Tối đa 62 ngày mỗi lần');
      await gui(ngay.map(g => ({ ma: nv.ma, ngay: g, loai: f.loai.value })), d.querySelector('#tt1'));
    });
    d.querySelector('#mau').onclick = () => xuatExcel('mau-nhap-phep.xlsx', [['Mã NV', 'Ngày', 'Loại'], [t.dong[0]?.ma || '00220', ngayVN(dau), 'PN'], [t.dong[0]?.ma || '00220', ngayVN(congNgayJS(dau, 1)), 'CP2']]);
    d.querySelector('#chon').onclick = thu_(async () => {
      const fi = await chonFile('.xlsx,.xls,.csv'); if (!fi) return;
      const wb = await docExcel(fi), ws = wb.Sheets[wb.SheetNames[0]], hang = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true });
      const ngayO = v => { if (v instanceof Date) return new Date(v.getTime() - v.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); if (typeof v === 'number') return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
        const m = String(v ?? '').trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/) || String(v ?? '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return '';
        return m[1].length === 4 ? `${m[1]}-${m[2]}-${m[3]}` : `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; };
      const ds = hang.filter(r => r && r.length && /\d/.test(String(r[0] ?? '')) && ngayO(r[1])).map(r => ({ ma: String(r[0]).trim().padStart(5, '0'), ngay: ngayO(r[1]), loai: String(r[2] ?? '').trim() }));
      if (!ds.length) throw new Error('Không đọc được dòng nào — file cần 3 cột Mã NV · Ngày · Loại');
      if (!confirm(`Nhập ${ds.length} dòng phép từ file "${fi.name}"?`)) return;
      await gui(ds);
    });
  });
}
function suaCong(nv, ngay, x, xong) {
  hop(`<h2>${esc(nv.ma)} – ${esc(nv.ho_ten)} · ${thu(ngay)} ${ngayVN(ngay)}</h2>
   <p class="mo">Máy ghi: vào ${esc(x.v || '—')} · ra ${esc(x.r || '—')}</p>
   <form id="f1" class="form"><label class="o">Giờ vào đúng<input name="vao" type="time" value="${esc(x.v || '')}"></label><label class="o">Giờ ra đúng<input name="ra" type="time" value="${esc(x.r || '')}"></label>
   <label class="o" style="grid-column:1/-1">Lý do sửa (bắt buộc)<input name="ghi_chu" placeholder="Quên chấm ra, tổ trưởng xác nhận…"></label></form>
   <div class="hang" style="margin:10px 0 18px"><button class="nut chinh" id="l1">Lưu giờ</button><button class="nut" id="x1">Bỏ sửa tay</button></div>
   <form id="f2" class="hang"><label class="o">Nghỉ / phép<select name="ma"><option value="">— không —</option>${Object.entries(MA_NGHI).map(([k, v]) => `<option value="${k}" ${x.n === k ? 'selected' : ''}>${k} – ${v}</option>`).join('')}</select></label><button class="nut" style="align-self:end">Lưu nghỉ</button></form>
   <div class="hang" style="margin-top:16px"><button class="nut" data-dong>Đóng</button></div>`, d => {
    const xong2 = () => { d.remove(); bao('Đã lưu'); xong(); };
    d.querySelector('#l1').onclick = thu_(async () => { await api('cham-cong/sua', { nv_id: nv.id, ngay, ...Object.fromEntries(new FormData(d.querySelector('#f1'))) }); xong2(); });
    d.querySelector('#x1').onclick = thu_(async () => { await api('cham-cong/sua', { nv_id: nv.id, ngay }); xong2(); });
    d.querySelector('#f2').onsubmit = thu_(async e => { e.preventDefault(); await api('nghi', { nv_id: nv.id, ngay, ma: new FormData(e.target).get('ma') || null }); xong2(); });
  });
}
// file Excel xuất từ phần mềm MITA: dạng "Van Tay" (MSNV · Ngày · Giờ vào · Giờ ra) hoặc dạng log (Mã · Thời gian)
const gioO = v => { if (v instanceof Date) return v.toTimeString().slice(0, 5); if (typeof v === 'number' && v < 1) { const p = Math.round(v * 1440); return String(p / 60 | 0).padStart(2, '0') + ':' + String(p % 60).padStart(2, '0'); } const m = String(v ?? '').match(/(\d{1,2}):(\d{2})/); return m ? m[1].padStart(2, '0') + ':' + m[2] : null; };
async function nhapMITA(xong) {
  const f = await chonFile('.xlsx,.xls,.csv'); if (!f) return;
  const wb = await docExcel(f); const ds = [];
  for (const ten of wb.SheetNames) {
    const b = docBangCoTieuDe(wb.Sheets[ten], [['ma', /^(msnv|mã nv|mã số|mã|mnv|mã nhân viên)$/], ['ngay', /^ngày$/], ['vao', /^giờ vào/], ['ra', /^giờ ra/], ['luc', /(thời gian|ngày giờ)/]], [/^(msnv|mã nv|mã số|mã|mnv|mã nhân viên)$/]);
    if (!b) continue;
    for (const r of b.dong) {
      let ma = String(r[b.cot.ma] ?? '').trim(); if (!/^\d+$/.test(ma)) continue; ma = ma.padStart(5, '0');
      if (b.cot.vao !== undefined && b.cot.ngay !== undefined) { const ngay = giaTriO(r[b.cot.ngay]); if (!/^\d{4}-\d\d-\d\d$/.test(ngay || '')) continue; const vao = gioO(r[b.cot.vao]), ra = gioO(r[b.cot.ra]); if (vao || ra) ds.push({ ma, ngay, vao, ra }); }
      else if (b.cot.luc !== undefined) { const v = r[b.cot.luc]; const luc = v instanceof Date ? new Date(v.getTime() - v.getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace('T', ' ') : String(v ?? '').replace(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/, (_, d, m, y) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`).slice(0, 16); if (/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(luc)) ds.push({ ma, luc }); }
    }
    if (ds.length) break;
  }
  if (!ds.length) throw new Error('Không đọc được dữ liệu chấm công. File cần có cột Mã NV + Ngày + Giờ vào/Giờ ra (hoặc Mã + Thời gian).');
  let tong = 0, thieu = new Set();
  for (let i = 0; i < ds.length; i += 1500) { const r = await api('cham-cong/nhap', { ds: ds.slice(i, i + 1500) }); tong += r.so_luot; r.khong_co_ma.forEach(m => thieu.add(m)); }
  hop(`<h2>Đã nhập ${tong} lượt quẹt</h2>${thieu.size ? `<p>Mã chưa có trong hồ sơ (bỏ qua): ${[...thieu].map(esc).join(', ')}</p>` : ''}<button class="nut" data-dong>Đóng</button>`);
  xong();
}

async function trangLuot(el) {
  el.innerHTML = `<h1>Lượt quẹt & ảnh chấm công</h1><div class="hang" style="margin-bottom:12px">${oNgay('ng')}<select id="ng2"><option value="">Mọi nguồn</option><option value="kiosk">Máy tính bảng</option><option value="dien_thoai">Điện thoại</option><option value="mita">Máy MITA</option></select><label><input type="checkbox" id="cd"> Chỉ lượt cần duyệt</label></div><div id="kq"></div>`;
  const ve = async () => {
    const ds = await api(`cham-cong/luot?ngay=${$('#ng').value}&nguon=${$('#ng2').value}${$('#cd').checked ? '&can_duyet=1' : ''}`);
    $('#kq').innerHTML = `<div class="cuon"><table><tr><th>Giờ</th><th>Nhân viên</th><th>Bộ phận</th><th>Nguồn</th><th>Xác thực</th><th>Ảnh</th><th></th></tr>
     ${ds.map(l => `<tr><td>${esc(l.luc.slice(11, 16))}</td><td>${esc(l.ma)} – ${esc(l.ho_ten)}</td><td>${esc(l.bo_phan)}</td><td>${esc({ kiosk: 'Máy tính bảng', dien_thoai: 'Điện thoại', mita: 'MITA', bang_cong_t11: 'Bảng công T11' }[l.nguon] || l.nguon)}</td>
       <td>${esc({ gps: 'Trong xưởng (GPS)', qr: 'Trong xưởng (QR)', wifi: 'Trong xưởng (WiFi)', gps_ngoai: 'Ngoài xưởng', the: 'Thẻ', go_ma: 'Gõ mã', mita: 'MITA' }[l.xac_thuc] || l.xac_thuc || '')}${l.lat ? ` <a target="_blank" href="https://maps.google.com/?q=${l.lat},${l.lng}">bản đồ</a>` : ''}</td><td>${l.anh || l.lat ? `<button class="nut nho" data-xem="${l.id}">${l.anh ? 'Xem ảnh' : ''}${l.anh && l.lat ? ' + ' : ''}${l.lat ? 'bản đồ' : ''}</button>` : ''}</td>
       <td>${l.can_duyet ? `<span class="nhan vang">Cần duyệt</span> ${co('cong_sua') ? `<button class="nut nho chinh" data-d="${l.id}">Duyệt</button> <button class="nut nho do" data-x="${l.id}">Xóa</button>` : ''}` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="mo">Không có lượt nào</td></tr>'}</table></div>`;
    $('#kq').querySelectorAll('[data-xem]').forEach(b => b.onclick = thu_(async () => {
      const l = ds.find(x => x.id === +b.dataset.xem), anh = l.anh ? URL.createObjectURL(await api('anh?k=' + encodeURIComponent(l.anh))) : '';
      hop(`<h2 style="margin-top:0">${esc(l.ma)} – ${esc(l.ho_ten)} <span class="mo">${esc(ngayVN(l.luc.slice(0, 10)))} ${esc(l.luc.slice(11, 16))}</span></h2>
        <div class="anh-bd" style="${anh && l.lat ? '' : 'grid-template-columns:1fr'}">${anh ? `<img src="${anh}">` : ''}${l.lat ? `<div>${banDo(l.lat, l.lng, 300)}</div>` : ''}</div>
        <div class="hang" style="margin-top:10px"><button class="nut" data-dong>Đóng</button></div>`);
    }));
    $('#kq').querySelectorAll('[data-d],[data-x]').forEach(b => b.onclick = thu_(async () => { await api('cham-cong/duyet-luot', { id: +(b.dataset.d || b.dataset.x), xoa: !!b.dataset.x }); ve(); }));
  };
  $('#ng').onchange = $('#ng2').onchange = $('#cd').onchange = thu_(ve); await ve();
}

async function trangComTong(el) {
  el.innerHTML = `<h1>Cơm — tổng cho nhà bếp</h1><div class="hang khong-in" style="margin-bottom:12px">${oNgay('ng')}<button class="nut" onclick="print()">In cho bếp</button>${co('com_sua') ? '<button class="nut" id="khach">+ Suất khách</button>' : ''}</div><div id="kq"></div>`;
  const ve = async () => {
    const d = await api('com/tong?ngay=' + $('#ng').value);
    $('#kq').innerHTML = d.bua.map(b => { const t = { man: 0, chay: 0, bun: 0 }; b.bang.forEach(r => { t.man += r.man; t.chay += r.chay; t.bun += r.bun; });
      return `<div class="the">${tieuDeIn('BÁO CƠM ' + b.ten.toUpperCase(), 'Ngày ' + ngayVN(d.ngay))}<h2 class="khong-in" style="margin-top:0">${esc(b.ten)} <span class="mo">chốt ${esc(b.chot)}</span> ${b.khoa ? '<span class="nhan">Đã chốt</span>' : '<span class="nhan vang">Đang nhận đặt</span>'}</h2>
       <div class="cuon"><table><tr><th>Bộ phận</th><th class="so">Mặn</th><th class="so">Chay</th><th class="so">Bún</th><th class="so">Cộng</th></tr>
       ${b.bang.map(r => `<tr><td>${esc(r.bo_phan)}${r.khach ? ` <span class="mo">(gồm ${r.khach} khách)</span>` : ''}</td><td class="so">${r.man || ''}</td><td class="so">${r.chay || ''}</td><td class="so">${r.bun || ''}</td><td class="so">${r.man + r.chay + r.bun}</td></tr>`).join('') || '<tr><td colspan="5" class="mo">Chưa có suất nào</td></tr>'}
       <tr class="nhom"><td>TỔNG</td><td class="so">${t.man}</td><td class="so">${t.chay}</td><td class="so">${t.bun}</td><td class="so">${t.man + t.chay + t.bun}</td></tr></table></div></div>`; }).join('');
  };
  $('#khach') && ($('#khach').onclick = thu_(async () => hop(`<h2>Suất khách</h2><form class="form"><label class="o">Bữa<select name="bua">${BUA.map(b => `<option value="${b.ma}">${esc(b.ten)}</option>`).join('')}</select></label><label class="o">Bộ phận${await oBoPhan('x', false)}</label><label class="o">Món<select name="mon"><option value="man">Mặn</option><option value="chay">Chay</option><option value="bun">Bún</option></select></label><label class="o">Số suất<input name="so_luong" type="number" min="0" value="1"></label><label class="o">Ghi chú<input name="ghi_chu"></label></form><div class="hang" style="margin-top:12px"><button class="nut chinh" id="ok">Lưu</button><button class="nut" data-dong>Hủy</button></div>`,
    d => d.querySelector('#ok').onclick = thu_(async () => { const f = Object.fromEntries(new FormData(d.querySelector('form'))); f.bo_phan = d.querySelector('#x').value; f.ngay = $('#ng').value; await api('com/khach', f); d.remove(); ve(); }))));
  $('#ng').onchange = thu_(ve); await ve();
}
async function trangComThang(el) {
  el.innerHTML = `<h1>Bảng chấm cơm tháng</h1><div class="hang khong-in" style="margin-bottom:12px">${oThang('th')}<button class="nut" id="xuat">Xuất Excel</button><button class="nut" onclick="print()">In</button></div><div id="kq"></div>`;
  let d;
  const ve = async () => {
    d = await api('com/thang?thang=' + $('#th').value); const n = new Date(Date.UTC(+d.thang.slice(0, 4), +d.thang.slice(5), 0)).getUTCDate(), ngay = Array.from({ length: n }, (_, i) => String(i + 1).padStart(2, '0'));
    $('#kq').innerHTML = `<div class="ngang">${tieuDeIn('BẢNG CHẤM CƠM THÁNG ' + d.thang.slice(5) + '/' + d.thang.slice(0, 4))}<div class="cuon"><table class="gon"><tr><th>Mã</th><th>Họ tên</th><th>Bộ phận</th>${ngay.map(x => `<th class="o-ngay">${+x}</th>`).join('')}<th class="so">Tổng</th><th>Ký</th></tr>
     ${d.dong.map(r => `<tr><td>${esc(r.ma)}</td><td>${esc(r.ho_ten)}</td><td>${esc(r.bo_phan)}</td>${ngay.map(x => `<td class="o-ngay">${r.ngay[x] || ''}</td>`).join('')}<td class="so"><b>${r.tong}</b></td><td style="min-width:50px"></td></tr>`).join('')}</table></div></div>`;
  };
  $('#xuat').onclick = () => xuatExcel(`cham-com-${d.thang}.xlsx`, [['Mã', 'Họ tên', 'Bộ phận', ...Array.from({ length: 31 }, (_, i) => i + 1), 'Tổng'], ...d.dong.map(r => [r.ma, r.ho_ten, r.bo_phan, ...Array.from({ length: 31 }, (_, i) => r.ngay[String(i + 1).padStart(2, '0')] || ''), r.tong])]);
  $('#th').onchange = thu_(ve); await ve();
}

// =============== KẾ TOÁN ===============
const TT_LUONG = { nhap: ['Bản nháp', ''], cho_duyet: ['Chờ giám đốc duyệt', 'vang'], phat_hanh: ['Đã phát hành', 'xanh'] };
// ----- biểu đồ bảng lương -----
const trieu = n => Math.abs(n) >= 1e9 ? (n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' tỷ' : Math.round(n / 1e6).toLocaleString('vi-VN') + ' tr';
// màu đã kiểm tra an toàn cho người mù màu; luôn có chú thích chữ + số đi kèm
const CO_CAU_LUONG = [['Tiền công HC', d => d['Tiền công HC'], '#257de0'], ['Tăng ca', d => (d['Tiền tăng ca thường'] || 0) + (d['Tiền tăng ca CN'] || 0), '#f47230'],
  ['Phụ cấp', d => d['Tổng tiền Phụ cấp Thực Lãnh'], '#00b894'], ['Chuyên cần', d => d['P/C chuyên cần theo thực tế'], '#f2a600'], ['Cơm', d => d['Hỗ trợ cơm'], '#ee7fac'], ['Thâm niên', d => d['Thâm niên'], '#008a17']];
function bieuDoLuong(ds) {
  if (!ds.length) return '';
  const tongTN = ds.reduce((s, p) => s + (+p.du_lieu['Tổng Thu nhập'] || 0), 0);
  const phan = CO_CAU_LUONG.map(([ten, f, mau]) => ({ ten, mau, gt: ds.reduce((s, p) => s + (+f(p.du_lieu) || 0), 0) }));
  const khac = tongTN - phan.reduce((s, x) => s + x.gt, 0); if (khac > 1000) phan.push({ ten: 'Khác (thưởng, bù trừ)', mau: '#9aa0a6', gt: khac });
  const tong = phan.reduce((s, x) => s + Math.max(x.gt, 0), 0) || 1, pt = x => (x / tong * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + '%';
  const R = 70, C = 2 * Math.PI * R; let da = 0;
  const cung = phan.filter(x => x.gt > 0).map(x => { const dai = x.gt / tong * C, s = `<circle r="${R}" cx="90" cy="90" fill="none" stroke="${x.mau}" stroke-width="26" stroke-dasharray="${Math.max(dai - 2, 0.1)} ${C}" stroke-dashoffset="${-da}" transform="rotate(-90 90 90)" data-tip="<b>${x.ten}</b>: ${tien(x.gt)} đ (${pt(x.gt)})"/>`; da += dai; return s; }).join('');
  const tron = `<div class="the bd-o"><div class="bd-tieu">Cơ cấu tổng thu nhập</div><div class="bd-tron">
    <svg viewBox="0 0 180 180" width="180" height="180" role="img" aria-label="Cơ cấu thu nhập">${cung}<text x="90" y="86" text-anchor="middle" font-size="22" font-weight="700" fill="#191919">${trieu(tongTN)}</text><text x="90" y="106" text-anchor="middle" font-size="12" fill="#666">tổng thu nhập</text></svg>
    <div>${phan.map(x => `<div class="bd-ct" style="grid-template-columns:14px 1fr auto 46px"><i style="background:${x.mau}"></i>${x.ten}<b>${trieu(x.gt)}</b><span class="mo">${pt(x.gt)}</span></div>`).join('')}</div></div></div>`;
  // theo bộ phận
  const bp = {}; for (const p of ds) { const b = bp[p.bo_phan || '(chưa có)'] ||= { ten: p.bo_phan || '(chưa có)', tong: 0, n: 0 }; b.tong += p.thuc_lanh; b.n++; }
  const dsBP = Object.values(bp).sort((a, b) => b.tong - a.tong), maxBP = Math.max(1, ...dsBP.map(b => b.tong));
  const cotBP = `<div class="the bd-o"><div class="bd-tieu">Thực lãnh theo bộ phận</div>${dsBP.map(b => `<div class="bd-dong rong"><div class="bd-ten" title="${esc(b.ten)}">${esc(b.ten)}</div>
    <div class="bd-ray"><div class="bd-thanh" style="width:${b.tong / maxBP * 100}%"><span style="flex:1;background:#257de0" data-tip="<b>${esc(b.ten)}</b><br>Tổng thực lãnh: ${tien(b.tong)} đ<br>${b.n} người · bình quân ${tien(b.tong / b.n)} đ"></span></div></div>
    <div class="bd-so"><b>${trieu(b.tong)}</b> <span class="mo">${b.n} người · BQ ${(b.tong / b.n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr</span></div></div>`).join('')}</div>`;
  // phân bố mức thực lãnh
  const MOC = [[0, 6e6, 'Dưới 6 tr'], [6e6, 8e6, '6–8 tr'], [8e6, 10e6, '8–10 tr'], [10e6, 12e6, '10–12 tr'], [12e6, 15e6, '12–15 tr'], [15e6, Infinity, 'Từ 15 tr']];
  const khoang = MOC.map(([a, b, ten]) => ({ ten, n: ds.filter(p => p.thuc_lanh >= a && p.thuc_lanh < b).length })), maxK = Math.max(1, ...khoang.map(k => k.n));
  const sx = [...ds].map(p => p.thuc_lanh).sort((a, b) => a - b), giua = sx.length % 2 ? sx[(sx.length - 1) / 2] : (sx[sx.length / 2 - 1] + sx[sx.length / 2]) / 2;
  const phanBo = `<div class="the bd-o"><div class="bd-tieu">Phân bố mức thực lãnh <span class="mo">(số người)</span></div>
    <div class="bd-cot">${khoang.map(k => `<div class="bd-cot-o" data-tip="<b>${k.ten}</b>: ${k.n} người (${Math.round(k.n / ds.length * 100)}%)"><div class="bd-cot-ray"><div class="bd-cot-so">${k.n}</div><span style="height:${k.n / maxK * 88}%"></span></div><div class="bd-cot-ten">${k.ten}</div></div>`).join('')}</div>
    <p class="mo" style="margin:10px 0 0;font-size:13px">Thấp nhất ${tien(sx[0])} · trung vị ${tien(giua)} · cao nhất ${tien(sx[sx.length - 1])} đ</p></div>`;
  return `<div class="bd-luoi">${tron}${cotBP}</div><div class="bd-luoi" style="grid-template-columns:1fr">${phanBo}</div>`;
}
async function trangLuong(el) {
  el.innerHTML = `<h1 class="khong-in">Bảng lương</h1><div class="hang khong-in" style="margin-bottom:12px">${oThang('th', thangNay() > '2026-11' ? '2026-11' : thangNay())}${await oBoPhan('bp')}<span class="gian"></span><span id="nut-tt"></span>
   ${co('luong_sua') ? '<button class="nut" id="nhap">Nhập bảng lương Excel</button>' : ''}<button class="nut" id="in-bl">In bảng lương</button><button class="nut" id="in-pl">In phiếu lương (3 phiếu/A4)</button><button class="nut" id="xuat">Xuất Excel</button></div><div id="kq"></div><div id="in-vung"></div>`;
  let ds = [];
  const ve = async () => {
    const tatCa = await api('luong?thang=' + $('#th').value); ds = tatCa.filter(p => !$('#bp').value || p.bo_phan === $('#bp').value);
    const tt = tatCa[0]?.trang_thai, daXem = tatCa.filter(p => p.da_xem).length, dongY = tatCa.filter(p => p.dong_y).length;
    $('#nut-tt').innerHTML = tt ? `<span class="nhan ${TT_LUONG[tt][1]}">${TT_LUONG[tt][0]}</span> ` + (tt === 'nhap' && co('luong_sua') ? '<button class="nut chinh" data-tt="cho_duyet">Gửi giám đốc duyệt</button>' : '')
      + (tt === 'cho_duyet' && TOI.vai_tro === 'giam_doc' ? '<button class="nut chinh" data-tt="phat_hanh">Duyệt & gửi phiếu về điện thoại</button> <button class="nut" data-tt="nhap">Trả lại</button>' : '') : '';
    $('#nut-tt').querySelectorAll('[data-tt]').forEach(b => b.onclick = thu_(async () => { if (b.dataset.tt === 'phat_hanh' && !confirm('Phát hành xong, mỗi nhân viên sẽ xem được phiếu lương của mình. Tiếp tục?')) return; await api('luong/trang-thai', { thang: $('#th').value, trang_thai: b.dataset.tt }); bao('Đã cập nhật'); ve(); }));
    const tong = ds.reduce((s, p) => s + p.thuc_lanh, 0);
    $('#kq').innerHTML = `<div class="luoi" style="margin-bottom:12px"><div class="o-so"><div class="mo">Số phiếu</div><div class="so-lon">${ds.length}</div></div><div class="o-so"><div class="mo">Tổng thực lãnh</div><div class="so-lon">${tien(tong)}</div></div>${tt === 'phat_hanh' ? `<div class="o-so"><div class="mo">Đã xem / đã xác nhận</div><div class="so-lon">${daXem} / ${dongY}</div></div>` : ''}</div>
     ${bieuDoLuong(ds)}
     <div class="cuon"><table><tr><th>Mã</th><th>Họ tên</th><th>Bộ phận</th><th class="so">Giờ HC</th><th class="so">Giờ TC</th><th class="so">Tổng thu nhập</th><th class="so">Thực lãnh</th><th>Nhân viên</th></tr>
     ${ds.map((p, i) => `<tr data-i="${i}" style="cursor:pointer"><td>${esc(p.ma)}</td><td>${esc(p.ho_ten)}</td><td>${esc(p.bo_phan)}</td><td class="so">${so(p.du_lieu['Giờ công HC'])}</td><td class="so">${so(p.du_lieu['Giờ tăng ca thường'])}</td><td class="so">${tien(p.du_lieu['Tổng Thu nhập'])}</td><td class="so"><b>${tien(p.thuc_lanh)}</b></td><td>${p.dong_y ? '<span class="nhan xanh">Đồng ý</span>' : p.da_xem ? '<span class="nhan">Đã xem</span>' : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="mo">Chưa có bảng lương tháng này — bấm "Nhập bảng lương Excel"</td></tr>'}</table></div>`;
    $('#kq').querySelectorAll('tr[data-i]').forEach(r => r.onclick = () => { const p = ds[r.dataset.i]; hop(vePhieu(p, p.thang, p.du_lieu, p.thuc_lanh, false) + '<div class="hang" style="margin-top:10px"><button class="nut" data-dong>Đóng</button></div>'); });
  };
  const inVung = html => {
    $('#kq').classList.add('khong-in'); $('#in-vung').innerHTML = `<div class="chi-in">${html}</div>`;
    addEventListener('afterprint', () => { $('#kq').classList.remove('khong-in'); $('#in-vung').innerHTML = ''; }, { once: true });
    print();
  };
  ganTip(el);
  $('#in-pl').onclick = () => { const nhom = []; for (let i = 0; i < ds.length; i += 3) nhom.push(ds.slice(i, i + 3)); inVung(nhom.map(n => `<div class="phieu-3 ngat">${n.map(p => vePhieu(p, p.thang, p.du_lieu, p.thuc_lanh)).join('')}</div>`).join('')); };
  $('#in-bl').onclick = () => {
    const theoBP = {}; ds.forEach(p => (theoBP[p.bo_phan] ||= []).push(p));
    inVung(Object.entries(theoBP).map(([b, l]) => `<div class="ngat ngang">${tieuDeIn('BẢNG THANH TOÁN TIỀN LƯƠNG THÁNG ' + $('#th').value.slice(5) + '/' + $('#th').value.slice(0, 4), 'Bộ phận: ' + b).replace('chi-in ', '')}
      <table class="gon"><tr><th>STT</th><th>MNV</th><th>Họ tên</th><th>Lương CB</th><th>Giờ HC</th><th>Giờ TC</th><th>Tiền công</th><th>Phụ cấp</th><th>Cơm</th><th>Tổng thu nhập</th><th>Tạm ứng</th><th>BHXH+CĐ</th><th>Thực lãnh</th><th style="width:70px">Ký nhận</th></tr>
      ${l.map((p, i) => { const d = p.du_lieu; return `<tr><td>${i + 1}</td><td>${esc(p.ma)}</td><td>${esc(p.ho_ten)}</td><td class="so">${tien(d['Lương Căn bản (T)'])}</td><td class="so">${so(d['Giờ công HC'])}</td><td class="so">${so(d['Giờ tăng ca thường'])}</td><td class="so">${tien(d['Tổng Tiền công'])}</td><td class="so">${tien(d['Tổng tiền Phụ cấp Thực Lãnh'])}</td><td class="so">${tien(d['Hỗ trợ cơm'])}</td><td class="so">${tien(d['Tổng Thu nhập'])}</td><td class="so">${tien(d['Trừ tạm ứng'])}</td><td class="so">${tien((d['Trừ BHXH'] || 0) + (d['Trừ công đoàn'] || 0))}</td><td class="so"><b>${tien(p.thuc_lanh)}</b></td><td></td></tr>`; }).join('')}
      <tr><td colspan="12"><b>Cộng</b></td><td class="so"><b>${tien(l.reduce((s, p) => s + p.thuc_lanh, 0))}</b></td><td></td></tr></table><div class="ky"><div>Người lập</div><div>Kế toán trưởng</div><div>Giám đốc</div></div></div>`).join(''));
  };
  $('#xuat').onclick = () => { const k = [...new Set(ds.flatMap(p => Object.keys(p.du_lieu)))]; xuatExcel(`bang-luong-${$('#th').value}.xlsx`, [['MNV', 'Họ tên', 'Bộ phận', ...k, 'Thực lãnh'], ...ds.map(p => [p.ma, p.ho_ten, p.bo_phan, ...k.map(x => p.du_lieu[x] ?? ''), p.thuc_lanh])]); };
  $('#nhap') && ($('#nhap').onclick = thu_(async () => {
    const f = await chonFile(); if (!f) return; const wb = await docExcel(f); const kq = [];
    for (const ten of wb.SheetNames.filter(n => /lương|luong/i.test(n) && !/so s|chuẩn|chuan/i.test(n))) {
      const b = docBangCoTieuDe(wb.Sheets[ten], [['ma', /^(mnv|msnv|mã nv)$/], ['thuc_lanh', /^thực lãnh/]], [/^(mnv|msnv|mã nv)$/, /^thực lãnh/]); if (!b) continue;
      const tieuDe = XLSX.utils.sheet_to_json(wb.Sheets[ten], { header: 1, defval: null }).find(r => r.some(x => /^thực lãnh/i.test(String(x || '').trim()))).map(x => String(x ?? '').replace(/\s+/g, ' ').trim());
      for (const r of b.dong) {
        let ma = String(r[b.cot.ma] ?? '').trim(); if (!/^\d+$/.test(ma) || typeof r[b.cot.thuc_lanh] !== 'number') continue; ma = ma.padStart(5, '0');
        const du = {}; for (let j = 4; j < b.cot.thuc_lanh; j++) if (tieuDe[j] && typeof r[j] === 'number') du[tieuDe[j]] = Math.abs(r[j]) < 1000 ? Math.round(r[j] * 100) / 100 : Math.round(r[j]);
        kq.push({ ma, du_lieu: du, thuc_lanh: r[b.cot.thuc_lanh] });
      }
    }
    if (!kq.length) throw new Error('Không tìm thấy sheet lương có cột "MNV" và "Thực lãnh"');
    const r = await api('luong/nhap', { thang: $('#th').value, ds: kq });
    hop(`<h2>Đã nhập ${r.so} phiếu lương tháng ${$('#th').value}</h2>${r.khong_co_ma.length ? '<p>Mã chưa có trong hồ sơ: ' + r.khong_co_ma.map(esc).join(', ') + '</p>' : ''}<button class="nut" data-dong>Đóng</button>`); ve();
  }));
  $('#th').onchange = $('#bp').onchange = thu_(ve); await ve();
}
async function trangThacMac(el) {
  const ds = await api('thac-mac');
  el.innerHTML = `<h1>Thắc mắc lương</h1>${ds.map(t => `<div class="the"><div class="hang"><b>${esc(t.ma)} – ${esc(t.ho_ten)}</b><span class="mo">tháng ${esc(t.thang)} · ${esc(t.tao_luc)}</span></div><p>${esc(t.noi_dung)}</p>
    ${t.tra_loi ? `<p class="mo">Đã trả lời: ${esc(t.tra_loi)}</p>` : co('luong_sua') ? `<form class="hang" data-id="${t.id}"><input name="tra_loi" class="gian" placeholder="Trả lời…" required><button class="nut chinh">Gửi</button></form>` : ''}</div>`).join('') || '<div class="the mo">Chưa có thắc mắc nào.</div>'}`;
  el.querySelectorAll('form[data-id]').forEach(f => f.onsubmit = thu_(async e => { e.preventDefault(); await api('thac-mac/tra-loi', { id: +f.dataset.id, tra_loi: new FormData(f).get('tra_loi') }); trangThacMac(el); }));
}

// =============== HỆ THỐNG ===============
async function trangKiosk(el) {
  const ds = await api('kiosk'), mita = ds.filter(k => k.loai === 'mita'), bang = ds.filter(k => k.loai !== 'mita');
  const phutTruoc = t => t ? Math.round((Date.parse(bayGioVN()) - Date.parse(t.replace(' ', 'T'))) / 60000) : null;
  const tinhTrang = k => { if (!k.da_ghep) return '<span class="nhan vang">Chờ ghép</span>'; const p = phutTruoc(k.lan_cuoi);
    if (p === null) return '<span class="nhan vang">Đã ghép, chưa gửi dữ liệu</span>';
    return (p <= 15 && !/^Lỗi/.test(k.tinh_trang || '') ? '<span class="nhan xanh">Đang chạy</span>' : '<span class="nhan do">Mất liên lạc / lỗi</span>') + ` <span class="mo">${p < 1 ? 'vừa xong' : p < 60 ? p + ' phút trước' : p < 1440 ? Math.round(p / 60) + ' giờ trước' : esc(k.lan_cuoi)}</span>`; };
  const nut = k => `<button class="nut nho" data-g="${k.id}">${k.da_ghep ? 'Ghép lại' : 'Mã mới'}</button> <button class="nut nho do" data-x="${k.id}">Gỡ</button>`;
  el.innerHTML = `<h1>Kết nối máy chấm công</h1>
   <p class="mo" style="margin-top:0">Đưa lượt chấm vào app bằng một trong 3 cách. Lượt trùng tự bỏ qua, nên dùng song song nhiều cách cũng không sao.</p>
   <div class="luoi" style="margin-bottom:14px">
    <a class="o-so" style="text-decoration:none;color:inherit" href="#" data-cuon="mita-tu-dong"><b>① Tự động từ MitaPro</b><div class="mo">Chạy ngầm trên máy tính cài MitaPro, 5 phút/lần. Nên dùng.</div></a>
    <a class="o-so" style="text-decoration:none;color:inherit" href="#" data-cuon="nhap-excel"><b>② Nhập file Excel</b><div class="mo">Xuất từ phần mềm MITA rồi tải lên. Dùng khi chưa cài cách ①.</div></a>
    <a class="o-so" style="text-decoration:none;color:inherit" href="#" data-cuon="may-bang"><b>③ Máy tính bảng ở cổng</b><div class="mo">Máy tính bảng Android (Samsung…) đặt ở cổng: quét thẻ nhân viên hoặc gõ mã, tự chụp ảnh.</div></a>
   </div>
   <div class="the" id="mita-tu-dong"><h2 style="margin-top:0">① MitaPro → app (tự động)</h2>
    <p style="margin-top:0">Chương trình nhỏ chạy ngầm trên <b>máy tính đang cài phần mềm MitaPro</b>. Cứ 5 phút nó <b>đọc dữ liệu chấm công của MitaPro</b> (SQL Server <code>.\\SQLEXPRESS</code> · <code>MITACOSQL</code>) rồi gửi lên app theo <b>mã nhân viên</b> (mã chấm công 32 → mã NV 00928). Chỉ đọc, không sửa gì trong MitaPro.</p>
    <ol style="line-height:1.7;padding-left:20px"><li>Trên máy tính cài MitaPro: <a href="/tai/dong-bo-mita.zip" download="dong-bo-mita.zip"><b>Tải chương trình đồng bộ</b></a> (≈9 MB) → giải nén ra ổ C hoặc D.
       <div class="nhan vang" style="display:block;border-radius:8px;padding:8px 10px;margin:6px 0;font-weight:400;line-height:1.5">⚠️ Chrome/Edge có thể báo <b>"không thường được tải xuống"</b> hoặc <b>"không an toàn"</b> vì chương trình tự viết, chưa mua chữ ký số. Bấm biểu tượng <b>tải xuống ⬇</b> góc trên phải → <b>⋯</b> → <b>Giữ lại</b> (Keep). Nếu phần mềm diệt virus xoá file: thêm thư mục chương trình vào <b>danh sách loại trừ</b>.</div></li>
     <li>Bấm <b>+ Thêm</b> bên dưới để lấy <b>mã ghép</b>.</li>
     <li>Bấm đúp <b>CAI-DAT.bat</b> → chọn <b>1 (MitaPro)</b> → Enter các bước mặc định → nhập mã ghép. Xong — chương trình tự chạy mỗi khi bật máy tính.</li></ol>
    <p class="mo">MitaPro vẫn tải dữ liệu từ máy vân tay như bình thường (ADMS). Nhân viên nào trong MitaPro chưa điền <b>Mã</b> sẽ hiện "mã không có trong hồ sơ" dạng <b>CC + mã chấm công</b>.</p>
    <form class="hang" id="f-mita"><input name="ten" placeholder="Tên, vd: Máy vân tay cổng" required><input type="hidden" name="loai" value="mita"><button class="nut chinh">+ Thêm</button>${mita.some(k => k.da_ghep) ? '<button type="button" class="nut" id="cap-nhat">⟳ Cập nhật ngay</button>' : ''}</form>
    ${mita.length ? `<div class="cuon" style="margin-top:10px"><table><tr><th>Máy</th><th>Tình trạng</th><th>Lần gửi gần nhất</th><th>Mã ghép</th><th></th></tr>${mita.map(k => `<tr><td>${esc(k.ten)}</td><td>${tinhTrang(k)}</td><td class="mo">${esc(k.tinh_trang || '')}</td><td><b>${esc(k.ma_ghep || '')}</b></td><td>${nut(k)}</td></tr>`).join('')}</table></div>` : ''}
    <p class="mo" style="margin-bottom:0">Máy tính phòng nhân sự tắt thì dữ liệu vẫn nằm trong máy vân tay — bật lại là tự gửi bù. </p></div>
   <div class="the" id="nhap-excel"><h2 style="margin-top:0">② Nhập file Excel từ phần mềm MITA</h2>
    <p style="margin-top:0">Trong phần mềm chấm công MITA trên máy tính: tải dữ liệu từ máy vân tay → xuất báo cáo <b>Excel</b> (dạng "Vân tay": MSNV · Ngày · Giờ vào · Giờ ra, hoặc dạng nhật ký: Mã · Thời gian) → bấm nút dưới đây chọn file.</p>
    ${co('cong_sua') ? '<button class="nut chinh" id="nhap-mita">Chọn file Excel để nhập</button>' : '<p class="mo">Bạn không có quyền sửa công nên không nhập file được.</p>'}</div>
   <div class="the" id="may-bang"><h2 style="margin-top:0">③ Máy tính bảng ở cổng (Android — Samsung…)</h2>
    <div class="kb-cai"><div><ol style="line-height:1.7;padding-left:20px;margin-top:0">
     <li>Bấm <b>+ Thêm máy</b> bên dưới (đặt tên, vd "Cổng chính") để lấy <b>mã ghép</b>.</li>
     <li>Trên máy tính bảng mở <b>Chrome</b>, quét mã QR bên cạnh bằng camera (hoặc gõ <b>${esc(location.origin)}/kiosk.html</b>) → nhập mã ghép → <b>Ghép máy</b>. Cho phép dùng <b>camera</b>.</li>
     <li>Chrome: bấm <b>⋮</b> → <b>Thêm vào màn hình chính</b> (hoặc <b>Cài đặt ứng dụng</b>) → mở lại từ biểu tượng <b>"Máy chấm công"</b> — chạy toàn màn hình.</li>
     <li><b>Khoá máy vào app</b> để nhân viên không thoát ra: Samsung → <b>Cài đặt → Bảo mật và quyền riêng tư → Cài đặt bảo mật khác → Ghim ứng dụng</b> → bật. Mở app chấm công → nút <b>Gần đây</b> (☰) → bấm biểu tượng app → <b>Ghim ứng dụng này</b>. (Bỏ ghim: giữ đồng thời <b>Quay lại + Gần đây</b>.)</li>
     <li><b>Không cho tắt màn hình:</b> Cài đặt → Màn hình → <b>Thời gian chờ màn hình</b> → lâu nhất; cắm <b>sạc thường trực</b>; đặt máy ngang, camera trước ngang tầm mặt.</li>
     <li>In <b>thẻ nhân viên có mã QR</b> (Hồ sơ nhân viên → <b>In thẻ QR</b>) — đưa thẻ trước camera là chấm, không cần gõ.</li></ol>
     <p class="mo" style="margin:0">Mất mạng vẫn chấm được: máy lưu lại kèm giờ, có mạng tự gửi (lượt đó chờ duyệt). Mỗi lượt có ảnh in sẵn mã NV + giờ — xem ở <b>Lượt quẹt & ảnh</b>.</p></div>
     <div style="text-align:center"><div id="qr-kiosk"></div><div class="mo" style="font-size:12px">Quét bằng máy tính bảng để mở trang chấm công cổng</div></div></div>
    <form class="hang" id="f"><input name="ten" placeholder="Tên máy, vd: Cổng chính" required><button class="nut chinh">+ Thêm máy</button></form>
    ${bang.length ? `<div class="cuon" style="margin-top:10px"><table><tr><th>Máy</th><th>Trạng thái</th><th>Mã ghép</th><th></th></tr>${bang.map(k => `<tr><td>${esc(k.ten)}</td><td>${k.da_ghep ? '<span class="nhan xanh">Đang hoạt động</span>' : '<span class="nhan vang">Chờ ghép</span>'}</td><td><b>${esc(k.ma_ghep || '')}</b></td><td>${nut(k)}</td></tr>`).join('')}</table></div>` : ''}</div>`;
  el.querySelectorAll('[data-cuon]').forEach(a => a.onclick = e => { e.preventDefault(); document.getElementById(a.dataset.cuon).scrollIntoView({ behavior: 'smooth' }); });
  try { const q = qrcode(0, 'M'); q.addData(location.origin + '/kiosk.html'); q.make(); el.querySelector('#qr-kiosk').innerHTML = q.createImgTag(5, 8); } catch { }
  el.querySelector('#cap-nhat')?.addEventListener('click', thu_(() => capNhatNgay(() => trangKiosk(el))));
  el.querySelector('#nhap-mita')?.addEventListener('click', thu_(() => nhapMITA(() => bao('Đã nhập — xem ở Bảng chấm công / Lượt quẹt'))));
  el.querySelectorAll('#f,#f-mita').forEach(f => f.onsubmit = thu_(async e => { e.preventDefault(); await api('kiosk', Object.fromEntries(new FormData(e.target))); trangKiosk(el); }));
  el.querySelectorAll('[data-g],[data-x]').forEach(b => b.onclick = thu_(async () => { if (b.dataset.x && !confirm('Gỡ thiết bị này? Nó sẽ không gửi được dữ liệu nữa.')) return; if (b.dataset.g && !confirm('Tạo mã ghép mới? Thiết bị đang chạy sẽ bị ngắt cho tới khi ghép lại.')) return; await api('kiosk', b.dataset.x ? { id: +b.dataset.x, xoa: true } : { id: +b.dataset.g }); trangKiosk(el); }));
}
// ===== Sức khoẻ dữ liệu: chỗ dữ liệu thiếu / mâu thuẫn =====
const khoangPhut = p => p < 60 ? p + ' phút' : p < 1440 ? Math.floor(p / 60) + ' giờ' + (p % 60 ? ' ' + p % 60 + ' phút' : '') : Math.round(p / 1440) + ' ngày';
function dongCanhBao(c) {
  if (c.loai === 'dong_bo') return `🔴 <b>Máy chấm công vân tay chưa gửi dữ liệu lên app ${khoangPhut(c.phut)}</b> (lần cuối ${ngayGio(c.lan_cuoi)}). Kiểm tra máy tính phòng nhân sự: còn bật, có mạng, chương trình đồng bộ còn chạy.`;
  if (c.loai === 'loi') return `🔴 <b>Chương trình đồng bộ máy vân tay báo lỗi</b> (${ngayGio(c.lan_cuoi)}): ${esc(String(c.tinh_trang).replace(/^Lỗi:\s*/, '').slice(0, 160))}`;
  if (c.loai === 'ngay_it') return `🟠 <b>Hôm nay đến giờ máy vân tay mới có ${c.mita} người chấm</b> (thường ngày khoảng ${c.trung_vi}). Có thể máy vân tay hoặc MitaPro đang không nhận dữ liệu.`;
  return '';
}
let CB = null, CB_LUC = 0;
async function banCanhBao() {
  if (!co('cong_xem') && !co('ns_xem')) return;
  if (!CB || Date.now() - CB_LUC > 120e3) { try { CB = (await api('suc-khoe/nhanh')).canh_bao; CB_LUC = Date.now(); } catch { return; } }
  $('#bang-cb')?.remove();
  if (!CB.length) return;
  const b = document.createElement('div'); b.id = 'bang-cb'; b.className = 'bang-cb khong-in';
  b.innerHTML = CB.map(c => `<div>${dongCanhBao(c)}</div>`).join('') + (location.hash !== '#suc-khoe' ? '<a href="#suc-khoe">Xem chi tiết →</a>' : '');
  $('#noi').prepend(b);
}
async function trangSucKhoe(el) {
  el.innerHTML = '<h1>Sức khoẻ dữ liệu</h1><p class="mo">Đang kiểm tra…</p>';
  const d = await api('suc-khoe'); CB = null;
  const suaC = co('cong_sua'), suaNS = co('ns_sua'), ve = () => trangSucKhoe(el).then(banCanhBao);
  const nv = x => `<td>${esc(x.ma)}</td><td>${esc(x.ho_ten)}</td><td>${esc(x.bo_phan || '')}</td>`;
  const ngayT = g => `${thu(g)} ${ngayVN(g)}`;
  const the = (id, tieuDe, so, mucDo, giaiThich, noiDung) => `<div class="the sk-the" id="${id}"><div class="hang"><h2 style="margin:0">${tieuDe}</h2><span class="nhan ${so ? mucDo : 'xanh'}">${so ? so : '✓ Ổn'}</span></div>
    <p class="mo" style="margin:6px 0 10px">${giaiThich}</p>${so ? noiDung : ''}</div>`;
  const bang = (dau, dong) => `<div class="cuon sk-cuon"><table><tr>${dau.map(t => `<th>${t}</th>`).join('')}</tr>${dong}</table></div>`;
  // ① đồng bộ
  const mita = d.thiet_bi.filter(k => k.loai === 'mita'), kiosk = d.thiet_bi.filter(k => k.loai !== 'mita');
  const bayMs = Date.parse(d.bay_gio.replace(' ', 'T') + 'Z'), phutTu = s => s ? Math.round((bayMs - Date.parse(s.replace(' ', 'T') + 'Z')) / 60000) : null;
  const ttTB = k => { const p = phutTu(k.lan_cuoi); if (!k.da_ghep) return '<span class="nhan vang">Chưa ghép</span>'; if (p === null) return `<span class="nhan vang">${k.loai === 'mita' ? 'Chưa từng kết nối' : 'Chưa có lượt chấm nào'}</span>`;
    return (k.loai === 'mita' ? (p > 30 || /^Lỗi/.test(k.tinh_trang || '')) : p > 1440) ? `<span class="nhan do">Im ${khoangPhut(p)}</span>` : `<span class="nhan xanh">Đang chạy</span>`; };
  const loiDB = d.dong_bo.length + mita.filter(k => k.da_ghep && !k.lan_cuoi).length;
  const s1 = the('sk-db', '① Đồng bộ máy chấm công', loiDB, 'do', 'Chương trình đồng bộ trên máy tính phòng nhân sự gửi lượt chấm từ MitaPro lên app <b>5 phút một lần</b>. Im quá 30 phút là máy tính đã tắt/ngủ, mất mạng hoặc chương trình bị tắt — lúc đó app không nhận được lượt chấm nào.',
    bang(['Thiết bị', 'Loại', 'Tình trạng', 'Lần cuối gửi / chấm', 'Thông báo gần nhất'], d.thiet_bi.map(k => `<tr><td>${esc(k.ten)}</td><td>${k.loai === 'mita' ? 'Đồng bộ máy vân tay' : 'Máy tính bảng'}</td><td>${ttTB(k)}</td><td>${esc(k.lan_cuoi || '—')}</td><td class="mo">${esc(k.tinh_trang || '')}</td></tr>`).join(''))
    + (d.thiet_bi.some(k => k.loai === 'mita' && !k.lan_cuoi) ? '<p class="mo">Thiết bị loại <b>đồng bộ máy vân tay</b> mà chưa từng kết nối: nếu đây là máy tính bảng ở cổng thì đã chọn nhầm loại — gỡ đi và tạo lại đúng loại <b>Máy tính bảng</b>.</p>' : '')
    + `<p class="mo">Cách xử lý: bật máy tính phòng nhân sự → mở chương trình đồng bộ (<b>Chạy ngầm</b>) → vào <a href="#bang-cong">Bảng chấm công</a> bấm <b>⟳ Cập nhật từ máy chấm công</b>. Nên đặt máy đó <b>không bao giờ ngủ</b> và cho chương trình <b>tự chạy khi bật máy</b>. Quản lý thiết bị ở <a href="#kiosk">Kết nối máy chấm công</a>.</p>`);
  // ② ngày ít người chấm
  const ngIt = d.ngay_it.filter(x => !x.hom_nay).sort((a, b) => b.ngay.localeCompare(a.ngay));
  const s2 = the('sk-ngay', '② Ngày thiếu dữ liệu máy vân tay', ngIt.length, 'do', `Ngày làm việc (T2–T7, 45 ngày gần nhất) mà số người chấm trên máy vân tay <b>thấp hơn 60% ngày thường</b> (thường ngày ~${ngIt[0]?.trung_vi ?? '…'} người). Thường do MitaPro không tải được dữ liệu từ máy ngày đó. Nếu là ngày nghỉ lễ / công ty nghỉ thì bỏ qua.`,
    bang(['Ngày', 'Người chấm máy vân tay', 'Có dữ liệu (cả nguồn khác)', 'Ghi chú'], ngIt.map(x => `<tr><td>${ngayT(x.ngay)}</td><td><b>${x.mita}</b></td><td>${x.tong}</td><td class="mo">${!x.tong ? 'Mất trắng — không có lượt chấm nào' : !x.mita ? 'Chỉ có dữ liệu nhập tay / Excel' : 'Thiếu một phần'}</td></tr>`).join(''))
    + '<p class="mo">Cách lấy lại: trong MitaPro tải lại dữ liệu từ máy vân tay cho ngày đó rồi bấm Cập nhật; hoặc xuất Excel từ MitaPro và nạp ở <a href="#kiosk">Kết nối máy chấm công → Nhập file máy MITA</a>.</p>');
  // ③ nghỉ mâu thuẫn
  const s3 = the('sk-nghi', '③ Ghi nghỉ cả ngày nhưng vẫn có chấm công', d.nghi_mau_thuan.length, 'do', 'Người được ghi <b>nghỉ cả ngày</b> (KP, CP, PN, OM, BN) nhưng máy vẫn ghi lượt chấm hôm đó → có thể đang <b>trừ công oan</b>, hoặc thực tế là nghỉ nửa ngày (nên đổi sang KP2/CP2…).',
    (suaC ? `<div class="hang" style="margin-bottom:8px"><button class="nut nho do" id="bo-nghi-het">Bỏ ghi nghỉ tất cả ${d.nghi_mau_thuan.length} ngày</button><span class="mo">hoặc sửa từng dòng</span></div>` : '')
    + bang(['Ngày', 'Mã', 'Họ tên', 'Bộ phận', 'Ghi nghỉ', 'Máy ghi', ''], d.nghi_mau_thuan.map((x, i) => `<tr><td>${ngayT(x.ngay)}</td>${nv(x)}<td><span class="nhan do">${esc(x.loai)}</span> ${esc(MA_NGHI[x.loai] || '')}</td><td>${esc(x.vao)}${x.ra !== x.vao ? ' – ' + esc(x.ra) : ''} <span class="mo">(${x.so_luot} lượt)</span></td>
      <td>${suaC ? `<button class="nut nho" data-nghi="${i}">Sửa</button> <button class="nut nho" data-bo="${i}">Bỏ nghỉ</button>` : ''}</td></tr>`).join('')));
  // ④ thiếu vào/ra
  const s4 = the('sk-vr', '④ Ngày thiếu giờ vào hoặc giờ ra', d.thieu_vao_ra.length, 'vang', 'Cả ngày chỉ có một lần chấm (các lượt cách nhau dưới 1 giờ), chưa ai sửa tay và không ghi nghỉ → bảng công không tính đủ giờ. Hỏi tổ trưởng giờ thực tế rồi bấm <b>Sửa giờ</b>.',
    bang(['Ngày', 'Mã', 'Họ tên', 'Bộ phận', 'Máy ghi', ''], d.thieu_vao_ra.map((x, i) => `<tr><td>${ngayT(x.ngay)}</td>${nv(x)}<td>${esc(x.vao)}${x.ra !== x.vao ? ' – ' + esc(x.ra) : ''} <span class="mo">${x.vao < '12:00' ? '(thiếu giờ ra)' : '(thiếu giờ vào)'}</span></td><td>${suaC ? `<button class="nut nho" data-vr="${i}">Sửa giờ</button>` : ''}</td></tr>`).join('')));
  // ⑤ vắng lâu
  const s5 = the('sk-vang', '⑤ Đang làm nhưng 10 ngày không chấm công', d.vang_lau.length, 'vang', 'Hồ sơ vẫn là <b>đang làm</b> nhưng 10 ngày qua không có lượt chấm nào → nếu đã nghỉ việc thì ghi <b>ngày nghỉ việc</b> để sĩ số, cơm, chuyên cần, BHXH (báo giảm) đúng; nếu là người không chấm công (văn phòng, đi công tác) thì bỏ qua.',
    bang(['Mã', 'Họ tên', 'Bộ phận', 'Lần chấm cuối', 'Ngày nghỉ đã ghi', ''], d.vang_lau.map((x, i) => `<tr>${nv(x)}<td>${x.cuoi ? ngayGio(x.cuoi) : '<span class="mo">chưa từng chấm</span>'}</td><td>${x.so_nghi || ''}</td>
      <td>${suaNS ? `<button class="nut nho" data-nv="${i}">Ghi nghỉ việc</button> <button class="nut nho" data-hs="${x.nv_id}">Hồ sơ</button>` : ''}</td></tr>`).join('')));
  // ⑥ hồ sơ thiếu
  const s6 = the('sk-hs', '⑥ Hồ sơ thiếu ca / bộ phận / ngày vào', d.ho_so_thieu.length, 'vang', 'Thiếu <b>ca</b> thì bảng công không tính được giờ; thiếu <b>bộ phận</b> thì không lọc, không báo cơm theo bộ phận được; thiếu <b>ngày vào</b> thì sai thâm niên, phép năm, thử việc.',
    bang(['Mã', 'Họ tên', 'Bộ phận', 'Ca', 'Ngày vào', ''], d.ho_so_thieu.map(x => `<tr><td>${esc(x.ma)}</td><td>${esc(x.ho_ten)}</td><td>${x.bo_phan ? esc(x.bo_phan) : '<span class="nhan do">thiếu</span>'}</td><td>${x.thieu_ca ? '<span class="nhan do">thiếu</span>' : esc(x.ca)}</td><td>${x.ngay_vao ? ngayVN(x.ngay_vao) : '<span class="nhan do">thiếu</span>'}</td>
      <td>${suaNS ? `<button class="nut nho" data-hs="${x.nv_id}">Sửa hồ sơ</button>` : ''}</td></tr>`).join('')));
  // ⑦ mã chờ + cần duyệt
  const s7 = the('sk-ma', '⑦ Mã vân tay đã chấm nhưng chưa có hồ sơ', d.ma_cho.length, 'vang', 'Người mới đã lấy vân tay nhưng chưa có hồ sơ trên app. Lượt chấm đang được <b>giữ lại</b>; thêm hồ sơ đúng mã là tự gắn vào bảng công.',
    bang(['Mã trên máy', 'Số ngày', 'Số lượt', 'Từ', 'Đến'], d.ma_cho.map(x => `<tr><td><b>${esc(x.ma)}</b></td><td>${x.so_ngay}</td><td>${x.so_luot}</td><td>${ngayGio(x.tu)}</td><td>${ngayGio(x.den)}</td></tr>`).join('')) + '<p><a class="nut nho" href="#nhan-vien">Mở Hồ sơ nhân viên để thêm →</a></p>');
  const s8 = the('sk-duyet', '⑧ Lượt chấm điện thoại / máy cổng chờ duyệt', d.can_duyet, 'vang', 'Lượt chấm ngoài vị trí xưởng hoặc máy cổng không thấy khuôn mặt — chưa duyệt thì chưa được tính công.', '<p><a class="nut nho" href="#luot">Mở Lượt quẹt & ảnh để duyệt →</a></p>');
  // ⑨ hồ sơ cá nhân
  const c = d.ca_nhan, muc = [['cccd', 'CCCD'], ['ngay_sinh', 'Ngày sinh'], ['sdt', 'Số điện thoại'], ['so_bhxh', 'Số sổ BHXH'], ['luong_bh', 'Lương đóng BHXH'], ['chua_hop_dong', 'Hợp đồng lao động'], ['chua_kich_hoat', 'Kích hoạt tài khoản app']];
  const tongThieu = muc.reduce((s, [k]) => s + (c[k] || 0), 0);
  const s9 = the('sk-cn', '⑨ Thông tin hồ sơ còn trống', tongThieu ? muc.filter(([k]) => c[k]).length + ' mục' : 0, 'lam', `Trên ${c.tong} người đang làm. Thiếu các thông tin này thì phần <b>BHXH, hợp đồng, phiếu lương trên app</b> chưa dùng được.`,
    `<div class="luoi">${muc.map(([k, t]) => `<div class="the" style="margin:0"><div class="mo">${t}</div><div class="so-lon" style="color:${c[k] ? 'var(--do)' : 'var(--chinh)'}">${c[k] ? c[k] : '✓'}</div><div class="mo">${c[k] ? 'người còn thiếu' : 'đủ'}</div></div>`).join('')}</div>`);
  const tong = [[loiDB, 'do', 'sk-db', 'Đồng bộ'], [ngIt.length, 'do', 'sk-ngay', 'Ngày thiếu dữ liệu'], [d.nghi_mau_thuan.length, 'do', 'sk-nghi', 'Nghỉ ↔ chấm công'], [d.thieu_vao_ra.length, 'vang', 'sk-vr', 'Thiếu vào/ra'], [d.vang_lau.length, 'vang', 'sk-vang', 'Vắng 10 ngày'], [d.ho_so_thieu.length, 'vang', 'sk-hs', 'Hồ sơ thiếu ca/BP'], [d.ma_cho.length, 'vang', 'sk-ma', 'Mã chưa có hồ sơ'], [d.can_duyet, 'vang', 'sk-duyet', 'Chờ duyệt']];
  el.innerHTML = `<h1>Sức khoẻ dữ liệu</h1><p class="mo" style="margin-top:-8px">Những chỗ dữ liệu chấm công / nhân sự đang <b>thiếu hoặc mâu thuẫn</b> mà không ai được báo. Kiểm tra lúc ${esc(d.bay_gio.slice(11, 16))} · xét 45 ngày gần nhất (từ ${ngayVN(d.tu)}). <button class="nut nho khong-in" id="lai">⟳ Kiểm tra lại</button></p>
    <div class="sk-tong">${tong.map(([n, m, id, t]) => `<a href="#suc-khoe" data-toi="${id}" class="sk-o ${n ? m : 'xanh'}"><b>${n || '✓'}</b><span>${t}</span></a>`).join('')}</div>
    ${s1}${s2}${s3}${s4}${s5}${s6}${s7}${s8}${s9}`;
  $('#lai').onclick = ve;
  el.querySelectorAll('[data-toi]').forEach(a => a.onclick = e => { e.preventDefault(); $('#' + a.dataset.toi).scrollIntoView({ behavior: 'smooth' }); });
  const nm = d.nghi_mau_thuan, vr = d.thieu_vao_ra;
  el.querySelectorAll('[data-nghi]').forEach(b => b.onclick = () => { const x = nm[b.dataset.nghi]; suaCong({ id: x.nv_id, ma: x.ma, ho_ten: x.ho_ten }, x.ngay, { v: x.vao, r: x.ra !== x.vao ? x.ra : '', n: x.loai }, ve); });
  el.querySelectorAll('[data-bo]').forEach(b => b.onclick = thu_(async () => { const x = nm[b.dataset.bo]; await api('nghi', { nv_id: x.nv_id, ngay: x.ngay, ma: null }); bao('Đã bỏ ghi nghỉ ' + x.ma + ' ngày ' + ngayVN(x.ngay)); ve(); }));
  $('#bo-nghi-het') && ($('#bo-nghi-het').onclick = thu_(async () => {
    if (!confirm(`Bỏ ghi nghỉ ở cả ${nm.length} ngày mà người đó vẫn có chấm công?\nNgày nào thực tế nghỉ nửa ngày thì nên sửa từng dòng sang KP2/CP2 thay vì bỏ hết.`)) return;
    const r = await api('nghi/lo', { ds: nm.map(x => ({ ma: x.ma, ngay: x.ngay, loai: '' })) }); bao(`Đã bỏ ghi nghỉ ${r.so} ngày`); ve(); }));
  el.querySelectorAll('[data-vr]').forEach(b => b.onclick = () => { const x = vr[b.dataset.vr], sang = x.vao < '12:00'; suaCong({ id: x.nv_id, ma: x.ma, ho_ten: x.ho_ten }, x.ngay, { v: sang ? x.vao : '', r: sang ? '' : x.ra }, ve); });
  el.querySelectorAll('[data-hs]').forEach(b => b.onclick = thu_(async () => { const ds = await api('nhan-vien?trang_thai=tat_ca'), n = ds.find(x => x.id === +b.dataset.hs); if (n) suaNV(n, ve); }));
  el.querySelectorAll('[data-nv]').forEach(b => b.onclick = () => { const x = d.vang_lau[b.dataset.nv], mac = x.cuoi ? congNgayJS(x.cuoi.slice(0, 10), 1) : d.hom_nay;
    hop(`<h2>Ghi nghỉ việc · ${esc(x.ma)} – ${esc(x.ho_ten)}</h2><p class="mo">Lần chấm cuối: ${x.cuoi ? esc(x.cuoi) : 'chưa từng chấm'}</p>
      <form id="f" class="form"><label class="o">Ngày nghỉ việc (ngày đầu không còn đi làm)<input name="ngay_nghi" type="date" required value="${mac}"></label><label class="o">Lý do<input name="ly_do_nghi" value="Không đi làm, không báo"></label></form>
      <p class="mo">Sau khi ghi, người này không còn trong sĩ số / bảng cơm từ ngày đó; trang <b>Báo tăng / giảm BHXH</b> sẽ gợi ý báo giảm.</p>
      <div class="hang"><button class="nut chinh" id="l">Lưu</button><button class="nut" data-dong>Huỷ</button></div>`, h => {
      h.querySelector('#l').onclick = thu_(async () => { const f = Object.fromEntries(new FormData(h.querySelector('#f'))); if (!f.ngay_nghi) throw new Error('Chọn ngày nghỉ việc'); await api('nhan-vien', { id: x.nv_id, ...f }); h.remove(); bao('Đã ghi nghỉ việc'); ve(); });
    }); });
}
// trang mở giao diện máy tính bảng ở cổng
function trangMayCong(el) {
  const url = location.origin + '/kiosk.html';
  el.innerHTML = `<h1>Máy chấm công cổng (tablet)</h1>
   <div class="the kb-cai"><div>
    <p style="margin-top:0">Giao diện chạy trên <b>máy tính bảng Android (Samsung…)</b> đặt ở cổng: nhân viên <b>gõ mã → thấy tên, bộ phận → bấm Chụp selfie</b> (đếm 3‑2‑1, máy kiểm tra có khuôn mặt) — có giọng nói tiếng Việt.</p>
    <div class="hang"><a class="nut chinh to" href="/kiosk.html" target="_blank" style="text-decoration:none">Mở giao diện máy chấm công ↗</a><a class="nut" href="#kiosk">Lấy mã ghép / hướng dẫn cài Samsung</a></div>
    <p class="mo">Lần đầu mở trên máy nào sẽ hỏi <b>mã ghép</b> (lấy ở trang Kết nối máy chấm công → mục ③). Đã ghép thì mở lại là vào thẳng màn hình chấm công.</p></div>
    <div style="text-align:center"><div id="qr-mc"></div><div class="mo" style="font-size:12px">Quét bằng máy tính bảng để mở<br>${esc(url)}</div></div></div>`;
  try { const q = qrcode(0, 'M'); q.addData(url); q.make(); el.querySelector('#qr-mc').innerHTML = q.createImgTag(5, 8); } catch { }
}
// đọc toạ độ từ link Google Maps hoặc chuỗi "vĩ độ, kinh độ"
function docToaDo(u) {
  let t = String(u || ''); try { t = decodeURIComponent(t); } catch {}
  const m = t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || t.match(/(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (!m) return null;
  const lat = +m[1], lng = +m[2];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? [+lat.toFixed(7), +lng.toFixed(7)] : null;
}
async function trangCauHinh(el) {
  const c = await api('cau-hinh');
  el.innerHTML = `<h1>Cài đặt</h1>
   <div class="the"><h2 style="margin-top:0">Chấm công bằng điện thoại</h2>
    <label class="o">Địa chỉ IP mạng công ty (mỗi dòng một IP) — IP bạn đang dùng: <b>${esc(c.ip_hien_tai)}</b><textarea id="ip" rows="2">${esc((c.ip_cong_ty || []).join('\n'))}</textarea></label>
    <h3 style="margin:14px 0 4px">Vị trí xưởng</h3><p class="mo" style="margin-top:0">Nhân viên chỉ chấm công bằng điện thoại được khi đứng <b>trong bán kính</b> quanh vị trí này. Sửa xong bấm <b>Lưu cài đặt</b> ở cuối trang.</p>
    <div id="dd"></div>
    <div class="hang" style="margin-top:8px"><button class="nut nho" id="lay-gps">+ Thêm vị trí tôi đang đứng</button><button class="nut nho" id="dan-gm">+ Dán link Google Maps</button></div></div>
   <div class="the"><h2 style="margin-top:0">Ca làm việc</h2><div class="cuon"><table><tr><th>Mã</th><th>Tên</th><th>Vào</th><th>Ra</th><th>Nghỉ trưa từ</th><th>đến</th><th>Giờ HC</th><th>Đến sớm ≥ phút thì tính TC (0 = không)</th></tr>
    ${c.ca_lam.map(k => `<tr data-ma="${esc(k.ma)}"><td>${esc(k.ma)}</td><td><input name="ten" value="${esc(k.ten)}"></td>${['gio_vao', 'gio_ra', 'nghi_tu', 'nghi_den'].map(f => `<td><input type="time" name="${f}" value="${esc(k[f])}"></td>`).join('')}<td><input name="gio_hc" type="number" step="0.5" style="width:70px" value="${k.gio_hc}"></td><td><input name="tc_som_phut" type="number" style="width:80px" value="${k.tc_som_phut || 0}"></td></tr>`).join('')}</table></div>
    <label class="o" style="margin-top:10px">Mức thưởng chuyên cần (đồng/tháng)<input id="mcc" type="number" step="1000" min="0" value="${c.muc_chuyen_can ?? 1200000}"></label>
    <label style="display:block;margin-top:10px"><input type="checkbox" id="lt" ${c.lam_tron_tc ? 'checked' : ''}> Làm tròn giờ tăng ca theo 0,5 giờ (cách tính cũ tháng 4). Bỏ chọn = tính giờ thực như bảng lương tháng 11.</label></div>
   <div class="the"><h2 style="margin-top:0">Cơm</h2><div class="form">${(c.bua_an || []).map((b, i) => `<label class="o">${esc(b.ten)} — giờ chốt<input type="time" data-bua="${i}" value="${esc(b.chot)}"></label>`).join('')}
    <label class="o">Tiền hỗ trợ cơm / ngày<input id="tc" type="number" value="${esc(c.tien_com)}"></label></div>
    <label class="o" style="margin-top:10px">Ngày ăn chay chung (mùng 1, rằm — mỗi dòng một ngày YYYY-MM-DD)<textarea id="chay" rows="2">${esc((c.ngay_chay || []).join('\n'))}</textarea></label></div>
   <div class="the"><label class="o">Lưu ảnh chấm công (ngày)<input id="la" type="number" value="${esc(c.luu_anh_ngay)}"></label></div>
   <button class="nut chinh" id="luu">Lưu cài đặt</button>`;
  let DD = (c.dia_diem || []).map(d => ({ ...d }));
  const veDD = () => {
    $('#dd').innerHTML = DD.map((d, i) => `<div class="dd-the" data-i="${i}"><div class="dd-o">
        <label class="o">Tên<input data-k="ten" value="${esc(d.ten || '')}"></label>
        <div class="o"><span>Giới hạn bán kính chấm công</span><div class="hang" style="gap:8px;flex-wrap:nowrap"><input type="number" class="dd-so" data-k="bk_so" min="50" max="1000" step="10" value="${d.ban_kinh}"><b>mét</b><input type="range" data-k="ban_kinh" min="50" max="1000" step="10" value="${d.ban_kinh}" style="flex:1"></div></div>
        <div class="hang" style="gap:6px">${[150, 200, 250, 300, 500].map(r => `<button class="nut nho${+d.ban_kinh === r ? ' chinh' : ''}" data-r="${r}">${r} m</button>`).join('')}</div>
        <label class="o">Toạ độ (vĩ độ, kinh độ) — dán link Google Maps vào đây cũng được<input data-k="toa_do" value="${(+d.lat).toFixed(7)}, ${(+d.lng).toFixed(7)}"></label>
        <div class="hang" style="gap:8px"><button class="nut nho" data-dung>📍 Đổi thành vị trí tôi đang đứng</button><span class="gian"></span><a href="#" data-xoa style="color:#c0392b">Xoá vị trí này</a></div></div>
      <div>${banDo(d.lat, d.lng, 200)}</div></div>`).join('') || '<p class="mo">Chưa có vị trí xưởng — nhân viên sẽ không chấm được bằng điện thoại.</p>';
    $('#dd').querySelectorAll('.dd-the').forEach(t => { const d = DD[+t.dataset.i];
      t.querySelector('[data-k=ten]').oninput = e => d.ten = e.target.value;
      const so = t.querySelector('[data-k=bk_so]'), keo = t.querySelector('[data-k=ban_kinh]');
      keo.oninput = () => { d.ban_kinh = +keo.value; so.value = keo.value; };
      keo.onchange = veDD;
      so.oninput = () => { const v = +so.value; if (v >= 50 && v <= 1000) { d.ban_kinh = v; keo.value = v; } };
      so.onchange = () => { d.ban_kinh = Math.min(1000, Math.max(50, Math.round(+so.value || 250))); if (+so.value !== d.ban_kinh) bao('Bán kính từ 50 đến 1000 mét'); veDD(); };
      t.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { d.ban_kinh = +b.dataset.r; veDD(); });
      t.querySelector('[data-k=toa_do]').onchange = e => { const m = docToaDo(e.target.value); if (!m) { bao('Không đọc được toạ độ — nhập dạng 11.0486989, 106.7769686 hoặc dán link Google Maps', true); return veDD(); } d.lat = m[0]; d.lng = m[1]; veDD(); bao('Đã đổi toạ độ — nhớ bấm Lưu cài đặt'); };
      t.querySelector('[data-dung]').onclick = () => navigator.geolocation.getCurrentPosition(p => { if (p.coords.accuracy > 100) return bao(`GPS chưa chính xác (±${Math.round(p.coords.accuracy)} m) — ra chỗ thoáng rồi bấm lại`, true); d.lat = +p.coords.latitude.toFixed(7); d.lng = +p.coords.longitude.toFixed(7); veDD(); bao('Đã đổi toạ độ — nhớ bấm Lưu cài đặt'); }, () => bao('Không lấy được vị trí', true), { enableHighAccuracy: true });
      t.querySelector('[data-xoa]').onclick = e => { e.preventDefault(); if (confirm('Xoá vị trí ' + (d.ten || '') + '?')) { DD.splice(+t.dataset.i, 1); veDD(); } };
    });
  };
  veDD();
  const themDD = (lat, lng) => { DD.push({ ten: DD.length ? 'Xưởng ' + (DD.length + 1) : 'Nhà xưởng', lat: +(+lat).toFixed(7), lng: +(+lng).toFixed(7), ban_kinh: 250 }); veDD(); bao('Đã thêm — nhớ bấm Lưu cài đặt'); };
  $('#lay-gps').onclick = () => navigator.geolocation.getCurrentPosition(p => themDD(p.coords.latitude, p.coords.longitude), () => bao('Không lấy được vị trí', true), { enableHighAccuracy: true });
  $('#dan-gm').onclick = () => {
    const u = prompt('Dán link Google Maps (hoặc toạ độ dạng 11.0487, 106.7770):'); if (!u) return;
    const m = docToaDo(u);
    if (!m) return bao('Không đọc được toạ độ trong link. Trên Google Maps: bấm giữ vào vị trí xưởng → bấm vào dòng toạ độ để chép → dán vào đây.', true);
    themDD(m[0], m[1]);
  };
  $('#luu').onclick = thu_(async () => {
    const bua = c.bua_an.map((b, i) => ({ ...b, chot: el.querySelector(`[data-bua="${i}"]`).value }));
    await api('cau-hinh', {
      ip_cong_ty: $('#ip').value.split(/\s+/).filter(Boolean), dia_diem: DD.map(d => ({ ten: (d.ten || '').trim() || 'Xưởng', lat: +d.lat, lng: +d.lng, ban_kinh: Math.min(1000, Math.max(50, +d.ban_kinh || 250)) })),
      bua_an: bua, tien_com: +$('#tc').value, ngay_chay: $('#chay').value.split(/\s+/).filter(Boolean), luu_anh_ngay: +$('#la').value, lam_tron_tc: $('#lt').checked, muc_chuyen_can: +$('#mcc').value,
      ca_lam: [...el.querySelectorAll('tr[data-ma]')].map(r => ({ ma: r.dataset.ma, ...Object.fromEntries([...r.querySelectorAll('input')].map(i => [i.name, i.value])) })),
    });
    bao('Đã lưu cài đặt');
  });
}
async function trangNhatKy(el) {
  const ds = await api('nhat-ky');
  el.innerHTML = `<h1>Nhật ký thao tác</h1><div class="cuon"><table><tr><th>Lúc</th><th>Người</th><th>Việc</th><th>Chi tiết</th></tr>${ds.map(k => `<tr><td>${esc(k.luc)}</td><td>${esc(k.ho_ten)}</td><td>${esc(k.viec)}</td><td style="font-size:12px;max-width:520px;word-break:break-all">${esc(k.chi_tiet)}</td></tr>`).join('')}</table></div>`;
}

batDau();

// Máy tính bảng chấm công: QR động cho điện thoại + quét thẻ / gõ mã + chụp ảnh. Mất mạng thì lưu lại, có mạng gửi sau.
'use strict';
const $ = s => document.querySelector(s);
let TOKEN = localStorage.kiosk_token || '';
const gioVN = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 19).replace('T', ' ');

async function goi(duong, du_lieu) {
  const r = await fetch('/api/' + duong, { method: du_lieu ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Kiosk': TOKEN }, body: du_lieu ? JSON.stringify(du_lieu) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && duong !== 'kiosk/ghep') { localStorage.removeItem('kiosk_token'); location.reload(); }
  if (!r.ok) { const e = new Error(j.loi || 'Lỗi ' + r.status); e.maychu = true; throw e; }
  return j;
}

// ---- ghép máy ----
if (!TOKEN) {
  $('#ghep').style.display = 'block';
  $('#nut-ghep').onclick = async () => {
    try { const j = await goi('kiosk/ghep', { ma_ghep: $('#ma-ghep').value.trim() }); localStorage.kiosk_token = j.token; location.reload(); }
    catch (e) { $('#loi-ghep').textContent = e.message; }
  };
} else batDau();

async function batDau() {
  $('#man').style.display = 'grid';
  // đồng hồ + QR động
  let qrCu = '';
  const capNhatQR = async () => {
    try {
      const j = await goi('kiosk/qr'); $('#ten-may').textContent = j.ten;
      if (j.qr !== qrCu) { qrCu = j.qr; const q = qrcode(0, 'M'); q.addData(location.origin + '/#qr=' + j.qr); q.make(); $('#qr').innerHTML = q.createImgTag(6, 0); }
      setTimeout(capNhatQR, Math.min(j.het_sau, 30) * 1000 + 300);
    } catch { $('#qr').innerHTML = '<div style="color:#333;padding:30px;text-align:center">Mất mạng — vẫn chấm bằng thẻ/mã được</div>'; setTimeout(capNhatQR, 10000); }
  };
  capNhatQR();
  setInterval(() => { const g = gioVN(); $('#gio').textContent = g.slice(11, 16); $('#ngay').textContent = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'][new Date(g.slice(0, 10)).getUTCDay()] + ', ' + g.slice(8, 10) + '/' + g.slice(5, 7) + '/' + g.slice(0, 4); }, 1000);

  // camera
  try { $('#v').srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640 } }); }
  catch { $('#goi-y-the').textContent = 'Không mở được camera — kiểm tra quyền camera'; }

  // bàn phím số
  const o = $('#o-ma');
  $('#phim').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button>${n}</button>`).join('') + '<button class="xoa">⌫</button><button>0</button><button class="ok">Chấm</button>';
  $('#phim').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.classList.contains('xoa')) o.value = o.value.slice(0, -1); else if (b.classList.contains('ok')) cham(o.value); else if (o.value.length < 6) o.value += b.textContent; };

  // quét thẻ QR bằng camera (Chrome Android có BarcodeDetector)
  if ('BarcodeDetector' in window) {
    const bd = new BarcodeDetector({ formats: ['qr_code'] }); let ban = false;
    setInterval(async () => {
      if (ban || !$('#v').videoWidth) return;
      try { const kq = await bd.detect($('#v')); const ma = kq.map(x => x.rawValue).find(x => /^BLD:\d+$/.test(x)); if (ma) { ban = true; await cham(ma.slice(4), true); setTimeout(() => ban = false, 3000); } } catch { }
    }, 400);
  } else $('#goi-y-the').textContent = 'Gõ mã nhân viên rồi bấm Chấm';

  setInterval(guiHangCho, 30000); guiHangCho();
}

function chup() {
  const v = $('#v'); if (!v.videoWidth) return null;
  const c = document.createElement('canvas'); c.width = 400; c.height = Math.round(400 * v.videoHeight / v.videoWidth);
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.65);
}
function hien(html, loi = false) {
  const k = $('#kq'); k.innerHTML = html; k.className = loi ? 'loi' : ''; k.style.display = 'flex';
  clearTimeout(hien.t); hien.t = setTimeout(() => k.style.display = 'none', loi ? 3500 : 2200);
}
const noi = s => { try { const u = new SpeechSynthesisUtterance(s); u.lang = 'vi-VN'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { } };

async function cham(ma, the = false) {
  ma = String(ma || '').trim(); $('#o-ma').value = '';
  if (!/^\d{1,6}$/.test(ma)) return hien('Mã nhân viên không hợp lệ', true);
  ma = ma.padStart(5, '0');
  const anh = chup(); if (!anh) return hien('Camera chưa sẵn sàng', true);
  const goi_ = { ma, anh, the };
  try {
    const j = await goi('kiosk/cham', goi_);
    hien(`<div>✓ ${j.trung ? 'Đã chấm rồi' : 'Chấm công thành công'}</div><b>${j.ho_ten}</b><div>${j.bo_phan || ''} · ${j.luc.slice(11, 16)}</div>`);
    noi(j.ho_ten);
  } catch (e) {
    if (e.maychu) return hien(e.message, true);
    // mất mạng: lưu lại với giờ trên máy, gửi sau
    const cho = JSON.parse(localStorage.hang_cho || '[]'); cho.push({ ...goi_, ngoai_tuyen: true, luc_may: gioVN() }); localStorage.hang_cho = JSON.stringify(cho.slice(-300));
    hien(`<div>✓ Đã ghi nhận (mất mạng)</div><b>Mã ${ma}</b><div>${gioVN().slice(11, 16)} — sẽ gửi khi có mạng</div>`); demCho();
  }
}
async function guiHangCho() {
  let cho = JSON.parse(localStorage.hang_cho || '[]'); if (!cho.length) return demCho();
  const con = [];
  for (const x of cho) { try { await goi('kiosk/cham', x); } catch (e) { if (!e.maychu) con.push(x); } }
  localStorage.hang_cho = JSON.stringify(con); demCho();
}
function demCho() { const n = JSON.parse(localStorage.hang_cho || '[]').length; $('#cho').style.display = n ? 'block' : 'none'; $('#cho').textContent = `${n} lượt chờ gửi`; }

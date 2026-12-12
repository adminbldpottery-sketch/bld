// Máy tính bảng / iPad chấm công ở cổng: quét thẻ nhân viên (QR) hoặc gõ mã + chụp ảnh. Mất mạng thì lưu lại, có mạng gửi sau.
// Quét thẻ: Chrome Android dùng BarcodeDetector; iPad/Safari không có → dùng thư viện jsQR.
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
  // tên máy + tình trạng mạng (kiểm tra mỗi 60 giây)
  const kiemMang = async () => {
    try { const j = await goi('kiosk/qr'); TEN_MAY = j.ten; $('#ten-may').textContent = j.ten; $('#mang').className = 'mang co'; $('#mang').textContent = 'Đã kết nối'; }
    catch (e) { if (!e.maychu) { $('#mang').className = 'mang mat'; $('#mang').textContent = 'Mất mạng — vẫn chấm được, có mạng sẽ tự gửi'; } }
    setTimeout(kiemMang, 60000);
  };
  kiemMang();
  // giữ màn hình luôn sáng (iPad iOS 16.4+, Chrome)
  const giuSang = async () => { try { await navigator.wakeLock?.request('screen'); } catch { } };
  giuSang(); document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && giuSang());
  setInterval(() => { const g = gioVN(); $('#gio').textContent = g.slice(11, 16); $('#ngay').textContent = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'][new Date(g.slice(0, 10)).getUTCDay()] + ', ' + g.slice(8, 10) + '/' + g.slice(5, 7) + '/' + g.slice(0, 4); }, 1000);

  // camera
  try { $('#v').srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640 } }); }
  catch { $('#goi-y-the').textContent = 'Không mở được camera — kiểm tra quyền camera'; }

  // bàn phím số
  const o = $('#o-ma');
  $('#phim').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button>${n}</button>`).join('') + '<button class="xoa">⌫</button><button>0</button><button class="ok">Chấm</button>';
  $('#phim').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.classList.contains('xoa')) o.value = o.value.slice(0, -1); else if (b.classList.contains('ok')) cham(o.value); else if (o.value.length < 6) o.value += b.textContent; };

  // quét thẻ QR bằng camera
  let docQR = null;
  if ('BarcodeDetector' in window) { const bd = new BarcodeDetector({ formats: ['qr_code'] }); docQR = async v => (await bd.detect(v)).map(x => x.rawValue); }
  else {
    await new Promise(r => { const sc = document.createElement('script'); sc.src = 'lib/jsQR.js'; sc.onload = sc.onerror = r; document.head.appendChild(sc); });
    if (window.jsQR) {
      const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
      docQR = async v => { c.width = 480; c.height = Math.round(480 * v.videoHeight / v.videoWidth); g.drawImage(v, 0, 0, c.width, c.height);
        const kq = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' }); return kq ? [kq.data] : []; };
    }
  }
  if (docQR) {
    let ban = false;
    setInterval(async () => {
      if (ban || !$('#v').videoWidth) return;
      try { const ma = (await docQR($('#v'))).find(x => /^BLD:\d+$/.test(x)); if (ma) { ban = true; await cham(ma.slice(4), true); setTimeout(() => ban = false, 3000); } } catch { }
    }, 450);
  } else $('#goi-y-the').textContent = 'Gõ mã nhân viên rồi bấm Chấm';

  setInterval(guiHangCho, 30000); guiHangCho();
  setTimeout(taiMat, 1500);   // tải sẵn bộ nhận diện khuôn mặt
  setTimeout(() => { if (!chonGiong()) $('#giong').style.display = 'block'; }, 4000);
  // trình duyệt chỉ cho phát tiếng sau lần chạm đầu tiên → chạm đầu tiên nói lời chào
  document.addEventListener('pointerdown', () => noi('Xin chào', false), { once: true });
}

let TEN_MAY = '';
function chup(ma) {
  const v = $('#v'); if (!v.videoWidth) return null;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 400; c.height = Math.round(400 * v.videoHeight / v.videoWidth);
  g.drawImage(v, 0, 0, c.width, c.height);
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, c.height - 30, c.width, 30); g.fillStyle = '#fff'; g.font = '600 14px system-ui,sans-serif';
  g.fillText(`${ma} · ${gioVN().slice(0, 16)}${TEN_MAY ? ' · ' + TEN_MAY : ''}`, 8, c.height - 10);
  return c.toDataURL('image/jpeg', 0.65);
}
function hien(html, loi = false) {
  const k = $('#kq'); k.innerHTML = html; k.className = loi ? 'loi' : ''; k.style.display = 'flex';
  clearTimeout(hien.t); hien.t = setTimeout(() => k.style.display = 'none', loi ? 3500 : 3000);
}
// ---- giọng nói tiếng Việt: chọn đúng giọng vi-VN (Samsung/Android: Google Chuyển văn bản thành giọng nói) ----
let GIONG = null;
// ưu tiên giọng NỮ tiếng Việt: HoaiMy (Microsoft), giọng Google vi-VN (mặc định là nữ); tránh giọng nam (NamMinh…)
const chonGiong = () => { try {
  const vi = speechSynthesis.getVoices().filter(v => /^vi/i.test(v.lang) || /vietnam/i.test(v.name)), nam = v => /NamMinh|male|nam\b/i.test(v.name) && !/female/i.test(v.name);
  GIONG = vi.find(v => /HoaiMy|female|nữ/i.test(v.name)) || vi.find(v => /google/i.test(v.name) && !nam(v)) || vi.find(v => !nam(v)) || vi[0] || null;
} catch { } return GIONG; };
try { speechSynthesis.onvoiceschanged = chonGiong; chonGiong(); } catch { }
// chỉ đọc khi máy có giọng tiếng Việt — không để giọng tiếng Anh đọc sai tiếng Việt
const noi = (s, cat = true) => { try { if (!GIONG && !chonGiong()) return; const u = new SpeechSynthesisUtterance(s); u.lang = 'vi-VN'; u.voice = GIONG; u.rate = 0.95; u.pitch = 1.15; if (cat) speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { } };

// ---- phát hiện khuôn mặt (face-api, chỉ phát hiện CÓ mặt — không so là ai). Tải ngầm; lỗi thì vẫn chụp bình thường ----
let MAT_SAN = null;
const taiMat = () => MAT_SAN ||= new Promise(r => { const sc = document.createElement('script'); sc.src = 'lib/face/face-api.js'; sc.onload = r; sc.onerror = r; document.head.appendChild(sc); })
  .then(() => window.faceapi?.nets.tinyFaceDetector.loadFromUri('lib/face')).then(() => !!window.faceapi).catch(() => false);
const coMat = async v => { try { return !!(await faceapi.detectSingleFace(v, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 }))); } catch { return false; } };

// bước xác nhận: hiện tên + bộ phận → bấm "Chụp selfie" → đếm 3-2-1 → chụp khi thấy khuôn mặt (Huỷ / 30 giây không bấm thì tự huỷ)
let DANG_CHAM = false;
async function quetMat(ma) {
  const m = $('#mat'), v2 = $('#v2'), tt = $('#mat-tt'), oval = $('.oval'); let ten = '';
  try { const nv = await goi('kiosk/nv?ma=' + ma); ten = `<div class="ma">Mã ${ma}</div><b>${nv.ho_ten}</b><div>Bộ phận: ${nv.bo_phan || '—'}</div>`; noi(`Xin chào ${nv.ho_ten}. Mời nhìn vào camera rồi bấm chụp`); }
  catch (e) { if (e.maychu) { hien(e.message, true); noi('Không tìm thấy mã nhân viên. Vui lòng nhập lại'); return null; } noi('Mất mạng. Máy vẫn ghi nhận, có mạng sẽ gửi'); ten = `<b>Mã ${ma}</b><div>Mất mạng — vẫn chụp, có mạng sẽ gửi</div>`; }
  $('#mat-ten').innerHTML = ten; v2.srcObject = $('#v').srcObject; m.style.display = 'flex'; $('#dem').textContent = ''; $('#nut-chup').disabled = false;
  const nhanDien = await taiMat(); let thay = false, mo = true;
  // vòng nhận diện: khung xanh khi thấy mặt
  (async () => { while (mo && nhanDien) { thay = await coMat(v2); oval.classList.toggle('thay', thay); tt.textContent = thay ? '✓ Đã nhận diện khuôn mặt' : 'Đưa mặt vào khung'; await new Promise(r => setTimeout(r, 180)); } })();
  if (!nhanDien) tt.textContent = 'Đưa mặt vào khung rồi bấm chụp';
  const chon = await new Promise(r => { $('#nut-chup').onclick = () => r(true); $('#nut-huy').onclick = () => r(false); m.huy = setTimeout(() => r(false), 30000); });
  clearTimeout(m.huy); $('#nut-chup').onclick = null; $('#nut-chup').disabled = true;
  let anh = null, khong_mat = false;
  if (chon) {
    for (const [n, doc] of [[3, 'Ba'], [2, 'Hai'], [1, 'Một']]) { $('#dem').textContent = n; noi(doc); await new Promise(r => setTimeout(r, 800)); }
    // chờ tối đa 5 giây cho tới khi thấy khuôn mặt; vẫn không thấy thì chụp nhưng lượt này chờ duyệt
    if (nhanDien && !thay) noi('Chưa thấy khuôn mặt. Nhìn thẳng vào camera');
    for (let i = 0; nhanDien && !thay && i < 25; i++) { $('#dem').textContent = '…'; tt.textContent = 'Chưa thấy khuôn mặt — nhìn thẳng vào camera'; await new Promise(r => setTimeout(r, 200)); }
    khong_mat = nhanDien && !thay;
    $('#dem').textContent = '📸'; m.classList.add('chop'); anh = chup(ma); await new Promise(r => setTimeout(r, 300)); m.classList.remove('chop');
  }
  if (!chon) noi('Đã huỷ');
  mo = false; m.style.display = 'none'; $('#nut-huy').onclick = null; oval.classList.remove('thay');
  return anh && { anh, khong_mat };
}

async function cham(ma, the = false) {
  ma = String(ma || '').trim(); $('#o-ma').value = '';
  if (!/^\d{1,6}$/.test(ma)) { noi('Vui lòng nhập mã nhân viên'); return hien('Mã nhân viên không hợp lệ', true); }
  if (DANG_CHAM) return; DANG_CHAM = true;
  try { return await cham_(ma.padStart(5, '0'), the); } finally { DANG_CHAM = false; }
}
async function cham_(ma, the) {
  if (!$('#v').videoWidth) return hien('Camera chưa sẵn sàng', true);
  const kqMat = await quetMat(ma); if (!kqMat) return;
  const { anh, khong_mat } = kqMat, goi_ = { ma, anh, the, khong_mat };
  try {
    const j = await goi('kiosk/cham', goi_);
    hien(`<img src="${anh}" class="anh-kq"><div>✓ ${j.trung ? 'Đã chấm rồi' : 'Chấm công thành công'}</div><b>${j.ho_ten}</b><div>${j.bo_phan || ''} · ${j.luc.slice(11, 16)}</div>${khong_mat ? '<div style="font-size:18px;opacity:.85">Ảnh chưa rõ mặt — quản lý sẽ xem lại</div>' : ''}`);
    noi(j.trung ? 'Bạn đã chấm công rồi' : `Chấm công thành công. ${j.luc.slice(11, 13)} giờ ${j.luc.slice(14, 16)} phút`);
  } catch (e) {
    if (e.maychu) { noi('Chấm công không thành công'); return hien(e.message, true); }
    // mất mạng: lưu lại với giờ trên máy, gửi sau
    const cho = JSON.parse(localStorage.hang_cho || '[]'); cho.push({ ...goi_, ngoai_tuyen: true, luc_may: gioVN() }); localStorage.hang_cho = JSON.stringify(cho.slice(-300));
    hien(`<img src="${anh}" class="anh-kq"><div>✓ Đã ghi nhận (mất mạng)</div><b>Mã ${ma}</b><div>${gioVN().slice(11, 16)} — sẽ gửi khi có mạng</div>`); demCho();
  }
}
async function guiHangCho() {
  let cho = JSON.parse(localStorage.hang_cho || '[]'); if (!cho.length) return demCho();
  const con = [];
  for (const x of cho) { try { await goi('kiosk/cham', x); } catch (e) { if (!e.maychu) con.push(x); } }
  localStorage.hang_cho = JSON.stringify(con); demCho();
}
function demCho() { const n = JSON.parse(localStorage.hang_cho || '[]').length; $('#cho').style.display = n ? 'block' : 'none'; $('#cho').textContent = `${n} lượt chờ gửi`; }

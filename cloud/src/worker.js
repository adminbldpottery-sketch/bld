// App Nhân sự & Chấm công — Bằng Lăng Đá. Cloudflare Worker + D1 + R2 (ảnh chấm công).
// Giao diện tĩnh ở ../web; chỉ /api/* chạy qua file này.
import {
  datDB, all, one, run, prep, batch, bayGio, homNay, congNgay, phut, Loi, sai, cam, json, ngauNhien, sha256, hmac, maSo,
  bamMK, dungMK, cauHinh, datCauHinh, ghiNhatKy, VAI_TRO, vaiCaoHon, coQuyen, dsQuyen, kiemDuoc, MA_QUYEN, chan, phamVi, locBoPhan, trongPhamVi,
} from './nen.js';
import { bangThang, tinhHomNay, suatCom } from './cong.js';

const COOKIE = 'cc_phien';
const MA_NGHI = ['PN', 'PN2', 'CP', 'CP2', 'KP', 'KP2', 'BN', 'QBT', 'OM', 'L', 'HH'];
const MON = ['man', 'chay', 'bun', 'khong'];
let BAO_MAT = '; Secure';

const traJson = (code, body, them = {}) => new Response(JSON.stringify(body), {
  status: code, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', ...them },
});
const datCookie = (token, tuoi) => ({ 'Set-Cookie': `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${tuoi}${BAO_MAT}` });
function layCookie(req) {
  for (const p of (req.headers.get('Cookie') || '').split(';')) { const [k, ...v] = p.trim().split('='); if (k === COOKIE) return v.join('='); }
  return null;
}
const NV_COT = ['ma', 'ho_ten', 'bo_phan', 'to_nhom', 'cong_ty', 'chuc_vu', 'quoc_tich', 'loai_ld', 'ngay_vao', 'ngay_nghi', 'ly_do_nghi', 'ngay_sinh', 'gioi_tinh',
  'cccd', 'cccd_ngay_cap', 'cccd_noi_cap', 'dan_toc', 'ton_giao', 'que_quan', 'tam_tru', 'sdt', 'trinh_do', 'so_bhxh', 'ngay_dong_bh', 'ghi_chu', 'ca', 'mon_mac_dinh'];
// thông báo gửi tới tôi: chưa thu hồi, gửi toàn công ty hoặc có bộ phận của tôi (tham số: bo_phan)
const TB_CHO_TOI = `t.thu_hoi=0 and (t.gui_cho is null or exists (select 1 from json_each(t.gui_cho) j where j.value = ?))`;
const tbNhan = gc => { const bp = json(gc, []); return bp.length ? `bo_phan in (${bp.map(() => '?').join(',')})` : '1'; };
const thongTinCty = async () => { const c = await cauHinh('hd_cty', {}); return { ...c, ten: c.ten || await cauHinh('ten_cong_ty', '') }; };
const conLam = ngay => `(ngay_nghi is null or ngay_nghi = '' or ngay_nghi > '${ngay}')`;
const gonNV = u => ({ id: u.id, ma: u.ma, ho_ten: u.ho_ten, bo_phan: u.bo_phan, chuc_vu: u.chuc_vu, vai_tro: u.vai_tro, ten_vai_tro: VAI_TRO[u.vai_tro]?.ten,
  quyen: dsQuyen(u), quyen_them: json(u.quyen_them, []), pham_vi: json(u.pham_vi, []), cho_cham_dt: u.cho_cham_dt, cham_ngoai: u.cham_ngoai, mon_mac_dinh: u.mon_mac_dinh });

// ---------- phiên đăng nhập ----------
async function toiLa(req) {
  const t = layCookie(req); if (!t) return null;
  const p = await one('select nv_id from phien where token=? and het_han > ?', await sha256(t), bayGio());
  if (!p) return null;
  return one('select * from nhan_vien where id=?', p.nv_id);
}
async function moPhien(nv) {
  const t = ngauNhien(32), ngay = nv.vai_tro === 'nhan_vien' ? 60 : 7;
  await run('insert into phien(token,nv_id,het_han) values(?,?,?)', await sha256(t), nv.id, congNgay(homNay(), ngay) + ' 23:59:59');
  return datCookie(t, ngay * 86400);
}
const canMK = vai => vai === 'nhan_vien' ? /^\d{6}$/ : /^.{8,}$/;
const loiMK = vai => vai === 'nhan_vien' ? 'Mã PIN phải gồm đúng 6 chữ số' : 'Mật khẩu phải có ít nhất 8 ký tự';

async function dangNhap(ma, mk) {
  const nv = await one('select * from nhan_vien where ma=?', String(ma || '').trim());
  if (!nv || !nv.mat_khau) throw sai('Sai mã nhân viên hoặc mật khẩu (tài khoản mới cần kích hoạt trước)');
  if (nv.khoa_den && nv.khoa_den > bayGio()) throw sai('Sai quá nhiều lần, tài khoản tạm khóa tới ' + nv.khoa_den.slice(11, 16));
  if (nv.ngay_nghi && nv.ngay_nghi <= homNay()) throw cam('Tài khoản đã nghỉ việc');
  if (!await dungMK(String(mk || ''), nv.mat_khau)) {
    const so = (nv.sai_so || 0) + 1;
    await run('update nhan_vien set sai_so=?, khoa_den=? where id=?', so >= 5 ? 0 : so, so >= 5 ? new Date(Date.now() + 7 * 3600e3 + 15 * 60e3).toISOString().slice(0, 19).replace('T', ' ') : null, nv.id);
    throw sai('Sai mã nhân viên hoặc mật khẩu');
  }
  await run('update nhan_vien set sai_so=0, khoa_den=null where id=?', nv.id);
  return nv;
}

// ---------- ảnh (R2) ----------
async function luuAnh(env, ma, nguon, anh) {
  if (!anh || !env.ANH) return null;
  const b64 = String(anh).split(',').pop(); const s = atob(b64); if (s.length > 400000) throw sai('Ảnh quá lớn');
  const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  const now = bayGio(), key = `anh/${now.slice(0, 10)}/${ma}_${now.slice(11).replace(/:/g, '')}_${nguon}.jpg`;
  await env.ANH.put(key, u, { httpMetadata: { contentType: 'image/jpeg' } });
  return key;
}

// ---------- QR động của máy tính bảng ----------
const KHE = 30;
const kheNay = () => Math.floor(Date.now() / 1000 / KHE);
async function taoQR(k, khe = kheNay()) { return `${k.id}.${khe}.${(await hmac(k.bi_mat, `${k.id}.${khe}`)).slice(0, 20)}`; }
async function kiemQR(qr) {
  const [id, khe] = String(qr || '').split('.');
  const k = id && await one('select * from kiosk where id=?', +id);
  if (!k) return false;
  if (![kheNay(), kheNay() - 1].includes(+khe)) return false;
  return (await taoQR(k, +khe)) === qr;
}
async function kioskTuHeader(req) {
  const t = req.headers.get('X-Kiosk'); if (!t) throw new Loi(401, 'Máy chưa được ghép');
  const k = await one('select * from kiosk where token=?', await sha256(t));
  if (!k) throw new Loi(401, 'Máy chưa được ghép hoặc đã bị gỡ');
  return k;
}
const khoangCach = (a, b, c, d) => { const R = 6371000, r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };

async function ghiLuot(nv, nguon, extra) {
  const luc = extra.luc || bayGio();
  const truoc1p = new Date(Date.parse(luc.replace(' ', 'T') + 'Z') - 60e3).toISOString().slice(0, 19).replace('T', ' ');
  const gan = await one('select luc from luot_cham where nv_id=? and luc > ? and luc <= ? order by luc desc limit 1', nv.id, truoc1p, luc);
  if (gan) return { trung: true, luc: gan.luc };
  await run('insert or ignore into luot_cham(nv_id,luc,nguon,thiet_bi,anh,lat,lng,ip,xac_thuc,can_duyet) values(?,?,?,?,?,?,?,?,?,?)',
    nv.id, luc, nguon, extra.thiet_bi, extra.anh, extra.lat, extra.lng, extra.ip, extra.xac_thuc, extra.can_duyet ? 1 : 0);
  return { luc };
}

// ---------- lượt chấm của mã chưa có hồ sơ: khi có hồ sơ thì gắn vào bảng công ----------
const KHOP_MA = `(n.ma = c.ma or (c.ma not glob '*[^0-9]*' and n.ma not glob '*[^0-9]*' and n.ma != '' and c.ma != '' and cast(n.ma as integer) = cast(c.ma as integer)))`;
// chương trình đồng bộ MITA chạy 5 phút/lần: im > 30 phút hoặc báo lỗi = có vấn đề
async function canhBaoDongBo() {
  const ds = await all("select ten, lan_cuoi, tinh_trang from kiosk where loai = 'mita' and token is not null and lan_cuoi is not null");
  const bay = Date.parse(bayGio().replace(' ', 'T') + 'Z'), r = [];
  for (const k of ds) {
    const p = Math.round((bay - Date.parse(k.lan_cuoi.replace(' ', 'T') + 'Z')) / 60000);
    if (p > 30) r.push({ loai: 'dong_bo', ten: k.ten, lan_cuoi: k.lan_cuoi, phut: p });
    else if (/^Lỗi/.test(k.tinh_trang || '')) r.push({ loai: 'loi', ten: k.ten, lan_cuoi: k.lan_cuoi, tinh_trang: k.tinh_trang });
  }
  return r;
}
// ngày làm việc (T2–T7) có số người chấm máy vân tay thấp bất thường so với trung vị → nghi mất dữ liệu
function xetNgayIt(theoNgay, nay) {
  const thuCN = g => new Date(g + 'T00:00:00Z').getUTCDay() === 0;
  const ds = theoNgay.filter(x => !thuCN(x.ngay) && x.ngay < nay && x.mita > 0).map(x => x.mita).sort((a, b) => a - b);
  if (ds.length < 3 || ds[ds.length >> 1] < 10) return [];
  const tv = ds[ds.length >> 1], r = [], gio = bayGio().slice(11, 16);
  const theo = new Map(theoNgay.map(x => [x.ngay, x]));
  // đi từng ngày (cả ngày không có bản ghi nào — mất trắng)
  for (let g = theoNgay.reduce((a, x) => x.ngay < a ? x.ngay : a, nay); g < nay; g = congNgay(g, 1)) {
    if (thuCN(g)) continue;
    const x = theo.get(g) || { mita: 0, tong: 0 };
    if (x.mita < tv * 0.6) r.push({ loai: 'ngay_it', ngay: g, mita: x.mita, tong: x.tong ?? x.mita, trung_vi: tv });
  }
  // hôm nay: sau 9 giờ mà máy vân tay mới có dưới một nửa số người thường ngày
  const hn = theoNgay.find(x => x.ngay === nay)?.mita || 0;
  if (!thuCN(nay) && gio >= '09:00' && hn < tv * 0.5) r.push({ loai: 'ngay_it', hom_nay: true, ngay: nay, mita: hn, trung_vi: tv });
  return r;
}
async function ganLuotCho() {
  if (!(await one('select 1 x from luot_cho limit 1'))) return 0;
  const r = await run(`insert or ignore into luot_cham(nv_id,luc,nguon,thiet_bi,xac_thuc) select n.id, c.luc, 'mita', c.thiet_bi, 'mita' from luot_cho c join nhan_vien n on ${KHOP_MA}`);
  await run(`delete from luot_cho where exists (select 1 from nhan_vien n where ${KHOP_MA.replaceAll('c.ma', 'luot_cho.ma')})`);
  return r.meta?.changes || 0;
}

// ---------- đặt cơm: có còn sửa được không ----------
async function hetGioChot(ngay, bua) {
  const b = (await cauHinh('bua_an', [])).find(x => x.ma === bua);
  if (!b) throw sai('Bữa ăn không hợp lệ');
  return bayGio() > `${ngay} ${b.chot}:00`;
}

// ---------- danh sách NV theo phạm vi ----------
// ngay: còn làm tới ngày này; den: đã vào làm trước/đúng ngày này (bảng tháng: den = cuối tháng để có cả người vào giữa tháng)
async function dsNVPhamVi(toi, ngay = homNay(), boPhan = '', den = ngay) {
  const l = locBoPhan(toi);
  let sql = `select * from nhan_vien where ${conLam(ngay)} and (ngay_vao is null or ngay_vao='' or ngay_vao <= ?)` + l.sql;
  const p = [den, ...l.p];
  if (boPhan) { sql += ' and bo_phan=?'; p.push(boPhan); }
  return all(sql + ' order by bo_phan, to_nhom, ma', ...p);
}

// =====================================================================
async function xuLy(req, env, url) {
  const dd = url.pathname, m = req.method, q = url.searchParams;
  const body = m === 'POST' ? await req.json().catch(() => ({})) : {};
  const ip = req.headers.get('CF-Connecting-IP') || '';

  // ---------- không cần đăng nhập ----------
  if (dd === '/api/khoi-tao' && m === 'GET') return { can_khoi_tao: !(await one("select id from nhan_vien where vai_tro='giam_doc' and mat_khau is not null")) };
  if (dd === '/api/khoi-tao' && m === 'POST') {
    if (await one("select id from nhan_vien where vai_tro='giam_doc' and mat_khau is not null")) throw cam('Hệ thống đã có tài khoản giám đốc');
    if (!body.ma || !body.ho_ten) throw sai('Thiếu mã hoặc họ tên');
    if (!canMK('giam_doc').test(body.mat_khau || '')) throw sai(loiMK('giam_doc'));
    const mk = await bamMK(body.mat_khau);
    await run(`insert into nhan_vien(ma,ho_ten,vai_tro,mat_khau,bo_phan,chuc_vu) values(?,?,'giam_doc',?,'Ban Giám đốc','Giám đốc')
      on conflict(ma) do update set vai_tro='giam_doc', mat_khau=excluded.mat_khau`, body.ma.trim(), body.ho_ten.trim(), mk);
    return { ok: true };
  }
  if (dd === '/api/dang-nhap' && m === 'POST') {
    const nv = await dangNhap(body.ma, body.mat_khau);
    return [{ ok: true, toi: gonNV(nv) }, await moPhien(nv)];
  }
  if (dd === '/api/kich-hoat' && m === 'POST') {
    const nv = await one('select * from nhan_vien where ma=?', String(body.ma || '').trim());
    if (!nv || !nv.ma_kich_hoat || nv.ma_kich_hoat !== String(body.ma_kich_hoat || '').trim()) throw sai('Mã kích hoạt không đúng. Hỏi phòng nhân sự để lấy mã.');
    if (!canMK(nv.vai_tro).test(body.mat_khau || '')) throw sai(loiMK(nv.vai_tro));
    await run('update nhan_vien set mat_khau=?, ma_kich_hoat=null, sai_so=0, khoa_den=null where id=?', await bamMK(body.mat_khau), nv.id);
    return [{ ok: true, toi: gonNV(nv) }, await moPhien(nv)];
  }
  if (dd === '/api/dang-xuat') {
    const t = layCookie(req); if (t) await run('delete from phien where token=?', await sha256(t));
    return [{ ok: true }, datCookie('', 0)];
  }

  // ---------- máy tính bảng (kiosk) ----------
  // chương trình đồng bộ máy vân tay MITA (chạy trên máy tính phòng nhân sự) gửi lượt chấm lên: [{ma, luc}]
  if (dd === '/api/mita/hoi' && m === 'POST') {   // chương trình đồng bộ hỏi: có ai bấm "Cập nhật ngay" không?
    const k = await kioskTuHeader(req);
    return { can: !!k.yeu_cau };
  }
  if (dd === '/api/mita/day' && m === 'POST') {
    const k = await kioskTuHeader(req);
    if (k.loai !== 'mita') throw cam('Thiết bị này không phải loại máy vân tay MITA');
    const ds = Array.isArray(body.ds) ? body.ds.slice(0, 5000) : [];
    // mã trên máy vân tay thường bỏ số 0 đầu (769 ↔ 00769): so theo số nếu là số
    const nv = await all('select id, ma from nhan_vien'), theoMa = new Map();
    for (const x of nv) { theoMa.set(x.ma, x.id); if (/^\d+$/.test(x.ma) && !theoMa.has('#' + +x.ma)) theoMa.set('#' + +x.ma, x.id); }
    const tim = ma => { ma = String(ma ?? '').trim(); return theoMa.get(ma) ?? (/^\d+$/.test(ma) ? theoMa.get('#' + +ma) : undefined); };
    const stm = [], khongCo = new Set();
    for (const r of ds) {
      const id = tim(r.ma), luc = String(r.luc || '').replace('T', ' ').slice(0, 19);
      if (!/^\d{4}-\d\d-\d\d \d\d:\d\d(:\d\d)?$/.test(luc)) continue;
      if (!id) {   // chưa có hồ sơ: giữ lại, thêm nhân viên là tự gắn vào bảng công
        const ma = String(r.ma ?? '').trim(); if (!ma) continue;
        khongCo.add(ma); stm.push(prep('insert or ignore into luot_cho(ma,luc,thiet_bi) values(?,?,?)', ma, luc.length === 16 ? luc + ':00' : luc, k.ten)); continue;
      }
      stm.push(prep("insert or ignore into luot_cham(nv_id,luc,nguon,thiet_bi,xac_thuc) values(?,?,'mita',?,'mita')", id, luc.length === 16 ? luc + ':00' : luc, k.ten));
    }
    let moi = 0;
    for (let i = 0; i < stm.length; i += 100) moi += (await batch(stm.slice(i, i + 100))).reduce((s, r) => s + (r.meta?.changes || 0), 0);
    const tt = body.loi ? 'Lỗi: ' + String(body.loi).slice(0, 300) : `Nhận ${ds.length} lượt, mới ${moi}` + (khongCo.size ? ` · ${khongCo.size} mã không có trong hồ sơ` : '') + (body.may ? ` · ${String(body.may).slice(0, 80)}` : '');
    await run('update kiosk set lan_cuoi=?, tinh_trang=?, yeu_cau=null where id=?', bayGio(), tt, k.id);
    return { ok: true, nhan: ds.length, moi, khong_co_ma: [...khongCo].slice(0, 50) };
  }
  if (dd === '/api/kiosk/ghep' && m === 'POST') {
    const k = await one('select * from kiosk where ma_ghep=?', String(body.ma_ghep || '').trim());
    if (!k) throw sai('Mã ghép không đúng hoặc đã dùng');
    const t = ngauNhien(32);
    await run('update kiosk set token=?, ma_ghep=null where id=?', await sha256(t), k.id);
    return { token: t, ten: k.ten };
  }
  if (dd === '/api/kiosk/qr') {
    const k = await kioskTuHeader(req);
    return { qr: await taoQR(k), het_sau: KHE - Math.floor(Date.now() / 1000) % KHE, ten: k.ten, gio: bayGio() };
  }
  if (dd === '/api/kiosk/nv') {                                 // máy cổng: gõ mã → hiện tên để nhân viên xác nhận trước khi chụp mặt
    await kioskTuHeader(req);
    const nv = await one(`select ho_ten, bo_phan from nhan_vien where ma=? and ${conLam(homNay())}`, String(q.get('ma') || '').replace(/^BLD:/, '').trim());
    if (!nv) throw sai('Không tìm thấy mã nhân viên ' + (q.get('ma') || ''));
    return nv;
  }
  if (dd === '/api/kiosk/cham' && m === 'POST') {
    const k = await kioskTuHeader(req);
    const ma = String(body.ma || '').replace(/^BLD:/, '').trim();
    const nv = await one(`select * from nhan_vien where ma=? and ${conLam(homNay())}`, ma);
    if (!nv) throw sai('Không tìm thấy mã nhân viên ' + ma);
    if (!body.anh) throw sai('Chưa chụp được ảnh, thử lại');
    // lượt quẹt lúc mất mạng: lấy giờ của máy tính bảng (trong vòng 48 giờ), đánh dấu cần duyệt
    let luc = null, can_duyet = 0;
    if (body.ngoai_tuyen && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(body.luc_may || '')) {
      if (body.luc_may > bayGio() || body.luc_may < congNgay(homNay(), -2)) throw sai('Giờ trên máy tính bảng không hợp lệ');
      luc = body.luc_may; can_duyet = 1;
    }
    if (body.khong_mat) can_duyet = 1;                            // máy không thấy khuôn mặt trong ảnh → quản lý xem lại
    const anh = await luuAnh(env, nv.ma, 'kiosk', body.anh);
    const kq = await ghiLuot(nv, 'kiosk', { luc, thiet_bi: k.ten, anh, ip, xac_thuc: body.the ? 'the' : 'go_ma', can_duyet });
    return { ok: true, ho_ten: nv.ho_ten, bo_phan: nv.bo_phan, luc: kq.luc, trung: !!kq.trung };
  }

  // ---------- từ đây phải đăng nhập ----------
  const toi = await toiLa(req);
  if (!toi) throw new Loi(401, 'Chưa đăng nhập');

  if (dd === '/api/toi') return { toi: gonNV(toi), dia_diem: toi.cho_cham_dt ? await cauHinh('dia_diem', []) : [], cong_ty: await cauHinh('ten_cong_ty', ''), bua_an: await cauHinh('bua_an', []), muc_cc: +(await cauHinh('muc_chuyen_can', 1200000)), vai_quyen: Object.fromEntries(Object.entries(VAI_TRO).map(([k, v]) => [k, v.quyen])), tb_moi: (await one(`select count(*) n from thong_bao t where ${TB_CHO_TOI} and not exists (select 1 from thong_bao_doc d where d.tb_id=t.id and d.nv_id=?)`, toi.bo_phan || '', toi.id)).n };

  // ===== THÔNG BÁO =====
  if (dd === '/api/toi/thong-bao' && m === 'GET') {
    return all(`select t.id, t.tieu_de, t.noi_dung, t.quan_trong, t.tao_luc, t.gui_cho, n.ho_ten nguoi_gui, d.luc da_doc
      from thong_bao t left join nhan_vien n on n.id=t.nguoi left join thong_bao_doc d on d.tb_id=t.id and d.nv_id=?
      where ${TB_CHO_TOI} order by t.id desc limit 60`, toi.id, toi.bo_phan || '');
  }
  if (dd === '/api/toi/thong-bao/doc' && m === 'POST') {
    const ids = (body.tat_ca ? (await all(`select id from thong_bao t where ${TB_CHO_TOI}`, toi.bo_phan || '')).map(x => x.id) : [body.id]).map(Number).filter(Boolean);
    if (ids.length) await batch(ids.map(id => prep('insert or ignore into thong_bao_doc(tb_id,nv_id) values(?,?)', id, toi.id)));
    return { ok: true };
  }
  if (dd === '/api/thong-bao' && m === 'GET') {
    chan(toi, 'tb_gui');
    const pv = phamVi(toi), dk = pv ? ' where t.nguoi=?' : '', p = pv ? [toi.id] : [];
    const ds = await all(`select t.*, n.ho_ten nguoi_gui, (select count(*) from thong_bao_doc d where d.tb_id=t.id) so_doc
      from thong_bao t left join nhan_vien n on n.id=t.nguoi${dk} order by t.id desc limit 100`, ...p);
    for (const t of ds) t.so_nhan = (await one(`select count(*) n from nhan_vien where ${conLam(homNay())} and ${tbNhan(t.gui_cho)}`, ...json(t.gui_cho, []))).n;
    return ds;
  }
  if (dd === '/api/thong-bao' && m === 'POST') {
    chan(toi, 'tb_gui');
    const tieu_de = String(body.tieu_de || '').trim().slice(0, 200), noi_dung = String(body.noi_dung || '').trim().slice(0, 5000);
    if (!tieu_de) throw sai('Cần nhập tiêu đề');
    let bp = Array.isArray(body.bo_phan) ? [...new Set(body.bo_phan.map(String).filter(Boolean))] : [];
    const pv = phamVi(toi);
    if (pv) { if (!bp.length) throw cam('Quản lý bộ phận chỉ gửi được cho bộ phận mình quản lý — hãy chọn bộ phận'); bp.forEach(b => trongPhamVi(toi, b)); }
    const r = await run('insert into thong_bao(tieu_de,noi_dung,gui_cho,quan_trong,nguoi) values(?,?,?,?,?)', tieu_de, noi_dung, bp.length ? JSON.stringify(bp) : null, body.quan_trong ? 1 : 0, toi.id);
    if (r.meta?.last_row_id) await run('insert or ignore into thong_bao_doc(tb_id,nv_id) values(?,?)', r.meta.last_row_id, toi.id);   // người gửi coi như đã đọc
    await ghiNhatKy(toi.id, 'thong_bao', { tieu_de, gui_cho: bp.length ? bp : 'toàn công ty' });
    return { ok: true, id: r.meta?.last_row_id };
  }
  if (dd === '/api/thong-bao/thu-hoi' && m === 'POST') {
    chan(toi, 'tb_gui');
    const t = await one('select * from thong_bao where id=?', body.id); if (!t) throw sai('Không tìm thấy thông báo');
    if (t.nguoi !== toi.id && !['giam_doc', 'quan_ly_xuong'].includes(toi.vai_tro)) throw cam('Chỉ người gửi, Giám đốc hoặc Quản lý xưởng được thu hồi');
    await run('update thong_bao set thu_hoi=? where id=?', body.khoi_phuc ? 0 : 1, t.id);
    await ghiNhatKy(toi.id, body.khoi_phuc ? 'thong_bao_khoi_phuc' : 'thong_bao_thu_hoi', { id: t.id, tieu_de: t.tieu_de });
    return { ok: true };
  }
  if (dd === '/api/thong-bao/nguoi-doc' && m === 'GET') {
    chan(toi, 'tb_gui');
    const t = await one('select * from thong_bao where id=?', q.get('id')); if (!t) throw sai('Không tìm thấy thông báo');
    if (phamVi(toi) && t.nguoi !== toi.id) throw cam('Bạn không xem được thông báo này');
    return all(`select n.ma, n.ho_ten, n.bo_phan, d.luc from nhan_vien n left join thong_bao_doc d on d.tb_id=? and d.nv_id=n.id
      where ${conLam(homNay())} and ${tbNhan(t.gui_cho)} order by d.luc is not null, n.bo_phan, n.ma`, t.id, ...json(t.gui_cho, []));
  }
  if (dd === '/api/doi-mat-khau' && m === 'POST') {
    if (!await dungMK(String(body.cu || ''), toi.mat_khau)) throw sai('Mật khẩu/PIN hiện tại không đúng');
    if (!canMK(toi.vai_tro).test(body.moi || '')) throw sai(loiMK(toi.vai_tro));
    await run('update nhan_vien set mat_khau=? where id=?', await bamMK(body.moi), toi.id);
    return { ok: true };
  }

  // ===== NHÂN VIÊN TỰ PHỤC VỤ =====
  if (dd === '/api/toi/cham' && m === 'POST') {
    if (!toi.cho_cham_dt) throw cam('Bạn chưa được bật chấm công bằng điện thoại. Hãy chấm ở máy MITA hoặc máy tính bảng.');
    if (!body.anh) throw sai('Cần chụp ảnh khuôn mặt');
    if (!body.may) throw sai('Thiếu mã điện thoại');
    if (body.lat == null || body.lng == null || !isFinite(+body.lat) || !isFinite(+body.lng)) throw sai('Cần bật định vị (GPS) để chấm công bằng điện thoại');
    if (toi.may_dt && toi.may_dt !== body.may) throw cam('Điện thoại này chưa được đăng ký cho bạn. Nhờ phòng nhân sự gỡ máy cũ.');
    if (!toi.may_dt) await run('update nhan_vien set may_dt=? where id=?', body.may, toi.id);
    // Chỉ tính công khi đứng trong khu vực xưởng (địa điểm GPS trong Cài đặt). Ngoài xưởng: chỉ người được bật "chấm ngoài" (tài xế, công tác) — chờ duyệt.
    const dsDD = await cauHinh('dia_diem', []), acc = +body.acc || 0;
    if (acc > 100) throw sai(`Vị trí GPS chưa chính xác (sai số ±${Math.round(acc)} m). Ra chỗ thoáng, bật Vị trí chính xác cao, chờ vài giây rồi bấm lại.`);
    const gan = dsDD.map(d => ({ ...d, kc: khoangCach(d.lat, d.lng, +body.lat, +body.lng) })).sort((x, y) => x.kc - y.kc)[0];
    const quaQR = body.qr && await kiemQR(body.qr), quaWifi = ip && (await cauHinh('ip_cong_ty', [])).includes(ip);
    let xac_thuc = null, can_duyet = 0;
    if (gan && gan.kc <= (gan.ban_kinh || 150)) xac_thuc = quaQR ? 'qr' : quaWifi ? 'wifi' : 'gps';
    else if (toi.cham_ngoai) { xac_thuc = 'gps_ngoai'; can_duyet = 1; }
    else if (!dsDD.length && (quaQR || quaWifi)) xac_thuc = quaQR ? 'qr' : 'wifi';   // công ty chưa cài vị trí xưởng: dùng QR/WiFi như cũ
    if (!xac_thuc) throw cam(gan ? `Bạn đang ở ngoài khu vực xưởng (cách ${gan.ten || 'xưởng'} khoảng ${gan.kc < 1000 ? Math.round(gan.kc) + ' m' : (gan.kc / 1000).toFixed(1).replace('.', ',') + ' km'}). Chỉ chấm công được khi đang ở trong xưởng.`
      : 'Công ty chưa cài vị trí xưởng — nhờ quản trị vào Cài đặt → Địa điểm GPS.');
    const anh = await luuAnh(env, toi.ma, 'dt', body.anh);
    const kq = await ghiLuot(toi, 'dien_thoai', { thiet_bi: body.may.slice(0, 12), anh, lat: body.lat, lng: body.lng, ip, xac_thuc, can_duyet });
    return { ok: true, luc: kq.luc, trung: !!kq.trung, xac_thuc };
  }
  if (dd === '/api/toi/cong') {
    const thang = q.get('thang') || homNay().slice(0, 7);
    const t = await bangThang(thang, [toi]);
    const luot = await all('select luc, nguon, xac_thuc from luot_cham where nv_id=? and luc like ? order by luc', toi.id, thang + '%');
    return { ...t, dong: t.dong[0], luot };
  }
  if (dd === '/api/toi/com' && m === 'GET') {
    const ngay = q.get('ngay') || homNay(), bua = await cauHinh('bua_an', []);
    const kq = [];
    for (const b of bua) {
      const s = (await suatCom(ngay, b.ma, [toi]))[0];
      kq.push({ ...b, mon: s.mon, tu_dong: s.tu_dong, khoa: await hetGioChot(ngay, b.ma) });
    }
    return { ngay, bua: kq, mon_mac_dinh: toi.mon_mac_dinh };
  }
  if (dd === '/api/toi/com' && m === 'POST') {
    const ngay = body.ngay || homNay();
    if (!MON.includes(body.mon)) throw sai('Món không hợp lệ');
    if (ngay < homNay()) throw sai('Không đặt cơm cho ngày đã qua');
    if (await hetGioChot(ngay, body.bua)) throw sai('Đã quá giờ chốt cơm bữa này');
    await run('insert into dat_com(ngay,bua,nv_id,mon,nguoi_dat,luc) values(?,?,?,?,?,?) on conflict(ngay,bua,nv_id) do update set mon=excluded.mon, nguoi_dat=excluded.nguoi_dat, luc=excluded.luc',
      ngay, body.bua, toi.id, body.mon, toi.id, bayGio());
    return { ok: true };
  }
  if (dd === '/api/toi/mon-mac-dinh' && m === 'POST') {
    if (!MON.includes(body.mon)) throw sai('Món không hợp lệ');
    await run('update nhan_vien set mon_mac_dinh=? where id=?', body.mon, toi.id);
    return { ok: true };
  }
  if (dd === '/api/toi/don-phep' && m === 'GET') return all('select * from don_phep where nv_id=? order by id desc limit 50', toi.id);
  if (dd === '/api/toi/don-phep' && m === 'POST') {
    if (!MA_NGHI.includes(body.ma) || !body.tu_ngay) throw sai('Thiếu loại phép hoặc ngày');
    const den = body.den_ngay || body.tu_ngay; if (den < body.tu_ngay) throw sai('Ngày kết thúc trước ngày bắt đầu');
    await run('insert into don_phep(nv_id,tu_ngay,den_ngay,ma,ly_do) values(?,?,?,?,?)', toi.id, body.tu_ngay, den, body.ma, body.ly_do || '');
    return { ok: true };
  }
  if (dd === '/api/toi/phieu-luong' && m === 'GET')
    return all("select id, thang, thuc_lanh, da_xem, dong_y from phieu_luong where nv_id=? and trang_thai='phat_hanh' order by thang desc limit 24", toi.id);
  if (dd === '/api/toi/phieu-luong' && m === 'POST') {             // phải nhập lại PIN mới xem được lương
    if (!await dungMK(String(body.pin || ''), toi.mat_khau)) throw sai('Mã PIN không đúng');
    const p = await one("select * from phieu_luong where nv_id=? and thang=? and trang_thai='phat_hanh'", toi.id, body.thang);
    if (!p) throw sai('Chưa có phiếu lương tháng này');
    if (!p.da_xem) await run('update phieu_luong set da_xem=? where id=?', bayGio(), p.id);
    const tm = await all('select * from thac_mac where phieu_id=? order by id', p.id);
    return { ...p, du_lieu: json(p.du_lieu, {}), thac_mac: tm };
  }
  if (dd === '/api/toi/phieu-luong/dong-y' && m === 'POST') {
    await run("update phieu_luong set dong_y=? where id=? and nv_id=? and trang_thai='phat_hanh'", bayGio(), body.id, toi.id);
    return { ok: true };
  }
  if (dd === '/api/toi/thac-mac' && m === 'POST') {
    const p = await one("select id from phieu_luong where id=? and nv_id=? and trang_thai='phat_hanh'", body.phieu_id, toi.id);
    if (!p || !String(body.noi_dung || '').trim()) throw sai('Thiếu nội dung');
    await run('insert into thac_mac(phieu_id,nv_id,noi_dung) values(?,?,?)', p.id, toi.id, String(body.noi_dung).slice(0, 1000));
    return { ok: true };
  }

  // ===== QUẢN TRỊ =====
  // ---- hợp đồng lao động ----
  if (dd === '/api/hop-dong' && m === 'GET') {
    chan(toi, 'ns_xem');
    const l = locBoPhan(toi, 'n.bo_phan'), xemLuong = coQuyen(toi, 'luong_xem');
    const nvId = +q.get('nv_id') || 0, conN = conLam(homNay()).replaceAll('ngay_nghi', 'n.ngay_nghi');
    const rows = await all(`select h.*, n.ma, n.ho_ten, n.bo_phan, n.chuc_vu, n.ngay_vao, n.loai_ld from hop_dong h join nhan_vien n on n.id=h.nv_id
      where ${nvId ? 'h.nv_id=?' : conN}${l.sql} order by h.tu_ngay desc, h.id desc`, ...(nvId ? [nvId] : []), ...l.p);
    const nv = nvId ? [] : await all(`select id, ma, ho_ten, bo_phan, chuc_vu, ngay_vao, loai_ld from nhan_vien n where ${conN}${l.sql} order by bo_phan, ma`, ...l.p);
    return { hom_nay: homNay(), xem_luong: xemLuong, hd: rows.map(r => xemLuong ? r : { ...r, luong_cb: null, phu_cap: null }), nv };
  }
  if (dd === '/api/hop-dong' && m === 'POST') {
    chan(toi, 'ns_sua');
    if (body.xoa) { await run('delete from hop_dong where id=?', +body.id); await ghiNhatKy(toi.id, 'xoa_hd', { id: body.id }); return { ok: true }; }
    const LOAI = ['thu_viec', 'xac_dinh', 'khong_xac_dinh'], ngay = s => /^\d{4}-\d\d-\d\d$/.test(s || '') ? s : null;
    const v = { loai: body.loai, tu_ngay: ngay(body.tu_ngay), den_ngay: body.loai === 'khong_xac_dinh' ? null : ngay(body.den_ngay), ngay_ky: ngay(body.ngay_ky),
      cham_dut: ngay(body.cham_dut), so_hd: String(body.so_hd || '').trim().slice(0, 60) || null, cong_viec: String(body.cong_viec || '').slice(0, 300) || null,
      ghi_chu: String(body.ghi_chu || '').slice(0, 1000) || null };
    if (!LOAI.includes(v.loai)) throw sai('Chọn loại hợp đồng');
    if (!v.tu_ngay) throw sai('Cần ngày bắt đầu');
    if (v.loai !== 'khong_xac_dinh' && !v.den_ngay) throw sai('Hợp đồng có thời hạn cần ngày kết thúc');
    if (v.den_ngay && v.den_ngay < v.tu_ngay) throw sai('Ngày kết thúc trước ngày bắt đầu');
    if (coQuyen(toi, 'luong_xem')) { v.luong_cb = body.luong_cb === '' || body.luong_cb == null ? null : Math.round(+body.luong_cb) || null; v.phu_cap = String(body.phu_cap || '').slice(0, 500) || null; }
    if (body.id) {
      const k = Object.keys(v);
      await run(`update hop_dong set ${k.map(x => x + '=?').join(',')} where id=?`, ...k.map(x => v[x]), +body.id);
      await ghiNhatKy(toi.id, 'sua_hd', { id: body.id, so_hd: v.so_hd, loai: v.loai, tu_ngay: v.tu_ngay, den_ngay: v.den_ngay });
      return { ok: true, id: +body.id };
    }
    const nv = await one('select id from nhan_vien where id=?', +body.nv_id); if (!nv) throw sai('Không tìm thấy nhân viên');
    if (!v.so_hd) { const n = (await one('select count(*) n from hop_dong where substr(tu_ngay,1,4)=?', v.tu_ngay.slice(0, 4))).n + 1; v.so_hd = `${String(n).padStart(3, '0')}/${v.tu_ngay.slice(0, 4)}/HĐLĐ-BLĐ`; }
    const k = Object.keys(v);
    const r = await run(`insert into hop_dong(nv_id, nguoi_tao, ${k.join(',')}) values(?, ?, ${k.map(() => '?').join(',')})`, nv.id, toi.id, ...k.map(x => v[x]));
    await ghiNhatKy(toi.id, 'them_hd', { nv_id: nv.id, so_hd: v.so_hd, loai: v.loai });
    return { ok: true, id: r.meta.last_row_id, so_hd: v.so_hd };
  }
  if (dd === '/api/hop-dong/in' && m === 'GET') {        // đủ thông tin để in hợp đồng
    chan(toi, 'ns_sua');
    const h = await one('select * from hop_dong where id=?', +q.get('id')); if (!h) throw sai('Không tìm thấy hợp đồng');
    const nv = await one('select * from nhan_vien where id=?', h.nv_id); delete nv.mat_khau; delete nv.ma_kich_hoat;
    if (!coQuyen(toi, 'luong_xem')) { h.luong_cb = null; h.phu_cap = null; }
    return { hd: h, nv, cty: await thongTinCty() };
  }
  if (dd === '/api/hop-dong/cty' && m === 'GET') { chan(toi, 'ns_xem'); return thongTinCty(); }
  if (dd === '/api/hop-dong/cty' && m === 'POST') {      // thông tin công ty in trên hợp đồng
    chan(toi, 'ns_sua');
    const v = {}; for (const k of ['ten', 'dia_chi', 'mst', 'dien_thoai', 'dai_dien', 'chuc_vu', 'gio_lam', 'tra_luong']) v[k] = String(body[k] || '').slice(0, 300);
    await datCauHinh('hd_cty', v); return { ok: true };
  }
  // ---- đào tạo người mới ----
  if (dd === '/api/dao-tao' && m === 'GET') {
    chan(toi, 'ns_xem');
    const l = locBoPhan(toi), so = Math.min(Math.max(+q.get('so_ngay') || 90, 7), 730), tu = congNgay(homNay(), -so);
    const nv = await all(`select id, ma, ho_ten, bo_phan, chuc_vu, ngay_vao from nhan_vien where ${conLam(homNay())} and ngay_vao >= ?${l.sql} order by ngay_vao desc, ma`, tu, ...l.p);
    const muc = await all('select * from dao_tao_muc where an=0 order by thu_tu, id');
    const xong = nv.length ? await all(`select d.*, x.ho_ten nguoi from dao_tao d left join nhan_vien x on x.id=d.nguoi_xac_nhan where d.nv_id in (${nv.map(() => '?').join(',')})`, ...nv.map(x => x.id)) : [];
    return { hom_nay: homNay(), nv, muc, xong, sua: coQuyen(toi, 'ns_sua') || toi.vai_tro === 'quan_ly', sua_muc: coQuyen(toi, 'ns_sua') };
  }
  if (dd === '/api/dao-tao' && m === 'POST') {           // đánh dấu xong / bỏ đánh dấu
    chan(toi);
    const nv = await one('select id, bo_phan from nhan_vien where id=?', +body.nv_id); if (!nv) throw sai('Không tìm thấy nhân viên');
    if (!coQuyen(toi, 'ns_sua')) { if (toi.vai_tro !== 'quan_ly') throw cam('Bạn không có quyền làm việc này'); trongPhamVi(toi, nv.bo_phan); }
    if (body.xong) await run(`insert into dao_tao(nv_id,muc_id,xong_luc,nguoi_xac_nhan,ghi_chu) values(?,?,?,?,?)
      on conflict(nv_id,muc_id) do update set xong_luc=excluded.xong_luc, nguoi_xac_nhan=excluded.nguoi_xac_nhan, ghi_chu=excluded.ghi_chu`, nv.id, +body.muc_id, bayGio(), toi.id, String(body.ghi_chu || '').slice(0, 300) || null);
    else await run('delete from dao_tao where nv_id=? and muc_id=?', nv.id, +body.muc_id);
    return { ok: true };
  }
  if (dd === '/api/dao-tao/muc' && m === 'POST') {       // sửa danh mục đào tạo
    chan(toi, 'ns_sua');
    if (body.xoa) { await run('update dao_tao_muc set an=1 where id=?', +body.id); return { ok: true }; }
    const ten = String(body.ten || '').trim().slice(0, 200), nhom = String(body.nhom || '').trim().slice(0, 50) || 'Khác';
    if (!ten) throw sai('Cần tên nội dung đào tạo');
    const han = Math.min(Math.max(Math.round(+body.han_ngay || 7), 1), 365), bp = String(body.bo_phan || '').trim() || null;
    if (body.id) await run('update dao_tao_muc set ten=?, nhom=?, han_ngay=?, bo_phan=? where id=?', ten, nhom, han, bp, +body.id);
    else await run('insert into dao_tao_muc(ten,nhom,han_ngay,bo_phan,thu_tu) values(?,?,?,?,(select coalesce(max(thu_tu),0)+1 from dao_tao_muc))', ten, nhom, han, bp);
    return { ok: true };
  }
  // ---- bảo hiểm xã hội: tăng/giảm lao động ----
  const chanBH = () => { chan(toi); if (!coQuyen(toi, 'ns_sua') && !coQuyen(toi, 'luong_sua')) throw cam('Bạn không có quyền làm việc này'); };
  if (dd === '/api/bhxh' && m === 'GET') {
    chanBH();
    const thang = /^\d{4}-\d\d$/.test(q.get('thang') || '') ? q.get('thang') : homNay().slice(0, 7);
    const nv = await all('select id, ma, ho_ten, bo_phan, chuc_vu, ngay_sinh, gioi_tinh, cccd, so_bhxh, ngay_dong_bh, ngay_vao, ngay_nghi, luong_bh, loai_ld from nhan_vien order by bo_phan, ma');
    const bd = await all('select * from bh_bien_dong order by tu_thang, id');
    const hd = await all('select nv_id, loai, tu_ngay, den_ngay, luong_cb from hop_dong order by tu_ngay, id');
    const nghi = await all("select nv_id, ma, count(*) n from nghi where substr(ngay,1,7)=? group by 1, 2", thang);
    const ts = await all("select nv_id, tu_ngay, den_ngay from che_do where loai='thai_san'");
    const thangLuong = (await one('select max(thang) t from phieu_luong where thang <= ?', thang))?.t;
    const luong = thangLuong ? (await all('select nv_id, du_lieu from phieu_luong where thang=?', thangLuong)).map(x => ({ nv_id: x.nv_id, tru_bhxh: +json(x.du_lieu, {})['Trừ BHXH'] || 0 })) : [];
    return { thang, nv, bd, hd, nghi, ts, thang_luong: thangLuong, luong,
      toi_thieu_vung: +(await cauHinh('luong_toi_thieu_vung', 4960000)), luong_co_so: +(await cauHinh('luong_co_so', 2340000)) };
  }
  if (dd === '/api/bhxh' && m === 'POST') {
    chanBH();
    if (body.so_bhxh !== undefined && body.nv_id && !body.loai) { await run('update nhan_vien set so_bhxh=? where id=?', String(body.so_bhxh || '').trim() || null, +body.nv_id); return { ok: true }; }
    if (body.xoa) { await run('delete from bh_bien_dong where id=?', +body.id); return { ok: true }; }
    const LOAI = ['khoi_tao', 'tang', 'tang_lai', 'dieu_chinh', 'giam', 'giam_kl', 'giam_ts', 'giam_om'];
    if (!LOAI.includes(body.loai)) throw sai('Loại biến động không đúng');
    if (!/^\d{4}-\d\d$/.test(body.tu_thang || '')) throw sai('Cần tháng bắt đầu');
    const muc = body.muc_luong === '' || body.muc_luong == null ? null : Math.round(+body.muc_luong);
    if (['tang', 'dieu_chinh', 'khoi_tao'].includes(body.loai) && !muc) throw sai('Cần mức lương đóng BHXH');
    const v = [body.loai, body.tu_thang, muc, String(body.ly_do || '').slice(0, 200) || null, String(body.ghi_chu || '').slice(0, 300) || null];
    let id = +body.id;
    if (id) await run('update bh_bien_dong set loai=?, tu_thang=?, muc_luong=?, ly_do=?, ghi_chu=? where id=?', ...v, id);
    else id = (await run('insert into bh_bien_dong(loai,tu_thang,muc_luong,ly_do,ghi_chu,nv_id,nguoi_tao) values(?,?,?,?,?,?,?)', ...v, +body.nv_id, toi.id)).meta.last_row_id;
    if (muc && ['tang', 'tang_lai', 'dieu_chinh', 'khoi_tao'].includes(body.loai)) await run('update nhan_vien set luong_bh=? where id=(select nv_id from bh_bien_dong where id=?)', muc, id);
    await ghiNhatKy(toi.id, 'bhxh', { id, loai: body.loai, tu_thang: body.tu_thang });
    return { ok: true, id };
  }
  if (dd === '/api/bhxh/nop' && m === 'POST') {          // đánh dấu đã nộp / chưa nộp
    chanBH();
    const ids = (body.ids || []).map(Number).filter(Boolean); if (!ids.length) throw sai('Chưa chọn dòng nào');
    await run(`update bh_bien_dong set trang_thai=?, ngay_nop=? where id in (${ids.map(() => '?').join(',')})`, body.da_nop ? 'da_nop' : 'can_nop', body.da_nop ? (body.ngay_nop || homNay()) : null, ...ids);
    return { ok: true };
  }
  if (dd === '/api/bhxh/khoi-tao' && m === 'POST') {     // lấy danh sách đang đóng từ khoản "Trừ BHXH" của bảng lương
    chanBH();
    const t = body.thang; if (!/^\d{4}-\d\d$/.test(t || '')) throw sai('Thiếu tháng');
    const daCo = new Set((await all('select distinct nv_id from bh_bien_dong')).map(x => x.nv_id));
    const ds = (await all('select nv_id, du_lieu from phieu_luong where thang=?', t)).map(x => ({ nv_id: x.nv_id, tru: +json(x.du_lieu, {})['Trừ BHXH'] || 0 })).filter(x => x.tru > 0 && !daCo.has(x.nv_id));
    const stm = [];
    for (const x of ds) {
      const muc = Math.round(x.tru / 0.105 / 1000) * 1000;
      stm.push(prep("insert into bh_bien_dong(nv_id,loai,tu_thang,muc_luong,ly_do,trang_thai,nguoi_tao) values(?,'khoi_tao',?,?,?,'da_nop',?)", x.nv_id, t, muc, `Lấy từ bảng lương ${t} (trừ BHXH ${x.tru.toLocaleString('vi-VN')}đ)`, toi.id));
      stm.push(prep('update nhan_vien set luong_bh=? where id=?', muc, x.nv_id));
    }
    for (let i = 0; i < stm.length; i += 100) await batch(stm.slice(i, i + 100));
    return { ok: true, so: ds.length };
  }
  // ---- chế độ ốm đau, thai sản ----
  if (dd === '/api/che-do' && m === 'GET') {
    chanBH();
    const nam = /^\d{4}$/.test(q.get('nam') || '') ? q.get('nam') : homNay().slice(0, 4);
    const rows = await all(`select c.*, n.ma, n.ho_ten, n.bo_phan, n.so_bhxh, n.cccd, n.ngay_sinh from che_do c join nhan_vien n on n.id=c.nv_id
      where substr(c.tu_ngay,1,4)=? or substr(c.den_ngay,1,4)=? order by c.tu_ngay desc`, nam, nam);
    const om = await all("select nv_id, ngay from nghi where ma in ('OM') and substr(ngay,1,4)=? order by ngay", nam);
    const nv = await all(`select id, ma, ho_ten, bo_phan, gioi_tinh, so_bhxh, ngay_dong_bh, ngay_vao, luong_bh from nhan_vien where ${conLam(homNay())} or id in (select nv_id from che_do) order by bo_phan, ma`);
    return { nam, hom_nay: homNay(), rows, om, nv, luong_co_so: +(await cauHinh('luong_co_so', 2340000)) };
  }
  if (dd === '/api/che-do' && m === 'POST') {
    chanBH();
    if (body.xoa) { await run('delete from che_do where id=?', +body.id); return { ok: true }; }
    if (body.ids) {
      const ids = body.ids.map(Number).filter(Boolean); if (!['cho_nop', 'da_nop', 'da_nhan'].includes(body.trang_thai) || !ids.length) throw sai('Dữ liệu không đúng');
      await run(`update che_do set trang_thai=? where id in (${ids.map(() => '?').join(',')})`, body.trang_thai, ...ids); return { ok: true };
    }
    const ngay = s => /^\d{4}-\d\d-\d\d$/.test(s || '') ? s : null;
    if (!['om', 'con_om', 'thai_san', 'kham_thai', 'duong_suc'].includes(body.loai)) throw sai('Chọn loại chế độ');
    const v = { loai: body.loai, tu_ngay: ngay(body.tu_ngay), den_ngay: ngay(body.den_ngay), so_ngay: +body.so_ngay || 0, seri: String(body.seri || '').slice(0, 60) || null,
      ngay_sinh_con: ngay(body.ngay_sinh_con), so_con: +body.so_con || null, muc_luong: Math.round(+body.muc_luong) || null, tien_du_kien: Math.round(+body.tien_du_kien) || null,
      dot: /^\d{4}-\d\d$/.test(body.dot || '') ? body.dot : null, ghi_chu: String(body.ghi_chu || '').slice(0, 300) || null };
    if (!v.tu_ngay || !v.den_ngay || v.den_ngay < v.tu_ngay) throw sai('Kiểm tra lại từ ngày – đến ngày');
    const k = Object.keys(v);
    if (body.id) { await run(`update che_do set ${k.map(x => x + '=?').join(',')} where id=?`, ...k.map(x => v[x]), +body.id); return { ok: true, id: +body.id }; }
    const r = await run(`insert into che_do(nv_id, nguoi_tao, ${k.join(',')}) values(?, ?, ${k.map(() => '?').join(',')})`, +body.nv_id, toi.id, ...k.map(x => v[x]));
    await ghiNhatKy(toi.id, 'che_do', { nv_id: body.nv_id, loai: v.loai, tu_ngay: v.tu_ngay });
    return { ok: true, id: r.meta.last_row_id };
  }
  // ---- nhân viên ----
  if (dd === '/api/nhan-vien' && m === 'GET') {
    chan(toi, 'ns_xem');
    const l = locBoPhan(toi);
    let sql = 'select * from nhan_vien where 1' + l.sql; const p = [...l.p];
    if (q.get('trang_thai') !== 'tat_ca') sql += q.get('trang_thai') === 'nghi' ? ` and not ${conLam(homNay())}` : ` and ${conLam(homNay())}`;
    if (q.get('bo_phan')) { sql += ' and bo_phan=?'; p.push(q.get('bo_phan')); }
    const rows = await all(sql + ' order by bo_phan, ma', ...p);
    const xemTK = coQuyen(toi, 'tk_sua');
    return rows.map(r => { const { mat_khau, ...x } = r; x.da_kich_hoat = !!mat_khau; if (!xemTK) { delete x.ma_kich_hoat; } if (toi.vai_tro === 'quan_ly') { delete x.cccd; delete x.so_bhxh; } return x; });
  }
  if (dd === '/api/bo-phan') {
    const l = locBoPhan(toi);
    return (await all(`select bo_phan, count(*) so from nhan_vien where ${conLam(homNay())} and bo_phan != ''${l.sql} group by bo_phan order by bo_phan`, ...l.p));
  }
  if (dd === '/api/nhan-vien' && m === 'POST') {
    chan(toi, 'ns_sua');
    const v = {}; for (const k of NV_COT) if (k in body) v[k] = body[k] === '' ? null : body[k];
    if (body.id) {
      const k = Object.keys(v); if (!k.length) return { ok: true };
      await run(`update nhan_vien set ${k.map(x => x + '=?').join(',')} where id=?`, ...k.map(x => v[x]), body.id);
      await ghiNhatKy(toi.id, 'sua_nv', { id: body.id, ...v });
      return { ok: true, id: body.id, gan_luot: 'ma' in v ? await ganLuotCho() : 0 };
    }
    if (!v.ma || !v.ho_ten) throw sai('Cần mã và họ tên');
    const k = Object.keys(v);
    const r = await run(`insert into nhan_vien(${k.join(',')}, ma_kich_hoat) values(${k.map(() => '?').join(',')}, ?)`, ...k.map(x => v[x]), maSo());
    return { ok: true, id: r.meta.last_row_id, gan_luot: await ganLuotCho() };
  }
  if (dd === '/api/nhan-vien/nhap' && m === 'POST') {              // nhập hàng loạt từ Excel (trình duyệt đã đọc file)
    chan(toi, 'ns_sua');
    const ds = (body.ds || []).filter(x => x.ma && x.ho_ten);
    const stm = ds.map(x => {
      const v = {}; for (const k of NV_COT) if (x[k] !== undefined && x[k] !== null && x[k] !== '') v[k] = String(x[k]).trim();
      const k = Object.keys(v);
      return prep(`insert into nhan_vien(${k.join(',')}, ma_kich_hoat) values(${k.map(() => '?').join(',')}, ?)
        on conflict(ma) do update set ${k.filter(c => c !== 'ma').map(c => `${c}=excluded.${c}`).join(',')}`, ...k.map(c => v[c]), maSo());
    });
    for (let i = 0; i < stm.length; i += 50) await batch(stm.slice(i, i + 50));
    await ghiNhatKy(toi.id, 'nhap_nv', { so: ds.length });
    return { ok: true, so: ds.length, gan_luot: await ganLuotCho() };
  }
  if (dd === '/api/luot-cho' && m === 'GET') {                      // mã vân tay chưa có hồ sơ
    chan(toi, 'ns_xem');
    return all('select ma, count(*) so_luot, min(luc) tu, max(luc) den, count(distinct substr(luc,1,10)) so_ngay from luot_cho group by ma order by max(luc) desc limit 100');
  }
  // ---- sức khoẻ dữ liệu: chỗ dữ liệu thiếu / mâu thuẫn mà không ai được báo ----
  if (dd === '/api/suc-khoe/nhanh' && m === 'GET') {               // băng cảnh báo đầu trang (gọi mỗi lần chuyển trang)
    if (!coQuyen(toi, 'cong_xem') && !coQuyen(toi, 'ns_xem')) return { canh_bao: [] };
    const nay = homNay(), theoNgay = await all("select substr(luc,1,10) ngay, count(distinct case when nguon='mita' then nv_id end) mita from luot_cham where luc >= ? group by 1", congNgay(nay, -21));
    return { canh_bao: [...await canhBaoDongBo(), ...xetNgayIt(theoNgay, nay).filter(x => x.hom_nay)] };
  }
  if (dd === '/api/suc-khoe' && m === 'GET') {
    if (!coQuyen(toi, 'cong_xem') && !coQuyen(toi, 'ns_xem')) throw cam('Bạn không có quyền xem mục này');
    const nay = homNay(), tu = congNgay(nay, -45), moc10 = congNgay(nay, -10), l = locBoPhan(toi, 'nv.bo_phan');
    const [thietBi, theoNgay, nghiMT, thieuVR, vangLau, hoSo, maCho, canDuyet, caNhan] = await Promise.all([
      all("select id, ten, loai, token is not null da_ghep, coalesce(lan_cuoi, (select max(luc) from luot_cham l where l.nguon = 'kiosk' and l.thiet_bi = kiosk.ten)) lan_cuoi, tinh_trang from kiosk order by loai desc, id"),
      all("select substr(luc,1,10) ngay, count(distinct case when nguon='mita' then nv_id end) mita, count(distinct nv_id) tong from luot_cham where luc >= ? group by 1", tu),
      // ghi nghỉ cả ngày nhưng hôm đó vẫn có lượt chấm (bỏ qua nửa ngày, lễ, quên bấm thẻ)
      all(`select nv.id nv_id, nv.ma, nv.ho_ten, nv.bo_phan, n.ngay, n.ma loai, min(substr(l.luc,12,5)) vao, max(substr(l.luc,12,5)) ra, count(*) so_luot
           from nghi n join nhan_vien nv on nv.id = n.nv_id join luot_cham l on l.nv_id = n.nv_id and l.luc between n.ngay and n.ngay || ' 23:59:59'
           where n.ngay >= ? and n.ma not like '%2' and n.ma not in ('L','QBT')${l.sql} group by n.nv_id, n.ngay order by n.ngay desc, nv.ma limit 500`, tu, ...l.p),
      // ngày chỉ có 1 cụm lượt chấm (cách nhau < 1 giờ) = thiếu giờ vào hoặc ra, chưa ai sửa tay, không ghi nghỉ
      all(`select nv.id nv_id, nv.ma, nv.ho_ten, nv.bo_phan, x.ngay, x.vao, x.ra, x.so from (
             select nv_id, substr(luc,1,10) ngay, min(substr(luc,12,5)) vao, max(substr(luc,12,5)) ra, count(*) so, (julianday(max(luc)) - julianday(min(luc))) * 24 gio
             from luot_cham where luc >= ? and luc < ? group by 1, 2) x join nhan_vien nv on nv.id = x.nv_id
           where x.gio < 1 and not exists (select 1 from cong_sua s where s.nv_id = x.nv_id and s.ngay = x.ngay)
             and not exists (select 1 from nghi n where n.nv_id = x.nv_id and n.ngay = x.ngay)${l.sql}
           order by x.ngay desc, nv.ma limit 500`, tu, nay, ...l.p),
      // đang làm nhưng 10 ngày nay không chấm lần nào
      all(`select nv.id nv_id, nv.ma, nv.ho_ten, nv.bo_phan, nv.ngay_vao, (select max(luc) from luot_cham l where l.nv_id = nv.id) cuoi,
             (select count(*) from nghi n where n.nv_id = nv.id and n.ngay >= ?) so_nghi
           from nhan_vien nv where ${conLam(nay)} and nv.vai_tro != 'giam_doc' and (nv.ngay_vao is null or nv.ngay_vao = '' or nv.ngay_vao <= ?)
             and not exists (select 1 from luot_cham l where l.nv_id = nv.id and l.luc >= ?)${l.sql} order by cuoi`, moc10, moc10, moc10, ...l.p),
      all(`select nv.id nv_id, nv.ma, nv.ho_ten, nv.bo_phan, nv.ngay_vao, nv.ca, (nv.ca is null or nv.ca = '' or nv.ca not in (select ma from ca_lam)) thieu_ca
           from nhan_vien nv where ${conLam(nay)} and (nv.ca is null or nv.ca = '' or nv.ca not in (select ma from ca_lam) or nv.bo_phan is null or nv.bo_phan = '' or nv.ngay_vao is null or nv.ngay_vao = '')${l.sql} order by nv.ma`, ...l.p),
      all('select ma, count(*) so_luot, min(luc) tu, max(luc) den, count(distinct substr(luc,1,10)) so_ngay from luot_cho group by ma order by max(luc) desc limit 100'),
      one('select count(*) n from luot_cham where can_duyet = 1'),
      one(`select count(*) tong, sum(coalesce(cccd,'') = '') cccd, sum(coalesce(ngay_sinh,'') = '') ngay_sinh, sum(coalesce(sdt,'') = '') sdt, sum(coalesce(so_bhxh,'') = '') so_bhxh,
             sum(coalesce(luong_bh,0) = 0) luong_bh, sum(mat_khau is null) chua_kich_hoat, sum(not exists (select 1 from hop_dong h where h.nv_id = nv.id)) chua_hop_dong
           from nhan_vien nv where ${conLam(nay)}${l.sql}`, ...l.p),
    ]);
    return { hom_nay: nay, bay_gio: bayGio(), tu, dong_bo: await canhBaoDongBo(), thiet_bi: thietBi, ngay_it: xetNgayIt(theoNgay, nay), theo_ngay: theoNgay,
      nghi_mau_thuan: nghiMT, thieu_vao_ra: thieuVR, vang_lau: vangLau, ho_so_thieu: hoSo, ma_cho: coQuyen(toi, 'ns_xem') ? maCho : [], can_duyet: canDuyet.n, ca_nhan: caNhan };
  }
  if (dd === '/api/nhan-vien/tai-khoan' && m === 'POST') {          // vai trò, kích hoạt, điện thoại
    chan(toi, 'tk_sua');
    const nv = await one('select * from nhan_vien where id=?', body.id); if (!nv) throw sai('Không có nhân viên');
    const doi = {};
    if (body.vai_tro !== undefined && body.vai_tro !== nv.vai_tro) {
      if (!VAI_TRO[body.vai_tro]) throw sai('Vai trò không hợp lệ');
      const cao = vaiCaoHon(toi);
      if (cao.includes(body.vai_tro) || cao.includes(nv.vai_tro)) throw cam('Bạn không được giao/thu hồi vai trò ' + cao.map(v => VAI_TRO[v].ten).join(', '));
      doi.vai_tro = body.vai_tro;
      if ((body.vai_tro === 'nhan_vien') !== (nv.vai_tro === 'nhan_vien')) { doi.mat_khau = null; doi.ma_kich_hoat = maSo(); }  // đổi loại mật khẩu → kích hoạt lại
    }
    if (body.pham_vi !== undefined) doi.pham_vi = JSON.stringify(body.pham_vi || []);
    if (body.quyen_them !== undefined) {
      const moi = [...new Set((Array.isArray(body.quyen_them) ? body.quyen_them : []).filter(q => MA_QUYEN.includes(q)))], cu = json(nv.quyen_them, []);
      const vaiMoi = doi.vai_tro || nv.vai_tro;
      if (moi.length && vaiMoi === 'nhan_vien') throw sai('Nhân viên (đăng nhập bằng PIN) không được kiêm quyền quản lý. Đổi vai trò chính sang Quản lý bộ phận trở lên trước.');
      if (moi.length && !kiemDuoc({ vai_tro: vaiMoi, pham_vi: doi.pham_vi ?? nv.pham_vi })) throw sai('Quản lý bộ phận chỉ kiêm quyền được khi phạm vi là "Toàn công ty" (vì lương, sửa công, cài đặt… áp dụng cho cả công ty).');
      const doiQ = [...moi.filter(q => !cu.includes(q)), ...cu.filter(q => !moi.includes(q))];
      const khong = doiQ.filter(q => !coQuyen(toi, q));
      if (khong.length) throw cam('Bạn chỉ giao/thu được những quyền chính mình đang có');
      doi.quyen_them = moi.length ? JSON.stringify(moi) : null;
    }
    if (doi.vai_tro === 'nhan_vien') doi.quyen_them = null;   // về nhân viên thường: bỏ hết quyền kiêm nhiệm
    if (body.cho_cham_dt !== undefined) doi.cho_cham_dt = body.cho_cham_dt ? 1 : 0;
    if (body.cham_ngoai !== undefined) doi.cham_ngoai = body.cham_ngoai ? 1 : 0;
    if (body.go_may) doi.may_dt = null;
    if (body.cap_lai && nv.id !== toi.id && vaiCaoHon(toi).includes(nv.vai_tro))
      throw cam('Bạn không được cấp lại mật khẩu cho tài khoản ' + VAI_TRO[nv.vai_tro].ten);
    if (body.cap_lai) { doi.mat_khau = null; doi.ma_kich_hoat = maSo(); doi.sai_so = 0; doi.khoa_den = null; }
    const k = Object.keys(doi);
    if (k.length) await run(`update nhan_vien set ${k.map(x => x + '=?').join(',')} where id=?`, ...k.map(x => doi[x]), nv.id);
    if (doi.mat_khau === null) await run('delete from phien where nv_id=?', nv.id);
    await ghiNhatKy(toi.id, 'tai_khoan', { id: nv.id, ...doi, mat_khau: undefined });
    return { ok: true, ma_kich_hoat: doi.ma_kich_hoat };
  }

  // ---- bảng điều khiển cho ban giám đốc ----
  if (dd === '/api/tong-quan') {
    chan(toi, 'ns_xem'); chan(toi, 'cong_xem');
    // kỳ xem: '30' (30 ngày gần nhất) | 'YYYY-MM' (tháng) | 'YYYY' (năm)
    const nay = homNay(), ky = String(q.get('ky') || '30');
    let tu, den;
    if (/^\d{4}-\d\d$/.test(ky)) { tu = ky + '-01'; den = congNgay(new Date(Date.UTC(+ky.slice(0, 4), +ky.slice(5, 7), 1)).toISOString().slice(0, 10), -1); }
    else if (/^\d{4}$/.test(ky)) { tu = ky + '-01-01'; den = ky + '-12-31'; }
    else { tu = congNgay(nay, -30); den = nay; }
    if (den > nay) den = nay;
    const l = locBoPhan(toi), lN = l.sql.replaceAll('bo_phan', 'n.bo_phan');
    const nv = await all(`select id, bo_phan, loai_ld, quoc_tich, gioi_tinh, ngay_vao, ngay_nghi from nhan_vien where 1${l.sql}`, ...l.p);
    // số người có chấm công mỗi ngày (đếm trên máy chủ cho nhẹ)
    const coMat = await all(`select substr(c.luc,1,10) ngay, count(distinct c.nv_id) n from luot_cham c join nhan_vien n on n.id=c.nv_id
      where c.luc >= ? and c.luc < ?${lN} and (n.ngay_vao is null or n.ngay_vao <= substr(c.luc,1,10)) and (n.ngay_nghi is null or n.ngay_nghi = '' or n.ngay_nghi > substr(c.luc,1,10)) group by 1`, tu, congNgay(den, 1), ...l.p);
    const nghi = await all(`select g.ngay, g.ma, count(*) n from nghi g join nhan_vien n on n.id=g.nv_id where g.ngay between ? and ?${lN} group by 1, 2`, tu, den, ...l.p);
    const ids = new Set(nv.map(x => x.id));
    const hd = (await all('select nv_id, loai, tu_ngay, den_ngay, cham_dut from hop_dong order by tu_ngay')).filter(r => ids.has(r.nv_id));
    const r = { hom_nay: nay, ky, tu, den, nv, co_mat: coMat, nghi, hd, don_cho: (await one("select count(*) n from don_phep where trang_thai='cho'")).n };
    if (coQuyen(toi, 'luong_xem')) {
      r.luong_thang = await all(`select p.thang, sum(p.thuc_lanh) tong, count(*) so from phieu_luong p join nhan_vien n on n.id=p.nv_id where 1${lN} group by p.thang order by p.thang`, ...l.p);
      // tăng ca theo bộ phận: các tháng lương nằm trong kỳ; kỳ 30 ngày thì lấy tháng lương gần nhất
      const thangKy = /^\d{4}/.test(ky) ? r.luong_thang.map(x => x.thang).filter(t => t.startsWith(ky)) : r.luong_thang.slice(-1).map(x => x.thang);
      r.luong_ky = { thang: thangKy, ds: thangKy.length ? (await all(`select n.bo_phan, p.nv_id, p.du_lieu, p.thuc_lanh from phieu_luong p join nhan_vien n on n.id=p.nv_id where p.thang in (${thangKy.map(() => '?').join(',')})${lN}`, ...thangKy, ...l.p))
        .map(x => { const d = json(x.du_lieu, {}); return { bo_phan: x.bo_phan, nv_id: x.nv_id, tc: (+d['Giờ tăng ca thường'] || 0) + (+d['Giờ tăng ca CN'] || 0), thuc_lanh: x.thuc_lanh }; }) : [] };
    }
    return r;
  }
  // ---- quân số hôm nay ----
  if (dd === '/api/quan-so') {
    chan(toi, 'cong_xem');
    const ngay = q.get('ngay') || homNay();
    const ds = await tinhHomNay(ngay, await dsNVPhamVi(toi, ngay));
    const bp = {};
    for (const d of ds) {
      const b = bp[d.bo_phan || '(chưa có)'] ||= { bo_phan: d.bo_phan || '(chưa có)', tong: 0, co_mat: 0, co_phep: 0, khong_phep: 0, chua_cham: 0, tre: 0, vang: [] };
      const h = d.hom_nay; b.tong++;
      if (h.v) { b.co_mat++; if (h.l.includes('tre')) b.tre++; }
      else if (h.n && h.n !== 'KP' && h.n !== 'KP2') { b.co_phep++; b.vang.push({ ho_ten: d.ho_ten, ma: d.ma, ly_do: h.n }); }
      else if (h.n) { b.khong_phep++; b.vang.push({ ho_ten: d.ho_ten, ma: d.ma, ly_do: h.n }); }
      else { b.chua_cham++; b.vang.push({ ho_ten: d.ho_ten, ma: d.ma, ly_do: 'chưa chấm' }); }
    }
    return { ngay, bo_phan: Object.values(bp) };
  }

  // ---- phiếu "Điểm danh – Báo cơm – Theo dõi tăng ca" (giống mẫu giấy của tổ trưởng) ----
  if (dd === '/api/diem-danh' && m === 'GET') {
    chan(toi, 'cong_xem');
    const ngay = q.get('ngay') || homNay();
    const ds = await dsNVPhamVi(toi, ngay, q.get('bo_phan') || '');
    const cong = await tinhHomNay(ngay, ds);
    const trua = new Map((await suatCom(ngay, 'trua', ds)).map(x => [x.id, x]));
    const chieu = new Map((await suatCom(ngay, 'chieu', ds)).map(x => [x.id, x]));
    const tc = new Map((await all('select nv_id, gio from dang_ky_tc where ngay=?', ngay)).map(x => [x.nv_id, x.gio]));
    const ddm = new Map((await all('select nv_id, ma, ghi_chu from diem_danh where ngay=?', ngay)).map(x => [x.nv_id, x]));
    const nv = new Map(ds.map(x => [x.id, x]));
    const bua = await cauHinh('bua_an', []);
    const khoa = {}; for (const b of bua) khoa[b.ma] = await hetGioChot(ngay, b.ma);
    return {
      ngay, khoa,
      dong: cong.map(c => ({
        id: c.id, ma: c.ma, ho_ten: c.ho_ten, bo_phan: c.bo_phan, to_nhom: c.to_nhom, ca: (nv.get(c.id).ca || '').replace(/^C(\d\d)(\d\d)$/, '$1:$2'),
        vao: c.hom_nay.v, ra: c.hom_nay.r, tre: c.hom_nay.l.includes('tre'), nghi: c.hom_nay.n, tc_gio: c.hom_nay.tc,
        dd: ddm.get(c.id)?.ma || null, com_trua: trua.get(c.id)?.mon || null, dk_tc: tc.has(c.id), com_tc: chieu.get(c.id)?.mon || null,
      })),
    };
  }
  if (dd === '/api/diem-danh' && m === 'POST') {
    const nv = await one('select * from nhan_vien where id=?', body.nv_id); if (!nv) throw sai('Không có nhân viên');
    const ngay = body.ngay || homNay(), v = body.gia_tri ?? null;
    if (toi.vai_tro === 'quan_ly' && ngay < congNgay(homNay(), -1)) throw sai('Tổ trưởng chỉ sửa được hôm nay và hôm qua — liên hệ phòng nhân sự');
    if (body.truong === 'nghi') {
      chan(toi, 'phep_duyet'); trongPhamVi(toi, nv.bo_phan);
      if (v && !MA_NGHI.includes(v)) throw sai('Mã nghỉ không hợp lệ');
      if (!v) await run('delete from nghi where nv_id=? and ngay=?', nv.id, ngay);
      else await run('insert into nghi(nv_id,ngay,ma,nguoi_nhap) values(?,?,?,?) on conflict(nv_id,ngay) do update set ma=excluded.ma, nguoi_nhap=excluded.nguoi_nhap', nv.id, ngay, v, toi.id);
    } else if (body.truong === 'dd') {
      chan(toi, 'phep_duyet'); trongPhamVi(toi, nv.bo_phan);
      if (v && !['T', 'S', 'XC'].includes(v)) throw sai('Ký hiệu không hợp lệ');
      if (!v) await run('delete from diem_danh where nv_id=? and ngay=?', nv.id, ngay);
      else await run('insert into diem_danh(ngay,nv_id,ma,ghi_chu,nguoi,luc) values(?,?,?,?,?,?) on conflict(ngay,nv_id) do update set ma=excluded.ma, ghi_chu=excluded.ghi_chu, nguoi=excluded.nguoi, luc=excluded.luc', ngay, nv.id, v, body.ghi_chu || '', toi.id, bayGio());
    } else if (body.truong === 'tc') {
      chan(toi, 'phep_duyet'); trongPhamVi(toi, nv.bo_phan);
      if (!v) await run('delete from dang_ky_tc where ngay=? and nv_id=?', ngay, nv.id);
      else await run('insert into dang_ky_tc(ngay,nv_id,gio,nguoi,luc) values(?,?,?,?,?) on conflict(ngay,nv_id) do update set gio=excluded.gio, nguoi=excluded.nguoi, luc=excluded.luc', ngay, nv.id, +v || 0, toi.id, bayGio());
    } else if (body.truong === 'com_trua' || body.truong === 'com_tc') {
      chan(toi, 'com_sua'); trongPhamVi(toi, nv.bo_phan);
      const bua = body.truong === 'com_trua' ? 'trua' : 'chieu';
      if (!coQuyen(toi, 'cau_hinh') && await hetGioChot(ngay, bua)) throw sai('Đã quá giờ chốt cơm — liên hệ phòng nhân sự');
      if (v && !MON.includes(v)) throw sai('Món không hợp lệ');
      if (!v) await run('delete from dat_com where ngay=? and bua=? and nv_id=?', ngay, bua, nv.id);
      else await run('insert into dat_com(ngay,bua,nv_id,mon,nguoi_dat,luc) values(?,?,?,?,?,?) on conflict(ngay,bua,nv_id) do update set mon=excluded.mon, nguoi_dat=excluded.nguoi_dat, luc=excluded.luc', ngay, bua, nv.id, v, toi.id, bayGio());
    } else throw sai('Trường không hợp lệ');
    return { ok: true };
  }

  // ---- chấm công ----
  if (dd === '/api/cham-cong/bang') {
    chan(toi, 'cong_xem');
    const thang = q.get('thang') || homNay().slice(0, 7);
    return bangThang(thang, await dsNVPhamVi(toi, thang + '-01', q.get('bo_phan') || '', thang + '-31'));
  }
  if (dd === '/api/cham-cong/luot') {
    chan(toi, 'cong_xem');
    const ngay = q.get('ngay') || homNay(), l = locBoPhan(toi, 'n.bo_phan');
    let sql = `select l.*, n.ma, n.ho_ten, n.bo_phan from luot_cham l join nhan_vien n on n.id=l.nv_id where l.luc >= ? and l.luc < ?` + l.sql;
    const p = [ngay, congNgay(ngay, 1), ...l.p];
    if (q.get('nguon')) { sql += ' and l.nguon=?'; p.push(q.get('nguon')); }
    if (q.get('can_duyet')) sql += ' and l.can_duyet=1';
    return all(sql + ' order by l.luc desc limit 2000', ...p);
  }
  if (dd === '/api/cham-cong/duyet-luot' && m === 'POST') {
    chan(toi, 'cong_sua');
    if (body.xoa) await run('delete from luot_cham where id=?', body.id); else await run('update luot_cham set can_duyet=0 where id=?', body.id);
    await ghiNhatKy(toi.id, body.xoa ? 'xoa_luot' : 'duyet_luot', { id: body.id });
    return { ok: true };
  }
  if (dd === '/api/anh') {
    chan(toi, 'cong_xem');
    const k = q.get('k') || ''; if (!k.startsWith('anh/') || !env.ANH) throw sai('Không có ảnh');
    const o = await env.ANH.get(k); if (!o) throw sai('Ảnh đã hết hạn lưu');
    return new Response(o.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } });
  }
  if (dd === '/api/cham-cong/nhap' && m === 'POST') {              // từ file Excel máy MITA: [{ma, ngay, vao, ra}] hoặc [{ma, luc}]
    chan(toi, 'cong_sua');
    const maNV = new Map((await all('select id, ma from nhan_vien')).map(x => [x.ma, x.id]));
    const stm = [], khongCo = new Set();
    const them = (id, luc) => stm.push(prep("insert or ignore into luot_cham(nv_id,luc,nguon,xac_thuc) values(?,?,'mita','mita')", id, luc));
    for (const r of body.ds || []) {
      const id = maNV.get(String(r.ma).trim()); if (!id) { khongCo.add(r.ma); continue; }
      if (r.luc) them(id, r.luc.length === 16 ? r.luc + ':00' : r.luc);
      else { if (r.vao) them(id, `${r.ngay} ${r.vao}:00`); if (r.ra && r.ra !== r.vao) them(id, `${r.ngay} ${r.ra}:00`); }
    }
    for (let i = 0; i < stm.length; i += 100) await batch(stm.slice(i, i + 100));
    await ghiNhatKy(toi.id, 'nhap_mita', { so_luot: stm.length });
    return { ok: true, so_luot: stm.length, khong_co_ma: [...khongCo].slice(0, 50) };
  }
  if (dd === '/api/cham-cong/sua' && m === 'POST') {
    chan(toi, 'cong_sua');
    const nv = await one('select * from nhan_vien where id=?', body.nv_id); if (!nv) throw sai('Không có nhân viên');
    trongPhamVi(toi, nv.bo_phan);
    if (!body.vao && !body.ra) await run('delete from cong_sua where nv_id=? and ngay=?', nv.id, body.ngay);
    else {
      for (const g of [body.vao, body.ra]) if (g && !/^\d{2}:\d{2}$/.test(g)) throw sai('Giờ phải dạng HH:MM');
      if (!String(body.ghi_chu || '').trim()) throw sai('Cần ghi lý do sửa công');
      await run('insert into cong_sua(nv_id,ngay,vao,ra,ghi_chu,nguoi_sua,luc) values(?,?,?,?,?,?,?) on conflict(nv_id,ngay) do update set vao=excluded.vao, ra=excluded.ra, ghi_chu=excluded.ghi_chu, nguoi_sua=excluded.nguoi_sua, luc=excluded.luc',
        nv.id, body.ngay, body.vao || null, body.ra || null, body.ghi_chu, toi.id, bayGio());
    }
    await ghiNhatKy(toi.id, 'sua_cong', body);
    return { ok: true };
  }
  if (dd === '/api/nghi' && m === 'POST') {
    chan(toi, 'cong_sua');
    const nv = await one('select * from nhan_vien where id=?', body.nv_id); if (!nv) throw sai('Không có nhân viên');
    if (!body.ma) await run('delete from nghi where nv_id=? and ngay=?', nv.id, body.ngay);
    else { if (!MA_NGHI.includes(body.ma)) throw sai('Mã nghỉ không hợp lệ'); await run('insert into nghi(nv_id,ngay,ma,nguoi_nhap) values(?,?,?,?) on conflict(nv_id,ngay) do update set ma=excluded.ma, nguoi_nhap=excluded.nguoi_nhap', nv.id, body.ngay, body.ma, toi.id); }
    await ghiNhatKy(toi.id, 'nhap_nghi', body);
    return { ok: true };
  }

  if (dd === '/api/nghi/lo' && m === 'POST') {                  // nhập phép hàng loạt: [{ma (mã NV), ngay, loai}] — loai rỗng = xoá
    chan(toi, 'cong_sua');
    const ds = (Array.isArray(body.ds) ? body.ds : []).slice(0, 5000);
    if (!ds.length) throw sai('Không có dòng nào');
    const nvMa = new Map((await all('select id, ma from nhan_vien')).map(n => [n.ma, n.id]));
    const stm = [], khong_co = new Set(), sai_dong = [];
    for (const [i, x] of ds.entries()) {
      const id = nvMa.get(String(x.ma || '').trim()), ngay = String(x.ngay || ''), loai = String(x.loai || '').trim().toUpperCase();
      if (!id) { khong_co.add(String(x.ma || '')); continue; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ngay) || (loai && !MA_NGHI.includes(loai))) { sai_dong.push(i + 1); continue; }
      stm.push(loai ? prep('insert into nghi(nv_id,ngay,ma,nguoi_nhap) values(?,?,?,?) on conflict(nv_id,ngay) do update set ma=excluded.ma, nguoi_nhap=excluded.nguoi_nhap', id, ngay, loai, toi.id)
        : prep('delete from nghi where nv_id=? and ngay=?', id, ngay));
    }
    for (let i = 0; i < stm.length; i += 200) await batch(stm.slice(i, i + 200));
    await ghiNhatKy(toi.id, 'nhap_nghi_lo', { so: stm.length });
    return { ok: true, so: stm.length, khong_co_ma: [...khong_co].slice(0, 50), sai_dong: sai_dong.slice(0, 50) };
  }

  // ---- đơn phép ----
  if (dd === '/api/don-phep' && m === 'GET') {
    chan(toi, 'phep_duyet');
    const l = locBoPhan(toi, 'n.bo_phan');
    return all(`select d.*, n.ma, n.ho_ten, n.bo_phan from don_phep d join nhan_vien n on n.id=d.nv_id where d.trang_thai like ?${l.sql} order by d.id desc limit 300`, q.get('trang_thai') || '%', ...l.p);
  }
  if (dd === '/api/don-phep/duyet' && m === 'POST') {
    chan(toi, 'phep_duyet');
    const d = await one('select d.*, n.bo_phan from don_phep d join nhan_vien n on n.id=d.nv_id where d.id=?', body.id);
    if (!d || d.trang_thai !== 'cho') throw sai('Đơn không còn chờ duyệt');
    trongPhamVi(toi, d.bo_phan);
    if (d.nv_id === toi.id) throw cam('Không tự duyệt đơn của mình');
    await run('update don_phep set trang_thai=?, nguoi_duyet=?, luc_duyet=? where id=?', body.dong_y ? 'duyet' : 'tu_choi', toi.id, bayGio(), d.id);
    if (body.dong_y) {
      const stm = []; for (let n = d.tu_ngay; n <= d.den_ngay; n = congNgay(n, 1))
        stm.push(prep('insert into nghi(nv_id,ngay,ma,don_id,nguoi_nhap) values(?,?,?,?,?) on conflict(nv_id,ngay) do update set ma=excluded.ma, don_id=excluded.don_id', d.nv_id, n, d.ma, d.id, toi.id));
      if (stm.length) await batch(stm.slice(0, 62));
    }
    return { ok: true };
  }

  // ---- cơm ----
  if (dd === '/api/com/tong') {
    chan(toi, 'com_xem');
    const ngay = q.get('ngay') || homNay(), bua = await cauHinh('bua_an', []);
    const ds = await dsNVPhamVi(toi, ngay);
    const khach = await all('select * from com_khach where ngay=?', ngay);
    const kq = [];
    for (const b of bua) {
      const s = await suatCom(ngay, b.ma, ds), bang = {};
      for (const x of s) if (x.mon && x.mon !== 'khong') { const r = bang[x.bo_phan] ||= { bo_phan: x.bo_phan, man: 0, chay: 0, bun: 0 }; r[x.mon]++; }
      for (const k of khach.filter(k => k.bua === b.ma)) { if (phamVi(toi) && !phamVi(toi).includes(k.bo_phan)) continue; const r = bang[k.bo_phan] ||= { bo_phan: k.bo_phan, man: 0, chay: 0, bun: 0 }; r[k.mon] += k.so_luong; r.khach = (r.khach || 0) + k.so_luong; }
      kq.push({ ...b, khoa: await hetGioChot(ngay, b.ma), bang: Object.values(bang).sort((a, c) => a.bo_phan.localeCompare(c.bo_phan)) });
    }
    return { ngay, bua: kq };
  }
  if (dd === '/api/com/ds') {
    chan(toi, 'com_xem');
    const ngay = q.get('ngay') || homNay();
    return suatCom(ngay, q.get('bua') || 'trua', await dsNVPhamVi(toi, ngay, q.get('bo_phan') || ''));
  }
  if (dd === '/api/com/dat' && m === 'POST') {
    chan(toi, 'com_sua');
    const nv = await one('select * from nhan_vien where id=?', body.nv_id); if (!nv) throw sai('Không có nhân viên');
    trongPhamVi(toi, nv.bo_phan);
    if (toi.vai_tro === 'quan_ly' && await hetGioChot(body.ngay, body.bua)) throw sai('Đã quá giờ chốt — liên hệ phòng nhân sự');
    if (body.mon === null) await run('delete from dat_com where ngay=? and bua=? and nv_id=?', body.ngay, body.bua, nv.id);
    else { if (!MON.includes(body.mon)) throw sai('Món không hợp lệ'); await run('insert into dat_com(ngay,bua,nv_id,mon,nguoi_dat,luc) values(?,?,?,?,?,?) on conflict(ngay,bua,nv_id) do update set mon=excluded.mon, nguoi_dat=excluded.nguoi_dat, luc=excluded.luc', body.ngay, body.bua, nv.id, body.mon, toi.id, bayGio()); }
    return { ok: true };
  }
  if (dd === '/api/com/khach' && m === 'POST') {
    chan(toi, 'com_sua'); trongPhamVi(toi, body.bo_phan);
    if (!['man', 'chay', 'bun'].includes(body.mon)) throw sai('Món không hợp lệ');
    await run('insert into com_khach(ngay,bua,bo_phan,mon,so_luong,ghi_chu) values(?,?,?,?,?,?) on conflict(ngay,bua,bo_phan,mon) do update set so_luong=excluded.so_luong, ghi_chu=excluded.ghi_chu',
      body.ngay, body.bua, body.bo_phan, body.mon, Math.max(0, +body.so_luong || 0), body.ghi_chu || '');
    return { ok: true };
  }
  if (dd === '/api/com/thang') {                                    // bảng chấm cơm tháng
    chan(toi, 'com_xem');
    const thang = q.get('thang') || homNay().slice(0, 7);
    const ds = await dsNVPhamVi(toi, thang + '-01', '', thang + '-31'), dem = new Map(ds.map(x => [x.id, { ma: x.ma, ho_ten: x.ho_ten, bo_phan: x.bo_phan, ngay: {}, tong: 0 }]));
    const bua = await cauHinh('bua_an', []);
    for (let n = thang + '-01'; n.startsWith(thang) && n <= homNay(); n = congNgay(n, 1))
      for (const b of bua) for (const s of await suatCom(n, b.ma, ds)) if (s.mon && s.mon !== 'khong') { const r = dem.get(s.id); r.ngay[n.slice(8)] = (r.ngay[n.slice(8)] || 0) + 1; r.tong++; }
    return { thang, dong: [...dem.values()] };
  }

  // ---- lương ----
  if (dd === '/api/luong' && m === 'GET') {
    chan(toi, 'luong_xem');
    const thang = q.get('thang') || homNay().slice(0, 7);
    const ds = await all('select p.*, n.ma, n.ho_ten, n.bo_phan from phieu_luong p join nhan_vien n on n.id=p.nv_id where p.thang=? order by n.bo_phan, n.ma', thang);
    return ds.map(p => ({ ...p, du_lieu: json(p.du_lieu, {}) }));
  }
  if (dd === '/api/luong/nhap' && m === 'POST') {
    chan(toi, 'luong_sua');
    if (!/^\d{4}-\d{2}$/.test(body.thang || '')) throw sai('Thiếu tháng');
    if (await one("select id from phieu_luong where thang=? and trang_thai='phat_hanh'", body.thang)) throw sai('Tháng này đã phát hành phiếu lương, không nhập đè được');
    const maNV = new Map((await all('select id, ma from nhan_vien')).map(x => [x.ma, x.id]));
    const stm = [], khongCo = [];
    for (const r of body.ds || []) {
      const id = maNV.get(String(r.ma).trim()); if (!id) { khongCo.push(r.ma); continue; }
      stm.push(prep("insert into phieu_luong(thang,nv_id,du_lieu,thuc_lanh,trang_thai) values(?,?,?,?,'nhap') on conflict(thang,nv_id) do update set du_lieu=excluded.du_lieu, thuc_lanh=excluded.thuc_lanh, trang_thai='nhap'",
        body.thang, id, JSON.stringify(r.du_lieu || {}), Math.round(+r.thuc_lanh || 0)));
    }
    for (let i = 0; i < stm.length; i += 50) await batch(stm.slice(i, i + 50));
    await ghiNhatKy(toi.id, 'nhap_luong', { thang: body.thang, so: stm.length });
    return { ok: true, so: stm.length, khong_co_ma: khongCo.slice(0, 50) };
  }
  if (dd === '/api/luong/trang-thai' && m === 'POST') {
    const tt = body.trang_thai;
    if (tt === 'cho_duyet' || tt === 'nhap') chan(toi, 'luong_sua');
    else if (tt === 'phat_hanh') { if (toi.vai_tro !== 'giam_doc') throw cam('Chỉ giám đốc được duyệt và phát hành phiếu lương'); }
    else throw sai('Trạng thái không hợp lệ');
    const truoc = { nhap: ['cho_duyet'], cho_duyet: ['nhap', 'phat_hanh'], phat_hanh: [] };
    const r = await run(`update phieu_luong set trang_thai=? where thang=? and trang_thai in (${Object.keys(truoc).filter(k => truoc[k].includes(tt)).map(k => `'${k}'`).join(',') || "''"})`, tt, body.thang);
    await ghiNhatKy(toi.id, 'luong_' + tt, { thang: body.thang });
    return { ok: true, so: r.meta.changes };
  }
  if (dd === '/api/thac-mac' && m === 'GET') {
    chan(toi, 'luong_xem');
    return all('select t.*, n.ma, n.ho_ten, p.thang from thac_mac t join nhan_vien n on n.id=t.nv_id join phieu_luong p on p.id=t.phieu_id order by (t.tra_loi is null) desc, t.id desc limit 200');
  }
  if (dd === '/api/thac-mac/tra-loi' && m === 'POST') {
    chan(toi, 'luong_sua');
    await run('update thac_mac set tra_loi=?, nguoi_tra_loi=?, luc_tra_loi=? where id=?', String(body.tra_loi || '').slice(0, 1000), toi.id, bayGio(), body.id);
    return { ok: true };
  }

  // ---- máy tính bảng ----
  if (dd === '/api/kiosk' && m === 'GET') { chan(toi, 'kiosk'); return all('select id, ten, ma_ghep, token is not null as da_ghep, tao_luc, loai, lan_cuoi, tinh_trang, yeu_cau from kiosk order by id'); }
  // nút "Cập nhật ngay": yêu cầu mọi chương trình đồng bộ MITA lấy dữ liệu ngay
  if (dd === '/api/mita/yeu-cau' && m === 'POST') {
    chan(toi, 'cong_xem');
    const r = await run("update kiosk set yeu_cau=? where loai='mita' and token is not null", bayGio());
    return { ok: true, so_may: r.meta?.changes || 0, luc: bayGio() };
  }
  if (dd === '/api/mita/tinh-trang' && m === 'GET') {
    chan(toi, 'cong_xem');
    return all("select ten, lan_cuoi, tinh_trang, yeu_cau from kiosk where loai='mita' and token is not null order by id");
  }
  if (dd === '/api/kiosk' && m === 'POST') {
    chan(toi, 'kiosk');
    if (body.xoa) { await run('delete from kiosk where id=?', body.id); return { ok: true }; }
    if (body.id) { await run('update kiosk set ma_ghep=?, token=null where id=?', maSo(), body.id); return { ok: true }; }
    if (!body.ten) throw sai('Đặt tên cho máy (vd: Cổng chính)');
    await run('insert into kiosk(ten, ma_ghep, bi_mat, loai) values(?,?,?,?)', body.ten, maSo(), ngauNhien(32), body.loai === 'mita' ? 'mita' : 'kiosk');
    return { ok: true };
  }

  // ---- cấu hình ----
  if (dd === '/api/cau-hinh' && m === 'GET') {
    chan(toi, 'cau_hinh');
    const ch = Object.fromEntries((await all('select * from cau_hinh')).map(x => [x.khoa, json(x.gia_tri, x.gia_tri)]));
    return { ...ch, ca_lam: await all('select * from ca_lam'), ip_hien_tai: ip, vai_tro: VAI_TRO };
  }
  if (dd === '/api/cau-hinh' && m === 'POST') {
    chan(toi, 'cau_hinh');
    for (const k of ['ip_cong_ty', 'dia_diem', 'bua_an', 'ngay_chay', 'tien_com', 'luu_anh_ngay', 'ten_cong_ty', 'lam_tron_tc', 'muc_chuyen_can', 'luong_toi_thieu_vung', 'luong_co_so']) if (k in body) await datCauHinh(k, body[k]);
    if (Array.isArray(body.ca_lam)) for (const c of body.ca_lam)
      await run('insert into ca_lam(ma,ten,gio_vao,gio_ra,nghi_tu,nghi_den,gio_hc,tc_som_phut) values(?,?,?,?,?,?,?,?) on conflict(ma) do update set ten=excluded.ten, gio_vao=excluded.gio_vao, gio_ra=excluded.gio_ra, nghi_tu=excluded.nghi_tu, nghi_den=excluded.nghi_den, gio_hc=excluded.gio_hc, tc_som_phut=excluded.tc_som_phut',
        c.ma, c.ten, c.gio_vao, c.gio_ra, c.nghi_tu, c.nghi_den, +c.gio_hc || 8, Math.max(0, +c.tc_som_phut || 0));
    await ghiNhatKy(toi.id, 'cau_hinh', Object.keys(body));
    return { ok: true };
  }
  if (dd === '/api/nhat-ky') {
    if (toi.vai_tro !== 'giam_doc') throw cam('Chỉ giám đốc xem nhật ký');
    return all('select k.*, n.ho_ten from nhat_ky k left join nhan_vien n on n.id=k.nv_id order by k.id desc limit 300');
  }
  throw new Loi(404, 'Không có đường dẫn này');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    BAO_MAT = url.protocol === 'https:' ? '; Secure' : '';
    datDB(env.DB);
    try {
      const kq = await xuLy(req, env, url);
      if (kq instanceof Response) return kq;
      if (Array.isArray(kq) && kq.length === 2 && kq[1] && kq[1]['Set-Cookie']) return traJson(200, kq[0], kq[1]);
      return traJson(200, kq);
    } catch (e) {
      if (e instanceof Loi) return traJson(e.code, { loi: e.message });
      console.error(e);
      return traJson(500, { loi: 'Lỗi máy chủ: ' + e.message });
    }
  },
  // Hằng ngày: xóa ảnh chấm công quá hạn lưu, xóa phiên hết hạn
  async scheduled(_ev, env) {
    datDB(env.DB);
    await run('delete from phien where het_han < ?', bayGio());
    if (!env.ANH) return;
    const giu = +(await cauHinh('luu_anh_ngay', 90)) || 90;
    for (let i = 0; i < 7; i++) {
      const ngay = congNgay(homNay(), -giu - i);
      let cur; do {
        const l = await env.ANH.list({ prefix: `anh/${ngay}/`, cursor: cur });
        if (l.objects.length) await env.ANH.delete(l.objects.map(o => o.key));
        cur = l.truncated ? l.cursor : null;
      } while (cur);
    }
  },
};

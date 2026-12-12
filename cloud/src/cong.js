// Tính công — theo đúng công thức đang dùng trong file "BLD Luong T10.2026.xlsx"
import { all, one, phut, thuTrongTuan, soNgayTrongThang, congNgay, cauHinh, homNay } from './nen.js';

// Làm tròn giờ: phần lẻ < 0,38 → 0 · 0,38–0,88 → 0,5 · > 0,88 → 1   (sheet Van Tay, cột S/T)
export const lamTron = x => { if (!(x > 0)) return 0; const n = Math.floor(x), du = x - n; return n + (du < 0.38 ? 0 : du <= 0.88 ? 0.5 : 1); };
const chongLan = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));   // phút trùng giữa [a,b] và [c,d]

// Mã nghỉ tính như làm đủ giờ HC (phép năm)
const GIO_PHEP = { PN: 8, PN2: 4, L: 8, HH: 8 };   // HH = hiếu hỷ (tang, cưới) — nghỉ việc riêng có lương

// Một ngày công của một người
export function tinhNgay(ngay, cacLuot, sua, ca, maNghi, lamTronTC = false) {
  const lt = x => lamTronTC ? lamTron(x) : Math.round(Math.max(0, x) * 100) / 100;
  const gio = cacLuot.map(l => l.slice(11, 16)).sort();
  const vao = sua?.vao || gio[0] || null;
  const ra = sua?.ra || (gio.length >= 2 ? gio[gio.length - 1] : null);
  const kq = { ngay, vao, ra, hc: 0, tc: 0, tc_cn: 0, tre: 0, som: 0, nghi: maNghi || null, loi: [] };
  if (maNghi && GIO_PHEP[maNghi]) kq.hc_phep = GIO_PHEP[maNghi];
  if (!vao) { if (!maNghi && thuTrongTuan(ngay) !== 0) kq.loi.push('vang'); return kq; }
  if (!ra) { kq.loi.push('thieu_ra'); return kq; }
  const v = phut(vao), r = phut(ra);
  const cv = phut(ca.gio_vao), cr = phut(ca.gio_ra), nt = phut(ca.nghi_tu), nd = phut(ca.nghi_den);
  if (thuTrongTuan(ngay) === 0) {                      // Chủ nhật: toàn bộ là tăng ca CN (×2)
    kq.tc_cn = lt((r - v - chongLan(v, r, nt, nd)) / 60);
    return kq;
  }
  const bd = Math.max(v, cv), kt = Math.min(r, cr);
  const hcPhut = Math.max(0, kt - bd) - chongLan(bd, kt, nt, nd);
  kq.hc = Math.min(ca.gio_hc, lt(hcPhut / 60));
  // đi sớm trước giờ vào ca được tính tăng ca (sheet Van Tay cột P "Sáng vô sớm") — bật khi có quy định: cau_hinh tc_di_som_phut
  if (ca.tc_som_phut > 0 && cv - v >= ca.tc_som_phut) kq.tc_som = lt((cv - v) / 60);
  kq.tc = lt(Math.max(0, r - cr) / 60) + (kq.tc_som || 0);
  kq.tre = Math.max(0, v - cv);
  kq.som = Math.max(0, cr - r);
  if (kq.tre > 0) kq.loi.push('tre');
  if (kq.som > 0 && kq.tc === 0) kq.loi.push('ve_som');
  return kq;
}

// THƯỞNG CHUYÊN CẦN — quy định công ty (khớp công thức cột BB sheet CHẤM CÔNG file lương Excel):
//   đủ công: 100% · nghỉ 1 ngày có phép: 100% · nghỉ 2 ngày có phép: 50%
//   nghỉ 1 ngày không phép: 50% · nghỉ ≥ 2 ngày không phép: 0
//   (Excel thêm: tổng nghỉ có phép + không phép ≥ 3 ngày: 0 · 1 có phép + 1 không phép: 50%)
// Nửa ngày (CP2/KP2) tính là 1 lần nghỉ. muc = mức thưởng (cài đặt muc_chuyen_can, mặc định 1.200.000).
export function chuyenCan(muc, coPhep, khongPhep) {
  const lan = coPhep + khongPhep;
  if (lan >= 3 || khongPhep >= 2) return 0;
  if (khongPhep >= 1 || coPhep === 2) return Math.round(muc / 2);
  return muc;
}

// Bảng công cả tháng cho danh sách nhân viên
export async function bangThang(thang, dsNV) {
  const n = soNgayTrongThang(thang), dau = thang + '-01', cuoi = thang + '-' + String(n).padStart(2, '0');
  if (!dsNV.length) return { thang, ngay: [], dong: [] };
  const ids = dsNV.map(x => x.id);
  const trong = '(select value from json_each(?))', dsId = JSON.stringify(ids);
  const luot = await all(`select nv_id, luc from luot_cham where luc >= ? and luc < ? and nv_id in ${trong}`, dau, congNgay(cuoi, 1) + ' 00:00', dsId);
  const sua = await all(`select * from cong_sua where ngay between ? and ? and nv_id in ${trong}`, dau, cuoi, dsId);
  const nghi = await all(`select * from nghi where ngay between ? and ? and nv_id in ${trong}`, dau, cuoi, dsId);
  const caDs = Object.fromEntries((await all('select * from ca_lam')).map(c => [c.ma, c]));
  const lamTronTC = await cauHinh('lam_tron_tc', false), mucCC = +(await cauHinh('muc_chuyen_can', 1200000)) || 0, hn = homNay();
  const theo = (ds, k) => { const m = new Map(); for (const x of ds) { const key = x.nv_id + '|' + k(x); if (!m.has(key)) m.set(key, []); m.get(key).push(x); } return m; };
  const mLuot = theo(luot, x => x.luc.slice(0, 10)), mSua = theo(sua, x => x.ngay), mNghi = theo(nghi, x => x.ngay);
  const ngay = Array.from({ length: n }, (_, i) => congNgay(dau, i));
  const dong = dsNV.map(nv => {
    const ca = caDs[nv.ca] || caDs.C0730 || Object.values(caDs)[0];
    const ngayCong = ngay.map(d => tinhNgay(d, (mLuot.get(nv.id + '|' + d) || []).map(x => x.luc), (mSua.get(nv.id + '|' + d) || [])[0], ca, ((mNghi.get(nv.id + '|' + d) || [])[0] || {}).ma, lamTronTC));
    const dem = ma => ngayCong.filter(x => x.nghi === ma).length;
    // giờ giải lao: +30' ngày đủ 8h, +15' ngày 4–8h — Excel đếm cả Chủ nhật (cột AL)
    const giaiLao = ngayCong.reduce((s, x) => { const h = x.hc || Math.min(x.tc_cn, 8); return s + (h >= 8 ? 0.5 : h >= 4 ? 0.25 : 0); }, 0);
    const gio_hc = ngayCong.reduce((s, x) => s + x.hc + (x.hc_phep || 0), 0);
    const coPhep = dem('CP') + dem('CP2') + dem('BN'), khongPhep = dem('KP') + dem('KP2');
    // ngày thường không có lượt chấm, chưa ghi lý do nghỉ (chỉ tính ngày đã qua, trong thời gian làm việc) — Nhân sự cần ghi CP/KP/PN…
    const vangChuaRo = ngayCong.filter(x => x.loi.includes('vang') && x.ngay < hn && (!nv.ngay_vao || x.ngay >= nv.ngay_vao) && (!nv.ngay_nghi || x.ngay < nv.ngay_nghi)).length;
    return {
      id: nv.id, ma: nv.ma, ho_ten: nv.ho_ten, bo_phan: nv.bo_phan, to_nhom: nv.to_nhom, ca: nv.ca, ngay_vao: nv.ngay_vao || '', gio_lam: ca ? `${ca.gio_vao}–${ca.gio_ra}` : '',
      ngay: ngayCong.map(x => ({ v: x.vao, r: x.ra, hc: x.hc, tc: x.tc + x.tc_cn, n: x.nghi, l: x.loi })),
      gio_hc, ngay_cong: Math.round(gio_hc / 8 * 100) / 100,
      gio_tc: Math.round((ngayCong.reduce((s, x) => s + x.tc, 0) + giaiLao) * 100) / 100,
      gio_tc_cn: ngayCong.reduce((s, x) => s + x.tc_cn, 0),
      gio_tc_thuong: Math.round(ngayCong.reduce((s, x) => s + x.tc, 0) * 100) / 100,   // TC thường KHÔNG gồm giải lao (gio_tc = thường + giải lao)
      giai_lao: giaiLao,
      lan_com: ngayCong.filter(x => x.hc > 4.5).length,
      tc_tren_2h: ngayCong.filter(x => x.tc >= 2).length,
      lan_tre: ngayCong.filter(x => x.tre > 0).length,
      phep_nam: dem('PN') + dem('PN2') / 2, co_phep: coPhep, khong_phep: khongPhep, phep_tang_cuoi: dem('HH'), phep_benh: dem('OM'),
      chuyen_can: chuyenCan(mucCC, coPhep, khongPhep), vang_chua_ro: vangChuaRo,
      thieu_cham: ngayCong.filter(x => x.loi.includes('thieu_ra')).length,
    };
  });
  return { thang, ngay, dong };
}

// Tình trạng một ngày (quân số / bất thường)
export async function tinhHomNay(ngay, dsNV) {
  const t = await bangThang(ngay.slice(0, 7), dsNV);
  const i = t.ngay.indexOf(ngay);
  return t.dong.map(d => ({ ...d, hom_nay: d.ngay[i] }));
}

// ---- cơm: ai ăn món gì trong một bữa ----
export async function suatCom(ngay, bua, dsNV) {
  const dat = new Map((await all('select nv_id, mon from dat_com where ngay=? and bua=?', ngay, bua)).map(x => [x.nv_id, x.mon]));
  const coMat = new Set((await all("select distinct nv_id from luot_cham where luc >= ? and luc < ?", ngay, congNgay(ngay, 1))).map(x => x.nv_id));
  const ngayChay = (await cauHinh('ngay_chay', [])).includes(ngay);
  return dsNV.map(nv => {
    let mon = dat.get(nv.id), tu_dong = false;
    if (!mon && bua === 'trua' && coMat.has(nv.id)) { mon = ngayChay && nv.mon_mac_dinh !== 'khong' ? 'chay' : nv.mon_mac_dinh; tu_dong = true; }
    return { id: nv.id, ma: nv.ma, ho_ten: nv.ho_ten, bo_phan: nv.bo_phan, mon: mon || null, tu_dong, co_mat: coMat.has(nv.id) };
  });
}

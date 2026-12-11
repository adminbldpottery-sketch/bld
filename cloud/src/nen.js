// Hàm dùng chung: D1, giờ VN, lỗi, băm mật khẩu, quyền.
let D;
export const datDB = db => { D = db; };
const sach = p => p.map(v => (v === undefined ? null : v));
export const all = async (sql, ...p) => (await D.prepare(sql).bind(...sach(p)).all()).results;
export const one = async (sql, ...p) => (await D.prepare(sql).bind(...sach(p)).first()) || null;
export const run = async (sql, ...p) => D.prepare(sql).bind(...sach(p)).run();
export const batch = async stmts => D.batch(stmts);
export const prep = (sql, ...p) => D.prepare(sql).bind(...sach(p));

// ---- giờ Việt Nam ----
const VN = 7 * 3600 * 1000;
export const bayGio = () => new Date(Date.now() + VN).toISOString().slice(0, 19).replace('T', ' ');
export const homNay = () => bayGio().slice(0, 10);
export const congNgay = (iso, n) => new Date(Date.parse(iso.slice(0, 10) + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const thuTrongTuan = iso => new Date(iso.slice(0, 10) + 'T00:00:00Z').getUTCDay();   // 0 = CN
export const soNgayTrongThang = thang => new Date(Date.UTC(+thang.slice(0, 4), +thang.slice(5, 7), 0)).getUTCDate();
export const phut = hhmm => { if (!hhmm) return null; const [h, m] = String(hhmm).split(':'); return +h * 60 + +m; };

// ---- lỗi ----
export class Loi extends Error { constructor(code, msg) { super(msg); this.code = code; } }
export const sai = m => new Loi(400, m);
export const cam = m => new Loi(403, m);

// ---- tiện ích ----
export const json = (s, mac = []) => { try { return s ? JSON.parse(s) : mac; } catch { return mac; } };
export const enc = s => new TextEncoder().encode(s);
export const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const ngauNhien = n => hex(crypto.getRandomValues(new Uint8Array(n)));
export const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc(s)));
export async function hmac(khoa, s) {
  const k = await crypto.subtle.importKey('raw', enc(khoa), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc(s)));
}
export const maSo = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');

// PBKDF2 — 100.000 vòng (trần của Workers)
export async function bamMK(mk, muoi = ngauNhien(16), vong = 100000) {
  const k = await crypto.subtle.importKey('raw', enc(mk), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc(muoi), iterations: vong }, k, 256);
  return `pbkdf2$${vong}$${muoi}$${hex(bits)}`;
}
export async function dungMK(mk, luu) {
  if (!luu) return false;
  const [, vong, muoi] = luu.split('$');
  const b = await bamMK(mk, muoi, +vong);
  if (b.length !== luu.length) return false;
  let khac = 0; for (let i = 0; i < b.length; i++) khac |= b.charCodeAt(i) ^ luu.charCodeAt(i);
  return khac === 0;
}

export async function cauHinh(khoa, mac = null) {
  const r = await one('select gia_tri from cau_hinh where khoa=?', khoa);
  return r ? json(r.gia_tri, mac) : mac;
}
export const datCauHinh = (khoa, v) => run('insert into cau_hinh(khoa,gia_tri) values(?,?) on conflict(khoa) do update set gia_tri=excluded.gia_tri', khoa, JSON.stringify(v));
export const ghiNhatKy = (nv_id, viec, chi_tiet) => run('insert into nhat_ky(nv_id,viec,chi_tiet) values(?,?,?)', nv_id, viec, typeof chi_tiet === 'string' ? chi_tiet : JSON.stringify(chi_tiet));

// ================= PHÂN QUYỀN =================
// Giám đốc: tất cả. Quản lý: chỉ các bộ phận trong pham_vi.
export const VAI_TRO = {
  giam_doc: { ten: 'Giám đốc', quyen: ['*'] },
  // Quản lý xưởng: toàn quyền sau Giám đốc. Riêng Giám đốc: phát hành phiếu lương, xem nhật ký, giao/thu hồi vai trò Giám đốc & Quản lý xưởng
  quan_ly_xuong: { ten: 'Quản lý xưởng', quyen: ['ns_xem', 'ns_sua', 'tk_sua', 'cong_xem', 'cong_sua', 'phep_duyet', 'com_xem', 'com_sua', 'luong_xem', 'luong_sua', 'kiosk', 'cau_hinh', 'tb_gui'] },
  nhan_su: { ten: 'Nhân sự (HCNS)', quyen: ['ns_xem', 'ns_sua', 'cong_xem', 'cong_sua', 'phep_duyet', 'com_xem', 'com_sua', 'kiosk', 'cau_hinh', 'tb_gui'] },
  ke_toan: { ten: 'Kế toán', quyen: ['ns_xem', 'cong_xem', 'com_xem', 'luong_xem', 'luong_sua'] },
  quan_ly: { ten: 'Quản lý bộ phận', quyen: ['ns_xem', 'cong_xem', 'phep_duyet', 'com_xem', 'com_sua', 'tb_gui'] },
  nhan_vien: { ten: 'Nhân viên', quyen: [] },
};
// luong_duyet (phát hành phiếu lương), vai trò cấp cao: chỉ giám đốc
// vai trò mà người này KHÔNG được giao/thu hồi/cấp lại mật khẩu
export const vaiCaoHon = toi => toi.vai_tro === 'giam_doc' ? [] : toi.vai_tro === 'quan_ly_xuong' ? ['giam_doc', 'quan_ly_xuong'] : ['giam_doc', 'quan_ly_xuong', 'nhan_su', 'ke_toan'];
// mọi mã quyền lẻ (để giao kiêm nhiệm)
export const MA_QUYEN = ['ns_xem', 'ns_sua', 'tk_sua', 'cong_xem', 'cong_sua', 'phep_duyet', 'com_xem', 'com_sua', 'luong_xem', 'luong_sua', 'tb_gui', 'kiosk', 'cau_hinh'];
// quyền thực tế = quyền của vai trò chính + quyền kiêm nhiệm
// Quản lý chỉ vài bộ phận thì KHÔNG kiêm được (lương, sửa công, cài đặt… áp cho cả công ty) — phải giao phạm vi "Toàn công ty"
export const kiemDuoc = u => !['nhan_vien', 'giam_doc'].includes(u.vai_tro) && (u.vai_tro !== 'quan_ly' || json(u.pham_vi, []).includes('*'));
export const dsQuyen = u => { const v = (VAI_TRO[u.vai_tro] || VAI_TRO.nhan_vien).quyen; return v.includes('*') ? ['*'] : [...new Set([...v, ...(kiemDuoc(u) ? json(u.quyen_them, []).filter(q => MA_QUYEN.includes(q)) : [])])]; };
export function coQuyen(toi, q) {
  if (!toi) return false;
  const ds = dsQuyen(toi);
  return ds.includes('*') || ds.includes(q);
}
export function chan(toi, q) {
  if (!toi) throw new Loi(401, 'Chưa đăng nhập');
  if (q && !coQuyen(toi, q)) throw cam('Bạn không có quyền làm việc này');
}
// null = xem mọi bộ phận; mảng = chỉ những bộ phận này
export const phamVi = toi => { if (toi.vai_tro !== 'quan_ly') return null; const pv = json(toi.pham_vi, []); return pv.includes('*') ? null : pv; };
export function locBoPhan(toi, cot = 'bo_phan') {
  const pv = phamVi(toi);
  if (!pv) return { sql: '', p: [] };
  if (!pv.length) return { sql: ' and 0', p: [] };
  return { sql: ` and ${cot} in (${pv.map(() => '?').join(',')})`, p: pv };
}
export function trongPhamVi(toi, bo_phan) {
  const pv = phamVi(toi);
  if (pv && !pv.includes(bo_phan)) throw cam('Nhân viên này không thuộc bộ phận bạn quản lý');
}

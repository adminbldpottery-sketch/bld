"""Nạp dữ liệu thật từ file Excel của công ty vào app (D1 trên máy).

Đọc:
  - BLD Luong T11.2026 ĐÚNG.xlsx : sheet CHẤM CÔNG (danh sách NV + giờ vào ca + nghỉ T11),
                                  Chuan (ngày vào), BLD (lao động Bangladesh), VP (văn phòng),
                                  Bang luong + Bảng lương Hợp đồng (phiếu lương T11)
  - Danh sách nhân sự.xlsx      : thông tin cá nhân (chỉ lấy khi mã + họ tên khớp)
Ghi ra: cloud/du_lieu_that.sql  (KHÔNG đưa file này lên git — có CCCD, lương)

Chạy:  python tools/tao_du_lieu.py "C:/Users/Admin/Downloads/Anh Tuấn"
"""
import sys, os, json, re, datetime, unicodedata
import openpyxl

THU_MUC = sys.argv[1]
RA = os.path.join(os.path.dirname(__file__), '..', 'cloud', 'du_lieu_that.sql')
F_LUONG = os.path.join(THU_MUC, 'BLD Luong T11.2026 ĐÚNG.xlsx')
F_NS = os.path.join(THU_MUC, 'Danh sách nhân sự.xlsx')
THANG = '2026-11'


def chuan_ten(s):
    s = unicodedata.normalize('NFC', str(s or '')).strip().lower()
    return re.sub(r'\s+', ' ', s)


def ma(v):
    if v is None: return None
    s = str(v).strip()
    if s.endswith('.0'): s = s[:-2]
    return s.zfill(5) if s.isdigit() else None


def ngay(v):
    if isinstance(v, datetime.datetime): return v.strftime('%Y-%m-%d')
    if isinstance(v, datetime.date): return v.isoformat()
    s = str(v or '').strip()
    m = re.match(r'^(\d{1,2})/(\d{1,2})/(\d{4})$', s)
    if m: return f'{m[3]}-{int(m[2]):02d}-{int(m[1]):02d}'
    return None


def sql(v):
    if v is None or v == '': return 'NULL'
    if isinstance(v, (int, float)): return str(v)
    return "'" + str(v).replace("'", "''") + "'"


wb = openpyxl.load_workbook(F_LUONG, read_only=True, data_only=True)
NV = {}   # ma -> dict


def them(m, **kw):
    if not m or m == '00000': return
    d = NV.setdefault(m, {'ma': m})
    for k, v in kw.items():
        if v not in (None, '') and not d.get(k): d[k] = v


# 1) CHẤM CÔNG T11: A giờ LV · C mã · D tên · E tổ · F bộ phận · G nhãn dòng · H.. ngày 1..30
ws = wb['CHẤM CÔNG']
rows = list(ws.iter_rows(min_row=1, values_only=True))
ngay_cot = {}
for j, v in enumerate(rows[4]):
    if isinstance(v, datetime.datetime) and v.strftime('%Y-%m') == THANG: ngay_cot[j] = v.strftime('%Y-%m-%d')
NGHI = []   # (ma, ngay, code)
HC_TC = {}  # (ma, ngay) -> [hc, tc]
hien = None
for r in rows[5:]:
    nhan = str(r[6] or '').strip()
    m = ma(r[2])
    if nhan == 'HC' and m and r[3]:
        hien = m
        gio = r[0]
        ca = None
        if isinstance(gio, datetime.time): ca = 'C' + gio.strftime('%H%M')
        elif isinstance(gio, str) and re.match(r'^\d{1,2}:\d{2}', gio): h, mi = gio.split(':')[:2]; ca = f'C{int(h):02d}{mi[:2]}'
        them(m, ho_ten=str(r[3]).strip(), to_nhom=str(r[4] or '').strip(), bo_phan=str(r[5] or '').strip(), ca=ca)
        for j, d in ngay_cot.items():
            v = r[j]
            if isinstance(v, (int, float)): HC_TC.setdefault((m, d), [0, 0])[0] = float(v)
            elif isinstance(v, str) and 'nghỉ việc' in v.lower(): NV[m].setdefault('ngay_nghi', d)
    elif nhan == 'TC' and hien:
        for j, d in ngay_cot.items():
            v = r[j]
            if isinstance(v, (int, float)) and v: HC_TC.setdefault((hien, d), [0, 0])[1] = float(v)
    elif nhan == 'Phép' and hien:
        for j, d in ngay_cot.items():
            v = str(r[j] or '').strip().upper()
            if v in ('PN', 'PN2', 'CP', 'CP2', 'KP', 'KP2', 'QBT', 'OM', 'L'): NGHI.append((hien, d, v))
            elif 'NGHỈ VIỆC' in v: NV[hien].setdefault('ngay_nghi', d)

# 2) BLD (Bangladesh): B mã · C tên · D bộ phận
for r in wb['BLD'].iter_rows(min_row=6, values_only=True):
    m = ma(r[1])
    if m and r[2] and str(r[4] or '').strip() == 'HC':
        them(m, ho_ten=str(r[2]).strip(), bo_phan=str(r[3] or '').strip(), quoc_tich='Bangladesh')
        NV[m]['quoc_tich'] = 'Bangladesh'

# 3) VP: B mã · C tên
for r in wb['VP'].iter_rows(min_row=8, values_only=True):
    m = ma(r[1])
    if m and r[2] and not str(r[2]).startswith('TỔNG'):
        them(m, ho_ten=str(r[2]).strip(), bo_phan='Văn phòng')

# 4) Chuan: B mã · C tên · Q bộ phận · T ngày vào
for r in wb['Chuan'].iter_rows(min_row=6, values_only=True):
    m = ma(r[1])
    if m and r[2] and m in NV:
        them(m, ngay_vao=ngay(r[19]))

# 5) Phiếu lương T11: Bang luong + Bảng lương Hợp đồng — tiêu đề ở dòng 3, dữ liệu từ dòng 6
PHIEU = []
for ten_sheet in ('Bang luong', 'Bảng lương Hợp đồng'):
    ws = wb[ten_sheet]
    rr = list(ws.iter_rows(min_row=1, values_only=True))
    tieu_de = [re.sub(r'\s+', ' ', str(x or '')).strip() for x in rr[2]]
    for r in rr[5:]:
        m = ma(r[1])
        if not m or not r[2]: continue
        du = {}
        for j in range(4, 35):           # E .. AI
            v = r[j] if j < len(r) else None
            if isinstance(v, (int, float)) and tieu_de[j]:
                du[tieu_de[j]] = round(v, 2) if abs(v) < 1000 else round(v)
        if len(r) > 36 and isinstance(r[36], (int, float)): du['Số năm thâm niên'] = r[36]
        tl = r[34] if isinstance(r[34], (int, float)) else 0
        them(m, ho_ten=str(r[2]).strip(), bo_phan=str(r[3] or '').strip())
        PHIEU.append((m, du, round(tl)))

# 6) Danh sách nhân sự: chỉ ghép khi mã + họ tên khớp
wns = openpyxl.load_workbook(F_NS, read_only=True, data_only=True)
ghep = 0
for ten_sheet in ('Danh sách CN', 'CN nghỉ'):
    for r in wns[ten_sheet].iter_rows(min_row=6, values_only=True):
        m = ma(r[1])
        if not m or m not in NV or chuan_ten(r[2]) != chuan_ten(NV[m].get('ho_ten')): continue
        ghep += 1
        them(m, ngay_vao=ngay(r[4]), ngay_sinh=ngay(r[5]), gioi_tinh=r[6], cccd=str(r[7] or '').strip() if r[7] and 'không' not in str(r[7]).lower() else None,
             cccd_ngay_cap=ngay(r[8]), cccd_noi_cap=r[9], dan_toc=r[10], ton_giao=r[11], que_quan=r[12], tam_tru=r[13],
             sdt=str(r[14] or '').strip() or None, trinh_do=r[15], so_bhxh=str(r[16] or '').strip() or None, ngay_dong_bh=ngay(r[17]), ghi_chu=r[19] if len(r) > 19 else None)

# ---- gom tên bộ phận cho thống nhất (các sheet viết hoa/thường khác nhau) ----
def gom_bo_phan(bp, to):
    u = chuan_ten(bp)
    if u.startswith('đúc 1'): return 'Đúc 1', to or bp
    if u.startswith('đúc 2'): return 'Đúc 2', to or bp
    if u.startswith('ra khuôn'): return 'Ra khuôn - Vành miệng', to
    if u.startswith('mài'): return 'Mài', to or (bp if '-' in bp else '')
    if u.startswith('phun sơn'): return 'Phun sơn', to
    if u.startswith('bắn cát'): return 'Bắn cát', to
    if u.startswith('kho'): return 'Kho', to
    if u.startswith('bao bì'): return 'Bao bì', to
    if u.startswith('cơ khí') or u.startswith('bảo trì'): return 'Cơ khí & Bảo trì', to
    if u.startswith('bảo vệ'): return 'Bảo vệ', to
    if u.startswith('văn phòng'): return 'Văn phòng', to
    return (bp.strip() or 'Chưa phân bộ phận'), to
def gom_to(t):
    t = unicodedata.normalize('NFC', str(t or '')).strip()
    t = re.sub(r'\s+', ' ', re.sub(r'\s*-\s*', ' - ', t)).lower()
    if not t: return ''
    t = t[0].upper() + t[1:]
    t = re.sub(r'\bđúc\b', 'Đúc', t)
    t = re.sub(r'\bhồ (\d)', r'Hồ \1', t)
    return t.replace('atlantic', 'Atlantic')
for d in NV.values():
    d['bo_phan'], d['to_nhom'] = gom_bo_phan(d.get('bo_phan') or d.get('to_nhom') or '', d.get('to_nhom') or '')
    d['to_nhom'] = gom_to(d['to_nhom'])

# ---- ghi SQL ----
COT = ['ma', 'ho_ten', 'bo_phan', 'to_nhom', 'quoc_tich', 'ngay_vao', 'ngay_nghi', 'ngay_sinh', 'gioi_tinh', 'cccd', 'cccd_ngay_cap', 'cccd_noi_cap',
       'dan_toc', 'ton_giao', 'que_quan', 'tam_tru', 'sdt', 'trinh_do', 'so_bhxh', 'ngay_dong_bh', 'ghi_chu', 'ca']
out = ['-- Dữ liệu thật T11/2026 — sinh tự động bởi tools/tao_du_lieu.py. KHÔNG đưa lên git.']
for d in NV.values():
    if d.get('ca') not in ('C0700', 'C0715', 'C0730'): d['ca'] = 'C0730'
    vals = [d.get(c) for c in COT]
    out.append(f"insert into nhan_vien({','.join(COT)}, ma_kich_hoat) values({','.join(sql(v) for v in vals)}, {sql(str(abs(hash(d['ma'])) % 900000 + 100000))})"
               f" on conflict(ma) do update set {','.join(f'{c}=excluded.{c}' for c in COT if c != 'ma')};")
for m, d, c in NGHI:
    out.append(f"insert or ignore into nghi(nv_id,ngay,ma) select id,{sql(d)},{sql(c)} from nhan_vien where ma={sql(m)};")
# Dựng lại lượt chấm từ bảng công T11 (giờ vào = đầu ca, giờ ra = hết ca + giờ TC) — đánh dấu nguồn 'bang_cong_t11'
CA = {'C0700': (7 * 60, 16 * 60), 'C0715': (7 * 60 + 15, 16 * 60 + 15), 'C0730': (7 * 60 + 30, 16 * 60 + 30)}
so_luot = 0
for (m, d), (hc, tc) in HC_TC.items():
    if hc <= 0 and tc <= 0: continue
    v0, r0 = CA[NV[m]['ca']]
    cn = datetime.date.fromisoformat(d).weekday() == 6
    if cn:
        tong = hc + tc   # Chủ nhật: dòng HC + dòng TC đều là tăng ca CN
        vao, ra = v0, v0 + round(tong * 60) + (60 if tong > 4 else 0)
    else:
        vao = v0
        ra = (r0 + round(tc * 60)) if hc >= 8 else v0 + round(hc * 60) + (60 if hc > 4 else 0)
    for t in (vao, ra):
        out.append(f"insert or ignore into luot_cham(nv_id,luc,nguon,xac_thuc) select id,'{d} {t // 60:02d}:{t % 60:02d}:00','bang_cong_t11','mita' from nhan_vien where ma={sql(m)};")
        so_luot += 1
for m, du, tl in PHIEU:
    out.append(f"insert into phieu_luong(thang,nv_id,du_lieu,thuc_lanh,trang_thai) select {sql(THANG)},id,{sql(json.dumps(du, ensure_ascii=False))},{tl},'nhap' from nhan_vien where ma={sql(m)}"
               f" on conflict(thang,nv_id) do update set du_lieu=excluded.du_lieu, thuc_lanh=excluded.thuc_lanh;")
with open(RA, 'w', encoding='utf-8') as f: f.write('\n'.join(out) + '\n')
print(f'NV: {len(NV)} | ghép hồ sơ cá nhân: {ghep} | ngày nghỉ: {len(NGHI)} | lượt chấm dựng lại: {so_luot} | phiếu lương: {len(PHIEU)}')
print('Bộ phận:', sorted({d.get("bo_phan", "") for d in NV.values()}))
print('Ca:', {c: sum(1 for d in NV.values() if d["ca"] == c) for c in ("C0700", "C0715", "C0730")})
print('->', os.path.abspath(RA))

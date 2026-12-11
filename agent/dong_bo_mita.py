# -*- coding: utf-8 -*-
"""Đồng bộ chấm công MITA lên app chấm công Bằng Lăng Đá. Chạy trên máy tính phòng nhân sự.

Hai nguồn (chọn khi ghép, lưu ở cau-hinh.ini [nguon] loai):
  sql  (mặc định) — ĐỌC cơ sở dữ liệu của phần mềm MitaPro (SQL Server, vd .\\SQLEXPRESS / MITACOSQL).
        Gửi MÃ NHÂN VIÊN thật (UserFullCode), không phải mã chấm công. Chỉ đọc, không ghi gì vào MitaPro.
  may  — kéo thẳng từ máy vân tay (ZKTeco, cổng 4370). Chỉ dùng khi mã chấm công = mã nhân viên.

Lệnh:
  dong-bo-mita ghep       hỏi nguồn + mã ghép, lưu cấu hình
  dong-bo-mita kiem-tra   thử đọc nguồn, in vài lượt gần nhất
  dong-bo-mita xem-sql    ghi cấu trúc CSDL MitaPro (tên bảng, cột, số dòng) ra cau-truc-sql.txt để gửi kỹ thuật
  dong-bo-mita mot-lan    đồng bộ một lần rồi thoát
  dong-bo-mita chay       chạy mãi (cách nhau N phút) — dùng cho chạy ngầm
"""
import configparser, json, os, socket, sys, time, traceback, urllib.request, urllib.error
from datetime import datetime, timedelta

for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass

APP_MAC_DINH ='https://cham-cong-bld.cham-cong-bld.workers.dev'
THU_MUC = os.path.dirname(sys.executable if getattr(sys, 'frozen', False) else os.path.abspath(__file__))
CAU_HINH = os.path.join(THU_MUC, 'cau-hinh.ini')
NHAT_KY = os.path.join(THU_MUC, 'nhat-ky.txt')


def ghi(*a):
    dong = datetime.now().strftime('%Y-%m-%d %H:%M:%S') + '  ' + ' '.join(str(x) for x in a)
    print(dong, flush=True)
    try:
        if os.path.exists(NHAT_KY) and os.path.getsize(NHAT_KY) > 2_000_000:
            os.replace(NHAT_KY, NHAT_KY + '.cu')
        with open(NHAT_KY, 'a', encoding='utf-8') as f:
            f.write(dong + '\n')
    except OSError:
        pass


def doc_ch():
    c = configparser.ConfigParser()
    c.read(CAU_HINH, encoding='utf-8')
    for muc in ('app', 'nguon', 'sql', 'may', 'chay'):
        if not c.has_section(muc):
            c.add_section(muc)
    return c


def luu_ch(c):
    with open(CAU_HINH, 'w', encoding='utf-8') as f:
        c.write(f)


def goi_app(c, duong, du_lieu, token=None):
    url = c.get('app', 'dia_chi', fallback=APP_MAC_DINH).rstrip('/') + '/api/' + duong
    h = {'Content-Type': 'application/json', 'User-Agent': 'dong-bo-mita/1.0'}
    if token:
        h['X-Kiosk'] = token
    req = urllib.request.Request(url, data=json.dumps(du_lieu).encode('utf-8'), headers=h, method='POST')
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        try:
            loi = json.loads(e.read().decode('utf-8')).get('loi')
        except Exception:
            loi = None
        raise RuntimeError(f'App trả lỗi {e.code}: {loi or e.reason}')


def mo_may(c):
    from zk import ZK
    ip = c.get('may', 'ip', fallback='').strip()
    if not ip:
        raise RuntimeError('Chưa có IP máy vân tay — chạy CAI-DAT.bat')
    zk = ZK(ip, port=c.getint('may', 'cong', fallback=4370), timeout=20,
            password=c.getint('may', 'mat_khau', fallback=0), force_udp=c.getboolean('may', 'udp', fallback=False), ommit_ping=True)
    return zk.connect()


def keo_luot(c):
    """Trả về (danh sách {ma, luc}, mô tả máy)."""
    conn = mo_may(c)
    try:
        try:
            mo_ta = f'{conn.get_device_name() or ""} SN {conn.get_serialnumber() or ""}'.strip()
        except Exception:
            mo_ta = ''
        ds = []
        for a in conn.get_attendance() or []:
            if a.timestamp:
                ds.append({'ma': str(a.user_id).strip(), 'luc': a.timestamp.strftime('%Y-%m-%d %H:%M:%S')})
        return ds, mo_ta
    finally:
        try:
            conn.disconnect()
        except Exception:
            pass


# ---------------- nguồn SQL Server của MitaPro ----------------
# tên cột hay gặp (Wise Eye / MitaPro): CheckInOut(UserEnrollNumber, TimeStr, TimeDate…), UserInfo(UserEnrollNumber, UserFullCode, UserFullName…)
COT_MA_CC = ['userenrollnumber', 'enrollnumber', 'machamcong', 'userid', 'user_id', 'badgenumber', 'pin']
COT_GIO = ['timestr', 'checktime', 'timecheck', 'datetime', 'giocham', 'thoigian', 'time']
COT_MA_NV = ['userfullcode', 'usercode', 'manhanvien', 'manv', 'employeecode', 'empcode', 'ssn']


def mo_sql(c):
    import pyodbc
    may_chu = c.get('sql', 'may_chu', fallback='.\\SQLEXPRESS')
    csdl = c.get('sql', 'csdl', fallback='MITACOSQL')
    tk, mk = c.get('sql', 'tai_khoan', fallback='').strip(), c.get('sql', 'mat_khau', fallback='')
    drv = next((d for d in ('ODBC Driver 18 for SQL Server', 'ODBC Driver 17 for SQL Server', 'SQL Server Native Client 11.0', 'SQL Server') if d in pyodbc.drivers()), 'SQL Server')
    chuoi = f'DRIVER={{{drv}}};SERVER={may_chu};DATABASE={csdl};' + (f'UID={tk};PWD={mk};' if tk else 'Trusted_Connection=yes;')
    if 'ODBC Driver 18' in drv:
        chuoi += 'TrustServerCertificate=yes;'
    return pyodbc.connect(chuoi, timeout=15, readonly=True)


def cot_bang(cn):
    cur = cn.cursor()
    cur.execute("select TABLE_NAME, COLUMN_NAME, DATA_TYPE from INFORMATION_SCHEMA.COLUMNS order by TABLE_NAME, ORDINAL_POSITION")
    bang = {}
    for t, col, kieu in cur.fetchall():
        bang.setdefault(t, []).append((col, kieu))
    return bang


def tim_cot(ds_cot, ung_vien, kieu=None):
    ten = {col.lower(): col for col, k in ds_cot if not kieu or k in kieu}
    return next((ten[u] for u in ung_vien if u in ten), None)


def do_cau_truc(c, cn):
    """Tự dò (hoặc lấy trong cau-hinh.ini) bảng lượt chấm + bảng nhân viên."""
    bang = cot_bang(cn)
    cau = {k: c.get('sql', k, fallback='').strip() for k in ('bang_cham', 'cot_ma_cc', 'cot_gio', 'bang_nv', 'cot_ma_cc_nv', 'cot_ma_nv')}
    if not cau['bang_cham']:
        ung = []
        for t, cols in bang.items():
            mc, g = tim_cot(cols, COT_MA_CC), tim_cot(cols, COT_GIO, ('datetime', 'datetime2', 'smalldatetime'))
            if mc and g:
                ung.append((0 if t.lower() in ('checkinout', 'checkinouts') else 1, t, mc, g))
        if not ung:
            raise RuntimeError('Không tự tìm được bảng lượt chấm trong CSDL — chạy "dong-bo-mita xem-sql" rồi gửi file cau-truc-sql.txt cho kỹ thuật')
        _, cau['bang_cham'], cau['cot_ma_cc'], cau['cot_gio'] = sorted(ung)[0]
    if not cau['bang_nv']:
        # thử ghép với MỌI bảng có (cột mã chấm công + cột mã NV), chọn bảng ghép trúng nhiều mã chấm công nhất
        cur, tot = cn.cursor(), None
        for t, cols in bang.items():
            if t == cau['bang_cham']:
                continue
            ten = {col.lower(): col for col, _ in cols}
            for mc in [ten[u] for u in COT_MA_CC if u in ten]:
                for mn in [ten[u] for u in COT_MA_NV if u in ten]:
                    try:
                        cur.execute(f"select count(distinct {kh(cau['cot_ma_cc'], 'c')}) from (select top 3000 * from {q(cau['bang_cham'])} order by {q(cau['cot_gio'])} desc) c "
                                    f"join {q(t)} nv on {kh(mc, 'nv')} = {kh(cau['cot_ma_cc'], 'c')} where ltrim(rtrim(cast(nv.{q(mn)} as nvarchar(50)))) <> ''")
                        n = cur.fetchone()[0]
                    except Exception:
                        continue
                    diem = (n, t.lower() in ('userinfo', 'nhanvien', 'tblnhanvien'))
                    if n and (tot is None or diem > tot[0]):
                        tot = (diem, t, mc, mn)
        if tot:
            _, cau['bang_nv'], cau['cot_ma_cc_nv'], cau['cot_ma_nv'] = tot
    return cau


def q(x):
    return '[' + x.replace(']', ']]') + ']'


def kh(cot, bi_danh):
    """so khớp mã chấm công dạng chữ (tránh lỗi đổi kiểu int/nvarchar)"""
    return f'ltrim(rtrim(cast({bi_danh}.{q(cot)} as nvarchar(50))))'


def keo_sql(c, tu_luc):
    """Lượt chấm từ MitaPro từ mốc tu_luc: [{ma: mã NV, luc}], mô tả nguồn."""
    cn = mo_sql(c)
    try:
        k = do_cau_truc(c, cn)
        if k['bang_nv']:
            sql = (f"select nv.{q(k['cot_ma_nv'])}, c.{q(k['cot_ma_cc'])}, c.{q(k['cot_gio'])} from {q(k['bang_cham'])} c "
                   f"left join {q(k['bang_nv'])} nv on {kh(k['cot_ma_cc_nv'], 'nv')} = {kh(k['cot_ma_cc'], 'c')} where c.{q(k['cot_gio'])} >= ?")
        else:
            sql = f"select null, c.{q(k['cot_ma_cc'])}, c.{q(k['cot_gio'])} from {q(k['bang_cham'])} c where c.{q(k['cot_gio'])} >= ?"
        cur = cn.cursor()
        cur.execute(sql, (tu_luc,))
        ds = []
        for ma_nv, ma_cc, gio in cur.fetchall():
            if not gio:
                continue
            ma = str(ma_nv).strip() if ma_nv not in (None, '') else ''
            # không có mã NV thì gửi "CC<mã chấm công>" để app báo "mã không có" — KHÔNG đoán theo số (32 ≠ 00032)
            ds.append({'ma': ma or f'CC{str(ma_cc).strip()}', 'luc': gio.strftime('%Y-%m-%d %H:%M:%S')})
        mo_ta = f"MitaPro SQL {c.get('sql', 'csdl', fallback='MITACOSQL')}.{k['bang_cham']}" + (f" ↔ {k['bang_nv']}.{k['cot_ma_nv']}" if k['bang_nv'] else ' (CHƯA ghép được mã NV)')
        return ds, mo_ta
    finally:
        cn.close()


def xem_sql(c):
    cn = mo_sql(c)
    try:
        bang, cur, dong = cot_bang(cn), cn.cursor(), []
        for t, cols in bang.items():
            try:
                cur.execute(f'select count(*) from [{t}]'); n = cur.fetchone()[0]
            except Exception:
                n = '?'
            dong.append(f'{t} ({n} dòng): ' + ', '.join(f'{a}:{b}' for a, b in cols))
        try:
            k = do_cau_truc(c, cn); dong.insert(0, f'TỰ DÒ: {k}\n')
        except Exception as e:
            dong.insert(0, f'TỰ DÒ: {e}\n')
        f = os.path.join(THU_MUC, 'cau-truc-sql.txt')
        with open(f, 'w', encoding='utf-8') as o:
            o.write('\n'.join(dong))
        print(f'Đã ghi {f} — {len(bang)} bảng. File chỉ có TÊN bảng/cột và số dòng, không có dữ liệu nhân viên.')
    finally:
        cn.close()


def lay_luot(c, moc):
    if c.get('nguon', 'loai', fallback='sql') == 'sql':
        return keo_sql(c, datetime.strptime(moc, '%Y-%m-%d %H:%M:%S'))
    ds, mo_ta = keo_luot(c)
    return [x for x in ds if x['luc'] >= moc], mo_ta


def dong_bo(c):
    token = c.get('app', 'token', fallback='')
    if not token:
        raise RuntimeError('Chưa ghép với app — chạy CAI-DAT.bat')
    da_gui = c.get('chay', 'da_gui_den', fallback='')
    if da_gui:   # gửi lại 1 ngày chồng lấn cho chắc; app tự bỏ trùng
        moc = (datetime.strptime(da_gui, '%Y-%m-%d %H:%M:%S') - timedelta(days=1)).strftime('%Y-%m-%d %H:%M:%S')
    else:        # lần đầu: gửi các ngày gần đây
        moc = (datetime.now() - timedelta(days=c.getint('chay', 'so_ngay_lan_dau', fallback=40))).strftime('%Y-%m-%d %H:%M:%S')
    try:
        ds, mo_ta = lay_luot(c, moc)
    except Exception as e:
        nguon = 'CSDL MitaPro ' + c.get('sql', 'may_chu', fallback='') if c.get('nguon', 'loai', fallback='sql') == 'sql' else 'máy vân tay ' + c.get('may', 'ip', fallback='')
        loi = f'Không đọc được {nguon}: {e}'
        try:
            goi_app(c, 'mita/day', {'ds': [], 'loi': loi}, token)
        except Exception:
            pass
        raise RuntimeError(loi)
    moi = sorted(ds, key=lambda x: x['luc'])
    tong_moi, khong_co = 0, set()
    if not moi:
        goi_app(c, 'mita/day', {'ds': [], 'may': mo_ta}, token)
    for i in range(0, len(moi), 2000):
        r = goi_app(c, 'mita/day', {'ds': moi[i:i + 2000], 'may': mo_ta}, token)
        tong_moi += r.get('moi', 0)
        khong_co.update(r.get('khong_co_ma', []))
    if moi:
        c.set('chay', 'da_gui_den', moi[-1]['luc'])
        luu_ch(c)
    ghi(f'{mo_ta}: gửi {len(moi)} · mới trên app {tong_moi}' + (f' · mã không có trong hồ sơ: {", ".join(sorted(khong_co)[:15])}' if khong_co else ''))


def lenh_ghep():
    c = doc_ch()
    print('=== GHÉP CHƯƠNG TRÌNH ĐỒNG BỘ VỚI APP CHẤM CÔNG ===')
    print('Lấy mã ghép trong app: Nhân sự → Kết nối máy chấm công → Máy vân tay MITA → + Thêm\n')
    dia_chi = input(f'Địa chỉ app [{c.get("app", "dia_chi", fallback=APP_MAC_DINH)}]: ').strip()
    if dia_chi:
        c.set('app', 'dia_chi', dia_chi)
    elif not c.has_option('app', 'dia_chi'):
        c.set('app', 'dia_chi', APP_MAC_DINH)
    print('\nLấy dữ liệu từ đâu?')
    print('  1. Phần mềm MitaPro trên máy này (SQL Server) — NÊN CHỌN, ghép đúng mã nhân viên')
    print('  2. Kết nối thẳng máy vân tay qua mạng (chỉ khi mã chấm công = mã nhân viên)')
    cu = '2' if c.get('nguon', 'loai', fallback='sql') == 'may' else '1'
    chon = (input(f'Chọn 1 hoặc 2 [{cu}]: ').strip() or cu)
    c.set('chay', 'phut', c.get('chay', 'phut', fallback='5'))
    c.set('chay', 'so_ngay_lan_dau', c.get('chay', 'so_ngay_lan_dau', fallback='40'))
    if chon == '2':
        c.set('nguon', 'loai', 'may')
        ip = input(f'IP máy vân tay (Menu → Kết nối → Mạng) [{c.get("may", "ip", fallback="192.168.1.201")}]: ').strip() or c.get('may', 'ip', fallback='192.168.1.201')
        c.set('may', 'ip', ip)
        c.set('may', 'cong', c.get('may', 'cong', fallback='4370'))
        mk = input(f'Mật khẩu kết nối (Comm Key) của máy vân tay, không có thì Enter [{c.get("may", "mat_khau", fallback="0")}]: ').strip()
        c.set('may', 'mat_khau', mk or c.get('may', 'mat_khau', fallback='0'))
        print('\nThử kết nối máy vân tay...')
        try:
            ds, mo_ta = keo_luot(c)
            print(f'  OK: {mo_ta or "máy vân tay"} — đang lưu {len(ds)} lượt chấm')
        except Exception as e:
            print(f'  CHƯA KẾT NỐI ĐƯỢC: {e}')
            print('  Kiểm tra: máy vân tay cắm dây mạng chung với máy tính này? IP đúng? (vẫn lưu cấu hình, sửa sau bằng cách chạy lại CAI-DAT.bat)')
    else:
        c.set('nguon', 'loai', 'sql')
        print('Xem góc dưới phần mềm MitaPro: "Máy chủ: .\\SQLEXPRESS   Dữ liệu: MITACOSQL"')
        c.set('sql', 'may_chu', input(f'Máy chủ SQL [{c.get("sql", "may_chu", fallback=".\\SQLEXPRESS")}]: ').strip() or c.get('sql', 'may_chu', fallback='.\\SQLEXPRESS'))
        c.set('sql', 'csdl', input(f'Tên dữ liệu [{c.get("sql", "csdl", fallback="MITACOSQL")}]: ').strip() or c.get('sql', 'csdl', fallback='MITACOSQL'))
        tk = input(f'Tài khoản SQL (Enter = dùng tài khoản Windows) [{c.get("sql", "tai_khoan", fallback="")}]: ').strip()
        c.set('sql', 'tai_khoan', tk or c.get('sql', 'tai_khoan', fallback=''))
        if c.get('sql', 'tai_khoan'):
            c.set('sql', 'mat_khau', input('Mật khẩu SQL: ').strip())
        print('\nThử đọc dữ liệu MitaPro...')
        try:
            ds, mo_ta = keo_sql(c, datetime.now() - timedelta(days=7))
            thieu = sum(1 for x in ds if x['ma'].startswith('CC'))
            print(f'  OK: {mo_ta}\n  7 ngày qua có {len(ds)} lượt chấm' + (f' — {thieu} lượt chưa có mã nhân viên trong MitaPro' if thieu else ''))
            for x in ds[-5:]:
                print('    ', x['ma'], x['luc'])
            if thieu:
                try:
                    xem_sql(c)
                    print('  → Nếu số "chưa có mã nhân viên" lớn: gửi file cau-truc-sql.txt (trong thư mục này) cho kỹ thuật.')
                except Exception:
                    pass
        except Exception as e:
            print(f'  CHƯA ĐỌC ĐƯỢC: {e}')
            if '4060' in str(e) or '18456' in str(e):
                print('  → Tài khoản Windows chưa được mở dữ liệu MitaPro. Chạy CAI-DAT.bat bằng QUYỀN ADMINISTRATOR (bấm "Yes" khi Windows hỏi),')
                print('    hoặc nhập tài khoản SQL (vd "sa") ở bước trên. Ở bước mã ghép, nếu đã ghép trước đó thì chỉ cần Enter.')
            else:
                print('  Thử: nhập tài khoản SQL (thường là "sa") ở bước trên, hoặc chạy "dong-bo-mita xem-sql" và gửi file cau-truc-sql.txt cho kỹ thuật.')
    c.remove_option('chay', 'da_gui_den')   # cài lại: gửi lại 40 ngày gần nhất (app tự bỏ trùng)
    da_ghep = bool(c.get('app', 'token', fallback=''))
    ma = input('\nMã ghép 6 số (lấy trong app)' + (' — ĐÃ GHÉP RỒI, bấm Enter để giữ nguyên' if da_ghep else '') + ': ').strip()
    if ma:
        r = goi_app(c, 'kiosk/ghep', {'ma_ghep': ma})
        c.set('app', 'token', r['token'])
        c.remove_option('chay', 'da_gui_den')
        print(f'  Đã ghép: {r.get("ten")}')
    luu_ch(c)
    print(f'\nĐã lưu cấu hình vào {CAU_HINH}')


def chay_mai():
    khoa = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        khoa.bind(('127.0.0.1', 47123))   # chỉ cho 1 bản chạy
    except OSError:
        ghi('Đã có một bản đang chạy — thoát.')
        return
    ghi('Bắt đầu chạy ngầm')
    while True:
        c = doc_ch()
        try:
            dong_bo(c)
        except Exception as e:
            ghi('LỖI:', e)
        # chờ tới lượt sau; giữa chừng cứ ~30 giây hỏi app xem có ai bấm "Cập nhật ngay" không
        het = time.time() + max(1, c.getint('chay', 'phut', fallback=5)) * 60
        while time.time() < het:
            time.sleep(min(c.getint('chay', 'hoi_giay', fallback=30), max(1, het - time.time())))
            try:
                if goi_app(c, 'mita/hoi', {}, c.get('app', 'token', fallback='')).get('can'):
                    ghi('Có yêu cầu "Cập nhật ngay" từ app')
                    break
            except Exception:
                pass


def main():
    lenh = (sys.argv[1] if len(sys.argv) > 1 else 'chay').lower()
    try:
        if lenh == 'ghep':
            lenh_ghep()
        elif lenh == 'kiem-tra':
            c = doc_ch(); ds, mo_ta = lay_luot(c, (datetime.now() - timedelta(days=7)).strftime('%Y-%m-%d %H:%M:%S'))
            print(f'Nguồn: {mo_ta}\nSố lượt 7 ngày qua: {len(ds)}')
            for x in ds[-10:]:
                print('  ', x['ma'], x['luc'])
        elif lenh == 'xem-sql':
            xem_sql(doc_ch())
        elif lenh == 'mot-lan':
            dong_bo(doc_ch())
        else:
            chay_mai()
    except KeyboardInterrupt:
        pass
    except Exception as e:
        ghi('LỖI:', e)
        if os.environ.get('DEBUG'):
            traceback.print_exc()
        if lenh != 'chay':
            sys.exit(1)


if __name__ == '__main__':
    main()

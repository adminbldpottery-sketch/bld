# -*- coding: utf-8 -*-
"""Đồng bộ máy chấm công vân tay MITA (lõi ZKTeco, cổng 4370) lên app chấm công Bằng Lăng Đá.

Chạy trên một máy tính trong mạng LAN công ty (máy phòng nhân sự). Cứ vài phút:
kéo lượt chấm từ máy vân tay → gửi lên app. Không xoá dữ liệu trên máy vân tay.

Lệnh:
  dong-bo-mita ghep       hỏi mã ghép + IP máy vân tay, lưu cấu hình
  dong-bo-mita kiem-tra   thử kết nối máy vân tay, in thông tin máy & số lượt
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
    for muc in ('app', 'may', 'chay'):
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


def dong_bo(c):
    token = c.get('app', 'token', fallback='')
    if not token:
        raise RuntimeError('Chưa ghép với app — chạy CAI-DAT.bat')
    try:
        ds, mo_ta = keo_luot(c)
    except Exception as e:
        loi = f'Không kết nối được máy vân tay {c.get("may", "ip", fallback="")}: {e}'
        try:
            goi_app(c, 'mita/day', {'ds': [], 'loi': loi}, token)
        except Exception:
            pass
        raise RuntimeError(loi)
    da_gui = c.get('chay', 'da_gui_den', fallback='')
    if da_gui:   # gửi lại 1 ngày chồng lấn cho chắc; app tự bỏ trùng
        moc = (datetime.strptime(da_gui, '%Y-%m-%d %H:%M:%S') - timedelta(days=1)).strftime('%Y-%m-%d %H:%M:%S')
    else:        # lần đầu: gửi các ngày gần đây
        moc = (datetime.now() - timedelta(days=c.getint('chay', 'so_ngay_lan_dau', fallback=40))).strftime('%Y-%m-%d %H:%M:%S')
    moi = sorted((x for x in ds if x['luc'] >= moc), key=lambda x: x['luc'])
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
    ghi(f'Máy có {len(ds)} lượt · gửi {len(moi)} · mới trên app {tong_moi}' + (f' · mã không có trong hồ sơ: {", ".join(sorted(khong_co)[:15])}' if khong_co else ''))


def lenh_ghep():
    c = doc_ch()
    print('=== GHÉP CHƯƠNG TRÌNH ĐỒNG BỘ VỚI APP CHẤM CÔNG ===')
    print('Lấy mã ghép trong app: Nhân sự → Kết nối máy chấm công → Máy vân tay MITA → + Thêm\n')
    dia_chi = input(f'Địa chỉ app [{c.get("app", "dia_chi", fallback=APP_MAC_DINH)}]: ').strip()
    if dia_chi:
        c.set('app', 'dia_chi', dia_chi)
    elif not c.has_option('app', 'dia_chi'):
        c.set('app', 'dia_chi', APP_MAC_DINH)
    ip = input(f'IP máy vân tay (Menu → Kết nối → Mạng) [{c.get("may", "ip", fallback="192.168.1.201")}]: ').strip() or c.get('may', 'ip', fallback='192.168.1.201')
    c.set('may', 'ip', ip)
    c.set('may', 'cong', c.get('may', 'cong', fallback='4370'))
    mk = input(f'Mật khẩu kết nối (Comm Key) của máy vân tay, không có thì Enter [{c.get("may", "mat_khau", fallback="0")}]: ').strip()
    c.set('may', 'mat_khau', mk or c.get('may', 'mat_khau', fallback='0'))
    c.set('chay', 'phut', c.get('chay', 'phut', fallback='5'))
    c.set('chay', 'so_ngay_lan_dau', c.get('chay', 'so_ngay_lan_dau', fallback='40'))
    print('\nThử kết nối máy vân tay...')
    try:
        ds, mo_ta = keo_luot(c)
        print(f'  OK: {mo_ta or "máy vân tay"} — đang lưu {len(ds)} lượt chấm')
    except Exception as e:
        print(f'  CHƯA KẾT NỐI ĐƯỢC: {e}')
        print('  Kiểm tra: máy vân tay cắm dây mạng chung với máy tính này? IP đúng? (vẫn lưu cấu hình, sửa sau bằng cách chạy lại CAI-DAT.bat)')
    ma = input('\nMã ghép 6 số (lấy trong app): ').strip()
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
        time.sleep(max(1, c.getint('chay', 'phut', fallback=5)) * 60)


def main():
    lenh = (sys.argv[1] if len(sys.argv) > 1 else 'chay').lower()
    try:
        if lenh == 'ghep':
            lenh_ghep()
        elif lenh == 'kiem-tra':
            c = doc_ch(); ds, mo_ta = keo_luot(c)
            print(f'Máy: {mo_ta}\nSố lượt đang lưu: {len(ds)}')
            for x in ds[-10:]:
                print('  ', x['ma'], x['luc'])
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

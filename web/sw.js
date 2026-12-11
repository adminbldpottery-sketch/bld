// Service worker tối giản: cho phép cài app lên điện thoại + mở được khi mạng chập chờn.
// Luôn lấy bản mới từ mạng trước; chỉ dùng bản lưu khi mất mạng. KHÔNG bao giờ lưu /api (dữ liệu cá nhân).
const KHO = 'bld-v2';
const VO = ['/', '/index.html', '/app.css', '/app.js', '/lib/qrcode.js', '/manifest.webmanifest', '/icon/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(KHO).then(c => c.addAll(VO)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== KHO).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/tai/')) return;   // /tai/: file tải về, không lưu
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const b = r.clone(); caches.open(KHO).then(c => c.put(e.request, b)); } return r; })
    .catch(() => caches.match(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match('/') : Response.error()))));
});

// خدمة الموقع في الخلفية: الإشعارات + فتح الموقع بدون إنترنت (نسخة محفوظة)
// القاعدة: البث المباشر والأرقام اللي تتغير ما ننخزنها، عشان ما ينعرض شي قديم كأنه جديد
const V = 'mt-v4', SHELL = ['/', '/manifest.webmanifest', '/logo.svg', '/icon-192.png', '/theme.js?v=1'];
const NOCACHE = /^\/api\/(now|live|kick|sync|admin|react|hot|fact-request|push|ref|puzzle|myfeed|reacts|influence|find|suggest)/;
const KEEP = /^\/api\/(home|wiki|news|sectors|dostour|facts|docs|promos|relations|dossier|cases|moments|kickvods)/;
// النسخة المحفوظة (بدون نت) ما فيها بث مباشر: البث القديم ما ينعرض كأنه الحين
async function noLive(res) {
  try {
    const d = await res.clone().json();
    if (Array.isArray(d.kickLive)) d.kickLive = [];
    if (Array.isArray(d.liveNow)) d.liveNow = [];
    if (Array.isArray(d.sectors)) { d.live = 0; for (const s of d.sectors) { s.live = 0; s.viewers = 0; for (const m of s.members || []) { m.live = false; m.viewers = 0; m.title = ''; } } }
    return new Response(JSON.stringify(d), { headers: { 'Content-Type': 'application/json' } });
  } catch { return res; }
}
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url); if (u.origin !== location.origin) return;
  const p = u.pathname;
  if (NOCACHE.test(p) || /^\/(vod|kclip|mvid|nvid|lawha)/.test(p) || r.headers.get('range')) return;   // الفيديوهات والبث: من النت دايماً
  // ملفات الموقع اللي عليها رقم نسخة: من المحفوظ، وإذا مو موجودة من النت
  if ((/\.(js|css)$/.test(p) && u.search) || /^\/fonts\/.+\.woff2$/.test(p)) { e.respondWith(caches.match(r).then(x => x || fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(k => k.put(r, c)); } return res; }))); return; }
  // صفحات الموقع والبيانات الثابتة: من النت أول، وإذا ما في نت من آخر نسخة محفوظة
  if (r.mode === 'navigate' || KEEP.test(p)) {
    e.respondWith(fetch(r).then(res => { if (res.ok && (r.mode !== 'navigate' || res.headers.get('X-MT-Shell') === '1')) { const c = res.clone(); caches.open(V).then(k => k.put(r.mode === 'navigate' ? '/' : r, c)); } return res; })
      .catch(() => caches.match(r.mode === 'navigate' ? '/' : r).then(x => x && /^\/api\/(home|sectors)/.test(p) ? noLive(x) : x).then(x => x || new Response(JSON.stringify({ error: 'أنت بدون إنترنت' }), { status: 503, headers: { 'Content-Type': 'application/json' } }))));
  }
});
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'البلدة الغامضة', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'البلدة الغامضة', {
    body: d.body || '', icon: '/icon-192.png', badge: '/badge.png', tag: d.tag || 'mt', renotify: true,
    dir: 'rtl', lang: 'ar', data: { url: d.url || '/live' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = e.notification.data && e.notification.data.url || '/live';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) { c.navigate(url); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});

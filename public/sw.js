// خدمة الإشعارات: تنبيه لما ستريمر ميستري يبدأ بث
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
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

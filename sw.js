self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  const n = e.data ? e.data.json() : { title: 'Jefz', body: '', tag: 'jefz' };
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // Aplikasi sedang dilihat: sudah ada toast di layar
    if (wins.some((w) => w.visibilityState === 'visible' && w.url.includes('dashboard'))) return;
    const jam = new Date(n.ts || Date.now()).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    await self.registration.showNotification(n.title, {
      body: n.body + ' • ' + jam, tag: n.tag, renotify: true,
      icon: 'icons/icon-192.png', vibrate: [150, 80, 150], timestamp: n.ts
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins.find((x) => x.url.includes('dashboard'));
    return w ? w.focus() : self.clients.openWindow('dashboard.html');
  })());
});

/*
 * MISTRAIL — service worker untuk notifikasi di HP (assets/js/notify.js).
 * Hanya menangani klik notifikasi: membuka/memfokuskan halaman MISTRAIL yang terkait. Tidak menyimpan cache.
 */
/* global clients */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || 'dashboard.html', self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
    for (const w of wins) if (w.url === url && 'focus' in w) return w.focus();
    for (const w of wins) if ('navigate' in w && 'focus' in w) return w.navigate(url).then((x) => x && x.focus());
    return clients.openWindow(url);
  }));
});

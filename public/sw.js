const CACHE = 'ubu-public-v4';
const SAFE = [
  '/offline.html',
  '/icons/makers-192.png',
  '/icons/makers-512.png',
  '/icons/makers-180.png',
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SAFE)));
  self.skipWaiting();
});
self.addEventListener('activate', event =>
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(
          keys.filter(k => k.startsWith('ubu-public-') && k !== CACHE).map(k => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener('fetch', event => {
  const r = event.request,
    u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  if (
    u.pathname.startsWith('/api/') ||
    u.pathname.startsWith('/ubu-maker') ||
    u.pathname.includes('chatgpt') ||
    u.pathname === '/callback'
  )
    return;
  if (r.mode === 'navigate') {
    event.respondWith(fetch(r).catch(() => caches.match('/offline.html')));
    return;
  }
  if (SAFE.includes(u.pathname)) event.respondWith(caches.match(r).then(c => c || fetch(r)));
});
self.addEventListener('push', event => {
  const friday = new Date(Date.now() + 7 * 3600000).getUTCDay() === 5;
  let message = {
    title: 'My Bite · Ubu Team',
    body: friday
      ? 'Kuis Jumat sudah dibuka. Buka My Bite untuk menjawab.'
      : 'Bacaan pekan ini sudah tersedia.',
    url: '/ubu-maker#my-bite',
    tag: 'ubu-my-bite',
  };
  if (event.data) {
    try {
      const data = event.data.json();
      message = {
        title: data.title || 'Ubu Team',
        body: data.body || 'Buka Ubu Maker untuk melihat informasi terbaru.',
        url: data.url || '/ubu-maker',
        tag: data.tag || 'ubu-team',
      };
    } catch {
      message = {
        title: 'Ubu Team',
        body: 'Ada informasi baru di Ubu Maker.',
        url: '/ubu-maker',
        tag: 'ubu-team',
      };
    }
  }
  let target = new URL('/ubu-maker', self.location.origin);
  try {
    const link = new URL(message.url, self.location.origin);
    if (link.origin === target.origin) target = link;
  } catch {}
  event.waitUntil(
    self.registration.showNotification(message.title, {
      body: message.body,
      icon: '/icons/makers-192.png',
      tag: message.tag,
      data: {url: target.href},
    }),
  );
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data?.url || '/ubu-maker'));
});

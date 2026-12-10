/* Offline-Hülle für die eigenständige Version. Kalenderdaten kommen immer frisch von Google. */
const CACHE = 'modular-v9';
const SHELL = [
  './', 'index.html', 'style.css', 'config.js', 'manifest.json',
  'js/core.js', 'js/backends.js', 'js/app.js', 'js/features.js',
  'lib/fullcalendar-6.1.22.min.js', 'lib/fullcalendar-de-6.1.22.min.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Seite und eigene Dateien: erst Netz, bei Funkloch der Cache
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});

/* ==========================================================================
   SW.JS — OMNIDEX v95 Service Worker (Network-First + Auto-Update)
   ========================================================================== */
const CACHE_NAME = 'omnidex-shell-v95';
const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css?v=95',
  './data.js?v=95',
  './cloud.js?v=95',
  './engines.js?v=95',
  './app.js?v=95',
  './manifest.json?v=95',
  './icon-192.png?v=95',
  './icon-512.png?v=95'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});

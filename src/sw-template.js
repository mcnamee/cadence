/* Cadence service worker: precaches the app shell, works offline.
   Navigations are network-first (so a new deploy shows on the first launch), falling back to the cached shell offline.
   Other assets are cache-first.
   The cache name and asset list below are filled in at build time (see vite.config.ts). */
const CACHE = 'cadence-__CADENCE_VERSION__';
const ASSETS = '__CADENCE_ASSETS__';
// Exercise illustrations are cached on first view (not precached) and survive app updates.
const IMAGES = 'cadence-exercises';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((a) => new Request(a, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('cadence-') && k !== CACHE && k !== IMAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (new URL(req.url).pathname.includes('/exercises/')) {
    event.respondWith(
      caches.open(IMAGES).then((cache) =>
        cache.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })),
      ),
    );
    return;
  }
  if (req.mode === 'navigate') {
    event.respondWith(networkFirstShell(req));
    return;
  }
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      });
    }),
  );
});

const NAV_TIMEOUT_MS = 3000;
function networkFirstShell(req) {
  const fromCache = () => caches.match('./index.html').then((shell) => shell || caches.match('./'));
  const network = fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); }
    return res;
  });
  const timeout = new Promise((resolve) => setTimeout(resolve, NAV_TIMEOUT_MS)).then(fromCache);
  return Promise.race([network.catch(fromCache), timeout])
    .then((res) => res || network)
    .catch(fromCache)
    .then((res) => res || fetch(req));
}

/* WayPointr service worker — offline-friendly caching.
 * - App shell + route data: precached on install, refreshed in the background.
 * - Map style/vector tiles (OpenFreeMap): cached as you browse, capped in size.
 *   We never bulk-prefetch tiles (tile providers' usage policies forbid it).
 * Paths are relative to the SW scope so it works on GitHub Pages subpaths.
 */
const VERSION = 'waypointr-v2';
const SHELL = `${VERSION}-shell`;
const DATA = `${VERSION}-data`;
const TILES = `${VERSION}-tiles`;
const BASEMAP = `${VERSION}-basemap`; // style JSON, sprites, fonts: never trimmed
const MAX_TILES = 600;

const PRECACHE = ['./', './index.html', './manifest.webmanifest', './favicon.svg', './logo.svg',
  './data/routes.json', './data/stops.json', './data/places.json', './data/landmarks.json', './data/meta.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

/** Serve from cache, update in the background. */
async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req, { ignoreSearch: true });
  const net = fetch(req).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') {
      // network-first for the page so deploys show up, cached shell offline
      e.respondWith(fetch(req).catch(() => caches.match('./index.html', { ignoreSearch: true })));
      return;
    }
    e.respondWith(staleWhileRevalidate(req, url.pathname.includes('/data/') ? DATA : SHELL));
    return;
  }

  if (url.hostname.endsWith('openfreemap.org')) {
    if (!/\.(pbf|mvt)$/.test(url.pathname) || url.pathname.includes('/fonts/')) {
      e.respondWith(staleWhileRevalidate(req, BASEMAP));
      return;
    }
    e.respondWith(
      staleWhileRevalidate(req, TILES).then((res) => {
        trim(TILES, MAX_TILES);
        return res;
      })
    );
  }
});

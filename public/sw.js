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

const PRECACHE = ['./', './index.html', './offline.html', './manifest.webmanifest', './favicon.svg', './logo.svg', './robots.txt', './sitemap.xml',
  './data/routes.json', './data/stops.json', './data/places.json', './data/landmarks.json', './data/meta.json'];

self.addEventListener('install', (e) => {
  // Updates remain waiting while existing tabs use the current asset/data
  // version. The first install activates normally; localStorage stays intact.
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)));
});

// A waiting update only activates after the user chooses “Update now”.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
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

function validData(req, response) {
  return response.clone().json().then((value) => {
    const path = new URL(req.url).pathname;
    if (/\/(routes|stops|places|landmarks)\.json$/.test(path)) return Array.isArray(value);
    if (/\/meta\.json$/.test(path)) return !!value && typeof value === 'object' && !Array.isArray(value);
    return false;
  }).catch(() => false);
}

const unavailable = (message, status = 503) => new Response(message, {
  status,
  headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
});
const shellResponse = (path) => caches.open(SHELL).then((cache) => cache.match(new URL(path, self.registration.scope).href, { ignoreSearch: true }));
const networkOrUnavailable = (request) => fetch(request).catch(() => unavailable('This resource is unavailable offline.'));

/** Serve from cache, update in the background. */
async function staleWhileRevalidate(req, cacheName, isData = false) {
  const cache = await caches.open(cacheName);
  const shellCache = isData ? await caches.open(SHELL) : null;
  let hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
  let hitCache = cache;
  if (isData && !hit) {
    hitCache = shellCache;
    hit = await hitCache.match(req, { ignoreSearch: true, ignoreVary: true });
  }
  if (isData && hit && !await validData(req, hit)) {
    await hitCache.delete(req);
    hit = null;
    if (shellCache && hitCache !== shellCache) {
      const precached = await shellCache.match(req, { ignoreSearch: true, ignoreVary: true });
      if (precached && await validData(req, precached)) hit = precached;
      else if (precached) await shellCache.delete(req);
      if (hit) hitCache = shellCache;
    }
  }
  const net = fetch(req).then(async (res) => {
    if (!res.ok) return res;
    if (isData && !await validData(req, res)) return unavailable('Transportation data response was invalid.', 502);
    await cache.put(req, res.clone()).catch(() => {});
    return res;
  }).catch(() => hit || Response.error());
  if (isData && !hit) return net;
  return hit || net;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') {
      // network-first for the page so deploys show up, cached shell offline
      e.respondWith(fetch(req).catch(async () => (await shellResponse('./index.html'))
        || (await shellResponse('./offline.html'))
        || unavailable('WayPointr is offline and its application shell is not cached.'))
        .catch(() => unavailable('WayPointr is offline and application storage is unavailable.')));
      return;
    }
    e.respondWith(staleWhileRevalidate(req, url.pathname.includes('/data/') ? DATA : SHELL, url.pathname.includes('/data/'))
      .catch(() => networkOrUnavailable(req)));
    return;
  }

  if (url.hostname.endsWith('openfreemap.org')) {
    if (!/\.(pbf|mvt)$/.test(url.pathname) || url.pathname.includes('/fonts/')) {
      e.respondWith(staleWhileRevalidate(req, BASEMAP).catch(() => networkOrUnavailable(req)));
      return;
    }
    e.respondWith(staleWhileRevalidate(req, TILES).then(async (res) => {
      await trim(TILES, MAX_TILES).catch(() => {});
      return res;
    }).catch(() => networkOrUnavailable(req)));
  }
});

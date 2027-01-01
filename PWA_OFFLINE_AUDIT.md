# PWA and offline audit — Phase 6

## Current implementation

- The static app shell and route datasets are precached under the GitHub Pages service-worker scope. Built JS/CSS chunks are injected into the shell precache by the Vite build plugin.
- The service worker uses network-first navigation with a cached `index.html` fallback, stale-while-revalidate same-origin resources, JSON shape checks for route data, and a separate bounded cache for browsed OpenFreeMap vector tiles. It does not bulk download tiles.
- `offline.html` is a final recovery page if the app shell itself is unavailable. Existing local favorites and saved places remain in browser storage.
- New service workers wait while existing controlled tabs are open; cache cleanup happens after activation. There is no in-app update prompt, so a long-lived tab can delay the new worker.

## Changes in Phase 6

- Navigation fallback now matches the absolute URL inside the service-worker scope, which works with both `/` preview and `/waypointr/` deployment paths.
- Same-origin cached resources are matched with `ignoreVary` for their hashed, single-variant app URLs. This avoids missing a known cached asset because its install request headers differ from the later script/style request.
- Cached JSON is parsed and shape-checked before use. Corrupt data is removed and replaced from network when available; if offline, the app's existing route-data error and retry state is shown.
- Cache write and tile-trim failures do not turn a successful network response into an application failure.

## Verification

The production-build Chromium Playwright test covers opening a cached route offline, retained local saved-route state, offline trip planning, corrupt cached route JSON, visible retry feedback, and recovery after reconnection. See `CROSS_BROWSER_REGRESSION.md` for the final matrix.

## Limits

- Offline trip planning is available after a successful app/data visit. The basemap may be unavailable offline; transportation information remains usable without it.
- The service worker does not provide unrestricted offline map tiles. This respects the tile provider's usage terms.
- Update activation is intentionally conservative and has no user-facing update notification yet. An open tab can continue on its old worker until it closes.
- Storage quota behavior is guarded for cache writes but has not been tested against actual browser quota exhaustion on a physical device.

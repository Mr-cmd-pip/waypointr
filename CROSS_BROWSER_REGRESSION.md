# Cross-browser regression — Phase 6

## Full suite

The final complete five-project Playwright run (Chromium, Firefox, WebKit, Mobile Chromium, Mobile WebKit) finished with **195 passed, 0 failed, 35 skipped** in 21.0 minutes. It followed investigation and correction of the three failures from an earlier run:

1. Chromium route-geometry test queried stale `data-selected-route` attributes although MapView exposed current `data-highlight-*` values. The assertion was changed to stable declarative attributes and a directional flag.
2. Firefox MY01 camera test stalled during a full serial suite while direct zoom jumps raced the route-fit animation. The failure screenshot showed the selected route; the test now stops the animation before exact camera checks and reads the MapLibre zoom directly.
3. Firefox corrupted-cache test assumed any offline data recovery must show an app retry screen. Firefox's valid HTTP cache can recover a valid copy. The test now accepts either valid cached route data or the app retry state and asserts malformed JSON is not retained in CacheStorage.

The 35 skips are exactly 25 opt-in live-map cases (five `@live` tests × five projects) and 10 optional screenshot-capture cases (two capture tests × five projects). Those skips are not counted as passes. The live-map tests were run separately and passed **5/5 Chromium** and **4/4 Firefox/WebKit** against public tiles. Earlier focused reruns also passed **8/8** Chromium/Firefox selector, zoom and corrupt-cache regressions.

## Coverage and limits

| Area | Evidence | Result |
|---|---|---|
| Deterministic UI and routing | Full five-project suite | 195 pass; 0 fail; 35 gated skips |
| Live tiles + WebGL | Chromium, Firefox, WebKit; OpenFreeMap | 9/9 pass; 7/7 Lighthouse resources returned HTTP 200 per available profile sample |
| Offline/corrupt cached data | Full five-project suite | Offline and corrupt-cache flows passed across all five projects |
| Accessibility | axe checks in suite; Lighthouse | No serious/critical axe violations in tested states; Lighthouse 100/100 all profiles |
| Production SEO | E2E metadata/robots/sitemap test | Correct `/waypointr/` metadata and resources |

The normal build and E2E build are separate: E2E mode exposes a MapLibre camera hook and deterministic fixture support; production mode does not. Headless Chromium software WebGL is not a physical GPU performance test. Mobile live map gestures and physical-device behavior remain unverified. Route detail readiness in the final full run measured 1.5–4.2 s across the five project profiles; the earlier one-off 7 s timeout was traced to the in-flight route-fit animation and contention, and the final 15 s bounded readiness assertion passed.

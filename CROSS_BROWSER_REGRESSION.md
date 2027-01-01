# Cross-browser regression — Phase 6

## Phase 6.5 final rerun

After the indexed-heap diagnostic counter fix and current PWA/map changes, the complete 235-case, five-project production-shaped suite finished with **196 passed, 0 failed, 39 skipped** in 7.8 minutes. The final skip breakdown is 25 opt-in live-map cases (five live tests × five projects), 10 screenshot-only Phase 5 capture cases, and four desktop-Chromium-only service-worker update cases in the other projects. The explicit live-map suite is run separately when enabled; deterministic MapLibre fixtures are covered in this full suite.

The sandbox-only attempt before using the supported local browser execution path failed before test setup because macOS denied Chromium's Mach bootstrap rendezvous (`bootstrap_check_in … Permission denied`). Those were environment launch failures, not application failures. Running the same suite with the permitted local runner completed as above.

Actual OpenFreeMap checks then passed **5/5**: 12L zoom stability, route/variant switching and live map integration in Chromium (3/3), plus live style/vector-tile smoke checks in Firefox and WebKit (1/1 each). An initial all-live-tests × all-five-project sweep was stopped after roughly 15 minutes inside an existing 600-second route/mode sweep case; it produced no failure report before stopping. The focused checks above are the recorded Phase 6.5 live result, not a claim that every route was visually inspected in every engine. Prior Phase 6 had a separate 9/9 live result, which is historical evidence.

## Full suite

The earlier complete five-project Playwright run (Chromium, Firefox, WebKit, Mobile Chromium, Mobile WebKit) finished with **195 passed, 0 failed, 35 skipped** in 21.0 minutes. It followed investigation and correction of the three failures from an earlier run:

1. Chromium route-geometry test queried stale `data-selected-route` attributes although MapView exposed current `data-highlight-*` values. The assertion was changed to stable declarative attributes and a directional flag.
2. Firefox MY01 camera test stalled during a full serial suite while direct zoom jumps raced the route-fit animation. The failure screenshot showed the selected route; the test now stops the animation before exact camera checks and reads the MapLibre zoom directly.
3. Firefox corrupted-cache test assumed any offline data recovery must show an app retry screen. Firefox's valid HTTP cache can recover a valid copy. The test now accepts either valid cached route data or the app retry state and asserts malformed JSON is not retained in CacheStorage.

Those historical 35 skips were exactly 25 opt-in live-map cases and 10 optional screenshot-capture cases. Earlier focused reruns also passed 8/8 Chromium/Firefox selector, zoom and corrupt-cache regressions.

## Coverage and limits

| Area | Evidence | Result |
|---|---|---|
| Deterministic UI and routing | Final full five-project suite | 196 pass; 0 fail; 39 gated skips |
| Live tiles + WebGL | Chromium, Firefox, WebKit; OpenFreeMap | Phase 6.5 focused checks 5/5 pass; all-project exhaustive route sweep stopped before completion. Earlier Phase 6: 9/9. |
| Offline/corrupt cached data | Full five-project suite | Offline and corrupt-cache flows passed across all five projects |
| Accessibility | axe checks in suite; Lighthouse | No serious/critical axe violations in tested states; Lighthouse 100/100 all profiles |
| Production SEO | E2E metadata/robots/sitemap test | Correct `/waypointr/` metadata and resources |

The normal build and E2E build are separate: E2E mode exposes a MapLibre camera hook and deterministic fixture support; production mode does not. Headless Chromium software WebGL is not a physical GPU performance test. Mobile live map gestures and physical-device behavior remain unverified. Route detail readiness in the final full run measured 1.5–4.2 s across the five project profiles; the earlier one-off 7 s timeout was traced to the in-flight route-fit animation and contention, and the final 15 s bounded readiness assertion passed.

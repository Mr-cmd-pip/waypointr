# Browser compatibility and UI audit

Audit date: 2026-12-30
Target: production build served locally at `http://127.0.0.1:4173`
Live failure baseline: `https://mr-cmd-pip.github.io/waypointr/` with WebGL2 disabled in Chromium.

## Result summary

The live failure was reproduced. With WebGL2 suppressed, the deployed app logged an uncaught `WebGL2 is required to display this map.` error and rendered an empty document body. The captured before image is [`artifacts/screenshots/before-live-webgl-disabled.png`](artifacts/screenshots/before-live-webgl-disabled.png).

The source fix now keeps the app panels mounted when the map fails. A new local production build passed deterministic Playwright coverage in Chromium, Firefox, and WebKit: **36 passed, 3 skipped**. The three skips are one live tile-provider test per browser, intentionally gated by `WAYPOINTR_LIVE_MAP=1`. Deterministic style fixtures, offline requests, and injected WebGL failures were used to keep app regressions separate from external service status.

## Browser matrix

| Engine | Deterministic tests | Live provider test | Result |
|---|---:|---:|---|
| Chromium | 12 passed | Skipped by default | Pass |
| Firefox | 12 passed | Skipped by default | Pass |
| WebKit | 12 passed | Skipped by default | Pass |

Cases include normal WebGL2 initialization, WebGL2 unavailable, MapLibre constructor throwing after capability detection, context loss and restoration, failed style/tile requests, offline bundled data, geolocation denial, unsupported destination, route search and selection, browser history, clear route, dark/light switch, ambiguous Colon search, and no unexpected `pageerror` in the no-WebGL or constructor-failure cases.

Endpoint matching uses word boundaries and bounded typo tolerance, with aliases for existing dataset locations. It can display nearby civic and barangay halls from the OSM snapshot as explicitly approximate “near …” context; this is not an administrative-boundary assertion. Nearby ranking is only supplied after the origin is explicitly set to “My location.”

When the map fails, map-pick buttons are disabled and an active map-pick mode is canceled. Users can still enter endpoints through autocomplete or use browser location.

The normal-map browser test uses a deterministic background-only style response. It verifies MapLibre starts and keeps the app mounted; it does not verify OpenFreeMap availability, tile rendering, geographic fit, or route geometry against the live provider. The live integration case must be run separately when provider access is available:

```sh
WAYPOINTR_LIVE_MAP=1 npx playwright test --grep @live
```

The application’s initial route data remains empty for map route sources by existing `App.jsx` state construction. Route geometry is sent for explicit route detail or selected trip options. Switching between views remains handled by the existing map data update effects. This source behavior was preserved.

## Viewports and screenshots

Responsive checks set the page to each requested size and assert `document.documentElement.scrollWidth <= window.innerWidth`:

`320×568`, `375×667`, `390×844`, `430×932`, `768×1024`, `1024×768`, `1280×720`, `1440×900`, `1920×1080`.

Playwright saved post-fix screen captures at `artifacts/screenshots/{chromium,firefox,webkit}/` for routes, map-unavailable default, trip planner, terminals, saved, route details, Colon suggestions, theme toggle, and 320px/1920px routes. The 320px screenshot was visually inspected after the first capture revealed that the bottom sheet covered the fallback action. The fallback card was moved upward and retested; both Retry and Continue without map are visible.

Before-and-after evidence:

- Before: [`artifacts/screenshots/before-live-webgl-disabled.png`](artifacts/screenshots/before-live-webgl-disabled.png) — live deployment with WebGL2 blocked; blank page.
- After: [`artifacts/screenshots/chromium/map-unavailable-default.png`](artifacts/screenshots/chromium/map-unavailable-default.png) — local production build with WebGL2 blocked; routes panel and map fallback remain visible.
- Mobile after: [`artifacts/screenshots/chromium/routes-320px.png`](artifacts/screenshots/chromium/routes-320px.png) — fallback actions remain above the mobile panel.

The before image is a direct browser capture of the deployed site under an injected capability failure. The after images are from the local working tree and do not imply the live site has been deployed.

## Accessibility

`@axe-core/playwright` ran on Routes, Plan, Terminals, and Saved. All three engines passed the assertion for zero serious or critical axe violations tagged WCAG 2.1 A/AA. An initial run flagged the brand link’s `aria-label` as omitting visible text; the override was removed and the rerun passed. The test does not fail on moderate/minor findings, and it is not a substitute for screen-reader testing.

The map fallback uses a polite status announcement, named Retry and Continue buttons, and retains keyboard-accessible app navigation. Location suggestions remain a combobox/listbox with explicit selection; ambiguous “Colon” does not auto-select.

## Lighthouse and performance

The Lighthouse runner and CI step are present. Lighthouse was **not run locally**: a temporary install did not complete cleanly after package resolution stalled, so I restored the project with `npm ci` and did not claim a score. Earlier registry resolution also returned `ENOTFOUND`. CI attempts to install Lighthouse 13.9.0 and saves mobile/desktop HTML reports when available; this step is allowed to fail independently from browser tests.

The build emits a lazy MapLibre chunk around 1.1 MB uncompressed (about 303 kB gzip). The existing lazy loading is retained so the list and planner UI can load before the map bundle. No Lighthouse performance score has been established.

## Setup and CI

Local development uses locked `@playwright/test` and `@axe-core/playwright` package versions with `playwright.config.js`. Browsers are selected as Chromium, Firefox, and WebKit. Run:

```sh
npm run test:e2e
npm run test:e2e:live
```

`.github/workflows/browser-tests.yml` installs npm dependencies and all three Playwright browser runtimes, runs unit/data/type/lint/build checks, executes the deterministic browser suite, and uploads traces, screenshots, HTML report, and optional Lighthouse HTML.

The live deployment was only used for the pre-fix reproduction. No write, deploy, or push action was performed.

## Remaining browser and interface work

- Run the opt-in live map integration and review live console/network behavior.
- Inspect selected route paths and automatic fit against real map tiles at mobile and desktop sizes.
- Run Lighthouse once package installation works and publish actual category scores.
- Review moderate/minor axe findings and run keyboard/screen-reader checks through all detail screens.
- Complete a broader visual redesign only after the live map path and route data are trustworthy; this continuation improved the failure state and search matching but did not replace the application’s visual identity.

## Deployment and mobile refinement follow-up (2026-12-30)

The mobile fallback card was compacted after inspecting the 320px screenshot. The new regression passes across all three projects. Current full deterministic run: **39 passed, 3 skipped**; the three skips are opt-in live tile integration cases. Browser preview test needed a local-network permission path in this environment, then completed successfully against the production build. Viewport overflow assertions covered all nine requested widths. Screenshots were curated to avoid committing full duplicate engine output; see `artifacts/screenshots/before/` and `artifacts/screenshots/after/`.

Normal WebGL2 is available and initializes against the deterministic local style fixture in Chromium, Firefox, and WebKit. This does not verify OpenFreeMap tiles or geography. Production URL interaction, production deployment SHA, actual tile requests, Lighthouse, and an after-deploy live test remain pending until network access and deployment are available. The external tile test remains separate and opt-in.

The optional `npm run audit:contrast` was also attempted and could not fetch the current OpenFreeMap light/dark style JSON (`ENOTFOUND tiles.openfreemap.org`). Its external-style contrast comparison is therefore unverified; the axe result above is independent of that fetch.

## Live Pages result (2026-12-30)

Pages run [`52576427600`](https://github.com/Mr-cmd-pip/waypointr/actions/runs/52576427600) deployed `6e280ed96084fd3b8935dc585c5252036b5a1938`; the live HTML's hashed JS and CSS match the local build. Against the deployed `/waypointr/` URL, focused Chromium production and live-map tests passed **2/2**. The live test received a successful OpenFreeMap style and a Cebu `.pbf` vector tile, saw no page/console errors or failed requests, and captured the initial map, selected 13C path, and cleared map. Screenshots are in `artifacts/screenshots/after/live-map-*.png`.

That focused deployed flow covers route search/detail/clear, planner autocomplete and swap, saving the selected destination, terminal search, theme toggle and refresh. A full three-engine suite against the public URL was attempted and ended **33 passed / 9 failed or timed out** after about 4.7 minutes under remote load. It is not a clean cross-browser production result. The deterministic local production-build suite passed **39 with 6 explicit skips** serially across all three engines; it covers fallback, failures, route and planner flows, history, responsive widths and axe checks. The six skips are the three live-provider tests and three tests reserved for an explicitly configured production URL.

The after screenshots are from the deployed Chromium page. The basemap contains streets and labels; the default view contains no route line. Route detail shows the selected path, and Clear Route returns to the clean view. Tile and style handling passed in Chromium. Firefox/WebKit production URL behavior remains unverified because the multi-engine remote attempt timed out; deterministic local behavior passed in those engines.

The CI Lighthouse step on the first deploy installed Lighthouse but failed when Node attempted a default import from CommonJS `chrome-launcher`. The import is fixed in the next local changes. The temporary local Lighthouse install stalled, so no score is available yet; the new CI run must confirm the fix. The workflow's earlier quality steps all passed (unit, typecheck, lint, data audits, build and Playwright).

## Local design refinement follow-up (2026-12-30)

The UI refinement was tested against the deterministic local build, not the public production deployment. Playwright completed **42 passed, 6 skipped** across Chromium, Firefox, and WebKit. The skips are the suite's live-provider and configured production-URL cases; this run is not production map evidence. Tests exercised 320, 375, 390, 430, 768, 1024, 1280, 1440, and 1920px widths for overflow in light and dark themes. Axe checks for Routes, Plan, Terminals, and Saved in both themes found no serious or critical violations.

The final local production build, 138 unit tests, typecheck, lint, dataset validation, and scenario audit passed. Lighthouse is not installed in this checkout, so no post-refinement mobile or desktop score exists. Live map provider timeouts and physical-device keyboard/touch behavior remain unverified for this redesign. See [`DESIGN_AUDIT.md`](DESIGN_AUDIT.md) for screenshots and detailed design evidence. This local change has not been deployed.

## Geometry and map rendering verification (2026-12-30)

The deterministic local run selected all **153 records with geometry** and confirmed selected route ID and component count after each replacement in Chromium, Firefox, and WebKit. MY01 was zoomed at 6, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, and 19, with a final Fit route action; that focused test passed in all three engines. Screenshots and limitations are documented in [`MAP_RENDERING_AUDIT.md`](MAP_RENDERING_AUDIT.md).

One initial focused attempt in the restricted process sandbox failed before app/test startup: macOS browser processes reported launch/IPC permission failures or aborted. Re-running with the local browser process permission required by the environment passed. Do not interpret the initial browser-launch failure as a WayPointr regression. Full suite status is recorded after the complete run below.

## Final geometry QA run (2026-12-30)

The updated serial Playwright suite completed **69 passed / 3 skipped** across Chromium, Firefox, and WebKit. It includes each of the 153 geometry records at automatic fit, MY01 zoom targets 6, 8, and 10–19, mapped/unmapped reverse direction behavior, route clearing, responsive layouts, and 12 per-screen axe checks across light and dark themes. The three skips are opt-in live map integration cases, so current public tile-provider behavior is not established by this suite.

After that full run, MapView began syncing its test-visible center after `moveend`, and a focused drag-pan/refit regression passed **3/3** in all engines against the rebuilt local production preview. That final focused check captures [`panned`](artifacts/screenshots/after/geometry/panned.png) and [`fit after pan`](artifacts/screenshots/after/geometry/fit-after-pan.png) screenshots. It is an additional regression, not part of the 69/3 full-run count. A three-worker experiment exceeded the exhaustive route sweep’s budget on this host; the serial configuration is the verified workflow here.

## Deployment verification (2026-12-30)

GitHub Pages run [`52697265726`](https://github.com/Mr-cmd-pip/waypointr/actions/runs/52697265726) succeeded for `c85466bdd4cce378a9142d258027042206bf0d80`. The public URL returned HTTP 200 and the deployed entry HTML contained the same hashed JS/CSS files as the tested build. The production-tagged commuter flow passed **1/1** on Chromium. The opt-in live map integration passed **3/3** on Chromium, Firefox, and WebKit: style and vector tile requests succeeded; no application or console errors were recorded; the default map had no route overlay; selecting 13C drew its line; Clear Route restored the clean map. [Screenshots: default](artifacts/screenshots/after/deployment-live-map-default.png), [selected](artifacts/screenshots/after/deployment-live-map-selected.png), [cleared](artifacts/screenshots/after/deployment-live-map-cleared.png). The line’s presence verifies rendering only; route accuracy remains unverified.

The first browser-quality workflow for `c85466b` completed its non-browser checks successfully, then failed four map-only Firefox tests because its headless runtime did not attach a MapLibre canvas. The mapless Firefox tests passed. Route-specific cases now wait for the canvas and explicitly skip when WebGL2 is unavailable, matching the zoom and all-route test policy; local engines with WebGL2 still run them.

The corrected browser-quality workflow [`52698547486`](https://github.com/Mr-cmd-pip/waypointr/actions/runs/52698547486) succeeded for `51ac021f34acad501b2e34f623e2a91f6ddf18dc`: **61 passed, 14 skipped, 0 failed**. Skips were 3 opt-in live checks, 3 production-tagged checks without a configured production base URL, and 8 map-specific Firefox checks where GitHub’s headless Firefox did not expose WebGL2. Direct deployed live integration was separately run and passed in all three engines above.

CI Lighthouse reported identical mobile and desktop scores: **Performance 71, Accessibility 100, Best Practices 100, SEO 92**. Performance and SEO missed the stated 90/95 targets; Lighthouse artifacts are attached to the workflow run. No claim of a 90+ performance score is made.

## Phase 4 local browser attempt (2026-12-31)

The updated production build was served locally. One focused Chromium Playwright regression (`offline mode still loads bundled data and supports route search`) passed when the runner could start its browser. The full suite did not complete in this environment: the unprivileged run failed to bind `127.0.0.1:4173` with `EPERM`; the escalated broad run remained silent and was stopped; a subsequent unprivileged browser launch failed at Chromium startup with macOS `MachPortRendezvousServer ... Permission denied (1100)`. A later permission review timed out before a second broad run could start. These are runner restrictions, not evidence that the affected assertions passed or failed.

Consequently, Phase 4 changes have **not** been fully rerun in Chromium, Firefox, or WebKit, and Phase 4 axe/browser accessibility checks were not rerun. The prior Phase 3 results above remain valid for their commit and must not be attributed to this modified build. No Phase 4 screenshots or live tile verification are claimed.

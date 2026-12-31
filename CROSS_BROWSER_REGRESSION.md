# Cross-browser regression

## Configuration

The Playwright project matrix is Chromium, Firefox, WebKit, Pixel 7 (mobile Chromium), and iPhone 13 (mobile WebKit). Tests run against `vite preview` serving the production E2E build. The E2E mode supplies a deterministic MapLibre style fixture; service workers are blocked to keep offline/data tests reproducible. Live tile integration uses opt-in `@live` tests and is reported separately.

## Runner blocker

The default local sandbox denied loopback bind (`EPERM`) and Chromium process startup (macOS Mach-port permission). Installed browser binaries and CI setup were present. Running with the supported permitted local browser runner resolved the localhost/browser launch restriction without changing system protections. The workflow in `.github/workflows/browser-tests.yml` remains a reproducible CI alternative.

## Coverage

The suite covers route browsing/search/filtering, variant and direction selection, saved data, terminals, planning, swap/walking/departure controls, itinerary steps, map selection/reset, history, theme, offline behavior, WebGL failure/recovery, and responsive layouts. Deterministic fixture tests are distinct from external tile requests.

Responsive coverage includes 320, 360, 375, 390, 412, 430, 768, 1024, 1366, 1440 and 1920 px widths, plus 844×390 and 932×430 landscape cases. A root text size of 200% is checked at 320 px. Playwright mobile emulation does not reproduce every native OS keyboard, pinch gesture or GPU limit.

## Results

The complete five-project run against the production-built E2E bundle completed with **165 passed, 0 failed, 30 skipped** (195 total). All five projects completed deterministic fixture tests. The 30 skips are expected: 25 opt-in live tile tests and 5 tests explicitly targeting a deployed URL, disabled because `PLAYWRIGHT_BASE_URL` was not set. No WebGL2-capability skips occurred.

The initial run had 163 passes, 7 failures and 25 skips. It exposed test assumptions rather than route defects: repeated animated toolbar clicks timed out under mobile emulation, mouse wheel/drag APIs did not represent mobile touch behavior, and WebKit at emulated DPR 3 did not guarantee an uncapped canvas backing buffer. The corrected tests use exact MapLibre camera targets for zoom consistency, deterministic `panBy` for selection-preservation state, and CSS canvas/container alignment instead of asserting uncapped DPR backing dimensions. The final run passed.

## Live map

Live tile integration was skipped when `WAYPOINTR_LIVE_MAP` was unset. External DNS previously failed for the tile provider. Fixture-rendered WebGL checks do not prove live-provider availability or map-style quality. No live tile pass is claimed. A separate deployed-URL test was skipped by design because no production URL override was supplied; no production-site verification was performed in this phase.

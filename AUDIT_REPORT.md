# WayPointr application audit

Date: 2026-12-29

## Executive summary

The Phase 1 map fix is present: default route browsing supplies no route geometry to the map; explicit route detail still supplies its selected route. This continuation moves Swap between the two endpoint fields. A fresh browser audit could not be completed because npm registry DNS failed while installing Playwright. Existing workspace screenshots and snapshots dated 2026-12-02 are historical and are not treated as current evidence.

## Findings and priority

- **High — Browser QA blocked:** npm installation failed with ENOTFOUND for registry.npmjs.org. No Playwright package or browser binaries are locally installed. Fresh viewport screenshots, console/network inspection, cross-engine runs, axe checks, and Lighthouse results are unavailable.
- **High — Route accuracy is not independently verified:** the checked-in dataset is an OpenStreetMap snapshot dated 2026-12-02, not a current official-source audit. No claim is made that mapped routes, fares, or schedules are operator verified.
- **Medium — 38 exact route identity keys occur more than once:** 76 records are in these groups; many may be opposing directions. These are review candidates, not confirmed duplicate errors.
- **Medium — Field completeness:** among 154 records, 106 have codes, 147 have both endpoints, 153 have geometry, 116 have numeric fare data, and 15 have schedule metadata.
- **Low — Default map and reset:** addressed in the Phase 1 working tree.

## Route data validation

Dataset snapshot: 154 routes, 2727 stops, and 186 places. Source objects exist on 154/154 routes. Geometry coordinates passed a numeric longitude/latitude range check (0 invalid pairs); route stop references checked against the stop table had 0 missing IDs.

| Metric | Count | Meaning |
|---|---:|---|
| Total routes | 154 | Route-direction records |
| Source-bearing | 154 | Has a provenance object; not independent verification |
| Complete for review rubric | 103 | Has source URL, code, endpoints, and geometry; not official verification |
| Partial | 50 | Has source and geometry but a review-rubric field is absent |
| Unverified/incomplete | 1 | Lacks source or geometry |
| Duplicate identity keys | 38 | Same mode, code, and name; may represent opposing directions |
| Records in duplicate groups | 76 | Requires direction-aware review |
| Invalid geometry pairs | 0 | Numeric/range validation |
| Missing stop references | 0 | Referential integrity |
| Numeric fares | 116 | Present; values not verified against current tariffs |
| Schedule metadata | 15 | Present; values not operator verified |

The project stores per-record OSM provenance and a dataset timestamp/license in public/data/meta.json. It lacks independent per-route last-verified dates. No route replacements were made because current authoritative listings were not independently verified.

## Phase 2 browser matrix

| Engine | Result |
|---|---|
| Chromium | Not run: Playwright package unavailable |
| Firefox | Not run: Playwright package unavailable (Firefox app exists) |
| WebKit | Not run: package and runtime unavailable |

Requested viewports (all untested in a fresh session): 320 × 568, 375 × 667, 390 × 844, 430 × 932, 768 × 1024, 1024 × 768, 1280 × 720, 1440 × 900, 1920 × 1080. Prior workspace snapshots dated 2026-12-02 are not current audit evidence. Production preview, route switching, browser history, location denial, map fit/pan/zoom, console/network errors, and screenshot capture remain unverified.

## Improvements in this continuation

- Moved Swap between origin and destination fields, with an accessible descriptive label and 44px target.
- Preserved existing endpoint swap handling and planner behavior.
- Retained Phase 1 default map overlay suppression and clear/reset control.

Existing features inspected: endpoint autocomplete, map pin selection, current location with permission-error feedback, swap, saved routes/destinations, route alternatives, step-by-step plan details, mode filters, departure time, and dark mode. Recent-search persistence, share links, offline saved route data, and correction submissions were not confirmed as existing and were not added without browser/data validation.

## Screenshots

No current before/after screenshots were captured because browser automation could not be installed. Historical screenshots under .playwright-mcp are excluded.

## Ratings

No full before/after score is assigned without browser evidence. Prior Phase 1 estimates were code-based, not browser-tested. Previous verification reported 119 passing tests, typecheck, and production build; this continuation still requires the full regression run.

| Category | Current evidence-backed rating |
|---|---|
| Visual design | Not rated — no fresh visual audit |
| User experience | Not rated — browser flows unavailable |
| Navigation | Not rated — history untested |
| Map usability | Not rated — map interaction untested |
| Route visualization | Not rated — rendered map not inspected |
| Route information accuracy | Not rated — official-source review unavailable |
| Search experience | Not rated — interaction untested |
| Mobile responsiveness | Not rated — requested viewport runs unavailable |
| Accessibility | Not rated — axe/keyboard browser audit unavailable |
| Performance | Not rated — Lighthouse unavailable |
| Functionality | Not rated — new browser regression suite unavailable |
| Overall quality | Not rated |

## Modified files

- src/App.jsx: Phase 1 route-only map geometry and clear/reset action.
- src/components/TripPlanner.jsx: swap control placement and touch target.
- AUDIT_REPORT.md: persistent findings.

## Remaining limitations and next development phase

1. Restore npm registry access or provide Playwright and browser runtimes; add regressions, baseline/final screenshots, and run all requested viewports.
2. Run axe-core and Lighthouse against production preview.
3. Verify route records with LTFRB Region VII, local transport offices, and operators; add field provenance and verification dates without inference.
4. Review duplicate keys directionally before modifying records.
5. Complete visual refinements after the screenshots provide concrete findings.

Production readiness: **not established**. Unit tests were previously green, but cross-browser behavior, current route truth, accessibility automation, and performance audits remain unverified.

## Stability and browser continuation (2026-12-30)

This section supersedes the earlier statements above that Playwright and axe were unavailable. The old text remains as the historical state before browser dependencies were recovered.

### Reproduced live failure and root cause

The deployed GitHub Pages app was opened in Chromium with WebGL2 deliberately disabled. The live page raised `WebGL2 is required to display this map.` as an uncaught page error and the document body became empty. The evidence screenshot is [`artifacts/screenshots/before-live-webgl-disabled.png`](artifacts/screenshots/before-live-webgl-disabled.png). In the source, `new maplibregl.Map()` ran unguarded inside an effect; React had no map-only error boundary, and the rest of the interface was lost when MapLibre threw.

### Fixes and browser findings

- App checks WebGL2 before mounting the lazy map, catches probe failures, and can retry only after a user click. MapLibre constructor/setup errors are caught and cleaned up; an isolated React boundary catches map render or lazy-import failures. Filtered browser errors and rejected promises cover late GPU initialization failures.
- WebGL context loss is announced; restoration resizes and repaints the retained map. If recovery does not happen in eight seconds, the map surface falls back without an automatic retry loop.
- Failed remote styles switch to a local blank style so selected route geometry can still be drawn. Later tile failures show a status message. The production app now renders a map-unavailable card with Retry and Continue without map actions; route search, planner, autocomplete, saved places, terminals, theme toggle, and detail navigation stay in the sibling panel.
- Map-pick controls are disabled while the map is unavailable, avoiding a dead-end “tap the map” interaction. A late map failure also exits any active pick mode.
- No Leaflet dependency was added. The existing panels supply a complete map-free route and planning workflow without adding a second provider or consuming tiles.
- Local location ranking now supports word-boundary matching, bounded typo tolerance, nearby ranking only after the origin is explicitly set to “My location,” and named aliases for dataset locations (CIT-U, Colon Street, IT Park, SM Cebu, SM Seaside, bus terminals, and Mactan Airport). Existing nearby civic and barangay hall names are shown as “near …” context, not an asserted boundary. Same-name records at different coordinates are retained and receive coordinate context. “Colon” remains an explicit choice; it does not auto-select a destination.
- A live-looking map style fixture is used in deterministic browser tests; live OpenFreeMap integration stays opt-in.

### Verified commands

- Unit tests: **138 passed** (17 files), including the prior 130 routing and app checks.
- Type check: passed.
- ESLint: passed, no issues found.
- Production build: passed.
- Dataset validation: 154 routes, 0 structural errors, 161 review findings; details remain in `ROUTE_DATA_REPORT.md`.
- Static scenario audit: 29/32 return candidates, 31/32 anchors resolved. The two no-option cases and one unresolved destination remain honest failures.
- Playwright: **36 passed, 3 intentionally skipped** across Chromium, Firefox, and WebKit. Each skipped case is the opt-in live tile-provider integration, not a deterministic app test. Coverage includes WebGL2 unavailable, constructor throw, normal initialization, context loss/restoration, failed style requests, offline data, permission denial, unsupported destination, route selection/reset/history, ambiguous Colon, and 9 widths from 320px to 1920px.
- axe-core: Routes, Plan, Terminals, and Saved passed the regression assertion for zero serious or critical WCAG 2.1 A/AA violations. Lesser-impact findings and assistive-technology user testing are not represented by that assertion.

Screenshots from the post-fix production preview are under `artifacts/screenshots/{chromium,firefox,webkit}/`. The 320px screenshot was inspected and the fallback actions are visible above the mobile bottom sheet. The before screenshot is the actual deployed site with WebGL2 disabled; it is not a reconstructed historical image.

### Current ratings

Before scores are intentionally not assigned for categories where the reproduced blank-screen scenario does not provide a meaningful baseline. After scores reflect the deterministic browser suite and inspected screenshots; they do not imply route truth or live map-provider availability.

| Category | Before | After | Evidence / limit |
|---|---:|---:|---|
| Visual design | Not rated | 7/10 | Current app screens were captured across engines; this continuation focused on the fallback and did not redesign the visual system. |
| User experience | 1/10 in the reproduced failure | 7/10 | Blank body is fixed; panel features work without the map. Route confidence is still limited by dataset verification. |
| Navigation | Not rated | 8/10 | Browser back/forward, route detail, reset, and section navigation passed. |
| Map usability | 0/10 in the reproduced failure | 6/10 | Normal MapLibre initialization and context handling passed with deterministic style; public tile integration was not run. |
| Route visualization | Not rated | 6/10 | Clean/default and selected-route state wiring remains; no live tile screenshot proves geography or alignment. |
| Route information accuracy | Not rated | Unverified | No current operator or agency source verification. |
| Search experience | 3/10 for the Colon mismatch | 7/10 | Requested Cebu aliases and typo test pass; locality context remains incomplete and same-name choices require user selection. |
| Mobile responsiveness | Not rated | 8/10 | No horizontal overflow at all nine requested widths; fallback controls were visually checked at 320px. |
| Accessibility | Not rated | 7/10 | No serious/critical axe findings in four main sections; keyboard/screen-reader testing and lesser-impact findings remain. |
| Performance | Not rated | Unverified | A temporary Lighthouse install stalled and was not used for an audit. Earlier npm resolution returned ENOTFOUND. CI has an optional install/audit step, but it has not run here. |
| Functionality | 1/10 in the reproduced failure | 8/10 | 36 deterministic browser tests passed plus 138 unit tests; live map integration is skipped. |
| Overall quality | Not rated | 6.5/10 | Stronger app stability and tested flows, held below target by route data verification, live map testing, and Lighthouse gaps. |

## Deployment and visual refinement follow-up (2026-12-30)

The narrow-screen screenshot showed the map-unavailable card occupying nearly 220px before the mobile bottom sheet began. At 320px wide, the actions were visible but the fallback competed with the primary route panel. The fallback's mobile padding and top offset were reduced while preserving 44px actions and the full desktop treatment. A Playwright regression asserts the card remains under 200px high and both actions remain visible. Captured after image is [`artifacts/screenshots/after/map-unavailable-mobile.png`](artifacts/screenshots/after/map-unavailable-mobile.png); the pre-adjustment image is [`artifacts/screenshots/before/map-unavailable-mobile.png`](artifacts/screenshots/before/map-unavailable-mobile.png).

Fresh local production-preview checks: **138 unit tests passed**, **39 Playwright tests passed, 3 live map integration tests skipped**, typecheck/lint/data validation/scenario audit/build passed. Playwright checked nine widths for horizontal overflow and ran axe checks on Routes, Plan, Terminals, and Saved in Chromium, Firefox, and WebKit. The responsive assertions do not claim full screenshot-by-screenshot visual inspection at every width. Lighthouse remains unrun; no performance score is claimed.

Curated desktop captures for Routes, Trip Planner, route detail, Terminals, Saved, theme, and Colon suggestions are in `artifacts/screenshots/before/` and `artifacts/screenshots/after/`. These are local browser captures; they are not evidence of a new live deployment. The before-live WebGL failure capture remains `artifacts/screenshots/before-live-webgl-disabled.png`.

The current build keeps Vite's relative `./` asset base and registers the service worker relative to the deployment path. The existing Pages workflow deploys pushes to `main`; browser quality checks run as a separate workflow. Live production verification, deployment commit identity, and deployment status must be added only after network access and the Pages workflow provide direct evidence. Local visual refinement does not change route data or the prior ranking fixes.

Production readiness remains **not established**. Do not deploy this working tree based on these results: the GitHub Pages site still serves the pre-fix deployment until a separately authorized deployment, and transportation records remain independently unverified.

## Follow-up continuation (2026-12-29)

Network remains restricted: local DNS resolution returned ENOTFOUND for `registry.npmjs.org`, `playwright.azureedge.net`, `tiles.openfreemap.org`, `ltfrb.gov.ph`, and `dotr.gov.ph`. `npm install -D @playwright/test` therefore cannot proceed. A production preview server started after sandbox escalation, but Chrome headless invocation did not produce DOM output or screenshot artifacts; no screenshot is claimed. Existing Playwright history remains historical only. Contrast audit also failed on its remote tile/style fetch. No axe/Lighthouse tools are present and no browser regressions were run.

Implemented a reusable offline validator (`scripts/validate-data.mjs`) and tests (`scripts/validate-data.test.js`), plus `npm run data:validate`. It distinguishes duplicate IDs (0) from repeated identity labels (38 groups / 76 records), checks coordinates, source/link completeness, stop references, fare values, stop-distance monotonicity, segmented geometry and >25 km coordinate jumps. The first run reports 0 structural errors and 161 review items; geometry gaps are review flags because ferries and route segmentation can legitimately explain them. Added `scripts/audit-scenarios.mjs` and `npm run data:scenarios` for deterministic static planner smoke checks.

At this point in the work, the initial eight-case smoke test returned options for all eight, but its Colon fixture resolved to a different locality and produced a Ceres Bacolod–Cebu → CEBRT result. The subsequent routing investigation below reproduces and fixes the unsafe derived-stop eligibility and corrects the downtown anchor. The route report classifies 32 repeated-label pairs as reverse-endpoint candidates and six as unresolved; none were deleted or merged.

The initial continuation reported 122 tests passing (15 files), typecheck passing, 0 structural errors and 161 review items, and a passing production build. The final routing follow-up verification is recorded below. The contrast audit failed due external DNS. No lint script exists. The prior Clear/Reset and swap work remains in the working tree.

## Routing investigation follow-up (2026-12-29)

Read the prior audit, route report, validator, and scenario script before changes. The suspicious Colon result was reproduced exactly (97 min; Ceres Bacolod–Cebu → CEBRT). The old scenario helper resolved “Colon” to [123.76149, 10.21989], not downtown Colon. The graph then allowed a geometry-sampled `derived` provincial-bus point 756 m away to act as a passenger stop. The Ceres relation’s explicit stops are Bacolod City South Departures and Cebu South Bus Terminal; the intermediate “near Tuyan” pickup was not an explicit stop.

Changed graph eligibility: sampled points remain usable for traditional/modern jeepney pickup estimates, bus sampled points are excluded, ferry-derived endpoints remain as landings, and ferry intermediate samples are excluded. The downtown fixture now uses Colon Obelisk. The corrected top candidate is 13B, about 38 min, 0 transfers, 746 m walking, PHP 16.75 modeled fare. No Ceres route appears. Route operation and estimates remain unverified. A `Cheapest` label appears only when every option fare is complete; identical endpoints return only a zero-distance walk. Planner output cards now say mapped service operation is unconfirmed.

A 32-case scenario suite is in place. It resolves 31 anchor pairs and returns options for 29, leaves the unsupported destination unresolved, and returns no option for Talisay City Hall → SM Seaside and ambiguous bare “Colon”. The outside-area Tagbilaran → IT Park smoke result is highly complex (four transfers and ~PHP 1,014 modeled), so it is recorded as suspicious, not endorsed.

Updated reports: ROUTING_ALGORITHM_REPORT.md and SCENARIO_TEST_REPORT.md. `npm test` reports 130 passing tests (16 files); typecheck, data validation, scenario smoke command, routing diagnostic, and production build pass. Playwright, axe, Lighthouse, and lint remain unavailable/unconfigured. Production readiness remains unestablished.

## Live deployment and final verification (2026-12-30)

The authorized Pages deployment completed for commit [`6e280ed96084fd3b8935dc585c5252036b5a1938`](https://github.com/Mr-cmd-pip/waypointr/commit/6e280ed96084fd3b8935dc585c5252036b5a1938). Deployment run: [GitHub Pages build and deploy](https://github.com/Mr-cmd-pip/waypointr/actions/runs/52576427600). The Pages workflow passed, and the served HTML references the exact local build asset hashes (`index-ZVFfqNeF.js` and `index-qtSxAmf1.css`) at the `/waypointr/` subpath.

Focused Chromium production checks passed 2/2. They exercised the live route search/detail/clear flow, trip planner autocomplete and swap, saving a destination, terminal search, theme toggle and refresh. The live map check received successful OpenFreeMap style and vector tile responses, reported no page or console errors, showed the clean default map, drew the selected 13C route, then cleared it. Evidence: [`live-map-default-desktop.png`](artifacts/screenshots/after/live-map-default-desktop.png), [`live-map-selected-route-desktop.png`](artifacts/screenshots/after/live-map-selected-route-desktop.png), and [`live-map-cleared-desktop.png`](artifacts/screenshots/after/live-map-cleared-desktop.png).

The corrected deterministic local suite passed **39 tests with 6 explicit skips** across Chromium, Firefox, and WebKit. Skips are 3 live-only tests and 3 deployed-URL-only tests. Unit tests remained **138/138**; typecheck, lint, data validation, scenario audit, and production build passed. The all-engine production URL attempt was not clean (33 passed, 9 timed out/failed after 4.7 minutes under concurrent remote loads); it is not counted as a pass. Production-only checks are therefore recorded as Chromium evidence only. No unsupported cross-browser live-map claim is made.

Lighthouse's first CI attempt installed successfully but exposed a CommonJS import error for `chrome-launcher`; the import has been corrected in the follow-up working changes. A local no-save Lighthouse install then stalled and was stopped without changing the lockfile. Lighthouse scores remain **unverified** pending the next quality workflow. The tile-dependent contrast script also remains unavailable in this network context.

### Evidence-based ratings

| Category | Before this phase | After this phase | Evidence / limit |
|---|---:|---:|---|
| Visual design | 7 | 7 | Small mobile fallback refinement; no broad redesign. |
| User experience | 7 | 7.5 | Chromium production commuter flow passed; route confidence remains data-limited. |
| Branding | 7 | 7 | Existing Cebu signboard identity preserved. |
| Navigation | 8 | 8 | Route detail, clear, history, tabs and refresh exercised. |
| Map usability | 6 | 7 | Live basemap and controls rendered in Chromium; other live engines limited by test environment. |
| Route visualization | 6 | 7 | Live selected route and clear/reset screenshots show selected-only overlay behavior. |
| Search experience | 7 | 7.5 | Production route search, autocomplete and ambiguous Colon tests passed. |
| Trip planning | Not rated | 7 | Production autocomplete and swap passed; service guidance remains unverified. |
| Mobile responsiveness | 8 | 8 | Nine widths had no horizontal overflow; 320px fallback actions remain visible. |
| Accessibility | 7 | 7 | axe found no serious/critical violations on four sections; manual screen reader testing absent. |
| Performance | Unverified | Unverified | Lighthouse did not produce scores. |
| Functionality | 8 | 8.5 | 138 unit tests, 39 deterministic browser tests, and focused production Chromium flow passed. |
| Overall quality | 6.5 | 7 | Deployment and core flow verified; data accuracy and Lighthouse keep this well below 9. |

Transportation data accuracy remains a separate **unverified** category. The 154-route structural audit still has 161 review items and no independent current operator verification. Production readiness: **deployed, but not fully established** until Lighthouse succeeds and direct live map behavior is confirmed in supported user browsers beyond Chromium.

## Local product-design refinement (2026-12-30)

The next iteration is a local UI refinement only; it has **not** been pushed or deployed. It updates the route directory, trip planner result hierarchy and step timeline, terminal and saved-place screens, shared surfaces, and desktop map-panel collapse/reopen behavior. See [`DESIGN_AUDIT.md`](DESIGN_AUDIT.md) and its linked before/after screenshots for design rationale and visual evidence.

Final local checks: **138 unit tests passed**; deterministic Playwright **42 passed, 6 skipped** across Chromium, Firefox, and WebKit; typecheck, lint, data validation, scenario audit, production build, and `git diff --check` passed. The browser suite covers the main sections with axe in light and dark themes and nine widths from 320px to 1920px; it reported no serious or critical axe findings. Existing skips are live-provider and configured production URL cases. No live production test was run against this redesign.

Data remains unchanged: 154 route records, 0 structural errors, 161 review findings, and 29/32 planner candidates in the static scenario audit. No numeric Lighthouse result is available because Lighthouse is not installed in this checkout; performance remains unverified. The previous intermittent production map timeout was not re-tested against this local build. Production readiness remains **not established**. This work is awaiting review and is not a new production release.

## Route geometry and rendering follow-up (2026-12-30)

Completed a segment-aware audit of all 154 stored records. It reproduced 20 records with component separations, 57 minimum spanning component joins, 41 over 10 m, and one missing geometry record. See [`ROUTE_GEOMETRY_AUDIT.md`](ROUTE_GEOMETRY_AUDIT.md), [`MAP_RENDERING_AUDIT.md`](MAP_RENDERING_AUDIT.md), and [`ROUTE_GEOMETRY_RESULTS.csv`](ROUTE_GEOMETRY_RESULTS.csv). No geometry corrections were made because no operator/agency source established the missing road or vessel paths.

Map rendering now uses zoom-interpolated widths and a reachable Fit route control; hard geographic bounds that displaced selected routes while zooming were removed. Unmapped reverse variants no longer draw reversed source geometry as a confirmed route. The deterministic browser checks selected all 153 mapped geometry records at auto-fit in Chromium, Firefox, and WebKit. A MY01 zoom sweep across 6, 8, 10–19 and fit-after-zoom also passed in all three engines after running outside the restricted browser sandbox. This verifies app rendering state under the fixture style, not real-world geometry or live tile-provider behavior. Initial test attempts inside the sandbox failed at browser launch; they are not application failures.

Map usability and route visualization are provisionally rated **8.5/10**, up from **7.5/10** in the prior local design audit, based on route selection/refit and zoom evidence. This rating does not imply verified routes. At the time of this audit entry, the work had not yet been pushed or deployed. No matching pre-change screenshot exists for a same-route/same-zoom pixel comparison.

Verification: **142/142 unit tests**, typecheck, lint, data validation, scenario audit, geometry audit, and production build passed. The serial deterministic Playwright suite passed **69 with 3 live-map skips**; the subsequent pan/refit regression passed **3/3 engines**. Lighthouse remains unmeasured; a later live map verification is documented below.

## Release verification (2026-12-30)

Committed as `c85466bdd4cce378a9142d258027042206bf0d80` and pushed to `main`. GitHub Pages deployment run [`52697265726`](https://github.com/Mr-cmd-pip/waypointr/actions/runs/52697265726) succeeded. The public URL returned HTTP 200 and served JS/CSS hashes matching the local production build. The production-tagged commuter test passed **1/1** in Chromium, and live OpenFreeMap integration passed **3/3** in Chromium, Firefox, and WebKit. The clean default, selected 13C path, and reset state are captured in `artifacts/screenshots/after/deployment-live-map-*.png`. This verifies deployed map/rendering behavior; it does not establish transit route accuracy.

Follow-up test/report commit `51ac021f34acad501b2e34f623e2a91f6ddf18dc` was also pushed and its Pages deployment succeeded. Corrected CI browser-quality run [`52698547486`](https://github.com/Mr-cmd-pip/waypointr/actions/runs/52698547486) completed **61 passed, 14 skipped, 0 failed**. Its 14 skips are documented in `BROWSER_COMPATIBILITY_REPORT.md`; direct live integration still passed 3/3 locally. CI Lighthouse scored **71 performance / 100 accessibility / 100 best practices / 92 SEO** on both mobile and desktop. The site is deployed and the map workflow is verified; broad production readiness remains **not established** because route accuracy is unverified and performance/SEO remain under target.

## Phase 4 local routing work (2026-12-31)

Local-only continuation from the Phase 3 commits. No deployment was made. Routing now uses Manila-local schedule parsing, configurable walking profiles, stricter direction/geometry eligibility, no unsupported synthetic return directions, narrower port connectors, clearer fare/schedule uncertainty, and selectable itinerary steps that focus the corresponding map segment. A transit detour dominated by an available direct walk is suppressed. Current verification will be recorded after the complete Phase 4 test run. See `ROUTING_ENGINE_AUDIT.md`, `TRIP_PLANNER_ACCURACY.md`, `TRANSFER_VALIDATION.md`, `FARE_AND_TIME_AUDIT.md`, `LANDMARK_SEARCH_AUDIT.md`, `ROUTING_PERFORMANCE.md`, `SCENARIO_FAILURE_ANALYSIS.md`, and `JOURNEY_SCENARIOS.csv`.

Phase 4 verification: **176 unit tests passed**, plus typecheck, lint, data validation, geometry audit, map integrity audit, the existing 32-scenario smoke audit, expanded 169-row journey audit, and production build. Local offline benchmark: graph init 81.6 ms; four representative journey medians 9.6–18.5 ms (p95 11.4–22.5 ms); search median 9.3 ms (p95 10.3 ms). Full Playwright could not be completed because the local sandbox blocked preview binding/browser startup; one focused Chromium test passed under the approved runner. No Phase 4 cross-browser, axe, live map, or Lighthouse result is claimed. Latest detailed environment status is in `BROWSER_COMPATIBILITY_REPORT.md`.

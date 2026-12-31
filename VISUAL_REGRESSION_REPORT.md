# Visual regression report

## Capture setup

Screenshots were generated from the E2E production build using Chromium and the deterministic MapLibre style fixture. The fixture removes live tile timing and style variability while retaining application route layers, controls and MapLibre camera rendering. Separate no-WebGL contexts capture the fallback. These images are local regression evidence, not live-provider verification.

| Screen family | Widths | Themes | Before | After |
|---|---|---|---:|---:|
| Route directory | 320, 375, 390, 412, 768, 1024, 1366, 1440, 1920 | Light, dark | 18 | 18 |
| Planner, terminals, saved, 12L detail | 390, 1440 | Light, dark | 16 | 16 |
| Planner with selected endpoints | 390, 1440 | Light, dark | 4 | 4 |
| Map unavailable fallback | 390, 1440 | Light, dark | 4 | 4 |
| **Total** |  |  | **42** | **42** |

Image pairs are in `artifacts/screenshots/phase5/before/` and `artifacts/screenshots/phase5/after/`. Representative pairs include `planner-390-light.jpg`, `route-12L-1440-light.jpg`, `routes-1920-light.jpg`, `planner-filled-390-light.jpg` and dark-theme matches.

## Observed changes

- Planner A/B fields are separated by their own Swap row; the overlay collision shown in the before screenshot is gone.
- Desktop map legend starts collapsed and still exposes a button with `aria-expanded=false`.
- Light theme uses warm route-paper surfaces, and dark theme uses neutral charcoal surfaces. Red route plates remain unchanged.
- Route detail presents the available fare summary first and keeps the long basis/source text expandable.
- 12L selected route geometry and the map’s route selection state remain present in the fixture view. This does not validate real road alignment.

## Automated visual assertions

The opt-in test `tests/e2e/phase5-visual.spec.js` captures matched sets and checks the legend initial state, swap/input bounding-box collision, route detail availability and planner locations. The `planner-filled-*` image is the planner with origin and destination selected; it is not a screenshot of recommendation cards. The capture passed once for the before set and once for the after set. No pixel threshold is claimed because the map fixture is used for deterministic state capture, not a basemap snapshot.

## Final verification evidence

- The full 200-case Playwright matrix initially completed with 164 passed, 35 skipped and one failure in the Mobile Chromium marker chooser readiness wait. The failure was a test synchronization issue: the assertion queried a route-selection attribute before MapLibre exposed its ready state.
- The test now waits for the existing `data-map-ready=true` signal and asserts that no route is selected initially. The exact case passed, then the full Mobile Chromium project passed with 33 passed and 7 skipped. The other four projects had 132 passed and 28 skipped in the original matrix. Across those runs this yields 165 passing cases, 35 skips and no remaining reproduced failure; there was not a second all-project run after the test-only synchronization fix.
- The 35 skips are the suite’s seven explicitly opt-in live/production/capture cases per project. Live public tiles and production URL checks were not run as part of this deterministic suite.
- Unit tests: 176 passed. Typecheck, lint, regular and E2E production builds, offline contrast audit and data/geometry/map/scenario/journey/stress audits passed. `git diff --check` passed after final edits.
- Lighthouse could not run because the package is not installed in the lockfile environment. No score is claimed.

## Limitations

No live tile provider screenshot is included in the 42-image set. Fonts use the browser’s available system UI face. Physical devices and all-engine screenshot diffs are outside this capture run. Playwright’s deterministic fixture and automated axe checks do not establish real-world transit correctness or replace manual assistive-technology testing.

## Phase 5.5 workflow review

The original 42/42 Phase 5 image pairs remain unchanged. New Phase 5.5 images are in `artifacts/screenshots/phase5.5/before/` and `after/`. This set adds 12L route search and combined overview, the Ramos 04D variant, CIT-U → Ayala recommendations and selected timeline step, ambiguous Fuente suggestions, a transfer, a ferry, an unavailable mode-filter state, Pier 1 terminal, saved 12L, and mobile sheet states. Capture fixtures are intentionally deterministic and do not represent live tiles. The mobile captures explicitly set theme before saving; both light and dark collapsed/expanded after states are present.

Observed fixes: the selected recommendation now names both “Recommended” and “Selected”; its details relationship is explicit to assistive technology. The focused timeline leg has a visible active state. The sheet target is 44px, keyboard snap controls announce their state, quick drag is tracked after the pointer leaves the handle, and the sheet responds to visual viewport changes. Panel navigation returns new views to their start.

The original before workflow capture was taken before these code changes. Its screenshots are retained as historical evidence; the current after directory includes two additional mobile theme states. Deterministic screenshot evidence does not certify MapLibre tile styling or real-road alignment.

## Consolidated Phase 5.5 regression result

The final full production E2E run completed in **15.6 minutes: 175 passed, 0 failed, 40 skipped**. It ran Chromium, Firefox, WebKit, Mobile Chromium and Mobile WebKit. All deterministic route/map fixture tests, mobile sheet drag/keyboard tests, navigation scroll reset, responsive checks and axe tests passed. The 40 skips are intentional: 25 live public tile tests (five definitions across five projects), five deployed URL tests (explicit base URL not configured), and ten screenshot captures (two opt-in capture specs across five projects). The Phase 5.5 capture spec was separately run in Chromium and passed, producing matched workflow evidence plus two additional mobile theme states.

The Phase 5.5 Lighthouse audit was run from the local production build after fixing a Vite project preview-lock conflict. Current scores and network limitations are recorded in `PERFORMANCE_BASELINE.md`; these are not live tile scores.

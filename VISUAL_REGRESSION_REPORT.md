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

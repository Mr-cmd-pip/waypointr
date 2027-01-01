# Production verification

Production URL: <https://mr-cmd-pip.github.io/waypointr/>

## Deployment record

| Item | Result |
|---|---|
| Previous production commit / rollback reference | `f48804414cddeb8f703bfcdacfe2440c8dfb31d8` |
| Application implementation commit used for live route audit | `e96fff68565738ac0e583dcb3b38557dcdc84214` |
| Final app/test candidate | `9e33c22994274508255ea4106ab5712d94a9a78e` |
| Pages deployment workflow | [53174442972](https://github.com/Mr-cmd-pip/waypointr/actions/runs/53174442972), success |
| Deployment completion | 2027-01-01 17:38:28 UTC / 2027-01-02 01:38:28 PHT |
| URL / base path | `https://mr-cmd-pip.github.io/waypointr/` / `/waypointr/` |
| Browser/quality workflow for app candidate | [53169995535](https://github.com/Mr-cmd-pip/waypointr/actions/runs/53169995535), success on `e96fff6` |
| Browser/quality workflow for final candidate | [53174443121](https://github.com/Mr-cmd-pip/waypointr/actions/runs/53174443121), success on `9e33c22` |

The deployed HTML returned HTTP 200 with the `/waypointr/`-relative CSS and JS, canonical/OG URLs, route-data preload, manifest, icons and favicon. JS, CSS, `routes.json`, manifest, 512px icon and SVG favicon each returned HTTP 200 with expected MIME types. Route data download was approximately 1.15 MB. A production fresh-context smoke ran in Chromium, Firefox and WebKit: 3/3 passed, with no required-resource failures or page exceptions.

## Production browser evidence

Representative production captures (actual MapLibre/WebGL frames):

| 12L regional | 12L street-level | Provincial route | Ferry |
|---|---|---|---|
| ![12L at zoom 9](artifacts/screenshots/phase7/production-12L/12L/zoom-9.png) | ![12L at zoom 17](artifacts/screenshots/phase7/production-12L/12L/zoom-17.png) | ![Provincial bus at zoom 13](artifacts/screenshots/phase7/production-modes/provincial-zoom-13-actual-13.10.jpg) | ![Ferry at zoom 13](artifacts/screenshots/phase7/production-modes/ferry-zoom-13-actual-13.30.jpg) |

- The shared 12L URL opened the combined route overview. Production WebGL2 checks selected route `osm-r3169782` and retained its combined-direction state in Chromium, Firefox and WebKit (3/3 passed). The final deployed commit was rechecked in Chromium through the zoom-control sweep; selected geometry remained rendered at all observed steps. MapLibre's fitted starting camera retained a half-step, so the UI zoom buttons reached 6.50, 7.50, …, 18.50 rather than each exact integer. Screenshot names identify requested target bands 9, 11, 13, 15, 17 and 19; images are under `artifacts/screenshots/phase7/production-12L/12L/`.
- After the final 9e33c22 deployment, the production URL smoke passed again in Chromium, Firefox and WebKit (3/3), and the live 12L WebGL2 zoom sweep passed in Chromium with route geometry present at every observed step (1/1).
- Live production route checks selected and rendered 17B, 12G, 17C and 17D in bounded one-route runs; 17B covered zooms 6–19, the other three covered representative zooms 9, 11, 13, 15, 17 and 19. CEBRT, a Ceres provincial route and a mapped ferry each rendered through production MapLibre controls at zooms 6–19. Actual screenshots are under `artifacts/screenshots/phase7/production-modes/`.
- Production selection checks verified both mapped 01K directions, both 13C directions, MY01, MY02 and MY05, and all four 04D records by stable route ID. No page exceptions were observed.
- The OceanJet Cebu–Tagbilaran record loaded in route details with zero geometry; no sailing line was drawn. It still has an explicit same-way return assumption and third-party fare listing, both disclosed as unverified/incomplete.
- A user-controlled fresh Chromium profile installed the production worker and cached its shell, saved 12L, closed, reopened as a returning profile, then loaded the 12L detail and route directory while offline. The saved state and route search remained available. This tests one isolated Chromium profile, not a physical phone or storage-quota exhaustion.
- Production Lighthouse ran 3 times for each desktop/mobile × tiles-available/tiles-blocked condition. See `LIVE_LIGHTHOUSE_REPORT.md` for medians, cold readings and ranges.

The application’s clean default map does not paint unselected network routes. The attempt to open the shared-road route chooser from the unselected map therefore had no route hit target. All-route shared-corridor selection was not independently verified against the deployed unselected map; the deterministic checks do not substitute for that production interaction.

## Release checks

| Check | Result |
|---|---|
| Fresh production route/search/planner/saved/terminal/theme smoke | Passed in Chromium, Firefox and WebKit, with WebGL disabled to verify fallback tools |
| Live 12L map | Passed with WebGL2 and real OpenFreeMap basemap in Chromium, Firefox and WebKit; final deployment rechecked in Chromium through target zoom bands 6–19 |
| 17B, 12G, 17C, 17D | Passed production map selection and zoom checks in Chromium, split into bounded runs |
| CEBRT, provincial bus, mapped ferry | Passed production map selection/zoom checks in Chromium |
| 01K/13C directions, MY01/MY02/MY05, 04D variants | Stable route IDs and mapped geometry selected in production Chromium |
| OceanJet missing-geometry case | Detail opens; no mapped sailing path drawn; no geometry correction inferred |
| Saved route through worker/offline restart | Passed in one temporary persistent Chromium profile |
| Shared-corridor chooser on the clean default map | Not reachable without an explicit route line; report as unverified, not passed |
| Physical iOS/Android device verification | Not performed |
| Production dependency audit | `npm audit --omit=dev`: 0 vulnerabilities (successful network-enabled retry after the initial sandbox DNS failure) |

The initial GitHub browser workflow on `e7e6fa5` failed its 320px/200%-text assertion in CI Mobile WebKit (`scrollWidth=682`, viewport 320). The diagnostic showed the final resize from 1920px to 320px was measured before React's `matchMedia` transition completed: the stale desktop branch still had a 448px sidebar and its map-fallback buttons extended to x=682. The settled mobile layout passed locally. The overflow assertion remains intact; the test now waits for the desktop sidebar to unmount before applying 200% text sizing. The focused Mobile WebKit test and final full workflow passed. Final CI on `9e33c22` reported 190 unit tests and 180 Playwright passes, 60 environment/capability-gated skips, and no failed tests. The earlier evidence-commit run `53172365638` exposed the race and failed that single test; it was resolved by synchronizing the viewport transition.

The final 60 skips comprised 25 opt-in live-map cases, five explicit-production-URL cases, ten visual-capture-only cases, four service-worker update cases in non-Chromium projects, and 16 WebGL/runtime cases unavailable in hosted browser profiles. Live production map checks are recorded separately above. GitHub Actions Lighthouse completed, but logged map tile counts were 0/0 even in the `tiles-available` condition; use the separate real-production Lighthouse measurements, not those fixture/fallback-only CI readings, for live-map claims.

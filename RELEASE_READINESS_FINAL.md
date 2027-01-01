# Phase 6.5 release readiness

## Recommendation

**READY FOR PUBLIC BETA WITH DOCUMENTED LIMITATIONS**

The app has stable core commuter flows, 185 passing unit tests, 196 passing Playwright cases across five configured browser/device projects, zero routing invariants in 500 deterministic cases and a verified controlled service-worker update flow. A full public release is not recommended yet: mobile main-thread blocking remains high, the route dataset still has unresolved evidence gaps, and physical-device/storage-pressure verification has not been performed.

## Verified improvements

- 500-case routing stress: median 0.19 ms, P95 246.36 ms, P99 462.88 ms, max 516.79 ms, zero invariant violations. Prior baseline was 0.69 / 1,151.64 / 2,531.48 / 3,696.25 ms.
- Browser interaction stress: 100 route selections, 100 variant switches, 100 zoom jumps, 50 planner recalculations, 50 panel cycles and 50 theme changes; zero page errors. The totals include interaction and DOM settling, not only routing computation.
- Five-cycle forced-GC memory fixture: post-GC heap 33.1 MB at every comparable checkpoint, fixture sources/layers stable at 7/15, no page errors. This does not cover long-duration live tiles or physical devices.
- Map fallback now exposes a compact status and retry action; route directory/planning remain available with tile/style failure. Final blocked-tile LCP is <1 s in all profiles.
- Explicit accessible “Later” / “Update now” worker update prompt. Desktop Chromium update integration passed and saved route state remained after activation.
- Lighthouse accessibility, best practices and SEO medians remained 100. Desktop available-tile performance median is 97. Mobile available-tile median is 81; both miss target. Full values and ranges are in `FINAL_LIGHTHOUSE_REPORT.md`.

## Open issues

| Priority | Issue | Release implication |
|---|---|---|
| High | Mobile TBT median 798 ms with tiles and 438 ms with tiles blocked; mobile Performance 81/89 by condition | Optimize on representative lower-end hardware before broad release; do not claim ≤200 ms TBT. |
| High / external data dependency | 132 transportation data review items and 520 map findings remain (53 high, 127 medium, 340 informational) | Public beta must clearly disclose that some route/service facts are unverified. Do not call route information fully verified. |
| Medium | Journey audit retains 24 insufficient-data outcomes and 2 search-resolution outcomes | Keep useful unavailable/ambiguity UX; investigate with new source evidence rather than relaxing route rules. |
| Medium | Actual Cache Storage quota exhaustion / full API denial was not reproduced in browser; localStorage quota/security exceptions are unit-tested | A controlled storage-pressure test in browser-capable CI or a physical device remains needed. |
| Medium | No physical Android/iOS performance, install/update or memory session was conducted | Complete device checks before wider launch. |
| Environment limitation | Lighthouse ran on local macOS with local preview and public map hosts, not against deployed Pages/CDN | Repeat live production verification in Phase 7. |

## Verification summary

- Unit tests: 185 passed (the suite grew from 179 with six focused tests).
- Playwright: 196 passed, 39 skipped, 0 failed (235 cases, Chromium, Firefox, WebKit, Mobile Chromium and Mobile WebKit). Skips are intentional opt-in live-map checks, browser-scoped screenshot suites, and the one desktop-Chromium-only worker update test in other projects.
- Typecheck and lint: passed.
- Production build: passed.
- Data validation: 154 routes, 0 hard errors, 132 review items.
- Geometry: 154 records, 153 with geometry, 20 records with measured separations, 56 MST separations, 41 >10 m, one missing geometry, zero modern-vehicle records.
- Map audit: 520 findings (0 critical, 53 high, 127 medium, 340 informational), six stop points over mode thresholds.
- Journey audit: 169 rows; 136 plausible but unverified, 24 insufficient data, two search-resolution outcomes. These classifications are not real-world service validation.
- Contrast audit: 0 failures; offline deterministic mode did not sample basemap pixels.
- 500 routing stress cases: 0 invariant violations.
- Lighthouse: five runs per profile/condition, with cold and warm runs separated; targets are not all met.

## Conditions for the next release phase

Before publishing, run the deployment checklist against the exact reviewed commit, verify deployed hash assets and service-worker update behavior, confirm live tiles in real browsers, inspect representative high-priority transportation data with authoritative sources, and test on at least one physical iOS and Android device. This Phase 6.5 work is local only and has not been pushed or deployed.

# WayPointr public beta — v0.9.0-beta.1

**Every route to and from Cebu.**

Release notes for the first public beta. The beta is a static, map-first public transportation explorer and local trip planner for Cebu and mapped destinations on nearby islands.

## Release highlights

- Browse mapped traditional jeepney, city bus, provincial bus and ferry routes, with route variants, saved routes and places, terminals, and shareable route links.
- Plan locally from the included transportation dataset. Compare available itineraries and inspect walking, riding and transfer steps with data uncertainty shown.
- Keep route browsing and local trip planning available when MapLibre/WebGL2 or external map styles and tiles are unavailable.
- Use light and dark themes, an installable PWA, cached transport data after a successful visit, and a user-controlled service-worker update prompt.
- Report transportation corrections, missing routes, bugs and feature suggestions through public GitHub issue forms.

## Important data note

WayPointr is in public beta. Route data is based on available mapped and documented records, not a complete official timetable. Fares and travel times may be estimates, pickup positions may be approximate, directions and service operation may be unverified, and information can change. Confirm uncertain details with the transport operator before travelling. The app has no live vehicle tracking, live traffic or confirmed arrivals.

Review the current [known limitations](KNOWN_LIMITATIONS.md), [transportation review registry](ROUTE_REVIEW_REGISTRY.csv), and [post-release backlog](POST_RELEASE_BACKLOG.md). Findings from separate audits overlap and are not counts of unique defects.

### Release safety review

- Ten scenario rows changed their first candidate after the indexed-heap work. `ROUTING_RESULT_CHANGE_REVIEW.md` records each old and new route choice. All ten remained *plausible but unverified*; no candidate was upgraded to verified service. Their path/transfer and direction data still require independent evidence.
- The 53 high map findings are 41 disconnected-geometry findings, seven missing-endpoint metadata findings, three stop-alignment findings and two missing-geometry registry findings for the same OceanJet record. These overlap the broader validator list. Disconnected pieces are not joined into a fabricated ride; the affected terminal/stop locations were not moved without evidence; OceanJet remains visibly unmapped as a sailing path. These are documented beta limitations or external data dependencies, not proof that those services currently operate.
- Colon search ambiguity is handled by requiring a user choice. The other unresolved search audit anchor is absent from available place data; it is not silently mapped to another locality.
- The OceanJet ₱960 third-party listing remains visible as unverified, is explicitly marked as an incomplete total, and is ineligible for “lowest estimated fare” comparisons. It excludes a reported terminal fee and other fare classes; the planner labels it “Reported ₱960; total unverified.” The dated March 2026 CEBRT fare matrix is also marked incomplete and ineligible for comparison because its own source notes that the September 2026 fare change was not incorporated and current free-ride status is uncertain.

## Feedback

- [Report a route, stop, fare, schedule or terminal correction](https://github.com/Mr-cmd-pip/waypointr/issues/new?template=correction.yml)
- [Request a missing route](https://github.com/Mr-cmd-pip/waypointr/issues/new?template=missing_route.yml)
- [Report an application bug](https://github.com/Mr-cmd-pip/waypointr/issues/new?template=bug_report.yml)
- [Suggest a feature](https://github.com/Mr-cmd-pip/waypointr/issues/new?template=feature_suggestion.yml)

Issues are public. Do not include private addresses, credentials, phone numbers, saved-location screenshots or other sensitive information. WayPointr does not automatically submit reports or attach geolocation.

## Release verification status

The application candidate `e96fff6` is pushed to `main` and deployed to the live site. Its required browser/quality workflow `53169995535` succeeded. The evidence-commit workflow `53172365638` exposed a Mobile WebKit test synchronization race after a viewport change; the test now waits for the mobile responsive branch and the focused local test passes. The final release tag and GitHub prerelease remain gated on a successful full CI run for the fix.

- The completed GitHub quality workflow on `e96fff6` ran the full Playwright matrix: **179 passed, 61 skipped, 0 failed**. The 61 skips are explained in [production verification](PRODUCTION_VERIFICATION.md); opt-in deployed/live map tests were run separately. It also passed **190 unit tests**, typecheck, lint, data/scenario validation and both builds. A local final-candidate Mobile WebKit reflow check passed.
- Data validation found 154 routes, 0 hard errors and 132 review items; geometry audit found 153 routes with geometry; map audit found 520 findings (0 critical, 53 high, 127 medium, 340 informational).
- A fresh 500-case deterministic run had 0 invariant violations: median 0.335 ms, P95 369.183 ms, P99 675.482 ms, maximum 979.057 ms. P95 remains above the 300 ms target; P99 and maximum are within their respective targets. The full per-case report is [`ROUTING_STRESS_TEST.md`](ROUTING_STRESS_TEST.md).
- Production browser, offline-returning-profile and Lighthouse results are in [production verification](PRODUCTION_VERIFICATION.md) and [live Lighthouse results](LIVE_LIGHTHOUSE_REPORT.md). The hosted CI Lighthouse job had zero successful map tile requests even in its available condition; the reported live production measurements were run separately with real map assets. These checks do not establish independently verified real-world route accuracy or physical-device behavior.

The previous Phase 6.5 recommendation was **READY FOR PUBLIC BETA WITH DOCUMENTED LIMITATIONS**. Its test counts and Lighthouse results are historical baselines, not the current release result.

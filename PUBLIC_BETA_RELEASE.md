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

## Release verification

## Candidate verification before publication

- 189 unit tests passed. The full local Playwright production-build suite passed **195**, skipped **45**, and failed **0** across Chromium, Firefox, WebKit, Mobile Chromium and Mobile WebKit. Skips are the documented opt-in/live and screenshot/deployed-URL checks, the desktop-Chromium-only update flow in other projects, and a browser-capability skip. Live production checks remain separate.
- Typecheck, lint, production build, E2E build, data validation, deterministic contrast audit and production dependency audit passed. Data validation found 154 routes, 0 hard errors and 132 review items; geometry audit found 153 routes with geometry; map audit found 520 findings (0 critical, 53 high, 127 medium, 340 informational).
- The 500-case routing stress run had 0 invariant violations: median 0.334 ms, P95 419.186 ms, P99 851.482 ms, maximum 1,106.225 ms. The long-tail figures miss the previous P95/P99 targets and remain an honest beta limitation.

The candidate is now proceeding through the existing GitHub Pages workflow. See [production verification](PRODUCTION_VERIFICATION.md) and [live Lighthouse results](LIVE_LIGHTHOUSE_REPORT.md) for the deployed commit, workflow run, browser checks and production measurements. Do not consider publication complete until those records contain verified results.

The previous Phase 6.5 baseline was **READY FOR PUBLIC BETA WITH DOCUMENTED LIMITATIONS**: 185 unit tests, 196 Playwright passes and 39 intentional skips, no routing invariant violations across 500 deterministic cases, accessibility/best-practices/SEO Lighthouse medians of 100, and acknowledged mobile performance, data evidence and physical-device limitations. This release candidate has its own local results above; deployed results remain pending.

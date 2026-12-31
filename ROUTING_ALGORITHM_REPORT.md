# Routing algorithm investigation

Date: 2026-12-29. Algorithm behavior is separated from independently verified transit service.

## Root cause

The previous scenario helper selected the first exact landmark named “Colon” at [123.76149, 10.21989], which is not downtown Colon Street. “Colon Street” is not an exact local dataset entry; the corrected downtown scenario uses the mapped Colon Obelisk stop at [123.90303, 10.29782].

A second, confirmed graph defect made the false result possible: graph construction treated every route stop with role `derived` as a passenger stop for all modes. Ceres route `osm-r15029535` (Bacolod City → Cebu City, 169.1 km) had a sampled “near Tuyan” point 756 m from the wrong origin. Its explicit stops are Bacolod City South Departures and Cebu South Bus Terminal; it has no explicit intermediate passenger stop there. The planner boarded at that synthetic point, rode to Cebu South Bus Terminal, walked to a CEBRT stop, then rode to IT Park.

The Ceres route was traversed in its mapped direction. Direction handling was not the cause. The root causes were the wrong scenario anchor and unsafe derived-stop eligibility. A route line passing near an input was treated as evidence of passenger pickup.

## Legacy trace (reproduced with prior graph policy)

Input: “Colon” at [123.76149, 10.21989] → Cebu IT Park Transport Terminal at [123.90631, 10.33151]. First option: about 97 minutes, 1 transfer, 957 m walking, PHP 27.25 partial fare estimate.

- Walk about 756 m (10.1 min) to derived “near Tuyan”.
- Board `osm-r15029535` (provincial bus) at the derived point; ride about 17.0 km / 26.9 min to Cebu South Bus Terminal. Route fare unavailable.
- Walk about 178 m (2.4 min) to CSBT BRT Station.
- Board CEBRT route `osm-r20586939`; ride about 8.1 km / 27.2 min to IT Park BRT Stop. Mode fare estimate PHP 27.25.
- Walk about 23 m to Cebu IT Park Transport Terminal.

Fastest-profile Dijkstra cost components: weighted walk 19.14 min (12.76 walk minutes × 1.5), ride 54.06 min, waits 30 min, boarding penalties 12 min, assumed-direction penalties 0; total score about 115.20. The displayed itinerary time is about 96.82 min; it excludes search penalties and is an estimate.

## Corrected downtown trace

Input: Colon Obelisk → Cebu IT Park Transport Terminal. Top option: about 38 minutes estimated, 0 transfers, 746 m walking, PHP 16.75 modeled fare. Ride is 13B (route `osm-r21251282`, mapped outbound), boarding J.C. Zamora and getting off at Cebu Country Club, with walks at each end. No Ceres route appears in the corrected candidates. A 13B + CEBRT alternative remains in the output; service operation, direction, stops, and fare remain unverified.

The exact scores and complete option leg output can be regenerated with `node scripts/diagnose-routing.mjs --json`.

## Eligibility change

- Traditional and modern jeepney sampled pickup points remain eligible and are shown as approximate pickup points.
- Bus sampled points are not eligible. Explicit OSM stop/platform references remain eligible.
- Ferry-derived points are eligible only at the first and last route references as landing endpoints. Intermediate geometry samples are excluded.
- Routes with fewer than two eligible route references create no ride pattern.
- No route ID or origin/destination pair is hardcoded or blacklisted.

For the false anchor, the Ceres derived point is now rejected because its stop role is derived and its mode is provincial bus. The route remains eligible between explicit terminals when its mapped stop sequence supports it.

## Ranking and uncertainty

Weights remain centralized in `src/lib/routing/config.js`: walk speed 75 m/min, walk weight 1.5, transfer radius 400 m, boarding score penalty 6 min, assumed-return penalty 8 min. Ride duration uses mapped route distance/stop distances, mode speed or mapped duration, with time-of-day multipliers. Walk minutes and waits are included in displayed estimates. Travel times and the traffic multipliers are modeled, not live traffic.

A Cheapest badge is now emitted only if every compared option has a complete fare. Partial/unverified fare totals are not treated as comparable. Existing fastest, fewest-transfers, and least-walking labels remain.

The dataset does not have a confirmed service-status field. Status remains unconfirmed. This fix prevents a false sampled bus boarding; it does not verify service, fare, transfer accessibility, or operating hours.

## Regression coverage

Added tests cover: provincial-bus derived-stop exclusion; local jeepney derived pickup retention; ferry endpoint behavior through existing dataset tests; the old ambiguous Colon fixture; downtown Colon → IT Park not using the Ceres route; complete-only cheapest labeling; and same-place zero-distance walk behavior.

## Route candidate and rejection list for the bad anchor

| Route | Proximity candidate | Eligibility result | Reason |
|---|---|---|---|
| `osm-r15029535` Ceres Bacolod → Cebu | 756 m at derived “near Tuyan” | Rejected at that point; route remains in graph between explicit terminals | The nearby reference is derived and mode is provincial bus. Eligible refs are Bacolod City South Departures and Cebu South Bus Terminal. Direction ends at the Cebu terminal, so it cannot be boarded locally at Tuyan. |
| `osm-r15029534` Ceres Cebu → Bacolod | 785 m at derived “near North Poblacion” | No graph pattern | Every route ref is derived; there are no explicit passenger stops to establish a boarding/alighting sequence. |

Other nearby network candidates are kept when they have eligible stop refs; see the machine-readable `candidateTrace.routesConsideredAtAccessStops` and `rejectedCandidates` fields from `npm run routing:diagnose -- --json`.

The corrected downtown candidates rank as: (1) 13B, 37.8 min, 0 transfers, 746 m walk, score 42.75; (2) 13B + CEBRT, 38.1 min, 1 transfer, 273 m walk, score 45.90; (3) 13C, 40.0 min, 0 transfers, 1,186 m walk, score 47.94. All durations/fare data remain modeled and unverified.

The prior implementation added the transfer penalty at every boarding, including the first. It now applies that penalty only when a path has already completed a ride. The legacy trace’s old cost was therefore 115.20; under the corrected transfer accounting, the same old graph has cost about 109.20. This ranking correction is separate from the derived-stop eligibility fix.

## Stability/search continuation (2026-12-30)

No routing graph, eligibility, fare, duration, or ranking rules were changed in this browser-stability continuation. Existing 32-case planner audit still reports 31 resolved anchor pairs and 29 cases with candidates. The bad Colon/Ceres recommendation is still corrected in planner scenarios; the two no-option cases and one unresolved destination are unchanged. This preserves the previous route safety decisions instead of weakening eligibility to improve success counts.

The new search layer changes affect endpoint resolution only: location matching now uses word boundaries, bounded token edit distance, explicit dataset-backed aliases, and optional proximity tie-breaking only when an origin was explicitly selected as the user’s current location. A bare “Colon” returns several distinct named choices and does not create a chosen coordinate by itself. Search ranking is not evidence that a route is available, and the planner still treats service status and route data as unconfirmed.

Regression evidence after these changes: **138 unit tests passed**, including the existing routing regressions; `npm run data:validate` reports 0 structural errors / 161 review items; `npm run data:scenarios` returns 29/32 candidate sets. Cross-browser behavior is documented in `BROWSER_COMPATIBILITY_REPORT.md`.
## Deployment and visual refinement follow-up (2026-12-30)

No route eligibility, ranking, or graph logic changed in this pass. The prior Colon Street → Cebu IT Park regression and all routing tests remain in place; 138 total unit tests pass. Algorithmic output still must not be treated as independently verified Cebu service advice.
## Current deployment note (2026-12-30)

No routing graph or recommendation weights changed in this deployment/UI phase. The local 138-unit-test suite and 32-scenario audit still pass. A live map screenshot verifies rendering only; it does not verify that a mapped transit itinerary operates in Cebu.

## Phase 4 routing follow-up (2026-12-31)

The planner now excludes PTv1/derived combined-direction land routes from actionable direction patterns, splits land patterns across geometry components, avoids generic boardability inferred from bus geometry samples, and disallows synthetic reverse directions without a mapped counterpart. Exact named mapped endpoints outside broad region polygons can connect only at the explicitly mapped point. A direct walk that is both shorter and faster suppresses a transit detour. Scheduled paths and local times are evaluated in Asia/Manila with a bounded next departure.

The expanded audit has **169 journey-time rows** covering **39 named OD pair definitions in both directions**, two time profiles, and edge cases. See `JOURNEY_SCENARIOS.csv`. Counts: 132 plausible but unverified, 5 unavailable in the local model/configuration, 28 insufficient data, 2 search-resolution failures, 2 supported zero-distance cases, and 0 algorithm failures. No route service is independently verified.

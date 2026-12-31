# Routing engine audit — Phase 4

**Date:** 2026-12-31 · **Scope:** local static dataset and deterministic offline planner. This report evaluates software behavior; it does not certify current service operation.

## Baseline and reconciliation

The current data has 154 route records, 153 with geometry, and 2,696 stops. The prior data validator's 132 findings, the historical review registry's 113 open records, and the map integrity audit's 520 findings are not comparable issue counts: they use different rules and include overlapping route, stop, rendering, and informational findings. They must not be summed. No issue was declared resolved merely because it disappeared from a differently scoped audit.

The previous 32 fixtures reported 29 with itinerary candidates and 31 resolved anchors. A new audit expands the fixture set to 169 scenario-time rows (39 journey-pair definitions in both directions at two Manila-local departure times, plus edge cases). Result: 132 plausible but unverified candidate itineraries, 5 correctly unavailable within the tested data/configuration, 28 insufficient-data cases, 2 search-resolution cases, and 2 same-place supported zero-distance outcomes. Zero rows were classified as routing algorithm failures. These classifications describe the local planner, not the real-world presence or absence of service.

## Graph and safety findings

- Combined PTv1/derived land paths are not treated as passenger directions; unmapped directions are not synthesized by reversing a whole line.
- Land route stop runs are split when consecutive ordered stops cannot be supported by the same geometry component. A route relation or connected geographic network alone is not treated as proof of passenger direction.
- Bus geometry-derived samples are not exposed as boardable stops. Jeepney samples remain explicitly inferred; they are not verified pickup stops.
- Transfer walks are limited by preference and only generated between stops on the same recognized island. Walking legs are detour-adjusted straight-line estimates, not sidewalk directions.
- Unmapped ferry geometry can support an endpoint-to-endpoint candidate when route/terminal evidence exists; this remains approximate/unverified. Port-side local connector legs are visibly inferred and constrained.
- A candidate transit detour is removed when a direct walk is both faster and shorter. Identical endpoints return a zero-distance walk rather than arbitrary nearby transit.
- Dated known schedules are checked in `Asia/Manila`; routes with an explicitly represented schedule do not silently fall back to frequency assumptions after their service window.

## Three prior unsuccessful outcomes

1. **Talisay City Hall → SM Seaside:** insufficient data in this dataset. MY02's nearby points are derived bus geometry samples, not named passenger stops. No explicit boardable path establishes this connection; no service-absence claim is made.
2. **Unsupported destination fixture:** the requested fixture is absent from the local place index. This is insufficient location data, not a graph defect.
3. **Bare “Colon” → IT Park:** ambiguous search text must be resolved by the user; it is classified as search resolution, not a planner failure. The explicit Colon Street/Colon Obelisk fixture does resolve, but its resulting service candidate is still unverified.

The expanded audit's four correctly unavailable cases are the outside-coverage fixture, a ferry trip with ferry mode excluded, and scheduled cases for which no mapped departure falls within the planner's 24-hour bound (counted at the scenario-time row level). “Unavailable” means unavailable under current local data and controls only.

## Remaining defects and limits

The graph still has no pedestrian street graph, turn restrictions for vehicle routes, validated passenger-direction registry, live service state, or operator-verified boarding dataset. `regions.js` is a coarse island guard, not a barrier/accessibility model. Scenario route matches can be geographically plausible and still be operationally wrong. Field validation is required before publishing actionable route claims.

## Verification

- Unit suite after the Phase 4 planner corrections: **176 passed**.
- Routing scenarios: **169 rows**; see [JOURNEY_SCENARIOS.csv](JOURNEY_SCENARIOS.csv) and [SCENARIO_FAILURE_ANALYSIS.md](SCENARIO_FAILURE_ANALYSIS.md).
- Typecheck, lint, production build, Playwright, and live map status are recorded in the final work summary after the complete run.
- No deployment or real-world transportation verification is claimed.

## Route review registry reconciliation

The persisted `ROUTE_REVIEW_REGISTRY.csv` has 168 stable finding rows: 87 disconnected-geometry findings, 38 repeated-identity groups, 20 missing-code records, 14 long-geometry-jump records, 7 missing-endpoint records, 1 direction-pair gap, and 1 missing-geometry record. Its statuses are 81 open, 32 open component gaps over 500 m, and 55 reclassified after full segment-to-segment distance replaced stored endpoint adjacency. No geometry was joined and no route/stop/fare/schedule record was corrected in this phase. The fresh validator's 132 review total is a different rule inventory; it must not be read as 36 confirmed fixes. See `GEOMETRY_VALIDATION_REPORT.md`, `NETWORK_ROUTE_AUDIT.md`, and `ROUTE_DATA_REVIEW.csv` for per-record evidence.

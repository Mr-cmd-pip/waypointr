# Network route accuracy audit

**Scope:** local WayPointr dataset and routing/rendering code at `c7c8264` plus this phase's changes. No merge, push, or deployment. The route source snapshot in `data/raw/routes.json` is an OpenStreetMap extract with base timestamp `2026-12-02T16:52:01Z`; OSM membership and geometry are not independent proof of current passenger service.

## Summary

| Measure | Previous review | Current validation | Change |
|---|---:|---:|---:|
| Route records inspected | 154 | 154 | 0 |
| Validator review items | 168 | 132 | -36 |
| Repeated identity groups / member records | 38 / 76 | 38 / 76 | unchanged; no records merged |
| Geometry records / missing | 153 / 1 | 153 / 1 | unchanged |
| Geometry component separations | 87 adjacent endpoint warnings | 51 nearest-component MST gaps over 0.5 m | -36 net; method changed |
| Stop-coordinate corrections from this phase | — | 0 | No authoritative correction evidence |
| Direction-safety additions | — | 3 legacy combined route records | 22I and 21D odd/even no longer synthesize directions |

All 168 original findings are retained in [`ROUTE_REVIEW_REGISTRY.csv`](ROUTE_REVIEW_REGISTRY.csv). The current validator no longer counts route-array adjacency as connectivity. Of the 87 old adjacent endpoint warnings, 55 have a component-to-component minimum within 500 m and are marked as reclassified in the registry; 32 remain above that screening threshold. Current MST findings are route-network measurements, not claims that 51 passenger paths are defective. Threshold and inventory differences are explained in [`GEOMETRY_VALIDATION_REPORT.md`](GEOMETRY_VALIDATION_REPORT.md).

## Route inventory

Recomputed from the bundled routes: 154 records in 101 groups; 101 traditional jeepney records, 6 city buses, 18 provincial buses, and 29 ferries. There are 27 MultiLineString records, 153 records with geometry, and one record without geometry (OceanJet Cebu–Tagbilaran). No route is classified as a modern jeepney in the current data. This is a classification/data-coverage finding, not evidence that no modern jeepney service exists.

The generated [`ROUTE_GEOMETRY_RESULTS.csv`](ROUTE_GEOMETRY_RESULTS.csv) has one row per route, with source way count when a local raw OSM relation is available, component/network counts, geometry and pickup-coordinate duplicate counts, nearest-component gaps, stop-to-line distances, direction and endpoint confidence, source status, and a recommended review action. The current snapshot has 22 records with repeated stop/pickup coordinates and 128 repeated coordinate occurrences. These are flags, not proof of duplicate stops: loops, shared boarding locations and repeated visits can be legitimate. No route records or stop records were removed. An empty source-way count means the raw relation snapshot was unavailable or did not contain that relation; it is not zero ways.

## Direction and PTv1 processing

The Phase 1 PTv1 reconstruction and no-synthetic-reverse behavior applies to 12L, 17B, 12G, 17C, and 17D. They are represented as combined route overviews because their generated pickup samples do not establish ordered passenger directions. Their observed reconstructed geometry statistics are:

| Code | OSM relation | Stored trails | Networks with component gap ≤0.5 m | Largest MST gap | Passenger direction confidence |
|---|---|---:|---:|---:|---|
| 17B | 3177015 | 19 | 4 | 24.7 m | Combined overview; unsupported |
| 12G | 3203041 | 6 | 3 | 203.3 m | Combined overview; unsupported |
| 17C | 3203945 | 8 | 3 | 83.5 m | Combined overview; unsupported |
| 17D | 3204007 | 17 | 1 | 0.0 m | Combined overview; unsupported |

These are structural observations from the route geometry. Separate networks may be source omissions, branches, terminal access, or genuine gaps; no unsourced connector was added. The distinction matters: a connected road network would still not prove a usable passenger direction. The existing 12L source/member analysis is in [`ROUTE_12L_AUDIT.md`](ROUTE_12L_AUDIT.md).

The same no-reversal protection now also covers legacy unsequenced `both` jeepney records `22I`, `21D odd`, and `21D even`. Their generated sample positions are no longer promoted to confirmed ride patterns. Ferry endpoint handling is unchanged.

## Route variants and shared corridors

The four 04D records remain separate by stable route/group IDs. Their source names distinguish `via Escario, Jones`, `via Ramos`, and `via Magallanes`; the route directory now displays the route name when a code is shared by multiple groups. No variant was deduplicated. Map hit testing already keeps distinct route IDs and has no first-12 slice; a regression test now covers 21 identities sharing one corridor. The chooser remains a scrollable list of links, so identical codes do not erase variants.

At `[123.90225, 10.29265]` (longitude, latitude), the line-segment proximity check found 21 route records within 20 m, spanning 19 non-empty route codes: `03A, 03B, 03L, 04B, 04C, 04D, 06B, 06C, 06F, 07B, 09C, 09G, 10G, 12G, 17B, 17C, 17D, 60, MY01`. This uses the canonical stored coordinates; it does not offset line geometry. Visual verification of crowded popup activation is still limited by the live browser matrix below.

## High-risk geometry findings

Current values were recalculated from `public/data/routes.json`:

| Route | Recalculated finding | Classification/action |
|---|---|---|
| Ceres Cebu–Bacolod via Toledo | 11 components; MST gaps include 1,381.2 m | Inter-island / terminal boundary is plausible but unproven. Keep separated; verify against operator/port path data. |
| Bachelor Tubigon–Surigao | 7 components; largest gap 613.3 m | Multimodal port/land path or source gap is unresolved. No connector added. |
| Jeepney 25 | 18 components; largest gap 453.5 m | High-priority source relation review. No passenger stop sequence proves a join. |
| Jeepney 12G | 6 components; largest gap 203.3 m | Retain combined overview and visible component discontinuity; source evidence required. |
| Jeepney 12I | 12 components; gap 203.3 m | Same review class; no unsourced join. |
| Jeepney 21D odd/even | 22 / 34 trails | Direction samples are unsequenced; no synthetic inbound/outbound planner patterns. Geometry remains source-backed only. |
| Ceres via Escalante | 9 components; gaps include 139.9 m and 114.8 m | Port/terminal/land segmentation is plausible; unresolved without an operator path. |
| Jeepney 17C | 8 components; largest gap 83.5 m | Combined relation overview, no inferred passenger direction. |
| Jeepney 44 | 13 components; gaps include 68.3 m and 65.5 m | Disconnected source sections remain flagged; no geometry correction evidence. |
| OceanJet Cebu–Tagbilaran | no geometry | Missing route geometry remains explicit. An approximate line was not invented. |

The route-specific geometry table includes all 154 records, not only this priority list. Long-distance route geometry may contain land, port-access, and ferry pieces, but no gap is classified as a legitimate transfer unless source evidence establishes it.

## Stops and field data

Nearest point-to-polyline checks still flag six known stop positions in `STOP_ALIGNMENT_AUDIT.md`: Ceres Hagnaya–Cebu/APM Mall 443.1 m; CEBRT/Il Corso BRT Terminal 175.3 m; Lite Shipping/Cebu Pier 1 151.8 m; Metro Ferry/Cebu Pier 3 60.4 m; Santa Fe–Medellin unnamed stop 51.5 m; and 02B/Pier 3 52.0 m. Thresholds vary by mode. These can represent a terminal building, passenger platform, berth, entrance, or route association mismatch; none was moved because current source data does not prove the corrected point.

Fare coverage, schedules, and operating status remain incomplete or unverified. These omissions are preserved as unknowns. No currently available result justifies marking a route as actively operating or modifying a fare.

## Scenario results

The deterministic scenario audit remains 29/32 with planner candidates and 31/32 anchor pairs resolved. Analysis is in [`SCENARIO_FAILURE_ANALYSIS.md`](SCENARIO_FAILURE_ANALYSIS.md). These are graph smoke-test counts only, not real-world itinerary validation.

## Verification and remaining requirements

Unit/type/lint/build and structural route-data checks pass (final counts are in the closing session summary). Actual Chromium WebGL2 and public vector-tile integration passed after running outside the sandbox; route zoom screenshots for 17B/12G/17C/17D are recorded by the live visual test. Firefox/WebKit live map verification is not claimed because this host's sandboxed browser launches failed; see [`MAP_VISUAL_REGRESSION_REPORT.md`](MAP_VISUAL_REGRESSION_REPORT.md).

The selected-route renderer now leaves selected geometry in the dedicated highlight source and supplies an empty feature collection to the transparent background route source. This avoids sending the same full selected line through both sources and avoids a full base-source `setData` on route switches. The Playwright route chunks assert the background source update counter remains stable while selection changes.

Final local verification: 163/163 unit tests; typecheck, lint, production build, data validation, geometry audit, map integrity audit, scenario audit and review-registry generation all passed. Playwright evidence is bounded as described in the map report: 6 deterministic cases across Chromium/Firefox/WebKit; all 153 geometry-bearing routes in four chunks in Chromium and WebKit; Firefox representative fixture and targeted MY01 test; and Chromium live map checks/screenshots. The 3 opt-in live cases are reported separately, and the full unrelated UI suite/all-route Firefox chunks were not completed. One live fractional wheel test did not converge to the requested 11.3 zoom (observed 11.56); route visibility remained intact, and deterministic fractional-zoom coverage passed.

The priority for future data work is source-backed clarification of the 32 old component-order gaps that remain over 500 m, the provincial/ferry splits, six stop alignments, route operating status, and the missing OceanJet geometry. Reliable public agency/operator route documents or field checks are required before making those corrections.

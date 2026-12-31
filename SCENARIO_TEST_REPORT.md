# Scenario test report

Generated 2026-12-29 by the deterministic static planner smoke audit. It uses checked-in OSM-derived data, not real-world route validation. Every route status remains unconfirmed. A returned option does not establish that it is safe, current, or operating.

## Eight-scenario comparison

The previous script resolved bare “Colon” to an out-of-downtown locality at [123.76149, 10.21989]. Under the old graph policy its first option was 97 min, one transfer, Ceres Bacolod–Cebu → CEBRT, 957 m walking, and a partial PHP 27.25 model fare. This mixed an invalid scenario anchor with unsupported boarding on a geometry-sampled provincial bus point.

The corrected scenario uses downtown Colon Obelisk at [123.90303, 10.29782]. First option is 13B direct, about 38 min, no transfer, 746 m walking, PHP 16.75 modeled fare. The Ceres route is absent. This output remains unverified route guidance. For an algorithm-only comparison, the current first eight corrected anchors were also run with a legacy graph that treats all derived route points as boardable. Each first candidate stayed the same (CIT-U/Ayala 09C+13B; CIT-U/SM 10H; CIT-U/IT Park CEBRT; Colon/IT Park 13B; Fuente/Seaside CEBRT; South/North terminal 10H; Mandaue/Cebu 21D+22D; Cebu City/Lapu-Lapu 21A+23). This indicates the eligibility fix did not alter these eight corrected first choices; it removes unsupported candidates elsewhere. The original reported 97-minute Ceres result came from the incorrect Colon anchor and legacy eligibility together.

## Expanded scenario set

The reproducible script now contains 32 cases (at least 30): reverse directions, short/same-place trips, airport, schools, terminals, unsupported destination, outside coverage, and ambiguous Colon. Current results are generated with `node scripts/audit-scenarios.mjs --json`. Each candidate records ride code/mode/direction, board and alight names, derived-stop flags, walk legs/distances, transfers, estimated duration, fare amount/completeness, and an `unconfirmed` service status.

Current run resolves 31 anchor pairs and returns options for 29 cases, leaves one unsupported destination unresolved, and returns no route for Talisay City Hall → SM Seaside and the ambiguous bare-Colon case. No route is preferable to forcing an unsupported trip. The same-place case now yields a zero-distance walk only.

## Important interpretation

- Colon → IT Park no longer uses the Ceres provincial route. Current candidates are local 13B/13C and a 13B + CEBRT alternative. None have current operator verification.
- Talisay City Hall → SM Seaside returns no mapped option. This is a coverage limit, not proof that no real service exists.
- Bare “Colon” remains ambiguous in local search. Choose Colon Obelisk for downtown Colon; location disambiguation still needs UI improvement.
- The outside-area scenario produces a highly complex model itinerary; crossing and service accuracy are unverified. The added Cebu Pier 1 → Tagbilaran terminal case selects the manually added OceanJet record despite its missing route geometry; stop-based routing is possible, but map path fidelity is not established.
- Fares marked complete mean complete relative to the app’s current fare model, not officially confirmed fare.
- Missing geometry/service records should not be treated as current service.

| Scenario | Dataset anchors | First rides | Duration | Transfers | Walking | Fare |
|---|---|---|---:|---:|---:|---|
| CIT-U → Ayala Center Cebu | Cebu Institute of Technology - University → Ayala Center Cebu | 09C → 13B | 39 est. min | 1 | 643 m | PHP 28 est. / complete True |
| CIT-U → SM City Cebu | Cebu Institute of Technology - University → SM City Cebu | 10H | 33 est. min | 0 | 516 m | PHP 15.75 est. / complete True |
| CIT-U → Cebu IT Park | Cebu Institute of Technology - University → Cebu IT Park Transport Terminal | CEBRT | 48 est. min | 0 | 307 m | PHP 33.25 est. / complete True |
| Colon Street → Cebu IT Park | Colon Obelisk → Cebu IT Park Transport Terminal | 13B | 38 est. min | 0 | 746 m | PHP 16.75 est. / complete True |
| Fuente Osmeña → SM Seaside City Cebu | Fuente → SM Seaside City Cebu | CEBRT | 28 est. min | 0 | 235 m | PHP 18 est. / complete True |
| Cebu South Bus Terminal → Cebu North Bus Terminal | Cebu South Bus Terminal → Cebu North Bus Terminal | 10H | 24 est. min | 0 | 144 m | PHP 14.25 est. / complete True |
| Mandaue City → Cebu City | Mandaue City College → Cebu City Hall | 21D even → 22D | 53 est. min | 1 | 584 m | PHP 34.5 est. / complete True |
| Cebu City → Lapu-Lapu City | Cebu City Hall → Lapu-lapu City Hall Extension Office | 21A → 23 | 137 est. min | 1 | 601 m | PHP 53.5 est. / complete False |
| USC Downtown → Cebu IT Park | University of San Carlos Downtown Campus → Cebu IT Park Transport Terminal | 13C | 34 est. min | 0 | 632 m | PHP 15.5 est. / complete True |
| Cebu IT Park → USC Downtown | Cebu IT Park Transport Terminal → University of San Carlos Downtown Campus | CEBRT → 13B | 36 est. min | 1 | 142 m | PHP 32 est. / complete True |
| USC Talamban → Ayala Center Cebu | University of San Carlos Talamban Campus → Ayala Center Cebu | 13C | 36 est. min | 0 | 1116 m | PHP 14 est. / complete True |
| University of Cebu Pardo → Fuente Osmeña | University of Cebu - Pardo & Talisay Campus → Fuente | 10M → 12L | 45 est. min | 1 | 205 m | PHP 30.5 est. / complete True |
| University of Cebu Main → Cebu IT Park | University of Cebu → Cebu IT Park Transport Terminal | walk | 17 est. min | 0 | 1247 m | unknown |
| Cebu Normal University → Carbon Market | Cebu Normal University → Carbon Market Unit 3 | 03B | 12 est. min | 0 | 121 m | PHP 14 est. / complete True |
| Carbon Market → Ayala Center Cebu | Carbon Market Unit 3 → Ayala Center Cebu | 13B | 24 est. min | 0 | 252 m | PHP 14 est. / complete True |
| Ayala Center Cebu → Cebu IT Park | Ayala Center Cebu → Cebu IT Park Transport Terminal | CEBRT | 20 est. min | 0 | 247 m | PHP 18 est. / complete True |
| Cebu IT Park → Ayala Center Cebu | Cebu IT Park Transport Terminal → Ayala Center Cebu | CEBRT | 21 est. min | 0 | 276 m | PHP 18 est. / complete True |
| SM City Cebu → SM Seaside City Cebu | SM City Cebu → SM Seaside City Cebu | 01Kx | 48 est. min | 0 | 489 m | PHP 23.25 est. / complete True |
| SM Seaside City Cebu → Cebu IT Park | SM Seaside City Cebu → Cebu IT Park Transport Terminal | CEBRT | 54 est. min | 0 | 230 m | PHP 39.5 est. / complete True |
| Cebu North Bus Terminal → Cebu IT Park | Cebu North Bus Terminal → Cebu IT Park Transport Terminal | 04L | 26 est. min | 0 | 671 m | PHP 14 est. / complete True |
| Cebu IT Park → Cebu North Bus Terminal | Cebu IT Park Transport Terminal → Cebu North Bus Terminal | CEBRT → 06H | 35 est. min | 1 | 96 m | PHP 32 est. / complete True |
| Cebu South Bus Terminal → CIT-U | Cebu South Bus Terminal → Cebu Institute of Technology - University | 10F | 17 est. min | 0 | 467 m | PHP 14 est. / complete True |
| Talisay City → SM Seaside City Cebu | Talisay City Hall → SM Seaside City Cebu | no option | — | — | — |
| Airport → Cebu IT Park | Mactan–Cebu International Airport → Cebu IT Park Transport Terminal | MI05-B → MI-04A → 22I | 98 est. min | 2 | 2376 m | PHP 43.5 est. / complete True |
| Cebu IT Park → Airport | Cebu IT Park Transport Terminal → Mactan–Cebu International Airport | 17C → 22I → MI-04A → MI05-B | 111 est. min | 3 | 2215 m | PHP 59 est. / complete True |
| Mandaue City → Airport | Mandaue City College → Mactan–Cebu International Airport | MI-04A → MI05-B | 65 est. min | 1 | 1645 m | PHP 29 est. / complete True |
| Short trip: Colon to Carbon → Colon Street | Colon Obelisk → Carbon Market Unit 3 | 13B | 10 est. min | 0 | 0 m | PHP 14 est. / complete True |
| Same place → Cebu Normal University | Cebu Normal University → Cebu Normal University | walk | 0 est. min | 0 | 0 m | unknown |
| Unsupported destination → CIT-U | unresolved | — | — | — | — |
| Outside mapped area → Tagbilaran City | Tagbilaran City Hall → Cebu IT Park Transport Terminal | Southern Star: Tagbilaran – Panglao Airport → Tagbilaran – Panglao via Dauis → OceanJet: Cebu – Tagbilaran → 21D odd → 13C | 270 est. min | 4 | 1910 m | PHP 1014 est. / complete False |
| Ambiguous “Colon” search → Cebu IT Park | Colon → Cebu IT Park Transport Terminal | no option | — | — | — |
| Cebu Pier 1 → Tagbilaran ferry terminal | Cebu Pier 1 → Tagbilaran Passenger Ferry Terminal | OceanJet: Cebu – Tagbilaran | 150 est. min | 0 | 0 m | PHP 960 est. / complete True |

## Browser and search follow-up (2026-12-30)

The deterministic planner audit was rerun and remains **29/32 with a candidate**, **31/32 anchors resolved**. No option is still returned for Talisay City Hall → SM Seaside and the ambiguous bare “Colon” anchor. One unsupported destination remains unresolved. The Colon Street fixture uses the explicitly named downtown Colon Obelisk and continues to return 13B first (about 38 min modeled, zero transfers, 746 m walk); this remains an algorithm output based on unverified OSM-derived data, not independently confirmed service.

Playwright tests location resolution separately from route planning. Tests verify Colon Street resolves to Colon Obelisk, bare Colon exposes Colon and Colon Obelisk as separate choices, and the requested Cebu terms are recognized (IT Park, Ayala, SM Cebu, SM Seaside, CIT-U/CIT University, Fuente, Carbon, South/North Bus Terminal, Mactan Airport, plus one Mactan typo). These checks validate matching behavior only; they do not add service records or prove an itinerary’s real-world correctness.

After map stability/search work, verification reports **138 unit tests passed**, **36 Playwright tests passed across 3 engines**, and **3 opt-in live map tests skipped**. No change was made to the 32 route results or to service availability assumptions. Browser and scenario evidence is separated in `BROWSER_COMPATIBILITY_REPORT.md`.
## Deployment and visual refinement follow-up (2026-12-30)

The static scenario audit remains 29/32 with candidates and 31/32 anchor pairs resolved. No scenarios were made to pass by weakening routing constraints in this UI pass. Browser E2E now has 39 passing tests plus 3 skipped live map integration tests. The skipped external map cases do not change real-world scenario confidence.
## Current deployment note (2026-12-30)

No scenario result or service claim changed. Static audit remains 29/32 candidates and 31/32 anchor pairs. Production Chromium smoke verifies interface behavior, not real-world correctness of any route output.

## Phase 4 expanded journey-time audit (2026-12-31)

The offline generator `npm run data:journeys` now writes 169 rows to `JOURNEY_SCENARIOS.csv`. This includes 39 named OD pair definitions and their reverse directions at two Manila-local times, plus same-place, short-walk, ambiguous/unresolved, coverage, mode-filter, and scheduled-after-hours edge cases. Results are 132 plausible but unverified, 5 correctly unavailable under the local model/configuration, 28 insufficient-data, 2 search-resolution failures, 2 supported same-place outcomes, and 0 classified algorithm failures. The after-hours row checks the mapped Cebu–Hilongos schedule specifically; it is distinct from other alternative ferry candidates that may be shown for Cebu–Hilongos. See `SCENARIO_FAILURE_ANALYSIS.md` for the three previously unsuccessful scenario explanations. Candidates remain algorithmic and are not proof of service.

# Routing result change review

The regenerated 169-row scenario audit changed the first listed route option in 10 rows. All 10 retained the same `plausible but unverified itinerary` classification; none became verified or unavailable. The route graph and data did not gain new service records. The indexed heap changes equal-cost relaxation/settlement order and the planner's alternate search now stops when it admits no additional candidate, so a different mapped candidate can become first. Since several changed records share duration/fare/walking values, these are likely tie/ranking-order substitutions, not new proof of service. One Colon→CIT-U row changed the selected option's estimated walking value from 747 m to 630 m and total estimate from 30 to 31 minutes.

| Journey row(s) | Previous first option | Current first option | Review |
|---|---|---|---|
| Colon → CIT-U, weekday | 10F | 10H | Mapped options differ; current walking estimate 630 m (previous 747 m); remains unverified. |
| Talamban → IT Park, weekday and Sunday | 13B | 13C | Candidate swap; result classification unchanged. |
| Banilad → Ayala, Sunday | 13B | 13C | Candidate swap; result classification unchanged. |
| SM City Cebu → Ayala, weekday | 03Q | 06H | Candidate swap; result classification unchanged. |
| Parkmall → IT Park, weekday | 01Kx → 04L | 01K → 04L | First leg variant changed; transfer remains mapped, journey unverified. |
| Parkmall → IT Park, Sunday | 01K → 04L | 01Kx → 04L | First leg variant changed; transfer remains mapped, journey unverified. |
| USC Talamban → Ayala, weekday | 13C | 13B | Candidate swap; result classification unchanged. |
| Carbon → Cebu Normal University, weekday | 07B | 06C | Candidate swap; result classification unchanged. |
| Carbon → Cebu Normal University, Sunday | 06C | 04B | Candidate swap; result classification unchanged. |

These changes are retained in `JOURNEY_SCENARIOS.csv` so the audit matches current deterministic output. The detailed comparison below confirms whether the selected boarding/alighting pair and computed totals changed, rather than treating the first route-code change alone as a defect. They are not treated as real-world correctness fixes because passenger service/direction and actual operation are not independently verified. The 24 insufficient-data and two search-resolution outcomes were unchanged by this pass.

| Scenario | Boarding: before → after | Alighting | Transfers | Walk (m) | Fare (PHP) | Time (min) | Assessment |
|---|---|---|---:|---:|---:|---:|---|
| Colon → CIT-U, weekday | Colonnade Mall → Jakosalem | CIT, unchanged | 0 | 747 → 630 | 14 → 14 | 30 → 31 | Same destination and direct ride; 117 m less modeled walk, one minute longer. Still unverified. |
| Talamban → IT Park, weekday | Talamban → Talamban | Cebu Country Club, unchanged | 0 | 550 → 550 | 15 → 15 | 41 → 41 | 13B/13C candidate substitution; totals/anchors unchanged. Still unverified. |
| Talamban → IT Park, Sunday | Talamban → Talamban | Cebu Country Club, unchanged | 0 | 550 → 550 | 15 → 15 | 31 → 31 | 13B/13C candidate substitution; totals/anchors unchanged. Still unverified. |
| Banilad → Ayala, Sunday | Banilad Elementary School, unchanged | Pag-IBIG, unchanged | 0 | 335 → 335 | 14 → 14 | 23 → 23 | 13B/13C candidate substitution; totals/anchors unchanged. Still unverified. |
| SM City Cebu → Ayala, weekday | Mabolo Elementary School, unchanged | Barrio Luz, unchanged | 0 | 764 → 764 | 14 → 14 | 24 → 24 | 03Q/06H candidate substitution; totals/anchors unchanged. Still unverified. |
| Parkmall → IT Park, weekday | Parkmall → SM City Cebu | SM City Cebu → Honda Cebu | 1 | 580 → 580 | 28 → 28 | 51 → 51 | 01Kx/01K first-leg substitution; same transfer sequence and totals. Still unverified. |
| Parkmall → IT Park, Sunday | Parkmall → SM City Cebu | SM City Cebu → Honda Cebu | 1 | 580 → 580 | 28 → 28 | 40 → 40 | 01K/01Kx first-leg substitution; same transfer sequence and totals. Still unverified. |
| USC Talamban → Ayala, weekday | USC Talamban Campus, unchanged | Pag-IBIG, unchanged | 0 | 1,116 → 1,116 | 14 → 14 | 45 → 45 | 13C/13B candidate substitution; totals/anchors unchanged. Still unverified. |
| Carbon → CNU, weekday | Carbon Market Unit 3, unchanged | CNU, unchanged | 0 | 135 → 135 | 14 → 14 | 18 → 18 | 07B/06C candidate substitution; totals/anchors unchanged. Still unverified. |
| Carbon → CNU, Sunday | Carbon Market Unit 3, unchanged | CNU, unchanged | 0 | 135 → 135 | 14 → 14 | 14 → 14 | 06C/04B candidate substitution; totals/anchors unchanged. Still unverified. |

No changed row introduced an extra transfer, a missing fare, or a new directional claim. All are still marked plausible but unverified; mapped identifiers and modeled walking totals do not establish that the service operates or accepts passengers at those boarding points.

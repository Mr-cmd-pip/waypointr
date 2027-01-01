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

These changes are retained in `JOURNEY_SCENARIOS.csv` so the audit matches current deterministic output. They are not treated as correctness fixes because passenger service/direction and actual operation are not independently verified. The 24 insufficient-data and two search-resolution outcomes were unchanged by this pass.

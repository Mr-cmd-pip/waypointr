# Scenario failure analysis

Generated 2026-12-31T05:10:27.671Z. This is an offline graph audit, not field validation.

## Previous 32-scenario outcomes reconciled

- **Talisay City Hall → SM Seaside:** no candidate. Nearby MY02 entries are geometry-derived bus samples; the planner does not treat sampled bus geometry as passenger stops. The current dataset has no explicit boardable MY02 stops that support this trip. Classification: insufficient data, not proof that no service exists.
- **“Unsupported destination” → CIT-U:** the test fixture is absent from the local place/landmark/stop index. Classification: insufficient data, not a graph failure.
- **Bare “Colon” → IT Park:** the legacy helper selected the wrong locality and did not enforce the UI's ambiguity choice. Classification: search-resolution failure; the commuter must choose the downtown Colon Obelisk suggestion.

## New scenario run

169 scenario-time rows were generated in [JOURNEY_SCENARIOS.csv](JOURNEY_SCENARIOS.csv), covering 39 named origin/destination pair definitions in both directions with two departure-time profiles, plus edge fixtures. Outcomes: valid supported itinerary: 2; plausible but unverified itinerary: 132; correctly unavailable: 5; insufficient data: 28; search resolution failure: 2; routing algorithm failure: 0. Standard journeys were run at Monday 07:30 and Sunday 14:00 Philippine time; the scheduled-after-hours edge case was also tested at Monday 22:00.

## Every non-candidate outcome

- **Talisay City → Colon** (talisay-colon): insufficient data. No connected itinerary was returned from the current mapped graph; this does not prove real-world service absence.
- **Colon → Talisay City** (colon-talisay): insufficient data. No connected itinerary was returned from the current mapped graph; this does not prove real-world service absence.
- **Cebu City → Hagnaya** (north-hagnaya): insufficient data. No connected itinerary was returned from the current mapped graph; this does not prove real-world service absence.
- **Hagnaya → Cebu City** (hagnaya-north): insufficient data. No connected itinerary was returned from the current mapped graph; this does not prove real-world service absence.
- **Maya → Cebu City** (maya-north): insufficient data. No connected itinerary was returned from the current mapped graph; this does not prove real-world service absence.
- **Cebu City → Samboan** (south-samboan): insufficient data. No connected itinerary was returned from the current mapped graph; this does not prove real-world service absence.
- **Samboan → Cebu City** (samboan-south): insufficient data. No connected itinerary was returned from the current mapped graph; this does not prove real-world service absence.
- **Cebu Pier 1 → Ormoc** (pier1-ormoc): insufficient data. No connected itinerary was returned from the current mapped graph; this does not prove real-world service absence.
- **Ormoc → Cebu Pier 1** (ormoc-pier1): insufficient data. No connected itinerary was returned from the current mapped graph; this does not prove real-world service absence.
- **Talisay City → SM Seaside** (talisay-seaside): insufficient data. No connected itinerary was returned from the current mapped graph; this does not prove real-world service absence.
- **SM Seaside → Talisay City** (seaside-talisay): insufficient data. No connected itinerary was returned from the current mapped graph; this does not prove real-world service absence.
- **Panglao → Talibon** (panglao-talibon): insufficient data. No connected itinerary was returned from the current mapped graph; this does not prove real-world service absence.
- **Talibon → Panglao** (talibon-panglao): insufficient data. No connected itinerary was returned from the current mapped graph; this does not prove real-world service absence.
- **Outside mapped coverage → CIT-U** (outside-coverage): correctly unavailable. correctly unavailable from current coverage data
- **Colon → IT Park** (ambiguous-colon): search resolution failure. search resolution failure; user must choose a result
- **CIT-U → Unmapped destination test fixture** (unsupported-destination): insufficient data. insufficient data; anchor is absent from dataset
- **Cebu Pier 1 → Tagbilaran** (water-no-ferry): correctly unavailable. correctly unavailable with ferry mode excluded
- **Cebu–Hilongos ferry → service window check** (scheduled-service-after-hours): correctly unavailable. correctly unavailable when the next mapped departure exceeds 24 hours

All returned transit itineraries remain **plausible but unverified** because OSM or manual data presence does not prove current operation, exact passenger direction, transfer practicality, or fare. A no-candidate result is not proof of service absence.

## Repeatable command

`npm run data:journeys` rebuilds the local graph, reruns the fixtures, and writes the CSV and this report.

# Route data quality report

Generated 2026-12-29 from the checked-in static snapshot. Source dataset timestamp: 2026-12-02T16:52:01Z (OpenStreetMap). This is structural validation, not proof that operator service is current or accurate.

## Inventory and coverage

| Field | Count | Coverage |
|---|---:|---:|
| Route direction records | 154 | 100% |
| Geometry present | 153 | 99.4% |
| Route code present | 106 | 68.8% |
| Origin and destination present | 147 | 95.5% |
| Numeric fare present | 116 | 75.3% |
| Schedule metadata present | 15 | 9.7% |
| Source URL present | 154 | 100.0% |
| Stops / places | 2727 / 186 | — |
| Duplicate IDs | 0 | Hard error count |

## Structural validation

- Invalid coordinate values: 0 (all coordinate pairs are numeric and within longitude/latitude ranges).
- Broken route stop references: 0.
- Invalid negative/non-numeric fares: 0.
- Invalid stop-distance sequences: 0.
- Geometry segments with a point-to-point gap over 25 km: 21. These are review candidates, not confirmed errors; ferries and segmented OSM geometry can span large gaps. No geometry was modified.
- Separated adjacent MultiLineString pieces: 80 gaps exceeded 0.5 km; review candidates, not confirmed errors.

Run npm run data:validate for concise output or node scripts/validate-data.mjs --json for detailed output. The validator has regression tests and separates repeated identity keys from duplicate IDs.

## Repeated identifiers investigation

Repeated mode/code/name keys: 38 groups, 76 records. All records share a groupId and have inbound/outbound labels. 32 have exactly reversed endpoint strings and are reverse-direction pair candidates. Six have endpoint/name discrepancies and remain unresolved. Different lengths and stop counts are retained because opposing directions may legitimately use different streets/stops.

| Code | Route label | Classification from stored fields | Record IDs | Stored endpoints |
|---|---|---|---|---|
| 52 | Guba-Fuente | Reverse-direction pair candidate | osm-r3171936, osm-r14140743 | inbound: Guba → Fuente<br>outbound: Fuente → Guba |
| 20A | Ayala Center-Pacific Mall | Reverse-direction pair candidate | osm-r3207109, osm-r3207166 | outbound: Ayala Center → Pacific Mall<br>inbound: Pacific Mall → Ayala Center |
| 04L | Lahug-SM Cebu | Reverse-direction pair candidate | osm-r14991302, osm-r14991303 | outbound: North Bus Terminal → JY Square Mall<br>inbound: JY Square Mall → North Bus Terminal |
| CEBRT | Cebu Bus Rapid Transit | Reverse-direction pair candidate | osm-r20586938, osm-r20586939 | outbound: IT Park → Il Corso<br>inbound: Il Corso → IT Park |
| 04M | Ayala Center-Lahug | Unresolved variant / endpoint mismatch | osm-r20587180, osm-r20587181 | inbound: JY Square Mall → Ayala Center Terminal<br>outbound: Ayala Center → Lahug |
| 01B | Sambag-Pier 1 & 2 | Reverse-direction pair candidate | osm-r20587182, osm-r20587183 | outbound: Pier 1 & 2 → Sambag 1<br>inbound: Sambag 1 → Pier 1 & 2 |
| MI-04A | Tamiya-SM City JMall | Reverse-direction pair candidate | osm-r20605538, osm-r20605539 | outbound: SM J Mall → Tamiya<br>inbound: Tamiya → SM J Mall |
| MI-04A | Tamiya-Parkmall | Unresolved variant / endpoint mismatch | osm-r20605540, osm-r20605541 | outbound: Parkmall → Tamiya<br>inbound: Tamiya → Mandaue City |
| 06B | Guadalupe-Jones-Carbon | Reverse-direction pair candidate | osm-r21142705, osm-r21142706 | outbound: Carbon Market → Guadalupe<br>inbound: Guadalupe → Carbon Market |
| 06G | Guadalupe-San Nicolas | Reverse-direction pair candidate | osm-r21142707, osm-r21142708 | outbound: San Nicolas → Guadalupe<br>inbound: Guadalupe → San Nicolas |
| 22A | Ouano (Mandaue City)-Cebu City | Unresolved variant / endpoint mismatch | osm-r21241366, osm-r21241367 | inbound: Ouano → Cathedral<br>outbound: Cebu City → Ouano |
| 09G | Basak-Colon | Reverse-direction pair candidate | osm-r21241368, osm-r21241369 | outbound: Colon → Basak<br>inbound: Basak → Colon |
| 08G | Alumnos-Colon | Reverse-direction pair candidate | osm-r21241370, osm-r21241371 | outbound: Colon → Alumnos<br>inbound: Alumnos → Colon |
| 21A | Cathedral-Pacific Mall | Reverse-direction pair candidate | osm-r21241575, osm-r21241576 | outbound: Cathedral → Pacific Mall<br>inbound: Pacific Mall → Cathedral |
| 04C | Campo Lahug-Ramos-Carbon | Reverse-direction pair candidate | osm-r21251269, osm-r21251270 | outbound: Carbon Market Unit 3 → Camp Lapu-Lapu<br>inbound: Camp Lapu-Lapu → Carbon Market Unit 3 |
| 04B | Campo Lahug-Escario-Carbon | Unresolved variant / endpoint mismatch | osm-r21251271, osm-r21251272 | outbound: Carbon Market → Lahug<br>inbound: Campo Lahug → Carbon Market |
| 03L | Mabolo-Luyo-Carbon | Reverse-direction pair candidate | osm-r21251273, osm-r21251274 | outbound: Carbon Market → Mabolo<br>inbound: Mabolo → Carbon Market |
| 13C | Talamban-Ayala-Colon | Reverse-direction pair candidate | osm-r21251275, osm-r21251276 | outbound: Colon → Talamban<br>inbound: Talamban → Colon |
| 03B | Mabolo-Fuente-Carbon | Reverse-direction pair candidate | osm-r21251277, osm-r21251278 | outbound: Carbon Market Unit 3 → Sindulan<br>inbound: Sindulan → Carbon Market Unit 3 |
| 03A | Mabolo-Carbon | Reverse-direction pair candidate | osm-r21251279, osm-r21251280 | outbound: Carbon Market → Mabolo<br>inbound: Mabolo → Carbon Market |
| 13B | Talamban-Ayala-Carbon | Reverse-direction pair candidate | osm-r21251281, osm-r21251282 | inbound: Talamban → Carbon Market<br>outbound: Carbon Market → Talamban |
| 01C | Robinsons-Colon-Sambag | Reverse-direction pair candidate | osm-r21251283, osm-r21251284 | inbound: Robinsons → Sambag<br>outbound: Sambag → Robinsons |
| 10G | Pardo-Magallanes | Reverse-direction pair candidate | osm-r21251285, osm-r21251286 | outbound: Cebu Metropolitan Cathedral → Pardo<br>inbound: Pardo → Cebu Metropolitan Cathedral |
| 02B | San Nicolas-Robinsons | Reverse-direction pair candidate | osm-r21251287, osm-r21251288 | inbound: Robinsons Galleria Cebu Maxilom Entrance → Cebu City Medical Center<br>outbound: Cebu City Medical Center → Robinsons Galleria Cebu Maxilom Entrance |
| 01K | Urgello-Parkmall via eMall, Colon, SM, City Health | Reverse-direction pair candidate | osm-r21251289, osm-r21251290 | inbound: Parkmall → Urgello<br>outbound: Urgello → Parkmall |
| 04D | Plaza Housing-Carbon via Escario, Jones | Reverse-direction pair candidate | osm-r21254495, osm-r21254496 | outbound: Carbon Market → Plaza Housing<br>inbound: Plaza Housing → Carbon Market |
| 06C | Guadalupe-Carbon via Jones, B. Rodriguez, Englis | Unresolved variant / endpoint mismatch | osm-r21265626, osm-r21265627 | outbound: Carbon Market → Guadalupe<br>inbound: Guadalupe Church → Carbon Market Unit 3 |
| 10M | Bulacao-Pardo-SM Cebu | Reverse-direction pair candidate | osm-r21267095, osm-r21267096 | outbound: SM City Cebu → Bulacao<br>inbound: Bulacao → SM City Cebu |
| 10H | Bulacao-Pardo-North Reclamation | Reverse-direction pair candidate | osm-r21267097, osm-r21267098 | outbound: North Reclamation → Bulacao<br>inbound: Bulacao → North Reclamation |
| 10F | Bulacao-Colon | Reverse-direction pair candidate | osm-r21267099, osm-r21267100 | outbound: Colon → Bulacao<br>inbound: Bulacao → Colon |
| 09F | Pardo-Colon | Reverse-direction pair candidate | osm-r21267101, osm-r21267102 | outbound: Colon → Pardo<br>inbound: Pardo → Colon |
| 09C | Pardo-Carbon | Reverse-direction pair candidate | osm-r21267103, osm-r21267104 | outbound: Carbon Market → Pardo<br>inbound: Pardo → Carbon Market |
| 07B | Banawa-Carbon via Capitol, Jones | Reverse-direction pair candidate | osm-r21267105, osm-r21267106 | outbound: Carbon Market → Banawa<br>inbound: Banawa → Carbon Market |
| 03Q | Ayala Center-SM City Cebu | Unresolved variant / endpoint mismatch | osm-r21267107, osm-r21267108 | outbound: SM City Cebu PUJ Terminal → Ayala Center Terminal<br>inbound: Ayala Center → SM City Cebu |
| 06H | Guadalupe-SM City Cebu | Reverse-direction pair candidate | osm-r21267109, osm-r21267110 | outbound: SM City Cebu → Guadalupe<br>inbound: Guadalupe → SM City Cebu |
| 06F | Guadalupe-Magallanes | Reverse-direction pair candidate | osm-r21267111, osm-r21267112 | outbound: Magallanes → Guadalupe<br>inbound: Guadalupe → Magallanes |
| 11A | Inayawan-Colon | Reverse-direction pair candidate | osm-r21363724, osm-r21363725 | outbound: Colon → Inayawan<br>inbound: Inayawan → Colon |
| 01Kx | SM Seaside-Parkmall via Urgello | Reverse-direction pair candidate | osm-r21452000, osm-r21452001 | outbound: SM Seaside → Parkmall<br>inbound: Parkmall → SM Seaside |

“Reverse-direction pair candidate” is structural evidence only, not independent service verification. Unresolved records must not be merged without authoritative evidence.

## Official-source verification status

No route was independently verified against a current LTFRB Region VII, DOTr, Cebu City/municipal office, or operator publication in this run. Local DNS lookups for npm, OSM tiles, and government domains failed with ENOTFOUND. External pages found were non-government travel guides and were not used to change records. No source dates, fares, schedules, coordinates, or route paths were fabricated or overwritten.

## Missing fields

Missing codes/endpoints/fare/schedule data are preserved. The static schema does not distinguish “not applicable” from “unknown” for every optional field; null means unknown/unmapped in current data. Missing schedule metadata does not mean no service. Fare values may be estimates based on mode rules and are not confirmed fares.

## Scenario coverage limitation

Planner smoke checks use static OSM geometry, estimated speeds/fares, and inferred reverse patterns. Source-name matching can be ambiguous. These results are not commuter recommendations or field validation. Requested scenarios need reliable place resolution and on-the-ground/source review before being rated as usable.

## Static planner scenario smoke test

Run 2026-12-29 through the in-process route planner using exact matching names in the current local place/landmark/stop data. All eight requested origin/destination pairs resolved to an anchor pair and returned three planner candidates. This validates only that the planner produces output; it does not establish real-world correctness.

| Scenario | Resolved anchors | First option duration | Transfers | Walking | Fare display | Ride records |
|---|---|---:|---:|---:|---|---|
| CIT-U → Ayala Center Cebu | Cebu Institute of Technology - University → Ayala Center Cebu | 39 min (estimate) | 1 | 643 m | PHP 28 (planner estimate) | 09C → 13B |
| CIT-U → SM City Cebu | Cebu Institute of Technology - University → SM City Cebu | 33 min (estimate) | 0 | 516 m | PHP 15.75 (planner estimate) | 10H |
| CIT-U → Cebu IT Park | Cebu Institute of Technology - University → Cebu IT Park Transport Terminal | 48 min (estimate) | 0 | 307 m | PHP 33.25 (planner estimate) | CEBRT |
| Colon Street → Cebu IT Park | Colon → Cebu IT Park Transport Terminal | 97 min (estimate) | 1 | 957 m | PHP 27.25 (planner estimate) | Ceres Tours: Bacolod City - Cebu City via Don Salvador Benedicto, San Carlos City, Toledo City → CEBRT |
| Fuente Osmeña → SM Seaside City Cebu | Fuente → SM Seaside City Cebu | 28 min (estimate) | 0 | 235 m | PHP 18 (planner estimate) | CEBRT |
| Cebu South Bus Terminal → Cebu North Bus Terminal | Cebu South Bus Terminal → Cebu North Bus Terminal | 24 min (estimate) | 0 | 144 m | PHP 14.25 (planner estimate) | 10H |
| Mandaue City → Cebu City | Mandaue City College → Cebu City Hall | 51 min (estimate) | 0 | 1110 m | PHP 20.5 (planner estimate) | 22D |
| Cebu City → Lapu-Lapu City | Cebu City Hall → Lapu-lapu City Hall Extension Office | 137 min (estimate) | 1 | 601 m | PHP 53.5 (planner estimate) | 21A → 23 |

**Manual-review flag:** Colon Street → Cebu IT Park returned a first option containing a Ceres Tours Bacolod–Cebu route plus CEBRT, with a 97-minute estimated duration. This is suspicious for a local trip and needs planner/data investigation before commuter recommendations. The other scenarios also remain unverified: anchor matching may be imperfect, direction/boarding details were not checked against operators, and all time/fare values are model estimates. Full candidate details are reproducible with `npm run data:scenarios -- --json`.

## Severity classification of validator findings

The 161 review findings are grouped by evidence and impact. These labels do not mean the underlying routes are wrong; absent official service records, many are completeness flags.

| Severity | Count | Finding types | Action |
|---|---:|---|---|
| Critical | 0 | No duplicate IDs, invalid coordinates, broken stop references, invalid fares, or invalid stop-distance order | None observed by structural checks |
| High | 1 | Route with missing geometry | Preserve and keep it out of geometry-based routing |
| Medium | 28 | 7 missing endpoint pairs; 14 routes with >25 km consecutive geometry jumps; 6 unresolved repeated-label pairs; 1 direction-pair gap | Manual review against route source and operator/agency evidence |
| Low | 100 | 20 missing codes; 80 separated MultiLineString component gaps | Retain; assess whether missing values are applicable and whether segments are intentional |
| Informational | 32 | Repeated identity pairs with opposite direction labels and exactly reversed endpoint strings | Candidate direction pairs only; no automatic merge |
| **Total** | **161** | Includes the 38 repeated identity groups split into 32 informational + 6 medium | — |

The 21 large coordinate jumps occur in 14 route records; jumps may be valid ferry segments. The 80 disconnected-component findings can also be legitimate MultiLineString structure. They remain uncorrected without source evidence.

## Follow-up status (2026-12-30)

The data validator was rerun after the browser and search work: **154 routes, 0 structural errors, 161 review items**, with 38 repeated identity keys affecting 76 records. Geometry is present on 153/154 records; no invalid coordinate pair, broken stop reference, invalid fare value, or invalid stop order was found by the structural checks. The current repeat groups, geometry gaps, missing fields, and large coordinate jumps remain review findings rather than proven defects.

No route records were merged, deleted, assigned new coordinates, given invented fares/schedules, or marked independently verified. The local search aliases added this phase resolve to existing dataset records and do not modify transportation data. Independent verification remains **unconfirmed for all 154 records**: existing OpenStreetMap provenance and dataset dates are not equivalent to current LTFRB, DOTr, local-government, or operator confirmation. Numeric fares and planner times remain modeled or source-tagged estimates as documented; do not market them as current official values.

The most relevant current routing examples remain in `SCENARIO_TEST_REPORT.md`: the suspicious Colon recommendation is corrected at the explicit downtown Colon Obelisk anchor, while Talisay City Hall → SM Seaside and bare Colon → IT Park return no candidate. The high-transfer Tagbilaran → IT Park output also remains suspicious. These are coverage/ambiguity findings, not claims about actual service absence.

## Geometry audit follow-up (2026-12-30)

The separate segment-aware audit in [`ROUTE_GEOMETRY_AUDIT.md`](ROUTE_GEOMETRY_AUDIT.md) reproduces **20 records with disconnected geometry, 57 minimal component separations, 41 over 10 m**, and one route without geometry. It measures interior segment-to-segment closest points, rather than comparing only component endpoints. The route-by-route evidence is in [`ROUTE_GEOMETRY_RESULTS.csv`](ROUTE_GEOMETRY_RESULTS.csv).

The repeated component gaps on Ceres via Toledo/Escalante, Bachelor Tours Tubigon–Surigao, jeepneys 25, 12G, 12I, 21D odd/even, 17C and 44 remain unresolved structural findings. No reliable operator geometry or source-backed land/ferry connections were available, so no coordinates were changed or gaps joined. OceanJet Cebu–Tagbilaran remains without geometry. Geometry presence or connectedness does not establish current service, road alignment, or passenger boarding permission. The separate audit found **0 `jeep_modern` route records**; the disabled filter is a coverage statement, not evidence of no modern jeepney service in Cebu.
## Deployment and visual refinement follow-up (2026-12-30)

No transportation records were edited in this UI and deployment pass. Validation remains 154 routes, 0 structural errors, and 161 review items. The current app still has not been independently verified against live official operator records. No new fare, timetable, or service-status claims were introduced.
## Current deployment note (2026-12-30)

The Pages release and production map checks do not validate service truth. No route records or fare/schedule values changed in this phase. Counts remain 154 routes, 0 structural errors, and 161 review items; independent route verification remains outstanding.

## Local design refinement follow-up (2026-12-30)

No route records, fare values, schedule values, service statuses, or routing rules changed in the local product-design refinement. Validation remains **154 routes, 0 structural errors, 161 review findings**. The 38 repeated identity keys (76 records), geometry and source review flags, and absent independent official verification remain open. The current interface makes mapped / unconfirmed service status and unavailable fare information more scannable, but this presentation does not increase underlying evidence quality. See [`DESIGN_AUDIT.md`](DESIGN_AUDIT.md).

## Phase 4 current validation reconciliation (2026-12-31)

A fresh `npm run data:validate` reports **154 records, 0 structural errors, and 132 review items**. The historical `ROUTE_REVIEW_REGISTRY.csv` retains 168 findings: 55 reclassified because array-adjacency overstates the nearest full-segment gap, 32 still open with components over 500 m apart, and 81 other open findings. The older “113 open” figure is those 32 + 81. This registry count, current validator count, prior 161 count, and 520 map-rendering findings use different rules and overlap; they are not totals to add together. No source geometry, route record, stop, fare, or schedule was changed in this phase.

Current mode coverage is 101 traditional jeepney, 6 city bus, 18 provincial bus, and 29 ferry records; no separate modern-jeepney record exists. Geometry is present on 153/154, numeric/formula fare on 116/154, and schedule metadata on 15/154. None of these coverage counts independently verifies operating service or current route accuracy.

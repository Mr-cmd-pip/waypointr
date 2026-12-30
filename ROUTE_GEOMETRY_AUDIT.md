# WayPointr route geometry audit

**Audit date:** 2026-12-30  
**Dataset:** local checkout at `ee374c8` plus this un-deployed work  
**Scope:** all 154 route records in `public/data/routes.json`; 153 contain geometry. The CSV has one row per stored route record/direction, including records with no geometry.

## Summary

The independent findings were reproduced using a component-to-component nearest-distance audit. At a 0.1 m numerical threshold, **20 records have disconnected geometry**, containing **57 component separations**. **41 separations exceed 10 m**. The other 16 are close joins of 0.1–10 m. Among the 153 records with geometry, 133 have no measured component separation above the numerical threshold. One ferry record, OceanJet Cebu–Tagbilaran, has no geometry.

| Mode as stored | Records |
|---|---:|
| Traditional jeepney | 101 |
| Modern jeepney | 0 |
| City bus | 6 |
| Provincial bus | 18 |
| Ferry | 29 |
| **Total** | **154** |

The full route-by-route evidence, including component count, component separation count, largest gap, stop-to-route distance, duplicate coordinates/segments, source URL, and recommended follow-up is [`ROUTE_GEOMETRY_RESULTS.csv`](ROUTE_GEOMETRY_RESULTS.csv).

## Measurement method

For each pair of geometry components, the audit compares every segment pair in a local equirectangular projection. It checks segment intersections and endpoint-to-segment distances, so the shortest point can be in the middle of either segment; it does not compare only component endpoints. A component-level minimum spanning tree counts the smallest set of joins needed to connect a route’s components, avoiding a count for every distant pair. Separations below 0.1 m are treated as numerical/coordinate contact. This is a structural check, not proof that an actual transit vehicle follows the line.

Stop-to-route distance is the minimum point-to-segment distance from each referenced stop to any component; the CSV reports the maximum across the route’s stops. Exact repeated vertices and duplicate segments (including reversed segment duplicates) are counted separately. The validator does not have a land/sea polygon model or current operator route geometry, so it cannot establish that a line crosses water, buildings, or the correct road.

## Priority findings reproduced

| Route | Measured result | Interpretation and disposition |
|---|---:|---|
| Ceres Cebu–Bacolod via Toledo | 1,381.2 m | Strong structural gap. Could reflect an omitted port/sea transfer or missing relation pieces; neither is established by this geometry. Do not bridge. |
| Bachelor Tubigon–Surigao | 613.3 m | Structural gap; cause unresolved. Do not bridge. |
| Jeepney 25 | 453.5 m | Structural gap; likely relation/geometry completeness issue, but street connection is not independently proven. |
| Jeepney 12G | 203.3 m (also 11.9 m) | Structural gap; do not infer the connecting streets. |
| Jeepney 12I | 203.3 m | Structural gap; do not infer the connecting streets. |
| Jeepney 21D Odd / Even | 146.0 m each | Both variants contain separations; odd/even labels do not establish a valid path between components. |
| Ceres via Escalante, Cebu→Bacolod | 139.9 m (also 114.8 m) | Structural gaps; possible port/route-relation omissions remain unverified. |
| Ceres via Escalante, Bacolod→Cebu | 114.8 m | Structural gap in the reverse record too. |
| Jeepney 17C | 83.5 m (also 13.9 m) | Structural gaps; route/branch intent requires source review. |
| Jeepney 44 | 68.3 m | Structural gap; no unsourced connection added. |
| OceanJet Cebu–Tagbilaran | No geometry | The operator’s current advisories list Cebu–Tagbilaran trips in both directions, but do not publish a route corridor suitable for geometry. The record remains unmapped. [OceanJet advisories](https://www.oceanjet.net/travel-advisories). |

Largest measured stop-to-route distance among the listed connected-geometry priorities is small (sub-metre for the jeepney gaps and Toledo Ceres record); the inbound Escalante Ceres record is about 13.3 m. That says the referenced stops lie near some part of a route geometry, not that component order or service is correct.

## Classification of gaps

- **Potential inter-island / terminal transition, unresolved:** Toledo and Escalante Ceres services and the multi-leg Bachelor Tours relation have names/stops that suggest ports or inter-island travel. A gap is not itself evidence of a ferry ride, and the bus geometry must not be joined across water. Keep as manual review until operator/port data identifies the leg.
- **Potential relation split, branch, or route defect:** the jeepney gaps (including 25, 12G, 12I, both 21D variants, 17C, and 44) could be disconnected OSM ways, intentional branches, or a missing path. Geometry plus endpoints alone cannot distinguish these. They remain unresolved.
- **Near component joins (0.1–10 m):** these may be digitization seams or small disconnected pieces; they are retained and counted, not silently snapped.
- **Ferry geometry:** existing ferry geometries are not automatically defects because routes may cross water. They still need corridor/operator validation. The OceanJet route has no shape; no straight line was fabricated.
- **Confirmed genuine geometry defects:** none could be proven from the available dataset and accessible sources. No route geometry was modified.

## Direction records

The following requested services have only one mapped direction (`reverseMapped:false`): MY01, MY02, 23D, 44, 45, 12I, and Mactan Cebu International Airport Authority. Default route detail now chooses the stored mapped direction. An explicitly opened synthetic opposite direction is labeled unverified and displays no reversed route line or stop markers. Planner legs that use assumed reverse service retain an “assumed” warning and no longer draw the opposite geometry as a confirmed path.

For records marked `direction: both`, the underlying single relation is still a shared, approximate direction source; this is not equivalent to separately surveyed inbound/outbound paths.

## Transportation classification

The current dataset contains no `jeep_modern` records. The OSM transform already checks route/name/operator/brand text for modern-vehicle terms, while the current `data/overrides.json` modern-vehicle entry is a fare rule, not a route classification. No local route record has reliable operator/service evidence that justifies changing its mode. The route browser disables the Modern jeepney filter and explains that no records are classified that way in this dataset. This is a data-coverage statement, not proof that Cebu has no modern jeepney services.

## Corrections and follow-up

No road path or ferry corridor was added or snapped. There is no source-backed geometry correction in this audit. This preserves the source route records and avoids inventing connections. The reusable `npm run data:geometry` script writes the CSV. Existing structural validation remains 154 routes, 0 structural errors, and 161 general review items.

Highest-value next data work is to compare route IDs/stop order against dated LTFRB Region VII / local government route documents and operator route sheets, then record a source-backed override in `data/overrides.json` or update the transformation pipeline. Until that is available, every OSM path remains unverified for current passenger service.

## Current local integrity and rendering pass

The structural audit was rerun against the current local files on 2026-12-30:

- 154 route records; 101 grouped directory lines.
- 153 records have usable geometry; 1 (OceanJet Cebu–Tagbilaran) has none.
- 27 records contain multiple geometry components.
- 20 records contain a measured component separation; the minimum-spanning-tree method finds 57 separations, 41 over 10 m.
- 133 geometry-bearing records have no separation above 0.1 m. This is a connectivity result, not a real-world accuracy assertion.
- 38 normalized mode/code/name keys contain 76 records. Each currently has one inbound and one outbound record; direction pairing does not establish that either path is complete or correct.
- The 04D data has three stable group IDs: Escario/Jones has inbound and outbound records; Ramos and Magallanes are separate outbound variants. The map hit chooser now deduplicates by stable record ID instead of collapsing same-label records.
- The 12L record has 17 geometry components, 53 route stop records, and 43 unique stop coordinates. No coordinate is changed in the data file.

The enhanced `scripts/audit-map-integrity.mjs` produced 174 geometry/alignment findings. It also merged the validator’s 161 review rules into per-route rows and added 38 missing fare and 139 missing schedule notices. The final `ROUTE_DATA_REVIEW.csv` contains 639 data rows: 549 findings (0 Critical, 53 High, 157 Medium, 0 Low, 339 Informational) and 90 route records with no structural geometry finding. The validator’s 161 count remains its rule-trigger count; splitting repeated identity groups into both route records makes the exported finding rows larger.

## Source-backed correction status

No route geometry, ferry corridor, endpoint, or stop coordinate was corrected. OSM relation URLs are retained as dataset provenance, but they do not independently verify the current operator path or boarding permission. The 1,382 m Toledo Ceres, 613 m Bachelor Tours, jeepney component gaps, and missing OceanJet path remain open. No straight-line bridges were added. Land/water, building, and road-network overlay checks remain unverified because this pass did not have a licensed/local authoritative road and hydrography reference layer.

The six stop-to-route cases were independently recalculated using point-to-segment distances in meters: APM Mall 443.1 m, Il Corso BRT Terminal 175.3 m, Cebu Pier 1 151.8 m, Cebu Pier 3 60.4 m, 02B/Pier 3 52.0 m, and Santa Fe–Medellin unnamed stop 51.5 m. Thresholds are 50 m for urban road modes/ferries and 100 m for provincial bus. These are review flags, not coordinate correction instructions; port entrance, berth and terminal building distinctions are still unresolved.

The current `ROUTE_GEOMETRY_RESULTS.csv` has one row per route record and now labels rendering status as “not individually runtime-verified” instead of implying every route had previously been rendered. The per-route CSV also carries source verification caveats.

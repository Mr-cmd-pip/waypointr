# 12L route audit and repair

**Scope:** `osm-r3169782` / `g-3169782`, route 12L. Local-only work based on the existing WayPointr implementation. No deployment was performed.

## Findings

The route is an OpenStreetMap PTv1 relation named `Jeepney 12L: Ayala - Escario- Labangon`. The source relation has 132 way members: 78 `forward`, 41 `backward`, and 13 without a role. It has no mapped stop/platform members. PTv1 `forward` and `backward` describe the role of each road way in the relation; the relation does not provide two ordered passenger stop sequences. Treating its relation-level `direction: both` as outbound and inbound passenger trips caused the UI and planner to reverse an unsequenced list of sampled points.

Sources: [OSM relation 3169782](https://www.openstreetmap.org/relation/3169782), [OSM route relation member roles](https://wiki.openstreetmap.org/wiki/Relation:route). OSM geometry and tagging are community-mapped data, not independent confirmation of current service or boarding practice.

## Changes made

- PTv1 route geometry is reordered into continuous trails using exact shared way endpoints. The transform does not snap coordinates or create straight connectors. Branches remain distinct trails and disconnected ways stay separate.
- Route 12L and other PTv1 routes with derived pickup samples show one combined overview. The UI no longer offers a synthetic outbound/inbound toggle or directional arrows for that geometry.
- PTv1 routes represented only by derived pickup samples are not used as confirmed trip-planner ride patterns. The planner can still use routes with actual mapped stop data under its existing rules.
- Repeated exact pickup coordinates are grouped for the 12L list. The UI labels sampled points as approximate and explicitly says they are not confirmed stops or ordered directions.
- Route length is described as total mapped relation geometry, not one direction. Fare details remain available but are collapsed; the summary does not calculate a trip fare from the unverified route length.
- Route directory endpoints for `direction: both` are shown neutrally with `/` instead of a directional arrow.

## Geometry and pickup statistics

| Measure | Before | After |
|---|---:|---:|
| Stored geometry trails | 17 | 7 |
| Source way members | 132 | 132 preserved |
| Source way-graph connected components | — | 1 |
| Source mapped length | — | 14,240.58 m |
| Reconstructed length before simplification | — | 14,240.58 m (no added length) |
| Generated pickup entries | 53 | 43 |
| Unique pickup coordinates | 43 | 39 |
| Fare/direction-specific route distance | unavailable | still unavailable |

The previous 527–991 m values measured gaps between consecutive stored geometry components. They did not measure the shortest distance between the underlying relation ways. Inspection of all 132 current cached way members shows one connected endpoint network. Reordering therefore resolves member-list fragmentation without inventing connectors. The resulting seven MapLibre trails include genuine branches/loops; seven GeoJSON lines do not mean seven disconnected services. Simplification and coordinate rounding remain display processing, not a claim that each road path was independently surveyed.

`14.2 km` is the rounded sum of mapped relation way geometry (14,240.58 m). With mixed way roles and no independent direction sequences, this cannot be stated as one-way distance or a verified round-trip distance. Fare remains a rule estimate sourced from existing news references; an official current LTFRB fare matrix was not independently retrieved in this pass.

## Route detail and map screenshots

Actual screenshots were captured with a Chromium WebGL2 browser against the deployed baseline before changes, and against the local production preview after the data/UI changes:

| Zoom | Before | After |
|---:|---|---|
| 9 | [before](artifacts/screenshots/before/12L/zoom-9.png) | [after](artifacts/screenshots/after/12L/zoom-9.png) |
| 11 | [before](artifacts/screenshots/before/12L/zoom-11.png) | [after](artifacts/screenshots/after/12L/zoom-11.png) |
| 13 | [before](artifacts/screenshots/before/12L/zoom-13.png) | [after](artifacts/screenshots/after/12L/zoom-13.png) |
| 15 | [before](artifacts/screenshots/before/12L/zoom-15.png) | [after](artifacts/screenshots/after/12L/zoom-15.png) |
| 17 | [before](artifacts/screenshots/before/12L/zoom-17.png) | [after](artifacts/screenshots/after/12L/zoom-17.png) |
| 19 | [before](artifacts/screenshots/before/12L/zoom-19.png) | [after](artifacts/screenshots/after/12L/zoom-19.png) |

Visual review of zooms 15 and 17 confirms the new neutral route title, combined-overview warning, collapsed fare source, geometry-distance qualifier, unique approximate pickup section, and a distinct focused pickup marker. The red selected line remains visible through close zooms. Screenshots are observation artifacts, not proof of current service accuracy.

## Other records using the same processing path

The same exact-endpoint PTv1 transform is applied to other eligible relations. Five affected PTv1/derived records in the current output are 12L (`osm-r3169782`), 17B (`osm-r3177015`), 12G (`osm-r3203041`), 17C (`osm-r3203945`), and 17D (`osm-r3204007`). Their route views no longer invent directional choices from derived samples; their maps use topology-reordered geometry. Their actual service paths and direction-specific boarding instructions remain unverified.

## Verification

- `npm run data:build` completed from the cached source snapshot: 154 routes, 2,696 stops, 186 places, 4,011 landmarks (OSM base timestamp `2026-12-02T16:52:01Z`). Only the five PTv1 route records above changed in the route array; stops and place-route associations changed as a consequence of regenerated derived samples.
- `npm run typecheck` passed.
- `npm run lint` passed.
- `npm run data:validate` passed with 0 errors; it reported 168 review items across all data.
- `npm run data:geometry` passed and regenerated `ROUTE_GEOMETRY_RESULTS.csv`; 154 routes, 20 records with component separations, 56 separation measurements, 41 over 10 m, and one route with missing geometry. 12L reports 7 trails, no structural separation, and 0.7 m maximum derived-stop distance.
- Full unit suite passed: **156 tests across 20 files**. Regressions cover exact-endpoint stitching, disconnected inputs, branches, generated 12L geometry/pickup counts, neutral direction display, arrow eligibility, and exclusion of unsequenced PTv1 derived samples from trip planning.
- Typecheck, lint, data validation, data geometry audit, scenario smoke audit, and production build passed. Scenario audit returned candidates in **29/32** cases with **31/32** anchors resolved; the stricter graph intentionally no longer boards the five derived-only PTv1 route records.
- Chromium route-detail Playwright regression passed with WebGL2 in a local production preview.
- Live Chromium/WebGL2 route test passed at each zoom band **6 through 19** while zooming outward from the fit and back inward. It confirmed the selected route ID and rendered route features. The test captured screenshots at zooms **9, 11, 13, 15, 17, and 19**. Firefox and WebKit were not run for this focused live-render test.
- Full Playwright suite passed **75 tests**, with **9 skipped** across Chromium, Firefox, and WebKit. The skipped cases are opt-in live map integration tests.
- A first live zoom attempt timed out because it sampled MapLibre before its camera transition settled. The test now waits for the native control transition; the final all-zoom run passed. No application map-render timeout occurred in the final run.

## Remaining uncertainty

- No authoritative source in this pass establishes separate 12L outbound and inbound passenger paths, exact stopping points, route-specific distance, or a current operator timetable.
- The relation’s member ordering and generated samples do not support a stop-by-stop travel timeline. WayPointr now discloses this instead of presenting a reversed list as a direction.
- Exact endpoint connectivity validates OSM relation structure only. It does not independently prove that every street segment is currently served, legal for the vehicle, or used in the advertised direction.
- Street-level imagery/manual road-by-road review was not completed. Do not interpret the connected topology or rendered line as proof of field accuracy.

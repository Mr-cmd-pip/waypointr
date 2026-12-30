# WayPointr map, geometry and zoom audit

**Audit date:** 2026-12-30
**Local starting commit:** `66b508c`
**Deployment:** `https://mr-cmd-pip.github.io/waypointr/` (published commit `eb5410afa258507458cc271528cafb06686167d9`; Pages deployment and production live smoke passed)
**Scope:** MapLibre route rendering, all stored route records, stop-to-route proximity, stable route selection, zoom behavior and browser evidence.

## Executive summary

The initial baseline was the prior deployed build. After the audit, commit `eb5410afa258507458cc271528cafb06686167d9` was published. The live HTML now references `index-qiC9zYVo.js` / `index-aJ0ZdTWo.css`, matching the audited local production build. Deployed and local route data have identical SHA-256 (`7ca3d91dc8c99ce43b1225d24022fabeea268c4fc8cacfbac35af69ce76ffb70`). GitHub Pages deployment passed, and production live-map Playwright passed 6/6.

The audit confirmed structural defects and uncertainty in the route data but did not find reliable source geometry that would justify changing routes or stop coordinates. The most consequential corrections are rendering-side: stop points are deduplicated by exact coordinate only in the render source, selected route lines are no longer painted a second time in the dim directory layer, and route selection hits preserve distinct records even when route codes/labels match.

MapLibre/WebGL2 behavior was exercised with live OpenFreeMap style, glyphs and tiles in Chromium, Firefox and WebKit. The local live suite passed 6/6; production’s existing live-map smoke passed 3/3. Full deterministic Playwright passed 72, failed 0, skipped 6. No skip is presented as a visual pass.

## Baseline observations

- The app’s clean default map behavior was already in place; no route layer is added without route selection or a trip result.
- Route detail sent the selected record into both the directory source and highlight source. Both line layers painted, making the selected route heavier than necessary.
- Map hit testing collapsed hits by visible label, which could make separate route records indistinguishable. The popup only rendered the first 12 and then told people to zoom to narrow results.
- The selected-stop circle layer rendered every point, including repeated exact coordinates. Route 12L has 53 stored derived pickup entries and 43 unique coordinates, so 10 entries duplicate another coordinate.
- HTML place-marker collision visibility was only recalculated on zoom end, not after a pan or a resize.
- One map removal callback referenced an undeclared `timer`; that stale callback has been removed.
- Route geometry totals from the current local and deployed data are 154 records, 101 grouped directory lines, 153 with geometry, 27 with multiple components, and one missing geometry.

## Implemented changes

1. Suppress the secondary route line while a route or trip is selected. The transparent route hit layer remains available.
2. Put route metadata (stable ID, code, name, endpoints, direction, operator and mode) into map feature properties. Deduplicate hit features by stable record ID and present all matches in a keyboard-operable, scrollable chooser.
3. Split verified stop symbols from inferred pickup symbols. Use collision-aware placement through zoom 16; prioritize selected route stops at street zoom. Deduplicate exact coordinate duplicates in the display source only, preferring a verified/non-derived stop at an identical position.
4. Recalculate place-marker collision positions after camera movement and map resize. Interpolate marker opacity and size with zoom, respect reduced motion, and raise focused overlapping place markers without changing their geographic coordinates.
5. Retain route selection and geometry source across zoom changes. Fit Route remains the explicit way to restore a complete route in view after zooming or panning away.
6. Add a reusable meter-based point-to-polyline and component-gap validator and a route-by-route review CSV. It does not modify canonical data.

No route geometry, route service status, stop, fare, schedule or transportation mode was changed.

## Data and integrity results

| Check | Current measured result | Interpretation |
|---|---:|---|
| Individual route records | 154 | All records audited by the script |
| Grouped directory lines | 101 | Multiple stored direction records can share a line/group |
| Records with usable geometry | 153/154 | OceanJet Cebu–Tagbilaran has no geometry |
| Multi-component records | 27 | MultiLineString is not itself treated as an error |
| Records with measured component separations | 20 | Component-to-component minimum uses line interiors, not only endpoints |
| MST component separations | 57 | 41 exceed 10 m; 16 are 0.1–10 m |
| Geometry-bearing records with no separation >0.1 m | 133 | Structural continuity only, not route truth |
| Route codes present | 106/154 | Missing codes remain flagged; no inferred code was added |
| Records with both endpoints | 147/154 | Seven need endpoint information/review |
| Numeric fare amounts | 116/154 | Missing fare is not treated as zero; 38 records flagged as unavailable where no fare text exists |
| Schedule metadata | 15/154 | 139 records have no schedule metadata; service hours are not inferred |
| Route source URLs | 154/154 | Provenance URL presence does not independently verify current service |
| Mode/code/name repeated keys | 38 keys / 76 records | Current records form inbound/outbound direction pairs; path validity is not proven by the labels |
| 12L route stop records / unique coordinates | 53 / 43 | Ten repeated coordinate occurrences; rendering source now contains 43 points |
| Stop points over mode-specific review thresholds | 6 | All remain uncorrected pending evidence |
| Modern jeepney records | 0 | No reclassification was supported by the data |

The route review CSV contains 639 route/finding rows: 549 findings (0 Critical, 53 High, 157 Medium, 0 Low and 339 Informational) plus 90 rows stating that no structural geometry finding was detected. Its 174 geometry/alignment findings are accompanied by the existing validator’s 161 review rules (expanded into per-route rows for repeated identities) and field-presence notes for fares and schedules. The validator summary remains 161 rules; row expansion is not a change in its count.

The six stop-distance findings were reproduced: APM Mall/Ceres Hagnaya 443.1 m, Il Corso BRT Terminal 175.3 m, Cebu Pier 1/Lite Shipping 151.8 m, Cebu Pier 3/Metro Ferry 60.4 m, 02B/Pier 3 52.0 m, and the Santa Fe–Medellin unnamed stop 51.5 m. Distances are to the nearest route segment interior, in meters. A port entrance, terminal building and ferry berth can be distinct points, so these remain review findings rather than snapped coordinates.

The requested named gaps—including Ceres via Toledo (~1,381 m), Bachelor Tours (~613 m), 25 (~454 m), 12G/12I (~203 m), 21D even/odd (~146 m), Ceres via Escalante (~115–140 m), 17C (~84 m), and 44 (~68 m)—remain unresolved. The records’ geometry sources do not prove how to bridge these gaps. OceanJet has no shape; no sailing line was fabricated. There is no land/water/building reference dataset in this audit, so crossing/building and actual-road accuracy is unverified.

## Browser and zoom results

| Test group | Browser engines | Result | Scope |
|---|---|---:|---|
| Deterministic Playwright suite | Chromium, Firefox, WebKit | 72 passed, 0 failed, 6 skipped | Full app regression suite; selected all geometry-bearing records; fallbacks, navigation, accessibility, viewports and route behavior |
| Local live map suite | Chromium, Firefox, WebKit | 6 passed, 0 failed | Real OpenFreeMap style/glyph/tile requests; clean default, route select/clear, 12L marker and route switch |
| Deployed map baseline smoke | Chromium, Firefox, WebKit | 3 passed, 0 failed | Read-only production URL map load/select/clear check |
| MY01 zoom interaction | Chromium, Firefox, WebKit | Included in deterministic suite | Controls exercised at target zooms 6–19 including 11.3, 12.5, 13.5 and 15.5; selected source/component identity persists |

The 6 deterministic skips were opt-in live or explicit deployed-URL cases. The live 12L run used actual WebGL2 in all three engines. At exact z=19, the latest live run rendered 0 selected stop symbols in Chromium, 1 in Firefox at z=18.99, and 0 in WebKit. Only the 43 unique marker coordinates within the current viewport can render; the route-fit view is the whole-route reference. The test separately confirms 53 records, 43 unique marker coordinates and preserved route identity. This is viewport-aware evidence, not a claim that all stops are simultaneously visible.

The deployed map smoke was also run directly against the public URL and passed 3/3. This is baseline verification of the deployed application, not verification that the new local symbols have been deployed.

The default map, selected 13C, selected 12L route-fit, 12L z=19 and cleared states are captured in `artifacts/screenshots/before/` and `artifacts/screenshots/after/map-audit/`. The same 13C selected state provides a visual comparison: the baseline draws many outlined circles at sampled pickup coordinates, while the updated view uses smaller collision-managed points and a single emphasized line. These screenshots are browser evidence, not proof of route correctness.

## Performance and accessibility

| Bundle | Previous local build | Current local build |
|---|---:|---:|
| MapView lazy chunk | 19.71 kB / 6.46 kB gzip | 22.63 kB / 7.06 kB gzip |
| Main application JS | 324.24 kB / 101.77 kB gzip | 324.24 kB / 101.77 kB gzip |
| MapLibre JS | 1,105.87 kB / 302.74 kB gzip | 1,105.87 kB / 302.74 kB gzip |

Lighthouse did not run for this pass. The existing runner imports an undeclared/missing `lighthouse` package; one npm install attempt failed at DNS resolution (`ENOTFOUND registry.npmjs.org`). Historical CI results were Performance 71, Accessibility 100, Best Practices 100, SEO 92 and are not treated as current scores. The deterministic Playwright suite’s axe checks passed, but this does not replace a new Lighthouse performance audit.

## Unresolved issues and readiness

- All route geometry and service operation remain independently unverified, including OSM-backed entries. No official operator route geometry was available to correct the disconnections.
- OceanJet geometry, unresolved component joins, terminal/berth alignment, stop order on PTv1 routes and any path crossing water/buildings need authoritative source review.
- Route selection and zoom render coverage are broad, but a live map click point containing more than 12 unique matching route records was not identified. The selector no longer truncates and stable-ID logic is unit-tested.
- Mobile actual-map pinch/orientation interaction at all requested viewport widths and the 2560 px wide-screen map render were not exercised in this run.
- Current post-change Lighthouse scores are unavailable.

The map renderer is in better shape and the web app regression suite is green, but transportation accuracy and performance evidence remain incomplete. The audited renderer is deployed. Production readiness is still not established because transportation geometry and service data remain independently unverified. Screenshots remain local audit artifacts.

## Deliverables

- [`ROUTE_GEOMETRY_AUDIT.md`](ROUTE_GEOMETRY_AUDIT.md)
- [`STOP_ALIGNMENT_AUDIT.md`](STOP_ALIGNMENT_AUDIT.md)
- [`ZOOM_CONSISTENCY_REPORT.md`](ZOOM_CONSISTENCY_REPORT.md)
- [`ROUTE_DATA_REVIEW.csv`](ROUTE_DATA_REVIEW.csv)
- [`ROUTE_GEOMETRY_RESULTS.csv`](ROUTE_GEOMETRY_RESULTS.csv)
- [`MAP_RENDERING_AUDIT.md`](MAP_RENDERING_AUDIT.md)

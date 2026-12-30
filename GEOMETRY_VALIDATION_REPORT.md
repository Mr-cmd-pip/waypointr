# Geometry validation report

## Measurement method

The former validator compared only the final coordinate of component *i* with the first coordinate of component *i+1*. OSM `MultiLineString` members are not guaranteed to be stored in journey order, so that method overstates many gaps and misses nearby component interiors.

The updated validator computes local-metric point-to-segment distances for every pair of line segments, then uses a minimum spanning tree (MST) to report only the minimum set of component joins needed to connect a route record. It does not reorder, connect, snap, or modify source geometry. `npm run data:validate` uses 0.5 m as a numerical connectivity tolerance. `npm run data:geometry` reports MST edges over 0.1 m, including tiny representation separations, so the counts differ by design.

## Current dataset results

| Measurement | Result |
|---|---:|
| Route records | 154 |
| Records with geometry | 153 |
| Geometry components | 405 |
| Multi-component records | 27 |
| Records with an MST separation over 0.1 m | 20 |
| MST separations over 0.1 m | 56 |
| Of those, separations over 10 m | 41 |
| Validator gaps over 0.5 m | 51 |
| Invalid coordinate pairs | 0 |
| Route records with repeated stop/pickup coordinates | 22 |
| Repeated stop/pickup coordinate occurrences | 128 |
| Stop references to missing records | 0 |
| Intra-line coordinate hops over 25 km | 21 |
| Missing geometry records | 1 |

The 21 very long intra-line hops mainly require mode/context review (inter-island routes and ferry corridors are not road lines). They are not automatically classified as false geometry. All-route results are in [`ROUTE_GEOMETRY_RESULTS.csv`](ROUTE_GEOMETRY_RESULTS.csv).

## Prior 168-item comparison

The previous 87 `disconnected-geometry` findings were adjacent endpoint gaps above 500 m. The current validator reports 51 MST joins above 0.5 m. The baseline registry retains all 87 original records with endpoint and nearest full-segment distances. It marks 55 as reclassified because component lines are within 500 m when their full geometry is compared; these remain ordering/source-review observations and are not marked as corrected. Thirty-two previous adjacency observations remain above 500 m. New MST edges may be between non-adjacent stored components, so per-route counts are not a one-to-one replacement for prior adjacency warning counts.

The route review count decreased 168→132 (net -36) entirely through changed geometry measurement; no existing route was deleted and no geometry was connected by inference. Other current review categories: 14 route records with >25 km intra-line segments, 7 missing endpoints, 20 missing non-ferry route codes, 1 missing geometry, 38 repeated identity groups, and 1 unpaired route group.

## Relevant route measurements

The refreshed table confirms these notable MST gaps: Toledo Ceres 1,381.2 m; Tubigon–Surigao Bachelor Tours 613.3 m; Jeepney 25 453.5 m; 12G 203.3 m; 12I 203.3 m; Ceres via Escalante up to 139.9 m; 17C 83.5 m; Jeepney 44 68.3 m. Phase 1's 12L source way graph is connected and its transformed output is seven continuous trails; the 527–991 m values were stored-order endpoint gaps, not nearest network gaps.

For 17B, 12G, 17C and 17D, the phase's shared PTv1 path is applied, and `directionVariants` shows a combined overview rather than synthesizing a return sequence. The geometry still has, respectively, 4, 3, 3 and 1 connected networks at the 0.5 m tolerance. The residual separations are retained because no source-backed road connection or passenger stop order was found in the local OSM data.

Repeated stop/pickup coordinates are counted separately from duplicate geometry vertices. The count is exact coordinate reuse within a route record; it is not an automatic duplicate classification. For 12L, the current route retains 43 sampled entries at 39 unique coordinates (4 repeated occurrences), and the combined overview presents the unique locations. Other repeated positions remain in their source records because they may reflect repeated visits or shared boarding places; they are not silently deleted.

## Stop-to-route distances

Distance is the minimum to all stored route line segment interiors, not just vertices. Mode thresholds identify candidates for review; thresholds do not authorize moving a terminal/stop point. Current flagged results are:

| Route / point | Minimum distance | Interpretation |
|---|---:|---|
| Ceres Hagnaya–Cebu / APM Mall | 443.1 m | Could be terminal-to-building access or route association issue; unresolved. |
| CEBRT / Il Corso BRT Terminal | 175.3 m | Platform/terminal position or geometry mismatch; unresolved. |
| Lite Shipping / Cebu Pier 1 | 151.8 m | Port entrance/berth mismatch possible; unresolved. |
| Metro Ferry / Cebu Pier 3 | 60.4 m | Berth/entrance offset possible; unresolved. |
| Santa Fe–Medellin / unnamed stop | 51.5 m | Unnamed passenger point, unresolved. |
| 02B / Pier 3 | 52.0 m | Roadside pickup vs pier coordinate possible; unresolved. |

No original coordinate was overwritten. No new connector was drawn across land, water, buildings, or a terminal gap. The current evidence supports preserving source geometry and requiring manual/operator source review for these records.

## Geometry confidence limits

This report verifies coordinate shape, segment distances, record references, duplicate coordinates/segments and structural component connectivity. It does not verify that geometry follows an actual road, that a ferry follows a navigational track, that a stop is boardable, or that a route is operating. Source way count is populated only when the ignored local OSM raw snapshot is present; it is empty in portable builds. Detailed field uncertainty and source URL are carried in the CSV.

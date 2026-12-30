# Stop alignment audit

**Dataset:** local public/data/routes.json and stops.json; generated from stored route geometry.
**Method:** nearest distance to every geometry segment interior, calculated in a local equirectangular projection and reported in meters. This is a geometric proximity check, not proof that a point is an official boarding place.

## Review thresholds

| Mode | Review threshold | Meaning |
|---|---:|---|
| Traditional / modern jeepney | 50 m | Screen for wrong side of road, relation mismatch, or nearby pickup-point uncertainty. |
| City bus | 50 m | Screen for stop/platform mismatch. |
| Provincial bus | 100 m | Allows a broader terminal access offset. |
| Ferry | 50 m | Screens stop/route endpoint alignment. Port buildings and berths may be farther apart, so a finding is not proof of a wrong port; check terminal entrance and berth separately. |

Thresholds mark records for review; they do not authorize snapping or moving coordinates. No source-backed stop coordinate corrections were made.

## Findings

| Route code | Route | Stop | Stop coordinate (lat, lon) | Distance | Threshold | Severity | Status |
|---|---|---|---|---:|---:|---|---|
| — | Ceres Liner: Hagnaya → Cebu City | APM Mall | 10.313960, 123.918040 | 443.1 m | 100 m | High | Open; position not changed |
| CEBRT | Cebu Bus Rapid Transit | Il Corso BRT Terminal | 10.263530, 123.874950 | 175.3 m | 50 m | High | Open; position not changed |
| — | Cebu - Ormoc (Lite Shipping) | Cebu Pier 1 | 10.292540, 123.908900 | 151.8 m | 50 m | High | Open; position not changed |
| — | Cebu city - Lapu Lapu City (Metro Ferry) | Cebu Pier 3 | 10.296730, 123.911670 | 60.4 m | 50 m | Medium | Open; position not changed |
| 02B | San Nicolas-Robinsons | Pier 3 | 10.298190, 123.909090 | 52.0 m | 50 m | Medium | Open; position not changed |
| — | Santa Fe - Medellin | osm-w1163636798 | 11.182810, 123.943570 | 51.5 m | 50 m | Medium | Open; position not changed |

Potential structural false positives include terminal entrances, road medians, port access points, and stops attached to a related but not identical route variant. See ROUTE_DATA_REVIEW.csv for source URLs and per-finding metadata.

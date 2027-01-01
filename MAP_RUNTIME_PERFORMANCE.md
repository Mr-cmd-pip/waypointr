# Map runtime performance

## What is measured

- Normal production build includes a 1.106 MB raw / 300 KB gzip MapLibre chunk and a 557 KB raw / 160 KB gzip worker. MapView is separately chunked (29 KB raw / 8.9 KB gzip), but the map is part of the initial map-first experience, so it initializes on the landing screen.
- Isolated Lighthouse cold trace attributes around 0.77 s total boot-up to MapLibre and 1.08 s to MapView. Across the full trace, script evaluation is 2.22 s and style/layout 1.59 s on the local throttled desktop profile.
- Public-tile live integration passed 9/9 tests across Chromium (5), Firefox (2) and WebKit (2). Lighthouse's available-tile profiles observed 7/7 map style/sprite/glyph/tile responses at HTTP 200 in all three samples per profile.
- Selected 12L remained rendered through the live zoom sweep at displayed zooms 6.5 to 18.5 (the native plus/minus control preserves a half-step offset from route-fit focus); all tests asserted nonzero route features. This is an interaction test, not an exact requested-zoom measurement. Exact fractional targets are covered by the E2E MapLibre `jumpTo` test and prior cross-engine suites.

## Changes and protections

Planner and route-detail code split from the main entry. The map's persistent GeoJSON sources and layer management were preserved. No map geometry was simplified, hidden, or dropped for score gains. Existing failure containment, no-map fallback, bounded tile cache and attribution remain intact. Normal bundles exclude the E2E camera handle by mode guard.

## Stress measurement status

The Chromium 1366×768 E2E run used a deterministic style fixture and completed 100 route selections, 100 variant switches, 100 zoom jumps, 50 trip preference recalculations, 50 panel open/close pairs and 50 theme changes with no page errors. Search was ready in 235 ms, route data in 408 ms and the map in 955 ms. Aggregate operation timings were 55.5 s route selections (555 ms each), 39.2 s variant switches (392 ms each), 6.54 s for 100 zooms (65 ms each), 236.8 s trip-plan preference cycles (4.74 s each), 92.2 s panel pairs (1.84 s each), and 31.7 s theme switches (633 ms each). These include browser interaction and DOM settling, not just algorithm execution. The longer planner/panel totals warrant a dedicated user-interaction profile before further changes; the routing-only benchmark is much lower (12.8–29.7 ms median depending on journey).

End-of-run Chromium reported 56.8 MB used JS heap / 123 MB total JS heap, 1,390 DOM nodes, 9 map sources and 76 layers. A single heap sample without forced GC cannot prove a leak or a clean memory plateau. Detailed GPU memory and frame-time profiling were not available from this headless run. The raw generated JSON was kept out of the commit; these summary values are the retained evidence.

## Phase 6 remaining runtime work (historical)

The Phase 6 score gap was not a tile failure alone: isolated available-tile runs still had 1.35–1.71 s median TBT. The Phase 6.5 follow-up below updates the current local measurements. The desktop deterministic fixture is not evidence of map smoothness on physical lower-end mobile hardware.

## Phase 6.5 follow-up

In the current five-run matrix, available-tile desktop TBT is 183 ms median and mobile is 798 ms. Blocked-tile medians are 534 ms desktop and 438 ms mobile. Available-tile Desktop Performance median is 97; Mobile is 81. Thus the former TBT baseline improved substantially, but mobile remains above target and the blocked condition is not uniformly cheaper. Search/directory/map ready on the fixture were 200/322/540 ms desktop and 87/176/307 ms mobile. The 100-route interaction stress retained no page errors; fixture source/layer counts were stable during five post-GC cycles. Full conditions and limitations: [FINAL_LIGHTHOUSE_REPORT.md](FINAL_LIGHTHOUSE_REPORT.md) and [MEMORY_STABILITY.md](MEMORY_STABILITY.md).

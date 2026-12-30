# WayPointr map rendering audit

**Audit date:** 2026-12-30
**Build:** local production preview (the audited commit was subsequently published to GitHub Pages)
**Rendering fixture:** deterministic MapLibre style with no remote tiles. The fixture isolates geometry and line rendering; it does not validate street labels, provider tiles, or real-world route accuracy.

## Findings and changes

1. **Zooming out could lose a selected route.** Playwright showed the camera center clamped to `124.00000, 10.65759` at a zoomed-out state after fitting MY01 around Cebu. With the hard `maxBounds` constraint, zooming moved the route out of the viewport. Removed the hard clamp while retaining zoom limits 6–19. The map can now stay centered on the selected route as the user zooms.
2. **There was no explicit route refit action.** Added a visible, keyboard-operable **Fit route** button for selected routes and trip plans. It uses the same bounds and panel padding as automatic fit, is placed above the mobile sheet, and resets the camera to fit the full geometry.
3. **Synthetic reverse lines looked confirmed.** An inbound-only MY01 group sorted its synthetic outbound variant first. Route resolution now prefers a mapped direction when no direction was explicitly requested. Explicit un-mapped directions show a clear warning and no line/markers. Assumed reverse planner legs are not drawn with the opposite-direction geometry.
4. **Scale and data-source rendering were under-specified.** GeoJSON sources now use tolerance `0.2`, `maxzoom: 19`, and buffer `128`. Selected-line widths interpolate across zoom stops 6/8/11/14/16/19; ordinary and ferry lines have separate widths, round joins/caps, and ferries retain a dashed identity.

## Selected-route widths

| Zoom | Normal route line | Selected route line | Selected ferry |
|---:|---:|---:|---:|
| 6 | 0.8 px | 2.6 px | 2.0 px |
| 8 | 1.1 px | 3.0 px | 2.3 px |
| 10 | 1.4 px | 3.7 px | 2.8 px |
| 11 | 1.6 px | 4.0 px | 3.0 px |
| 12 | 1.8 px | 4.3 px | 3.3 px |
| 13 | 2.1 px | 4.7 px | 3.5 px |
| 14 | 2.4 px | 5.0 px | 3.8 px |
| 15 | 2.7 px | 5.5 px | 4.2 px |
| 16 | 3.0 px | 6.0 px | 4.5 px |
| 17 | 3.3 px | 6.5 px | 4.9 px |
| 18 | 3.7 px | 7.1 px | 5.4 px |
| 19 | 4.0 px | 7.6 px | 5.8 px |

Walking remains a dotted neutral line. Local inferred connectors remain a separate dashed style. Traditional jeepney red, modern jeepney green, city bus blue, provincial bus amber, and ferry teal remain mode-specific and paired with labels/icons. A contrasting casing stays underneath selected ride lines. Exact contrast with current external map styles is not re-verified here.

## Playwright evidence

- The geometry audit generated a row for every route and its actual stored direction. **All 153 records with geometry** were selected at automatic fit in Chromium, Firefox, and WebKit; the test asserted the selected route ID and component count after each route replacement. A nonzero rendered-feature assertion was made for the first route in each represented mode, rather than every route, so the sweep is not evidence that every geometry intersects the viewport or that every segment is geographically correct.
- MY01 was tested at zoom levels **6, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, and 19** in all three engines. Through zoom 16 the route intersects the viewport; at high zoom the line can naturally leave view while zooming around a point near one end. Fit route restores the full path at its fit zoom. Thus a zero visible feature at a high zoom is not treated as line-data loss.
- Drag-panning a selected MY01 route and refitting it was tested in all three engines. The test confirms the selected route remains selected, the center changes during pan, and Fit route returns to a different route-fit center.
- The prior test captured screenshots before camera/render settlement. The new test waits for MapLibre’s `idle`/camera-complete rendered-feature count before taking screenshots. This was a test synchronization problem, not a line disappearing after settled render.
- At the time of the earlier fixture-only pass, live OpenFreeMap style/tiles and production map reliability had not been tested. The additional local live-provider and deployed baseline checks below supersede that earlier limitation.

| Screenshot | Evidence |
|---|---|
| [Prior deployed selected route](artifacts/screenshots/after/live-map-selected-route-desktop.png) | Existing production baseline from the earlier 13C live-map check; not a same-route/same-zoom comparison. |
| [MY01 auto-fit](artifacts/screenshots/after/geometry/auto-fit.png) | Selected mapped direction and complete route path in the deterministic fixture. |
| [MY01 zoom 6](artifacts/screenshots/after/geometry/zoom-06.png) | Route remains selected at wide geographic scale. |
| [MY01 zoom 12](artifacts/screenshots/after/geometry/zoom-12.png) | Route remains rendered at street scale. |
| [MY01 zoom 19](artifacts/screenshots/after/geometry/zoom-19.png) | High-zoom viewport around a point; only the part intersecting the viewport is expected. |
| [Fit after zoom](artifacts/screenshots/after/geometry/fit-after-zoom.png) | Refit control restores full selected geometry after high zoom. |
| [MY01 dark theme](artifacts/screenshots/after/geometry/dark-theme.png) | Selected line remains after theme style reload; fixture does not validate live dark basemap contrast. |
| [MY01 mobile fit](artifacts/screenshots/after/geometry/mobile-fit.png) | Fit route remains reachable with the mobile sheet open. |
| [MY01 panned](artifacts/screenshots/after/geometry/panned.png) | Camera moves while the same route stays selected. |
| [MY01 fit after pan](artifacts/screenshots/after/geometry/fit-after-pan.png) | Fit route returns to the route framing after manual pan. |

No matching pre-change MY01 screenshot at the same route, viewport, and zoom exists; the earlier deployed route screenshot is a historical baseline only. These screenshots document post-change rendering and behavior, not a pixel-matched before/after comparison. The CSV and screenshots are local evidence and will not be deployed until reviewed.

## Before / after and limits

Dataset geometry is unchanged: 154 records; 153 with geometry; 20 records with component separations; 57 separations; 41 over 10 m; one missing ferry shape. No supported road connection or vessel corridor could be proven. Rendering changed from the previous two-stop width interpolation and camera clamp to the zoom stops and fit behavior above. Current map usability is rated **8.5/10** and route visualization **8.5/10**, up from 7.5/10 each in the local design audit. Missing sourced geometry, uncertain service directions, and the lack of a matching pre-change screenshot keep both below 10.

At that earlier pass, the MapLibre lazy chunk was approximately **17.4 kB / 5.9 kB gzip**, compared with 16.5 kB / 5.6 kB before the first map patch. Its main JS bundle was ~324.2 kB / 101.8 kB gzip. CI Lighthouse scored **71 performance, 100 accessibility, 100 best practices, and 92 SEO** on both mobile and desktop. Updated local build size and Lighthouse availability are documented in the additional rendering pass below.

## Post-deployment live verification (2026-12-30)

Pages run [`52697265726`](https://github.com/Mr-cmd-pip/waypointr/actions/runs/52697265726) deployed `c85466bdd4cce378a9142d258027042206bf0d80`. The public site returned HTTP 200 and its HTML referenced the same JS/CSS hashes as local `dist`. A production-tagged Chromium commuter flow passed **1/1**. The live map integration passed **3/3** in Chromium, Firefox, and WebKit: OpenFreeMap style and vector tile responses succeeded, the map loaded without application/page/console errors, the default map was clear of route lines, selecting 13C rendered its route, and Clear Route restored the clean view.

| Public production screenshot | View |
|---|---|
| [Default map](artifacts/screenshots/after/deployment-live-map-default.png) | Clean base map with essential landmarks and markers. |
| [13C selected](artifacts/screenshots/after/deployment-live-map-selected.png) | Selected route path over the live basemap; not proof of route accuracy. |
| [Cleared map](artifacts/screenshots/after/deployment-live-map-cleared.png) | Route overlay removed after Clear Route. |

The live check confirms provider loading and route overlay behavior, not that 13C or any other stored geometry is a current official service path. See the Lighthouse scores above.

## Additional rendering and route-selection pass (2026-12-30)

### Implemented

- Selected routes were present in both the directory line source and highlight source. The directory line opacity is now zero while a route or trip is selected, so the route is drawn once through the emphasized layer while its transparent hit target remains available.
- Route hit records are deduplicated by stable route ID, not display code or label. Popup entries now expose route name, endpoints, direction and operator in a scrollable list with full accessible names; there is no 12-item slice.
- Verified stops and inferred pickup points use separate collision-aware symbol layers below zoom 16. At zoom 16–19, selected route points are prioritized over basemap text. Exact duplicate coordinates are collapsed in the render source only, preferring a non-derived stop at the same coordinate; canonical route and stop records are unchanged.
- Marker collision visibility is recalculated after camera movement and resize. Marker opacity/size changes interpolate with zoom and respect reduced motion. Focused overlapping place markers rise visually at their exact geographic coordinate.
- Selected route and stop-layer state is exposed through test telemetry. A stale timer cleanup reference was removed.

### Actual browser evidence

Current local production preview tests used WebGL2, the real OpenFreeMap style/glyphs/tiles, and all three engines. The opt-in live suite passed 6/6: Chromium, Firefox, and WebKit each passed live map initialization/clean-default/select/clear and the 12L stop-symbol/route-switch test. The latest exact z=19 12L run measured 0 selected stop symbols in Chromium, 1 in Firefox at z=18.99, and 0 in WebKit. The source still contains 53 stored pickup entries and 43 unique coordinate markers; symbol counts are viewport-specific and the route-fit view is the whole-route reference. This variation indicates the fitted center falls between separated geometry components, not that source stops were removed.

The final full deterministic Playwright run passed 72, failed 0, and skipped 6. Its skips were the opt-in live/deployed URL cases; it did not skip WebGL in the three local engines. The MY01 test traversed target zooms 6, 7, 8, 9, 10, 11, 11.3, 12, 12.5, 13, 13.5, 14, 15, 15.5, 16, 17, 18 and 19 using the map controls, and confirmed selection/source geometry persistence. At high zoom the route may be offscreen when zooming around a point away from its path; Fit route restores the route extent. This is not counted as route loss.

### Current screenshots

| Evidence | File |
|---|---|
| Before: deployed 13C selected with repeated stop circles | [`artifacts/screenshots/before/selected-route-13C.png`](artifacts/screenshots/before/selected-route-13C.png) |
| After: same 13C selected, reduced stop clutter | [`artifacts/screenshots/after/map-audit/selected-route-13C.png`](artifacts/screenshots/after/map-audit/selected-route-13C.png) |
| After: 12L route fit with real tiles | [`artifacts/screenshots/after/map-audit/12L-route-fit.png`](artifacts/screenshots/after/map-audit/12L-route-fit.png) |
| After: 12L at street zoom 19 | [`artifacts/screenshots/after/map-audit/12L-zoom-19.png`](artifacts/screenshots/after/map-audit/12L-zoom-19.png) |
| After: default map remains route-line free | [`artifacts/screenshots/after/map-audit/default-map.png`](artifacts/screenshots/after/map-audit/default-map.png) |
| After: cleared map | [`artifacts/screenshots/after/map-audit/cleared-map.png`](artifacts/screenshots/after/map-audit/cleared-map.png) |

### Limits and performance

No geographic route path was changed because no source-backed correction was available. The OpenFreeMap live checks establish renderer operation and visual behavior only. The full >12-hit popup was covered by the stable-ID selection unit test and code path; no live location with more than 12 route records under one hit point was independently identified.

Current MapView chunk is 22.63 kB / 7.06 kB gzip (previous local build: 19.71 kB / 6.46 kB gzip). Main app chunk remains 324.24 kB / 101.77 kB gzip; MapLibre chunk 1,105.87 kB / 302.74 kB gzip. Lighthouse could not be rerun: the checked-in script imports `lighthouse`, which is missing, and the one dependency restore attempt failed with npm DNS `ENOTFOUND registry.npmjs.org`. Historical CI scores (71 Performance, 100 Accessibility, 100 Best Practices, 92 SEO) are not presented as current measurements.

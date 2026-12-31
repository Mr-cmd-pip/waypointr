# Zoom consistency report

**Date:** 2026-12-30  
**Local renderer:** MapLibre GL JS 6.20.x, production Vite build  
**Production status:** audit commit `eb5410afa258507458cc271528cafb06686167d9` is deployed; production live map smoke passed 6/6.

## Test approach and evidence

The deterministic Playwright route test selects the stored MY01 route and uses the MapLibre zoom controls through targets 6, 7, 8, 9, 10, 11, 11.3, 12, 12.5, 13, 13.5, 14, 15, 15.5, 16, 17, 18 and 19. It asserts selected record ID and geometry component count through the interactions, then invokes Fit route and asserts that the selected route has rendered features again. The test runs in Chromium, Firefox and WebKit when WebGL2 is available; all three passed in the full local deterministic suite.

The 12L live map test uses real OpenFreeMap style, glyphs and tiles in Chromium, Firefox and WebKit. It fits the route, zooms to 19, records the source’s 43 unique coordinate markers from 53 stop records, checks selected route identity, and switches to the separate 04D via Ramos variant. All three passed. In the latest exact street-zoom run, Chromium and WebKit rendered 0 selected stop symbols and Firefox rendered 1 at z=18.99 because only visible points are drawn at that camera; this is a viewport count, not a data-source count.

The selected route can leave the visible viewport during manual zoom if the map center is between route components or away from the path. That state is not classified as geometry loss: the route source stays selected and Fit route returns the entire bounding box. This distinction corrected a prior test failure that wrongly treated “no route pixel under the current camera” as “route feature deleted.”

## Implemented scale behavior

- Selected line: smooth zoom interpolation from 2.6 px at z6 through 4 px at z11, 5 px at z14, 6 px at z16 and 7.6 px at z19.
- Selected ferry line: smooth interpolation from 2 px at z6 to 5.8 px at z19; dashed styling remains.
- Direction arrows and route codes use zoom interpolations for size and spacing. Route code opacity fades in between z12.5 and z15.
- Selected stop symbols use collision-aware layout through z16. Exact duplicate stop coordinates are collapsed before rendering.
- At z16–19 selected-route symbols use a detailed layer that is allowed to draw above basemap labels. It still uses original coordinates and a deduplicated source, so no screen-space position is misrepresented as a different boarding point.
- Place marker size and opacity vary continuously with zoom. Screen collision positions are recomputed after map movement and resize; reduced-motion users do not receive marker opacity transitions.

## Failure and limitations

- Live zoom verification was focused on MY01 and 12L, not every one of 153 geometry-bearing route records at every zoom stop. Every geometry-bearing route record was selected through the deterministic route-replacement test, but not raster-compared at all 18 zoom targets.
- Exact target zoom values use zoom-button interactions and a 0.75 tolerance; the route-fit camera can begin at a fractional zoom.
- At exact z19, the latest live 12L run rendered 0 symbols in Chromium, 1 in Firefox at z18.99, and 0 in WebKit. The other unique points were outside the current viewport. The source has 43 unique coordinates; this report does not interpret an offscreen point as missing source data.
- Pinch-to-zoom and every tablet/mobile orientation/viewport combination were not tested with the real tile provider. Existing deterministic mobile tests cover application layout and fallback behavior, not native mobile GPU gestures.
- A spatially accurate road/building/hydrography comparison and street-level path truth require authoritative vector data and remain outside what the stored route dataset can establish.

## Screenshots

- [MY01 at zoom 6](artifacts/screenshots/chromium/geometry-my01-zoom-6.png)
- [MY01 at zoom 11.3](artifacts/screenshots/chromium/geometry-my01-zoom-11-3.png)
- [MY01 at zoom 12.5](artifacts/screenshots/chromium/geometry-my01-zoom-12-5.png)
- [MY01 at zoom 13.5](artifacts/screenshots/chromium/geometry-my01-zoom-13-5.png)
- [MY01 at zoom 15.5](artifacts/screenshots/chromium/geometry-my01-zoom-15-5.png)
- [MY01 at zoom 19](artifacts/screenshots/chromium/geometry-my01-zoom-19.png)
- [12L route fit](artifacts/screenshots/after/map-audit/12L-route-fit.png)
- [12L street zoom](artifacts/screenshots/after/map-audit/12L-zoom-19.png)

Screenshots are local and not deployed.

## Phase 3 live all-zoom verification

The exact camera test now uses the e2e-only MapLibre instance to jump to the requested zoom, centers on a coordinate from the route's longest geometry component, waits for the next MapLibre render, verifies the achieved camera center and zoom, and polls `queryRenderedFeatures` for the selected route. It does not wait for global tile `idle`, which can remain pending while the camera requests new tiles.

The live representative test passed in Chromium, Firefox and WebKit. Each browser completed **83 checks**: four representative services (12L, CEBRT, Ceres provincial bus, ferry) at all 14 integer zooms 6–19, plus 27 forward/reverse fractional checks for 12L around the specified thresholds. All camera zooms were within 0.005 of target, and all selected routes intersected the viewport according to MapLibre rendered-feature queries.

| Browser | Checks | Style/tile responses | Non-200 | Request cancellations during camera changes |
|---|---:|---:|---:|---:|
| Chromium | 83 | 248 | 0 | 0 |
| Firefox | 83 | 107 | 0 | 244 (`NS_BINDING_ABORTED`) |
| WebKit | 83 | 151 | 0 | 142 (`cancelled`) |

All completed public style/tile responses were HTTP 200. Firefox and WebKit cancellation counts are in-flight tile requests canceled as the camera moved to another zoom; they are distinct from failed HTTP responses. The Playwright test also asserted no browser console errors. Evidence JSON and actual WebGL screenshots are saved per browser in `artifacts/screenshots/phase3/after/<browser>/`.

The live sweep covers representative modes, not every route geometry at every zoom. The 153 geometry-bearing records were separately selected in the deterministic all-route Firefox chunk suite (four chunks passed), which proves selection/source integrity but is not a 153 × 14 live raster comparison. Touch pinch, landscape orientation and dedicated-GPU performance remain unverified.

# Map visual regression report

## Live rendering evidence

Chromium with WebGL2 rendered the local production preview and OpenFreeMap style/vector tiles. The selected route line was visible over the basemap in the viewport screenshots for 17B, 12G, 17C and 17D. There are 24 1280×720 screenshots: six per route at zooms 9, 11, 13, 15, 17 and 19, under [`artifacts/screenshots/network/chromium`](artifacts/screenshots/network/chromium). The captures use viewport mode; full-page Playwright screenshots expanded the document without resizing the WebGL canvas and were discarded as visual evidence.

- 17B: [zoom 9](artifacts/screenshots/network/chromium/17B-zoom-9.png), [zoom 13](artifacts/screenshots/network/chromium/17B-zoom-13.png), [zoom 17](artifacts/screenshots/network/chromium/17B-zoom-17.png), [zoom 19](artifacts/screenshots/network/chromium/17B-zoom-19.png)
- 12G: [zoom 9](artifacts/screenshots/network/chromium/12G-zoom-9.png), [zoom 13](artifacts/screenshots/network/chromium/12G-zoom-13.png), [zoom 17](artifacts/screenshots/network/chromium/12G-zoom-17.png), [zoom 19](artifacts/screenshots/network/chromium/12G-zoom-19.png)
- 17C: [zoom 9](artifacts/screenshots/network/chromium/17C-zoom-9.png), [zoom 13](artifacts/screenshots/network/chromium/17C-zoom-13.png), [zoom 17](artifacts/screenshots/network/chromium/17C-zoom-17.png), [zoom 19](artifacts/screenshots/network/chromium/17C-zoom-19.png)
- 17D: [zoom 9](artifacts/screenshots/network/chromium/17D-zoom-9.png), [zoom 13](artifacts/screenshots/network/chromium/17D-zoom-13.png), [zoom 17](artifacts/screenshots/network/chromium/17D-zoom-17.png), [zoom 19](artifacts/screenshots/network/chromium/17D-zoom-19.png)

Previous 12L before/after WebGL2 captures remain at [`artifacts/screenshots/before/12L`](artifacts/screenshots/before/12L) and [`artifacts/screenshots/after/12L`](artifacts/screenshots/after/12L), at the same six zooms. No pre-Phase-2 screenshots were reconstructed for the other route records.

## Results and limitations

- Deterministic MapLibre tests use a controlled blank style and verify the selected route ID, geometry component count, combined-direction flag and rendered route features. The suite passed 6 tests across Chromium, Firefox and WebKit; only the 3 opt-in public-tile cases were skipped. A fractional wheel-zoom test also passed in each engine and confirmed a selected route remains in the rendered layer at a non-integer zoom.
- The Chromium live route test exercised 17B at each integer zoom 6–19 and checked rendered feature presence. Its first exact fractional target attempt measured zoom 11.56 while targeting 11.3 and failed the ±0.12 input-convergence assertion. This is wheel-normalization precision, not a missing line: the feature remained rendered. The deterministic fractional test is the passing regression for interpolation continuity. No fractional target is reported as exact live verification.
- Live 12G and 17C checks passed at zooms 9, 11, 13, 15, 17 and 19. A separate 17D run passed the same six checks. All selected route identity and rendered-feature assertions passed.
- At high manual zoom, a center-anchored zoom can move portions of a long route outside the current viewport. This is expected camera behavior; the Fit Route control restores the route extent. Screenshots at 17/19 should not be read as proof that the whole line is in view.
- The 12G/17C run recorded 65 style/tile responses, all HTTP 200, and zero failed requests. An earlier Chromium run recorded one aborted tile request while the camera changed; no HTTP error response was observed.
- The existing three Chromium live map integration checks passed after their 12L marker-count expectation was updated to current data (43 entries, 39 unique coordinates).
- The route-selection chunks cover all 153 geometry-bearing records. Four 40-route chunks passed in Chromium and four passed in WebKit, asserting selected identity, component count and stable base-source update count; Firefox passed the deterministic selected-route fixture and the targeted MY01 unmapped-return test, but the all-route chunks were not run there.
- Firefox and WebKit live public map tiles were not verified on this host. No map screenshots are called passed if an engine lacks WebGL2.
- An initial unchunked all-route Playwright run timed out in the long sequential route loop. It was replaced with the four passing chunks above. The entire unrelated UI Playwright suite was not rerun to completion in this pass; targeted cross-engine map regressions, the route chunks and the MY01 Firefox case were run explicitly.
- These checks establish browser rendering and layer visibility, not that each route follows the correct road, that each point is boardable, or that services are currently operating. Geometry source limitations remain in [`GEOMETRY_VALIDATION_REPORT.md`](GEOMETRY_VALIDATION_REPORT.md).

## Structural findings

The current dataset has 153 route geometries, 27 multi-component records and 20 records with measured component separation over the 0.1 m geometry-audit tolerance. The renderer does not bridge gaps with invented lines. For combined unsequenced PTv1 routes, the app suppresses passenger-direction arrows and does not synthesize return journeys. Sampled pickup coordinates remain approximate and deduplicated by exact coordinate.

At `[123.90225, 10.29265]`, 21 records across 19 distinct non-empty route codes fall within 20 m. Map hit testing retains distinct stable route IDs and has no twelve-result cap. The scrollable route chooser has a regression test for all 21 identities; actual rendered popup selection in this crowded corridor was not separately pixel-verified.

No performance claim is made from the live runs. All-route marker collision, every route at every zoom, theme changes during live tile loading, and mobile pinch gestures remain outside the completed visual matrix.

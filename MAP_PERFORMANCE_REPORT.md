# Map performance baseline

## Method and limitations

This baseline records reproducible build-artifact sizes and source-data sizes from the existing production output in `dist/`. These are static sizes, not network transfer or runtime performance measurements. `npm run audit:lighthouse` was attempted, but the script could not start because the repository environment does not have the `lighthouse` package installed (`ERR_MODULE_NOT_FOUND`). No Lighthouse scores, FPS, frame-time, CPU, memory-growth, or tile-latency values are claimed here. Browser runtime profiling is pending.

## Production artifact sizes

Raw and gzip sizes were measured locally with Node `fs.readFileSync` and `zlib.gzipSync` on the files listed below. Gzip values are approximate transfer sizes; the server may use Brotli, caching, or different headers.

| Asset | Raw bytes | Gzip bytes |
|---|---:|---:|
| MapLibre application chunk | 1,105,871 | 300,113 |
| MapLibre worker | 556,631 | 160,400 |
| Main application chunk | 326,542 | 101,467 |
| MapView chunk | 23,773 | 7,355 |
| CSS | 125,832 | 21,021 |

Source data sizes:

| Dataset | Raw bytes | Gzip bytes |
|---|---:|---:|
| Routes | 1,146,439 | 212,693 |
| Stops | 672,508 | 53,793 |
| Places | 87,627 | 9,883 |

These figures do not establish which assets are requested on first paint or the time to interactive. Confirm loading order and transfer timing using a browser network trace before making an initial-load performance claim.

## Map implementation profile (source-level)

- GeoJSON sources are created once per MapLibre style load. Style changes use a full `setStyle(..., {diff:false})`, then `style.load` rebuilds custom sources/layers and increments readiness. Theme switching therefore reloads the basemap style and custom route data; there is no style diff between light and dark.
- The route directory source is updated only when its data identity changes or a style reload occurs. While a selected route is active, the background source uses a stable empty array and the selected line uses its dedicated source, avoiding duplicate selected-route geometry and repeated background `setData` calls.
- `hl`, `hl-stops`, `plan`, `plan-points`, `vehicles` and `focus-stop` are still updated from React effects. Plan/point/vehicle sources are rewritten whenever their props or style readiness change, even if feature content is equal. The source-level cost was not profiled.
- Accessible terminal/port markers are DOM markers. Their collision scan projects each marker and compares it with the kept list, giving quadratic worst-case comparisons in the visible marker count. The dataset appears bounded, but actual CPU cost and DOM count were not measured.
- Route hit testing calls `queryRenderedFeatures` on mousemove for hover and on click for selection. Hover is pointer-only and queries a 6 px box; clicks use 10 px. No throttling or pointer-move trace was measured.
- Selected stop symbols and route code labels use MapLibre symbol collision behavior. Selected stop symbols intentionally permit overlap at detailed zoom for non-derived stops; this can compete visually when points are close.

## Findings and follow-up measurements

The Phase 2 route-switch test asserts that the background route-source update counter remains stable while selecting route records. That is an integrity assertion, not a performance timing. Existing reports include successful all-route chunks in Chromium and WebKit, but those tests do not record frame time or memory.

To establish a before/after runtime baseline, run a pinned browser against a production preview with public tiles disabled for the deterministic case, and separately against live tiles. Record: first map style load, route-source `setData` completion / idle, route switch duration, 30-second pan/zoom frame time, long-task count, JS heap before/after 100 route switches, marker count, and network response latency. Repeat at the same viewport, zoom and route set. Pair the results with mobile and desktop Lighthouse runs after adding/ensuring the Lighthouse dependency.

## Current status

- Static artifact sizes: **measured** as above.
- Map interaction performance: **not measured**.
- Public tile latency and failure rate: **not measured in this baseline**; Phase 2 records specific Chromium live-test responses in `MAP_VISUAL_REGRESSION_REPORT.md`.
- Lighthouse: **blocked** by missing package; no score reported.
- Memory leaks / listener accumulation: **not measured**. Source cleanup calls `map.remove()` and clears the app-owned timers/window handlers, but runtime heap evidence is still required.

## Phase 3 implementation update

- Marker collision discovery changed from checking each visible marker against the already-kept list (quadratic worst case) to a screen-space grid plus union-find grouping. This bounds comparisons to nearby grid cells for the current small marker set. It changes marker visibility behavior; it is not a measured frame-time improvement.
- Collision checks are scheduled once per animation frame during movement and recomputed on settled movement and resize. The ResizeObserver is disconnected during MapLibre cleanup.
- Focused three-engine tests measured seven visible DOM markers, two grouped clusters, four hidden colliding markers, and zero overlapping visible marker boxes at 1280 × 900, z14.65. This is a collision-quality result, not a CPU benchmark.
- Live tests exercised four representative modes across integer z6–19 and 12L fractional thresholds in WebGL browsers with public tiles. They are coverage evidence, not FPS, latency, or memory measurements.
- The e2e-only camera hook is stripped from the regular production build (`import.meta.env.MODE` guard). Keep Lighthouse and runtime FPS/heap work outstanding; no performance score is asserted.

The latest regular production build measured the MapView chunk at **28,511 raw / 8,683 gzip bytes**, versus the pre-change baseline of **23,773 / 7,355** (about +4.7 kB raw, +1.3 kB gzip). Main app, MapLibre and worker chunks remain effectively unchanged. This is a static bundle cost of the collision/interaction code, not evidence of runtime improvement. The production bundle was checked and contains no `__waypointrE2EMap` hook.

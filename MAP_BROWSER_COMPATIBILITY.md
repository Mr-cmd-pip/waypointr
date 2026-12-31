# Map browser compatibility baseline

## Phase 3A execution record

| Check | Result | Evidence / limitation |
|---|---|---|
| Full Playwright UI suite, sandbox | Blocked before app assertions | `npm run test:e2e:run -- --workers=3` could not reach the existing `127.0.0.1:4173` preview from the sandbox. The attempt reported failures across the test list; these are environment connection failures, not application failures. |
| Full Playwright UI suite, host | Incomplete | Retried with `PLAYWRIGHT_BASE_URL=http://127.0.0.1:4173`. Playwright discovered 102 tests and started 3 workers. After about 6m30s the reporter had not flushed results; the run was interrupted to release browsers for focused post-change tests. No pass/fail counts can be claimed. The local preview was the pre-Phase-3 production build, so this was a baseline attempt. |
| All-route Firefox chunks | Not completed in this pass | The full run was interrupted before browser/project summaries. Phase 2 evidence is limited to deterministic Firefox map fixtures and a targeted MY01 direction case; it does not prove all-route Firefox coverage. |
| Live tile tests in Firefox/WebKit | Not run in this pass | Full run used no `WAYPOINTR_LIVE_MAP=1`, so live-tagged tests were not enabled. Prior Phase 2 report has Chromium live tile evidence only. |
| Deterministic map fixtures | Existing Phase 2 baseline | Controlled blank MapLibre style avoids tile-service variability. Prior report records six deterministic cases across Chromium, Firefox and WebKit, with live cases skipped. |

A full suite run must complete with its final per-project summary before it can be marked passed. No visual pass is inferred from browser startup, canvas attachment, or test discovery.

## Fractional zoom discrepancy

The earlier live observation of zoom `11.56` while targeting `11.3` is explained by the test input path, not evidence of a map rendering defect:

- The live test sends repeated `page.mouse.wheel()` deltas of `+60` or `-60` and reads `map.getZoom()` through `data-map-zoom`.
- Wheel deltas are normalized and animated by the browser and MapLibre; a wheel gesture is relative input, not an absolute request for a fractional zoom.
- The loop may stop once it reaches the tolerance around a target. The final observed zoom can differ from the target while the route remains rendered.
- `MapView` initializes at zoom 11.3, but subsequent route fitting can change that camera value. There is no application code that snaps the map to 11.56.

For exact threshold tests, use a deterministic fixture and set the camera to the target zoom directly, wait for MapLibre's render/idle state, then assert route visibility and the intended interpolated paint properties. Live wheel tests should record the achieved zoom and test behavior at that measured value rather than claim an exact requested zoom.

## Environment and rendering notes

- In this environment, browser execution needs host access to reach the host preview. The sandbox cannot connect to the preview even when the preview is already running.
- A host Playwright launch uses the installed browser binaries. Headless Chromium uses software WebGL/SwiftShader; this demonstrates MapLibre WebGL2 rendering but is not representative of dedicated GPU performance.
- Live tile availability and browser rendering must be reported separately. A failed tile request is not automatically an application failure, and a successful deterministic fixture is not proof that the public tile service rendered.

## Phase 3 execution update

| Check | Result | Evidence / limitation |
|---|---|---|
| Marker collision and chooser regression | Pass, Chromium / Firefox / WebKit | At 1280 × 900, z14.65: 7 visible markers, 2 clusters, 4 hidden colliding markers, 0 visible bounding-box overlaps. Keyboard activation, dialog, Escape, focus restoration and axe critical/serious checks passed. |
| Map host resize / desktop panel collapse | Pass, Chromium / Firefox / WebKit | Canvas backing dimensions tracked the map container after collapse and reopen. |
| All geometry-bearing route selection | Pass, all three engines, 4/4 chunks each | All 153 route records were selected using a deterministic fixture style in Chromium, Firefox and WebKit; route identity and component counts held, and the background source did not receive duplicate selected geometry updates. This is not live-tile raster validation for every route. |
| Live representative route rendering | Pass, Chromium / Firefox / WebKit | Four modes (12L, CEBRT, Ceres provincial, ferry), all integer zooms 6–19 and 12L fractional thresholds. Each engine passed 83 checks with route feature intersection confirmed. See `ZOOM_CONSISTENCY_REPORT.md`. |
| Live style / tile responses | Pass | Every completed style/tile response in the three live runs returned HTTP 200. Firefox/WebKit recorded in-flight tile cancellations while the camera changed; no non-200 response or console error occurred. |
| Full Playwright suite | Pass, 96 passed / 15 skipped / 0 failed | Final deterministic suite was run serially per engine: Chromium 32/5 skipped, Firefox 32/5 skipped, WebKit 32/5 skipped. The skips are the opt-in live integration cases because this run did not set `WAYPOINTR_LIVE_MAP=1`. |
| Complete opt-in live suite | Pass, 15 passed / 0 failed | All five `@live` cases passed in each engine with one worker. This includes app route switching, live map/tile integration, combined PTv1 overview selection, exact representative zoom checks, and 12L street zoom. |

The browser runs required host access because sandboxed browser launch/local-preview access is restricted by macOS permissions. Headless Chromium used software WebGL; dedicated-GPU performance is not measured. The 11.3 → 11.56 discrepancy came from a wheel delta, which is relative input rather than an exact camera command. Exact checks now use the MapLibre e2e hook and render events; the hook is absent from normal production builds.

An earlier concurrent run timed out; the final serial-per-engine suites completed cleanly after fixing the fractional wheel assertion. Still outstanding: mobile live pinch/orientation checks and live all-route raster verification. External route-data truth is not established by a rendered line.

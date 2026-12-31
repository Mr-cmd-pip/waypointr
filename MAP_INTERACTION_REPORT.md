# Map interaction and camera audit

## Scope and evidence

This is a code-path audit of the Phase 2 MapView implementation. Statements below describe implemented behavior or source-level gaps; they are not claims that each interaction was exercised in a real browser during this sub-audit. Cross-browser execution is recorded separately in `MAP_BROWSER_COMPATIBILITY.md` and visual evidence in `MAP_RENDERING_AUDIT.md`.

## Existing behavior

- MapLibre initializes once in `MapView`; the default center is Cebu at zoom 11.3, with limits 6–19. Navigation controls provide plus/minus zoom, map keyboard support is described by the canvas accessible name, rotation is disabled, and the Geolocate control is present.
- A route hit query uses a 10 px screen-space box and stable route IDs. A shared corridor opens a scrollable chooser with all route hits, route links, mode/origin/destination/direction/operator details, and initial focus on its first link. Hover text is separate and only available with a pointer.
- Selected geometry and stop features update their dedicated GeoJSON sources. The directory/background source is not repopulated on selection changes while the highlight is active. Map-level style reloads re-add sources/layers and the data effect repopulates them after `style.load`.
- Theme changes call `setStyle(..., { diff: false })`. MapLibre retains the camera through the style replacement in principle; the application does not explicitly snapshot/restore camera state. Tile errors after style load show an unavailable-tile status.
- `Fit route` uses `fitBounds` with `maxZoom: 15.5`, the current map padding and a 500 ms transition (zero duration under reduced motion). A new fit key resets `userMoved`; fit is skipped after user movement. A selected stop uses `easeTo` with a floor zoom of 15.5.
- The mobile sheet height is passed as bottom padding. The fit effect reacts to fit key and bottom padding; this intentionally refits after the sheet settles if the user has not moved the map.
- Map event listeners are attached in the one-time effect. Cleanup removes window error/rejection handlers and WebGL canvas handlers, clears timers, and calls `map.remove()`, which disposes MapLibre-managed listeners, sources, layers, markers, controls and canvas.

## Interaction risks found in source

1. **Viewport padding dependency is incomplete.** The fit effect depends on `props.fit?.key` and `props.padding.bottom` only. Changes to top/left/right padding do not refit. Desktop sidebar is adjacent to the map rather than overlaying it, so no sidebar padding is currently needed; this can become incorrect if map overlays/panels add side padding.
2. **Resize does not refit the active route.** The resize handler recalculates place-marker visibility only. MapLibre can resize the canvas, but a route previously fitted into the old viewport is not reframed after orientation/window changes. This is particularly relevant when the viewport changes aspect ratio while a route remains selected.
3. **Popup focus restoration is missing.** The first chooser link is focused on opening, but the route link removes the popup without restoring focus to the canvas or a stable map control. Keyboard users may lose their place after dismissing the chooser. The hover popup also has no keyboard equivalent, though route clicks do.
4. **Marker collision detection does not suppress visual collisions.** `updateMarkerVisibility` sets a `data-colliding` diagnostic flag and avoids adding a collided position to its `kept` array, but all markers that pass zoom/opacity still get `visibility: visible` and pointer events. Thus the calculation does not itself prevent visual overlap; it only marks collided elements and changes z-index on focus. It also sorts only by `featured`, not by selected/transfer/verified priority. Actual rendered overlap counts need browser measurement.
5. **Place collision positions are only recomputed after move end/resize.** During camera animation marker DOM positions move with MapLibre, while the collision classification is not refreshed until the move ends. Expect temporary overlaps while panning/zooming if nearby markers are visible.
6. **Hit chooser focus lifecycle is partial.** The popup list is bounded to 52vh/320px and scrollable, which is suitable for crowded corridors, but popup close/focus-return behavior and viewport-edge placement need direct browser tests.
7. **Rapid camera animation cancellation is delegated to MapLibre.** New `fitBounds`/`easeTo` calls are issued without an explicit application-level cancellation/token policy. MapLibre normally supersedes prior camera transitions, but this was not verified under rapid route switching here.
8. **Fit Route is geometry-driven only.** It uses route bounds. It does not include selected stop/terminal geometry unless those coordinates are already inside the route bounds, and current `maxZoom: 15.5` intentionally prevents excessive zoom for short paths.

## Fractional zoom discrepancy

The previous live check tried to reach zoom 11.3 using a single wheel event with `deltaY = 60`, then asserted a tolerance of ±0.12. The measured 11.56 means that wheel input applied a ~0.56 zoom change; it does not show that MapLibre snapped the map to an integer or that a paint interpolation failed. That input is not a reliable way to target an exact fractional zoom. Use a deterministic `map.setZoom(target)`/`zoomTo(target, {duration: 0})` fixture for exact threshold assertions, and separately test real wheel input for monotonic change and retained route visibility. Live user wheel behavior should not be asserted to land on a specific decimal.

## Recommended regression coverage

- Assert route geometry remains selected while `setZoom` visits integer and fractional thresholds in both directions; separately verify wheel and control input only for direction of change and stable route identity.
- Select a route, resize the map container and change portrait/landscape viewport; verify the route remains in bounds when fitting is expected, without triggering repeated fit after manual movement.
- Switch route/theme/direction rapidly and assert camera movement settles at the latest selected target, with no duplicate map layer IDs or errors.
- Open the shared-corridor chooser at an edge of the map; test all results by keyboard and touch, close it, and verify focus restoration.
- Measure visible marker bounding-box intersections after settled map movement, not just the application’s `data-colliding` flag; test terminal/port and selected-point priority.
- Inspect map canvas, popups, controls and bottom sheet at each listed mobile/desktop viewport and orientation. Include reduce-motion mode.

## Current evidence limits

No new user-interaction tests were executed in this source audit. A source-level diagnosis is not a visual or accessibility pass. WebGL availability, live basemap behavior, camera settle times, marker overlap counts and FPS require Playwright/browser evidence.

## Phase 3 implementation and verification update

The source-level limitations above are historical. Phase 3 added these changes:

- Place markers are projected and grouped in screen space with a grid-assisted union-find pass. Featured locations win the representative position; a badge and accessible chooser preserve access to all colliding places. Hidden group members are removed from pointer and keyboard interaction until they become the representative.
- Collision updates run during map movement via one scheduled animation frame and after resize. A `ResizeObserver` resizes MapLibre when the host panel changes size and is disconnected on map cleanup.
- The shared route popup and place chooser have named dialog roles, keyboard activation, Escape handling and focus return. The chooser does not truncate route or place choices.
- An e2e-only MapLibre camera hook supports exact zoom tests. It is included only by `vite build --mode e2e`; production builds do not expose the hook.

Focused Playwright checks passed in Chromium, Firefox and WebKit for measured marker collisions, keyboard chooser use, Escape dismissal, focus restoration, axe critical/serious findings, and desktop panel resize. All 153 geometry-bearing records were selected in the deterministic route-chunk tests in each engine. The final complete deterministic Playwright suite passed **96 tests, skipped 15 opt-in live cases, and failed none** across Chromium, Firefox and WebKit, run serially per engine. The separately enabled complete live suite passed **15/15** across the same engines. Earlier parallel runs timed out during map initialization; final engine-isolated runs completed.

The focused tests use a deterministic blank style for marker/camera behavior. Separate live-map tests use the real OpenFreeMap style and tiles and are not counted as deterministic fixture tests. They verify selected-route rendering and exact integer/fractional zoom behavior; see `MAP_BROWSER_COMPATIBILITY.md` and `ZOOM_CONSISTENCY_REPORT.md` for the final counts.

Remaining limits: no mobile GPU pinch or orientation sweep was completed, no runtime FPS/memory profile is available, and resizing preserves the map canvas but does not automatically refit a route after a user-controlled camera movement.

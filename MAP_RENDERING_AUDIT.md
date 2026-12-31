# Phase 3 map rendering audit

## Scope and evidence

Inspected all 24 Phase 2 Chromium/WebGL2 viewport captures for 17B, 12G, 17C and 17D, plus all 12 existing 12L before/after captures. The Phase 2 captures are 1280×720 screenshots of the local production preview with live OpenFreeMap tiles. They are visual evidence for those exact states, not a complete route-accuracy proof. The earlier 12L pair is useful for the direction and marker-content change, but camera centers differ at some zooms, so it is not a pixel-diff comparison.

| Route | zoom 9 | zoom 11 | zoom 13 | zoom 15 | zoom 17 | zoom 19 |
|---|---|---|---|---|---|---|
| 12G | [9](artifacts/screenshots/network/chromium/12G-zoom-9.png) | [11](artifacts/screenshots/network/chromium/12G-zoom-11.png) | [13](artifacts/screenshots/network/chromium/12G-zoom-13.png) | [15](artifacts/screenshots/network/chromium/12G-zoom-15.png) | [17](artifacts/screenshots/network/chromium/12G-zoom-17.png) | [19](artifacts/screenshots/network/chromium/12G-zoom-19.png) |
| 17B | [9](artifacts/screenshots/network/chromium/17B-zoom-9.png) | [11](artifacts/screenshots/network/chromium/17B-zoom-11.png) | [13](artifacts/screenshots/network/chromium/17B-zoom-13.png) | [15](artifacts/screenshots/network/chromium/17B-zoom-15.png) | [17](artifacts/screenshots/network/chromium/17B-zoom-17.png) | [19](artifacts/screenshots/network/chromium/17B-zoom-19.png) |
| 17C | [9](artifacts/screenshots/network/chromium/17C-zoom-9.png) | [11](artifacts/screenshots/network/chromium/17C-zoom-11.png) | [13](artifacts/screenshots/network/chromium/17C-zoom-13.png) | [15](artifacts/screenshots/network/chromium/17C-zoom-15.png) | [17](artifacts/screenshots/network/chromium/17C-zoom-17.png) | [19](artifacts/screenshots/network/chromium/17C-zoom-19.png) |
| 17D | [9](artifacts/screenshots/network/chromium/17D-zoom-9.png) | [11](artifacts/screenshots/network/chromium/17D-zoom-11.png) | [13](artifacts/screenshots/network/chromium/17D-zoom-13.png) | [15](artifacts/screenshots/network/chromium/17D-zoom-15.png) | [17](artifacts/screenshots/network/chromium/17D-zoom-17.png) | [19](artifacts/screenshots/network/chromium/17D-zoom-19.png) |

## Screenshot findings

- **Zoom 9:** all four routes occupy only a small red mark around Cebu City at regional scale. The route itself is hard to distinguish from the endpoint/terminal marker pile. For example, 12G and 17D each show a congested, overlapping set near Mactan/Cebu in `*-zoom-9.png`; this is a clutter issue, not evidence that route geometry is absent.
- **Zoom 11:** selected red geometry becomes visible, but terminal/port symbols crowd together over Cebu City and Mactan. 12G and 17C show several disconnected-looking red fragments. Phase 2 geometry results retain genuine component gaps, so these images cannot establish whether any particular gap is a source defect.
- **Zoom 13:** route strokes are clear and geographically legible across the urban extent. The 12G image shows distinct branches/sections and 17B/17C/17D show continuous-looking portions at this viewport. Background terminal markers still compete with the route in the dense coast/central-city area.
- **Zoom 15:** visible route sections remain readable against street detail, though the casing plus route stroke is visually heavy at the sharp bends. The camera is centered on a portion of each route; long routes extend beyond the screenshot edges. `17D-zoom-15.png` shows a prominent horizontal segment with another segment clipped at the left edge.
- **Zoom 17 and 19:** these are not full-route views. 17B and 17D show no route stroke in the viewport at either zoom; 12G shows no stroke at these captures; 17C shows a clipped section at the left/top edge. The layer can still exist while the camera's center-anchored zoom puts its geometry outside the viewport. The existing Fit route control is visible and is the recovery action. These captures expose that “feature exists in rendered layer” is weaker than “selected route is visible in the viewport”; the latter needs a separate viewport-intersection assertion. They do not prove that MapLibre dropped the geometry.
- **12L before/after:** the before z9 screenshot shows the misleading `Ayala → Escario-Labangon` title/direction toggle and “Stops (53)”; after z9 shows combined OSM overview and approximate pickup locations (43 sampled entries, 39 unique coordinates). The direction confusion is removed. At after z17/z19, multiple selected stop dots cluster tightly around the route loop; because these are derived samples, marker overlap remains a readability issue and must not be interpreted as multiple confirmed stops.
- **Layout:** the 448 px sidebar uses about 35% of a 1280 px viewport, leaving a 832 px map. Legend and controls are stable and readable in the examined captures. The selected route content and action rail remain visible; the 12L full pickup list scrolls below the fold by design. There are no screenshots here for dark theme, portrait/landscape mobile, small tablet, resize, keyboard-visible, touch, or popup states.

## Code-level rendering and interaction findings

1. **Zoom interpolation exists, but selected route width is broad at street zoom.** `addLayers()` linearly interpolates selected width from 2.6 px at z6 to 7.6 px at z19 and casing from 5.5 px to 10.5 px. Rounded joins/caps are set. The inspected z15 and z17 images show strong contrast, but the combined casing/stroke can cover a narrow road/intersection at the largest scales. This should be evaluated against actual high-zoom route viewport tests before changing widths.
2. **Route-code labels already use native symbol collision.** The background code layer starts at z12.5 and fades in toward z15, with `text-allow-overlap:false` and `text-ignore-placement:false`. This is appropriate progressive behavior; no all-route label density measurement was run in this screenshot pass.
3. **HTML place-marker collision is detected but not suppressed.** `updateMarkerVisibility()` projects marker positions and sets `data-colliding`, but the collision branch still leaves `visibility`, opacity and pointer events enabled. It does not cluster or hide the colliding marker. The screenshots corroborate visible piles near the port/terminal cluster. No quantitative count is reported because these screenshots were not instrumented with a rendered-position collision sampler.
4. **Selected stop symbols have two visibility behaviors.** Before z16, MapLibre's symbol collision can declutter stop symbols. At z16+, the detailed layers set `text-allow-overlap:true` and `text-ignore-placement:true`, prioritizing selected stops but allowing visible overlaps. The after 12L z19 capture shows at least a close cluster of selected stop symbols; an accessible grouped chooser is preferable to silently removing boarding information.
5. **Map hit popup access is not capped at 12.** `routesAt()` deduplicates by stable route ID. The click popup loops all hits and has a scrollable list (max-height `min(52vh, 320px)`); each route is a focusable link with mode, endpoints, direction and operator details. Hover text alone is truncated to eight labels. The inspected implementation does not show viewport-specific popup max-height/width adaptation beyond MapLibre's popup placement and a 260px max width; narrow/mobile chooser behavior still needs browser verification.
6. **Camera fit has explicit user padding and reduced motion.** Route selection can call `fitBounds` with computed panel padding and a 15.5 max zoom; Fit route repeats it. User-originated movement blocks automatic fit on subsequent padding changes. This supports stability, but existing zoom captures zoom around the current center rather than asserting the selected route stays in frame. A viewport-intersection check should distinguish intentional pan/zoom from disappearance.

## Measurement limits and next verification

- The images are actual Chromium WebGL2 live-tile captures. They do not supply reliable marker overlap counts, line-to-road error in meters, or tile-by-tile feature identity. Those require browser-side projected coordinates and route/stop source data.
- No live Firefox or WebKit screenshot evidence is present in this batch. Prior Phase 2 notes report deterministic fixture checks in all three engines but public live map verification only in Chromium. Do not generalize the Chromium screenshots to other engines.
- The screenshots do not cover the Phase 3 fractional thresholds, zoom-in/out direction comparison, resize/orientation, themes, popups or mobile sheet behavior. They are a baseline for route appearance only.
- Performance cannot be quantified from screenshots. Phase 2's source-update counter test establishes fewer redundant base-source updates when a selected route changes, but it is not a frame-time or memory profile.

## Priority for Phase 3

1. Instrument actual on-screen route visibility and marker collision counts in the WebGL test harness; validate all requested integer/fractional thresholds with achieved zoom read-back.
2. Make colliding terminal/port markers resolve accessibly (group/count/chooser) rather than leaving every overlapping hit target active. Keep exact coordinates unchanged and prioritize focused/selected places.
3. Keep selected route and stop emphasis visually strong while reviewing the broad high-zoom casing against road widths. Preserve MapLibre line-symbol collision for route labels.
4. Verify Fit route, sidebar/bottom-sheet padding and camera preservation during panel/theme/resize changes in Chromium, Firefox and WebKit where WebGL is available.

## Map rendering rating from this evidence

**7/10 (pre-Phase-3 baseline).** The selected route has a clear mode color and casing, route details are explicit about combined/approximate data, the legend and controls are visible, and route geometry remains in the dedicated highlight layer. The score was held back by dense overlapping terminal and selected-stop symbols, partially off-screen routes at street zoom unless users refit, unmeasured viewport collision handling, and absent dark/mobile/cross-browser live-tile visual evidence.

## Phase 3 implementation and browser evidence

The pre-Phase-3 collision findings above are superseded by the new screen-space grouping. Place markers whose projected boxes collide are grouped without altering geographic coordinates; the highest-priority member remains as an accessible count marker, colliding DOM markers are hidden from pointer and keyboard access, and a focusable chooser exposes every grouped place. Selected route-stop symbols continue to use native MapLibre collision layout.

- At 1280 × 900 and achieved zoom 14.65, Chromium, Firefox and WebKit each measured **7 visible DOM place markers, 2 grouped clusters, 4 hidden colliding markers, and 0 overlapping visible marker bounding-box pairs**. The before screenshots showed crowded terminal clusters, but no baseline bounding-box instrumentation existed, so a numeric before count is unavailable.
- The three engines passed keyboard activation, chooser visibility, Escape dismissal, focus return, and axe checks for critical/serious findings. The focused sidebar-collapse test passed backing-canvas size assertions in all three engines.
- Actual live MapLibre/OpenFreeMap tests passed in Chromium, Firefox and WebKit for selected 12L, CEBRT, a Ceres provincial service and a ferry. The tests required successful style and tile responses and rendered route features. Actual canvas captures are in `artifacts/screenshots/phase3/after/`; exact achieved zoom is encoded in their filenames. The final Chromium sweep samples each integer zoom 6–19 and fractional 12L thresholds; see `ZOOM_CONSISTENCY_REPORT.md` for the run results.
- The full opt-in live integration suite passed 15/15 across the three engines, including route switching, default map/tile integration, combined PTv1 route overview selection and 12L street zoom checks.
- Headless browsers used software WebGL. This verifies map rendering paths but does not measure dedicated-GPU performance or establish official route accuracy.
- Representative after captures: [12L z9](artifacts/screenshots/phase3/after/chromium/12L-zoom-9-actual-9.00.jpg), [12L z11](artifacts/screenshots/phase3/after/chromium/12L-zoom-11-actual-11.00.jpg), [12L z13](artifacts/screenshots/phase3/after/chromium/12L-zoom-13-actual-13.00.jpg), [12L z15](artifacts/screenshots/phase3/after/chromium/12L-zoom-15-actual-15.00.jpg), [12L z17](artifacts/screenshots/phase3/after/chromium/12L-zoom-17-actual-17.00.jpg), [12L z19](artifacts/screenshots/phase3/after/chromium/12L-zoom-19-actual-19.00.jpg), [CEBRT z15](artifacts/screenshots/phase3/after/chromium/CEBRT-zoom-15-actual-15.00.jpg), [ferry z15](artifacts/screenshots/phase3/after/chromium/ferry-zoom-15-actual-15.00.jpg). After captures are JPEG quality 88 to keep the local evidence set manageable; before captures remain original PNGs.

The old statement that HTML collisions were only flagged is no longer current. Route visibility remains camera-dependent after a manual pan/zoom; Fit route is the explicit complete-route framing action.

## Map rating

| Measure | Before Phase 3 | After Phase 3 |
|---|---:|---:|
| Map usability | 7/10 | 8/10 |
| Route visualization | 7/10 | 8/10 |

The increase reflects measured reduction of visible marker overlap, keyboard-accessible chooser behavior, map host resizing, a completed three-engine deterministic suite, and actual three-engine route rendering at exact zoom levels. Scores stop at 8 because live mobile gestures and runtime performance were not measured, and the underlying transportation geometry still has unresolved source-quality findings.

# Mobile experience report

## Scope

Reviewed local production-build screenshots at 320×568, 375×667, 390×844 and 412×915, plus 768×1024 and the desktop widths, in both themes. Existing Phase 4.5 responsive Playwright coverage also includes landscape and 200% root font sizing. Phase 5 visual captures use the deterministic MapLibre fixture; they are not physical-device tests.

## Findings and changes

- **Planner controls:** the baseline swap button covered the right side of both endpoint rows, including map/location actions. It now occupies a separate labeled 44px row between A and B. A Playwright collision assertion checks the swap against both input rectangles at mobile and desktop widths.
- **Bottom sheet:** the existing collapsed/intermediate/expanded sheet and accessible handle remain unchanged. Screenshots show a clear map band above the sheet and stable navigation inside it.
- **Map controls:** legend is collapsed by default, leaving room on the map until a user opens its key. Fit and reset controls remain available.
- **Readable content:** endpoint names can ellipsize within narrow inputs without horizontal overflow; complete selected values remain in the control and route result information is in the panel.
- **Touch:** swap and input-side actions meet or exceed a 44px height. Existing filters and timeline actions retain their current sizing and keyboard support.

## Evidence and limits

Before and after screenshots are under `artifacts/screenshots/phase5/{before,after}/`. Visual Playwright capture passed on Chromium for both sets. Existing responsive regression checks remain part of the full suite. This report does not claim testing with a physical mobile keyboard, pinch gestures on hardware, iOS safe-area sensors or a screen reader.

No additional mobile architecture or feature was introduced.

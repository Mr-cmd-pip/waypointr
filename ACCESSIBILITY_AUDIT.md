# Accessibility audit

Target: WCAG 2.2 AA. Automated axe checks are regression signals, not a conformance certification.

## Automated coverage

Playwright includes axe checks for the main route browsing view, planner, map fallback, and 12L route detail in light and dark themes. Keyboard-focused tests exercise route/location search suggestions and route controls. The route and map chooser tests cover accessible names, selection state and focus return. Offline deterministic contrast analysis checks mode tokens and muted text without a tile-service dependency; live map label/background sampling is a separate opt-in check.

## Responsive and reduced motion

The browser suite checks small widths down to 320 px, desktop through 1920 px, landscape cases and a 200% root-font-size scenario. Existing reduced-motion and map interaction behavior remains covered by the project’s earlier regressions.

## Result

The full five-project Playwright run passed all axe checks with **no serious or critical violations** across routes, planner, terminals, saved places and 12L detail/map fallback in light and dark themes. Keyboard tests passed for explicit Colon suggestion selection. Responsive overflow checks passed at all tested viewport sizes/orientations and at the 200% root-font scenario. No manual assistive-technology session has been run in this phase; the suite gates serious/critical axe findings and does not claim all minor findings are absent.

## Limits

Automated checks do not establish screen-reader usability, map comprehension without sight, native mobile keyboard behavior, or complete WCAG 2.2 AA conformance. Transportation instructions remain available as text and route distinctions use labels in addition to colors. Live basemap contrast cannot be reported as verified when public style/tile access is unavailable.

# WayPointr Design Audit — Product Refinement

**Status:** Local redesign complete; awaiting product review before any push or deployment.  
**Baseline:** deployed interface at commit `74d05966b8fda6f41225ea5aa5840446c12c0816` and screenshots under `artifacts/screenshots/before/`.  
**Scope:** route browsing, trip planning, route instructions, terminal browsing, Saved, responsive layout, and map panel framing. Route data and routing behavior were preserved.

## What kept the previous interface at 7/10

- Route browsing had a search box followed by an undifferentiated list. Route codes, service type, destination, and fare had similar visual weight, so scanning the service most likely to match a trip took longer than necessary.
- Mode filters could be clipped in a narrow panel. Their active state was recognizable, but the filter row did not make all choices apparent at once.
- Trip planning exposed capable inputs and route candidates, but results were dense nested cards. Time, fare, transfers, and walking were not presented as a consistent comparison row, while detailed steps did not read as a journey.
- Terminals and Saved shared the same low-emphasis list styling. Saved’s empty state was only explanatory text, with no clear next action.
- The map occupied the largest part of the desktop, yet the information panel could not be hidden. Map controls and data-rich route content had no clear hierarchy when a user was comparing a commute.
- The visual system had an identifiable signboard palette and Barlow type, but spacing, input treatment, result states, and selected states varied between sections. The interface looked like several working screens rather than one product system.
- The service-status and fare caveats were correct but competed with decision details. Riders need an obvious route, direction, boarding point, and uncertainty before the longer explanation.

## Design decisions

### Identity and tokens

- Kept WayPointr’s red location mark, Barlow Condensed display type, Barlow body type, and enamel route plates. The red signboard remains the high-attention accent; navy ink and porcelain surfaces carry the layout.
- Added centralized surface, brand-wash, active-surface, and shadow tokens. Mode colors remain paired with pictograms and text labels.
- Standardized the directory search field, compact mode filters, route result surface, empty state, selected itinerary, and timeline markers. The same surfaces work in light and dark mode.
- Kept transitions short and removed them under `prefers-reduced-motion`.

### Map and desktop framing

- Widened the normal desktop panel to 448px and use 390px at 900–1199px so route copy remains legible without taking over the map.
- Added an accessible hide/reopen control. Collapsing the panel gives the map the full viewport; reopening restores the current section and state.
- Increased the visual weight and hit area of MapLibre control groups. Existing clean-default route behavior, route selection, markers, fit logic, and mapless fallback remain intact.
- Kept the mapless state honest. It still reports WebGL failure and keeps commute workflows in the sibling panel; it does not simulate a map.

### Route directory

- Added a focused page heading and one-line search guidance.
- Reworked results into signboard-led rows: route code and vehicle icon, endpoints, mode, operator where known, mapped fare when available, and a favorite action. A single note explains that mapped service operation is unconfirmed instead of repeating the same caveat on every row.
- Made filters wrap so all five transport types stay visible at every tested width. Added clear-search, clear-filters, and specific empty-search feedback.
- Removed a redundant custom accessible name from route links after axe reported a visible-label/name mismatch. The visible code, mode, and endpoint text now form the link name.

### Trip planning

- Added a clear planner entry point and grouped the A/B location controls, travel-mode choices, departure control, and results.
- Kept the existing autocomplete, location picker, permission behavior, mode filters, saved destination, swap action, and URL state.
- Route options now compare estimated duration and fare first, followed by service badges, transfer count, and walking distance. Existing ranking labels only appear when the router supplies them.
- Expanded selected results into a vertical walk/ride/local-connection timeline. Route code, direction, boarding and drop-off, distance, modeled fare, waits, and unverified inferred pickup points are separated by step.
- Moved the long fare/schedule methodology into a disclosure so it remains available without pushing the commuter instructions down the screen.

### Terminals and Saved

- Added section-specific headings and search guidance to Terminals & Ports. Terminal rows now group mode, name, type, and mapped route count into consistent result surfaces.
- Replaced Saved’s empty paragraphs with distinct empty states and links to browse routes or terminals. Existing saved records and remove/undo behavior remain unchanged.

## Screenshot evidence

The `before` folder holds the previous phase’s captured baseline; the after folder contains matching post-refinement views captured from the local production build with WebGL intentionally disabled for deterministic UI review. These screenshots verify the surrounding interface and mapless fallback, not live map tiles or production geography.

| View | Before | After |
|---|---|---|
| Route browsing | [before/routes-desktop.png](artifacts/screenshots/before/routes-desktop.png) | [after/routes-desktop.png](artifacts/screenshots/after/routes-desktop.png) |
| Trip planner | [before/trip-planner-desktop.png](artifacts/screenshots/before/trip-planner-desktop.png) | [after/trip-planner-desktop.png](artifacts/screenshots/after/trip-planner-desktop.png) |
| Journey instructions | — | [after/trip-plan-steps.png](artifacts/screenshots/after/trip-plan-steps.png) |
| Terminals | [before/terminals-desktop.png](artifacts/screenshots/before/terminals-desktop.png) | [after/terminals-desktop.png](artifacts/screenshots/after/terminals-desktop.png) |
| Saved | [before/saved-desktop.png](artifacts/screenshots/before/saved-desktop.png) | [after/saved-desktop.png](artifacts/screenshots/after/saved-desktop.png) |
| Dark theme | [before/theme-dark.png](artifacts/screenshots/before/theme-dark.png) | [after/theme-dark.png](artifacts/screenshots/after/theme-dark.png) |
| Map fallback at 320px | [before/map-unavailable-mobile.png](artifacts/screenshots/before/map-unavailable-mobile.png) | [after/map-unavailable-mobile.png](artifacts/screenshots/after/map-unavailable-mobile.png) |

The prior live-map screenshots remain in `artifacts/screenshots/after/live-map-*.png`. They come from the previous deployed build and should not be read as a live-map regression test for this un-deployed redesign.

## Verification in this phase

- Unit tests: **138 passed**.
- Playwright deterministic suite: **42 passed, 6 skipped** across Chromium, Firefox, and WebKit. The skips are the existing live-provider and explicitly configured production-URL tests.
- Playwright checks include nine widths from 320px through 1920px, plus light/dark overflow checks at each width. All four main sections receive axe checks in light and dark themes; no serious or critical findings were reported.
- Typecheck, lint, data validation, scenario audit, and production build passed. Data validation remains 154 routes, 0 structural errors, and 161 review items; scenario audit remains 29/32 planner candidates.
- Deterministic browser screenshots show the new UI at the project’s desktop viewport, 320px, and 1920px. They do not replace manual review on physical mobile devices or a screen reader.

## Ratings and limits

Ratings are product judgments tied to this evidence, not a claim of live operator correctness. Previous scores are from the last audit; “performance” was unverified then and remains unverified because a fresh numeric Lighthouse report was not obtained.

| Category | Previous | This phase | Why / what keeps it below 10 |
|---|---:|---:|---|
| Visual design | 7 | 8.5 | Clearer hierarchy, shared surfaces, more legible route cards and selected results; the visual system is still compact and primarily utility-led. |
| User experience | 7.5 | 8.5 | Faster route scanning, a complete selected-trip timeline, and actionable empty states; route truth and service availability remain uncertain. |
| Branding | 7 | 8 | Existing Cebu signboard identity is more consistent across routes and modes; brand expression has not been validated with commuters. |
| Navigation | 8 | 8.5 | Search, filters, tabs, and collapsible desktop panel make the map and section navigation clearer; mobile navigation remains the existing bottom-sheet structure. |
| Map usability | 7 | 7.5 | Panel can collapse and control targets are larger; current screenshots use deterministic mapless mode and the latest live map check was intermittent. |
| Route visualization | 7 | 7.5 | Selected itinerary steps now map to a clear timeline and explicit route badges; real-world geometry and stop truth remain unverified. |
| Search experience | 7.5 | 8 | Search and filter hierarchy, clear actions, and wrapped mode filters improve scanning; autocomplete locality data remains incomplete. |
| Trip planning | 7 | 8.5 | Options foreground time/fare/walking/transfers and show separate walk, ride, and inferred connection steps; estimates and service operation are not live verified. |
| Mobile responsiveness | 8 | 8.5 | Both themes stay free of horizontal overflow at all nine widths and the sheet structure is preserved; device keyboard and touch testing remain incomplete. |
| Accessibility | 7 | 8 | axe found no serious/critical violations across four main sections and both themes in three engines; manual assistive-tech review and minor findings remain. |
| Performance | Unverified | Unverified | Build remains small outside the lazy MapLibre chunk; no numeric Lighthouse run is available. |
| Functionality | 8.5 | 9 | 138 unit and 42 browser checks pass, including the new panel and itinerary UI; production cross-browser and live map tests were not rerun for this local build. |
| Overall quality | 7 | 8.2 | A much more coherent commuter interface; unverified route accuracy, live map reliability, and performance prevent a 9/10 claim. |

## Remaining limitations and next work

- Current operator availability, fares, schedules, and many route paths still need official-source verification. See `ROUTE_DATA_REPORT.md`.
- Live map provider reliability and Lighthouse performance remain unverified for this local redesign. The map controls and layout were not manually evaluated against current live tiles in all browsers.
- No custom Home/Work labels, editable saved-place names, or reliable real-world access/walking paths were added because those features need product/data support beyond visual refinement.
- Review this local branch and screenshot set before any push or deployment, as requested.

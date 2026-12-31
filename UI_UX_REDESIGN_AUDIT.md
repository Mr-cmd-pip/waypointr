# Phase 5 UI/UX redesign audit

## Scope and baseline

This pass continues the existing WayPointr redesign and preserves routing, transport records, MapLibre behavior and the established red signboard identity. The baseline was captured from the local production E2E build before Phase 5 code changes, at 320, 375, 390, 412, 768, 1024, 1366, 1440 and 1920px, in light and dark themes. Matched images are in `artifacts/screenshots/phase5/before/` and `artifacts/screenshots/phase5/after/`.

The browser run used the deterministic style fixture. It verifies MapLibre route layers and UI layout without external tile variability; it is not evidence of live tile quality. The screenshot set contains 42 before and 42 after images: route directory at all nine widths, plus planner, terminals, saved, 12L detail, planner with selected endpoints and map fallback at 390px and 1440px in both themes. The planner-filled images do not show recommendation cards.

## Evidence from the original screens

- On the 390px planner screenshot, the swap control overlapped both endpoint rows and competed with the map-pick and current-location buttons. This obscured actions and made the A/B relationship harder to scan.
- The desktop legend opened expanded and covered an area of the route map on route and directory screens. It remained useful when requested, but did not need to take space by default.
- Fare source wording appeared inline with route facts. Provenance should remain available while the visible row emphasizes the value or uncertainty a rider needs first.
- The core visual system already had strong route plates, red branding, a readable route list, collapsible panel, accessible autocomplete, timeline and dark-theme coverage. Replacing those pieces would have added risk without evidence of a benefit.

## Implemented decisions

1. Moved the swap button to a dedicated full-width row between the two location fields. It has a visible “Swap” label, a 44px minimum target and retains the existing accessible name and behavior.
2. Made the map legend collapsed on initial render. Its existing control still opens all mode and terminal keys on demand.
3. Shifted page surfaces from cool blue-gray to warm paper and quiet charcoal while retaining the signature red, map mode colors and signboard typography. The body now prefers a native UI sans stack; Barlow Condensed remains for display and route-code identity.
4. Added named spacing, radius, motion, control and elevation tokens. Updated browser theme colors to track the new light/dark page surfaces.
5. Kept route fare estimates/unknown status visible while moving long fare rules and sources into a disclosure for all routes. The 12L combined relation summary remains unchanged and direction-specific fare distance is still explicitly unavailable.
6. Added screenshot capture and regression assertions for legend default state, planner control collision, responsive states and the fare disclosure.

No transportation record, route geometry, routing score, fare value or service status was changed.

## Verification

- Before capture: 42 screenshots, Playwright capture test passed.
- After capture: 42 matching screenshots, Playwright capture test passed.
- Unit tests: 176 passed.
- Typecheck: passed.
- Lint: passed.
- Offline contrast audit: 0 failures; badge text contrast ranged from 5.39:1 to 7.17:1; muted text passed in both themes.
- Full browser, accessibility, data and build results are recorded in `VISUAL_REGRESSION_REPORT.md`.
- The full browser matrix had one Mobile Chromium synchronization failure; after updating the readiness wait, the isolated case and complete Mobile Chromium project passed. The other four browser projects passed on the original full run. There was no second all-project run after this test-only correction; see the exact counts and skips in `VISUAL_REGRESSION_REPORT.md`.
- 176 unit tests passed. Typecheck, lint, deterministic E2E build, contrast check and dataset audits passed. Lighthouse remains unmeasured because the local tool dependency is absent.

## Rating method and assessment

Ratings compare the same local application states and screenshot matrix. Previous values use the end-of-Phase-4.5 `DESIGN_AUDIT.md` scores and observed baseline screenshots. They assess interface quality, not independently verified transit accuracy. Performance has no Lighthouse score in this pass unless the final tool run produces one.

| Category | Before | After | Evidence and remaining ceiling |
|---|---:|---:|---|
| Visual design | 8.5 | 8.8 | Warmer surfaces, quieter map chrome and consistent named tokens; route screens remain information-dense by necessity. |
| Typography | 8.0 | 8.5 | Body/control text uses a more neutral system UI stack while Barlow Condensed preserves signboard identity; actual installed font differs by platform. |
| Navigation | 8.5 | 8.5 | Existing section navigation and collapse behavior preserved; this pass did not restructure information architecture. |
| Route browsing | 8.0 | 8.2 | Existing code-led cards stay intact and palette is more cohesive; not every route variant has verified human-readable street differentiation. |
| Search experience | 8.0 | 8.2 | Existing local autocomplete preserved and the planner actions no longer collide; address/geocoder results still depend on optional external access. |
| Trip planning | 8.5 | 9.0 | A/B controls are separated and the swap action is labeled and measurable; route/service availability itself remains partly unverified. |
| Journey comparison | 8.0 | 8.0 | Existing comparative cards and supported labels remain; no additional data was available to strengthen ranking explanation. |
| Journey instructions | 8.5 | 8.5 | Existing text timeline, uncertainty labels and map focus controls remain; physical boarding usability needs commuter validation. |
| Map usability | 7.5 | 8.1 | Legend no longer occludes the map at first view; deterministic fixtures cannot establish live basemap legibility or provider reliability. |
| Mobile experience | 8.5 | 9.0 | Swap no longer covers fields/actions and target is 44px; hardware keyboard, touch and screen-reader behavior were not manually tested. |
| Dark mode | 8.5 | 8.7 | Dedicated charcoal surfaces and matching browser chrome improve distinction; live tile contrast is not included in the offline audit. |
| Accessibility | 8.0 | 8.5 | Axe and keyboard regression suite is retained; automated checks do not establish full WCAG conformance or screen-reader usability. |
| Overall product quality | 8.2 | 8.7 | Specific friction and map clutter were removed while preserving functionality; no claim of 9+ is justified without live-map/device and commuter validation. |

## Remaining design limitations

- Live tile integration, map labels and physical device touch/keyboard behavior require a network-enabled browser/device review.
- Route information and service operation remain subject to the existing data verification findings in the transportation reports.
- There is no manual assistive-technology session or commuter usability study in this phase.
- Lighthouse scores are not inferred from bundle size or deterministic screenshots.

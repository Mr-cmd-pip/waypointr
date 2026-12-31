# Phase 5.5 design gap audit

## Scope and evidence

Reviewed the Phase 5 design audit, system tokens, mobile report, visual regression report and Phase 4.5 verification report. The original 42 before/42 after Phase 5 screenshots were inspected and their tracked contents preserved. New repeatable workflow captures are in `artifacts/screenshots/phase5.5/{before,after}/`; they cover route search, combined 12L, 04D Ramos, CIT-U → Ayala, selected timeline, ambiguous suggestions, a transfer, ferry, unavailable mode-filter result, terminal, saved route, and mobile sheet states. Captures use deterministic MapLibre style fixtures and are not live tile evidence.

The original Phase 5 score was 8.7/10. The material gaps were narrow and observable: “Select to see steps” contradicted an already-selected expanded option; selected/recommended result state was hard to distinguish; selected timeline focus was not visually apparent; a fast bottom-sheet drag could leave the handle before movement was observed; and panel navigation could preserve a prior scroll offset. Phase 5 screenshots also did not include real recommendation cards or several commuter workflows.

## Changes made

- Replaced the misleading itinerary helper with “Compare options · steps below”; marked the ranked first itinerary “Recommended”, the current one “Selected”, and linked its expandable steps with `aria-controls` / `aria-expanded`.
- Added a restrained active-step highlight plus `aria-current="step"` when a user focuses a timeline instruction.
- Increased the sheet handle target to 44px, exposed its current snap state and keyboard shortcuts, and added document-level pointer tracking so a quick swipe remains captured after leaving the handle. `visualViewport` resize updates the sheet around mobile keyboard/viewport changes.
- Reset panel scroll on view/route/direction navigation to prevent opening a new screen halfway down its content.
- Added workflow screenshots and interaction regressions; did not modify route data, fare data, map geography, routing weights, or service assertions.
- Added Lighthouse 13.9.1 as a development-only dependency and retained the project’s existing desktop/mobile production-preview command.

## Requirement-by-requirement assessment

See [DESIGN_REQUIREMENTS_MATRIX.md](DESIGN_REQUIREMENTS_MATRIX.md) for each original 5A–5O requirement and its status. Most design-system and core commuter workflows were already implemented. Remaining gaps are mainly unverified environments (live tiles, physical devices, screen reader) rather than missing app flows. Long route labels remain dense in a few narrow cards, while making every label fully expanded would reduce scanability.

## Rating comparison

Ratings use the Phase 5 criteria and screenshots. These are interface assessments, not route accuracy ratings.

| Category | Phase 5 | Phase 5.5 | Reason / current limit |
|---|---:|---:|---|
| Visual design | 8.8 | 8.9 | More explicit selected/recommended hierarchy and timeline focus; no live basemap evaluation. |
| Typography | 8.5 | 8.5 | No typeface or scale changes were warranted; dense transit names still wrap/truncate on narrow cards. |
| Spacing and alignment | 8.5 | 8.7 | Sheet handle target, input relationships and step focus are clearer; no broad spacing rewrite was justified. |
| Navigation | 8.5 | 8.8 | New views reset panel scroll; back/forward remains in existing tests, but sheet history interaction was not hardware-tested. |
| Route browsing | 8.2 | 8.3 | Existing code-first cards retained; full variant scanability still depends on record-specific distinguishing details. |
| Search experience | 8.2 | 8.3 | Ambiguous suggestions are captured and stay explicit; no data aliases were changed in this design-only pass. |
| Trip planning | 9.0 | 9.0 | Main controls and swap were already strong; selected/result state clarity improved without changing routing. |
| Journey comparison | 8.0 | 8.8 | Added direct Recommended and Selected chips with regression checks; estimates and source coverage still limit certainty. |
| Journey instructions | 8.5 | 8.9 | The active map-focused timeline step is now visible and semantic; street-level direction accuracy is still data-limited. |
| Map usability | 8.1 | 8.1 | UI fixture behavior is stable; live tile quality, labels and provider reliability could not be reviewed. |
| Mobile experience | 9.0 | 9.1 | 44px handle, reliable quick-drag capture and visual viewport resize; real-device gestures not verified. |
| Dark mode | 8.7 | 8.7 | Existing theme remains consistent; deterministic screenshot tests do not establish live tile contrast. |
| Accessibility | 8.5 | 8.8 | Sheet snap state/control relationship and active timeline semantics improved; no manual assistive technology session. |
| **Overall** | **8.7** | **8.9** | Several evidenced interaction defects were corrected. A 9+ score is not supported until live-map and manual device/assistive-tech evidence exists. |

## Remaining blockers

- DNS resolution for the external map tile provider is unavailable in this environment; live integration and live-map screenshots are therefore unverified.
- Lighthouse scores below are from a local production build with external map resources unavailable, not a production network session.
- Axe/automated keyboard tests cannot replace manual screen reader, physical touch, large-text and commuter usability sessions.
- Transportation provenance and operating-status findings remain those in the existing route reports; this pass did not alter them.

## Final verification

- Unit tests: **176 passed** across 21 files.
- Full Playwright production E2E matrix: **175 passed, 0 failed, 40 skipped** in 15.6 minutes. Projects: Chromium, Firefox, WebKit, Mobile Chromium and Mobile WebKit. The two newly added sheet/navigation regressions passed in every project; axe cases passed in all projects.
- Expected skips: five `@live` test definitions × five projects (25; external live tile/style integration); one `@production` test × five (5; requires an explicit production base URL); the Phase 5 capture and Phase 5.5 workflow-capture tests × five (10; screenshot capture was run separately in Chromium). The separate Phase 5.5 capture run passed.
- Typecheck, lint, regular production build, data validation, geometry audit, map integrity audit, journey audit, seeded stress audit and offline contrast audit passed. The validator reports 154 routes, zero errors, 132 review items; the map audit reports 520 findings with their existing severity split. Findings were not suppressed or edited.
- Stress test: 500 deterministic combinations, seed `0x57a921`, zero invariant violations; median 0.278 ms, p95 416.338 ms, p99 856.729 ms, max 3382.456 ms. Heap delta is noisy and not a leak measure.
- Lighthouse: desktop/mobile performance 69/69, accessibility 100/100, best practices 100/100, SEO 92/92. The local preview was measured while public tile DNS was unavailable.
- Live tile rendering and the opt-in deployed URL test remain unverified due unavailable external network access; no live-map pass is claimed.

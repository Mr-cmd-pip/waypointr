# Phase 5 design requirements matrix

Assessment was made against the original Phase 5A–5O specification and the committed implementation at `eabe5c4` / `1f74034`, then checked against the Phase 5.5 changes. “Fully implemented” describes software behavior evidenced by code and local tests; it does not claim independent commuter or operator validation.

| Requirement | Status | Evidence / remaining gap |
|---|---|---|
| 5A Audit all screens and states | Partially implemented | Phase 5 covered route directory, planner, terminals, saved, 12L and fallback at nine widths in both themes. Phase 5.5 adds 13 workflow states (15 after the corrected mobile theme capture). Physical-device and live tile states remain unverified. |
| 5B Central design system and brand | Fully implemented | Shared palette, type, spacing, shape, control, motion and elevation tokens in `src/index.css`; Barlow route identity and red brand retained. |
| 5C Desktop shell and navigation | Partially implemented | Existing collapsible sidebar, navigation, sticky map controls and resizing remain. This pass found and fixed scroll retention when changing panel views. A broader shell redesign was not justified by screenshots. |
| 5D Route directory scanability | Partially implemented | Route code and endpoints lead cards; selected and keyboard states exist; 04D variant data remains independently addressable. Dense/long names still truncate in some narrow cards and can need opening for full distinction. |
| 5E Search and trip planner | Partially implemented | Labeled autocomplete, swap, saved/current location actions, mode/walking/departure controls and ambiguity handling exist. Swap and layout behavior are regression-tested. Live geolocation and physical keyboard behavior were not exercised here. |
| 5F Journey comparison | Partially implemented | Cards expose duration, route badges, transfer/walk, fare uncertainty and comparative labels when supported. Phase 5.5 now clearly marks the first recommendation and selected option. Arrival times depend on estimated departure/time data and remain qualified. |
| 5G Step timeline | Partially implemented | Timeline steps are selectable and synchronized with map focus. Phase 5.5 marks the active step and expands its accessible state; walking estimates and service information remain qualified by source data. |
| 5H Route detail | Fully implemented | Route identity, supported direction/combined overview, fare provenance disclosure, uncertainty, saved state and map route selection are present. No direction or geographic records were changed in this phase. |
| 5I Terminals and saved places | Partially implemented | Browsing, detail, saved routes/places and local persistence exist. Accounts and custom Home/Work profiles are absent; they are unnecessary for this static, no-account product phase. |
| 5J Map interface | Partially implemented | Controls, legend, selected routes, chooser, fallback and camera behavior have deterministic regression coverage. Live map labels, provider latency and tile contrast could not be re-verified. |
| 5K Mobile experience | Partially implemented | Three snap positions, keyboard controls, internal scrolling, safe-area padding, responsive visual viewport tracking and >=44px handle are implemented. Phase 5.5 fixes pointer drag capture after a quick swipe leaves the handle. Hardware touch/keyboard and browser-back sheet behavior remain unverified. |
| 5L Microinteractions | Partially implemented | Existing saved, selected, navigation and disclosure feedback remain; current transitions honor reduced motion. This pass adds visible recommendation/selection and current timeline feedback. More animation was not justified. |
| 5M Themes and accessibility | Partially implemented | Light/dark tokens, axe and contrast audits and keyboard regressions exist. Manual screen-reader testing and live basemap contrast are still required before a WCAG conformance claim. |
| 5N Loading/empty/error states | Fully implemented | Data/map unavailable, no option, unknown fare/schedule and saved-empty recovery paths are present and captured. |
| 5O Verification | Partially implemented | Unit, lint, types, builds, audits, Lighthouse and all-project Playwright rerun completed. Live tiles, physical devices and manual assistive-technology behavior remain unverified. |

## Explicitly out of scope / unnecessary

- New accounts, paid APIs, live tracking, or a framework migration: not required by the current architecture and would add unsupported service claims or operational cost.
- Rebuilding the whole sidebar or map: screenshots showed working identity and hierarchy; the evidenced defects were interaction/state feedback and mobile drag behavior.
- Full map rendering claims from the fixture: prohibited by the lack of live tile access and treated as unverified.

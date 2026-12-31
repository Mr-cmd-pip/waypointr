# WayPointr design system

## Direction

WayPointr should read like a well-kept Cebu route board: familiar red sign plates, direct commuter language and calm map-paper surfaces. The map remains the main canvas; the sidebar helps someone choose and understand a service without competing with it. Controls use predictable placement and generous touch targets. Unverified service details stay visible as uncertainty.

## Tokens

Tokens live in `src/index.css` and are shared by both themes.

| Token family | Choice |
|---|---|
| Brand | WayPointr red `#c8102e`; stronger red `#a50d25`; pale red brand wash |
| Light surfaces | Warm paper `#f8f7f2`, soft paper `#f0eee7`, muted paper `#e6e3da`, raised `#fffefa` |
| Dark surfaces | Ink `#11171d`, raised `#1c252c`, soft `#192128`, muted `#222d35` |
| Text | Near-black `#20262b` / pale `#edf1f3`; muted `#56616a` / `#a9b5bd` |
| Typography | System UI stack for body and controls; Barlow Condensed for route codes, signboard and section display text |
| Spacing | 4px base with 8, 12, 16, 20, 24 and 32px named steps |
| Shape | 10px control, 14px card, 18px panel; route plates retain their distinct squared enamel form |
| Controls | 44px minimum shared control height where the layout permits; primary map actions retain clear labels |
| Motion | 150ms quick feedback, 210ms standard transitions; reduced-motion preference disables transitions and skeleton pulse |

Transportation colors remain centralized as mode tokens and always appear with an icon or label. The deterministic contrast script passed all five mode badge text pairs and muted text in both themes. It does not measure live basemap labels because the audit uses offline fixtures.

## Component rules

- Route codes use the existing enamel plate and condensed type. Keep codes visually distinct from endpoint names.
- Route cards lead with code and endpoint pair; operator and data caveats remain secondary.
- Input controls use a clear label, stable focus outline and 44px actions. The planner swap is a separate row between the inputs, never an overlay on field actions.
- Fare summaries show the available estimate at a glance; the rule, provenance and discount detail are expandable. Unknown fare stays labeled as unknown.
- Selection cannot depend on color alone. Use a selected surface, text, icon, `aria-current` or pressed state as appropriate.
- Map overlays and uncertainty use the existing route-specific line semantics. Visual refinement must not change canonical coordinates or service claims.
- Empty, fallback and offline states explain the situation and offer a relevant next action.

## Responsive behavior

The desktop shell uses the existing collapsible sidebar and map canvas. Mobile keeps the map visible under the three-position bottom sheet, with safe-area handling and panel-owned scrolling. Search and route controls must remain reachable at 320px; the test suite checks horizontal overflow and the explicit swap/input collision regression.

## Accessibility and motion

Use semantic buttons, links, labelled fields and status/alert roles. Maintain a visible focus indicator. Important route, fare and boarding information must be available as text. Follow `prefers-reduced-motion`; map interaction should not require hover. Current automation includes axe and keyboard checks, but this does not replace a manual screen-reader session.

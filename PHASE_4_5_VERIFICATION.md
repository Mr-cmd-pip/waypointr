# Phase 4.5 verification

Status: complete locally; no deployment or push was performed.

## Scope and baseline

This phase starts from `9228078` / `f8e40e9`. It preserves the Phase 1–4 routing, map containment, review registry and design work. Existing project checks had 176 unit tests, typecheck, lint and production build passing. The current work adds reproducible journey review, seeded routing stress, Hagnaya ambiguity coverage, mobile browser projects and expanded responsive checks.

## Browser blocker and resolution

The default sandbox could not bind `127.0.0.1` for Vite preview (`listen EPERM`) and Chromium startup outside the approved runner hit a macOS `MachPortRendezvousServer` permission error. Browser binaries were already installed. No security protections or test assertions were disabled. The Playwright config uses the production-built E2E bundle, starts a strict-port local preview, and blocks service workers for deterministic tests. The existing GitHub Actions workflow installs all three engines and runs the same suite.

With the permitted local browser runner, the production-built app reached Playwright in Chromium, Firefox and WebKit plus Pixel 7 and iPhone 13 emulation: **165 passed, 0 failed, 30 expected skips**. The skips comprise opt-in public tile tests and explicit deployed-URL tests. A separate Chromium smoke check of the ordinary production build returned HTTP 200, rendered route search and an explicit Colon suggestion, and recorded zero page exceptions while tile requests were blocked. Live public tile tests remain separate and require working external DNS/tile access.

## Journey audit

The latest deterministic audit contains 169 scenario-time rows from 39 named OD pairs in both directions, two Manila-time profiles, and edge cases. Counts and root-cause review are in [JOURNEY_FAILURE_REVIEW.md](JOURNEY_FAILURE_REVIEW.md) and [SCENARIO_FAILURE_ANALYSIS.md](SCENARIO_FAILURE_ANALYSIS.md). The formerly unresolved “Hagnaya” anchor was ambiguous between same-named places; the fixture now names Hagnaya Bus Terminal, with no transportation record changed. Bare “Colon” remains a user-choice case and is not auto-resolved.

Thirty-three representative rows are inspected in `JOURNEY_FAILURE_REVIEW.md`. This is a static itinerary/graph inspection supplemented by browser tests of the planner and map UI; it does not independently verify operator service, exact boarding permissions or all 33 routes visually against live tiles.

## Accessibility and responsive checks

Coverage and limits are in [ACCESSIBILITY_AUDIT.md](ACCESSIBILITY_AUDIT.md). Axe checks cover application states and themes in Playwright; deterministic color-token contrast runs offline. WCAG AA conformance is not claimed from automation alone. Responsive checks cover 320–1920 px, landscape cases and 200% root text sizing.

## Routing stress and performance

The deterministic 500-combination stress run and its seed/invariants are documented in `ROUTING_STRESS_TEST.md`. Fresh performance measurements are in [PERFORMANCE_BASELINE.md](PERFORMANCE_BASELINE.md); measurements are machine-specific and not transport accuracy evidence. Lighthouse is not installed in the lockfile. Any inability to execute it is reported rather than converted into a score.

## Data and production boundary

No route geometry, fares, schedules or operating-status records were edited. The historical route review registry remains intact. Open transport-data uncertainty is not counted as a software defect unless a reproducible algorithm or search failure is demonstrated. Live map tiles and independent operator verification remain external dependencies.

## Final results

Final checks: 176/176 unit tests; typecheck, lint, ordinary production build and E2E production build pass; data validation has 0 errors and 132 review items; geometry audit reports 154 records (153 with geometry, 20 with separations, 56 measured separations, 41 over 10 m, one missing geometry); map audit reports 520 findings (0 critical, 53 high, 127 medium, 340 informational); scenario smoke remains 29/32 candidate-returning; expanded audit has 169 rows and 0 algorithm failures. Stress is 500/500 cases with 0 invariant violations. Offline mode-token contrast has 0 failures. Lighthouse was attempted but cannot run because `lighthouse` is absent from installed dependencies (`ERR_MODULE_NOT_FOUND`).

The dataset and historical registry were not rewritten to hide transport uncertainty. Journey rows remain unverified against operators. No external tile test or independent service/fare verification is claimed. Local commit hashes are included in the final closeout summary.

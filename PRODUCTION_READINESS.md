# Production readiness — Phase 6

This is the historical Phase 6 assessment. Phase 6.5 supersedes the release recommendation with [RELEASE_READINESS_FINAL.md](RELEASE_READINESS_FINAL.md): **ready for public beta with documented limitations**, not a full public-release claim.

## Recommendation

**Not ready for public release against the requested performance targets.** The application build, SEO, accessibility, data validation, routing invariants, and focused browser checks are healthy. Isolated Lighthouse performance is 75 desktop / 73 mobile in available-tile medians, with TBT above one second. Transportation data still has 132 validator review items and 520 map audit findings; they are intentionally preserved and remain an external accuracy obligation.

## Evidence summary

| Area | Result | Status |
|---|---|---|
| Unit tests | 179 passed | Pass (176 previous + 3 added) |
| Typecheck / lint / production build | Pass | Pass |
| Data validation | 154 routes, 0 errors, 132 review items | Data structurally valid; manual review remains |
| Geometry / map audits | 520 findings; 0 critical, 53 high, 127 medium, 340 informational | Open data work |
| Seeded routing stress | 500 cases, median 0.69 ms, p95 1,152 ms, p99 2,531 ms, max 3,696 ms, 0 invariant violations | Correctness pass; tail latency concern |
| Dependency audit | `npm audit --offline` found 0 vulnerabilities; `npm ls --depth=0` clean | Pass against locally available advisory metadata |
| Lighthouse available tiles | Desktop 75, mobile 73; A11y/BP/SEO all 100 | Perf target miss |
| Live map | Chromium 5/5, Firefox/WebKit 4/4; 7/7 map resources successful in Lighthouse | Pass in this environment |
| Full browser suite | 195 pass, 0 fail, 35 gated skips; live 9/9 across Chromium/Firefox/WebKit | Pass; remaining skips are opt-in live/capture cases covered separately |
| Browser stress | 100 route + 100 variant + 100 zoom + 50 trip + 50 panel + 50 theme operations; 0 page errors | Pass for stability; planner/panel end-to-end cycles are slow, single heap sample is not a leak verdict |

## Risks / priorities

- **Release blocker:** Performance score targets and TBT are not met; repeat against public GitHub Pages before declaring field performance.
- **High:** Route information remains independently unverified; preserve the 132/520 unresolved findings.
- **Medium:** Live map checks used headless software WebGL; mobile physical-device rendering and gestures remain unverified.
- **Medium:** Service-worker update is conservative; there is no visible update prompt, and open tabs can delay activation.
- **Medium:** No physical mobile, quota-exhaustion, or long-duration heap/real-GPU profiling was performed.
- **External dependency:** Map style, glyph, sprite, and tile availability varies by network/provider.

## Deployment gate

Do not push or deploy as part of Phase 6. Use `DEPLOYMENT_CHECKLIST.md` and `ROLLBACK_PLAN.md` for a future approved release. Before then, rerun full browser matrix in CI on the exact commit, inspect route data findings, capture device-based performance, and consider additional profiling of startup script/layout work.

# Deployment checklist

The application candidate `e96fff6` is pushed to `main` and deployed through GitHub Pages. The browser/quality workflow for that candidate passed. A documentation-and-production-screenshot commit is being prepared; its required CI and Pages runs must finish before the beta tag points to the final release commit.

## Completed for the current candidate

- Candidate history was inspected and pushed without force; `e96fff6` is the current `origin/main` at last successful fetch.
- Candidate unit tests, typecheck, lint, data validation and production build passed locally; the e96 detail fare qualification added one regression test (190 unit tests total).
- Local full Playwright run before the detail-only change: 195 passed, 45 skipped, 0 failed. The relevant 320px/200%-text Mobile WebKit check also passed locally on the final e96 production-shaped build.
- GitHub Pages run `53169995508` deployed e96; route assets, `/waypointr/` paths, 12L deep link, live map, representative routes and fresh/returning offline profile were checked.
- Production Lighthouse ran three times for desktop/mobile with available and blocked tile conditions; results are recorded in `LIVE_LIGHTHOUSE_REPORT.md`.
- GitHub quality workflow `53169995535` for `e96fff6` passed (190 unit tests; 179 Playwright pass, 61 documented skips; typecheck, lint, data/scenario validation, builds and CI Lighthouse step all completed successfully). The CI Lighthouse run had no live tile requests (0/0), so its score is not used as a production map measurement.
- Evidence-commit workflow `53172365638` caught a Mobile WebKit test race while switching from desktop to 320px before `matchMedia` settled; the test now waits for the mobile branch and passes in a focused local rerun. The final candidate must pass the complete hosted matrix before tagging.

## Remaining release steps

- Read the completed quality workflow result and diagnostics for run `53169995535`; fix and rerun any implementation failures.
- After required checks pass, create and push annotated tag `v0.9.0-beta.1`, create the GitHub prerelease, and verify the release page.
- Record final commit, deployment, CI run, release URL and timestamp in `PUBLIC_BETA_RELEASE.md`.
- Physical iOS/Android checks and independently verified transportation accuracy remain limitations, not claims of this browser release.

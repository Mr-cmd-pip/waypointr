# Deployment checklist

The app candidate and release evidence are pushed to `main` and deployed through GitHub Pages. Final code/test candidate `9e33c22` passed the complete hosted quality workflow and Pages deployment. The release-record commit is tagged only after its own required workflows complete.

## Completed for the current candidate

- Candidate history was inspected and pushed without force. `9e33c22` was a fast-forward from the confirmed `origin/main`.
- Candidate unit tests, typecheck, lint, data validation and production build passed locally; the e96 detail fare qualification added one regression test (190 unit tests total).
- The 320px/200%-text Mobile WebKit check passed locally after synchronizing the responsive branch transition.
- GitHub Pages run `53174442972` deployed `9e33c22`; route assets, `/waypointr/` paths, the 12L deep link and live map were checked again.
- Production Lighthouse ran three times for desktop/mobile with available and blocked tile conditions; results are recorded in `LIVE_LIGHTHOUSE_REPORT.md`.
- GitHub quality workflow `53174443121` for `9e33c22` passed: 190 unit tests, 180 Playwright passes, 60 documented skips, and 0 failed. Typecheck, lint, data/scenario validation, production/E2E builds and the CI Lighthouse step passed. The CI Lighthouse run had no live tile requests (0/0), so its score is not used as a production map measurement.
- Workflow `53172365638` caught a Mobile WebKit test race on a desktop-to-320px resize. The test now waits for the mobile branch; the final hosted matrix passed.

## Remaining release steps

- Confirm CI and Pages pass for the final release-record commit, then create and push annotated tag `v0.9.0-beta.1`, create the GitHub prerelease, and verify the release page.
- Record final commit, deployment, CI run, release URL and timestamp in `PUBLIC_BETA_RELEASE.md`.
- Physical iOS/Android checks and independently verified transportation accuracy remain limitations, not claims of this browser release.

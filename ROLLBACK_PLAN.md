# Rollback plan

This plan is for a future deployment; Phase 6 has not been pushed or deployed.

1. Record the Pages deployment commit SHA and the last known-good SHA before release. Keep its `dist` artifact or repeatable CI build.
2. If the new release is blank, has a broken service worker, or loses commuter workflows, stop any further release and redeploy the last known-good commit through the normal GitHub Pages workflow. Do not force-push or rewrite history.
3. For a static Pages rollback, restore the prior build output from the prior commit. Because hashed chunks and service-worker cache versions are coupled, never restore only `index.html` or only `sw.js`.
4. Verify `/waypointr/`, route deep links, route data, map-unavailable fallback, and saved local data after rollback. Keep service-worker scope and asset paths aligned with the same release.
5. If a new worker has already activated, deploy a new corrective build with a fresh precache version. Do not ask users to delete browser storage; favorites and saved places are separate local data and should remain untouched.
6. Record the incident, failing browser/console evidence, affected SHA, rollback SHA, and verification result in the deployment issue/log.

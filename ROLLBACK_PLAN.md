# Rollback plan

The pre-beta known-good production commit is `f48804414cddeb8f703bfcdacfe2440c8dfb31d8`. The currently deployed candidate is `e96fff68565738ac0e583dcb3b38557dcdc84214` (deployment run `53169995508`).

1. Keep the previous production SHA and candidate SHA recorded above; both builds are reproducible from Git history and the lockfile.
2. If the new release is blank, has a broken service worker, or loses commuter workflows, stop any further release and redeploy the last known-good commit through the normal GitHub Pages workflow. Do not force-push or rewrite history.
3. For a static Pages rollback, restore the prior build output from the prior commit. Because hashed chunks and service-worker cache versions are coupled, never restore only `index.html` or only `sw.js`.
4. Verify `/waypointr/`, route deep links, route data, map-unavailable fallback, and saved local data after rollback. Keep service-worker scope and asset paths aligned with the same release.
5. If a new worker has already activated, deploy a new corrective build with a fresh precache version. Do not ask users to delete browser storage; favorites and saved places are separate local data and should remain untouched.
6. Record the incident, failing browser/console evidence, affected SHA, rollback SHA, and verification result in the deployment issue/log.

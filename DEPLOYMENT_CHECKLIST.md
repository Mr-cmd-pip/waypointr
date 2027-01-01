# Deployment checklist

No changes in this Phase 6 work have been pushed or deployed.

## Before a future GitHub Pages release

- Confirm approved local commits and a clean `git status`; inspect staged files for credentials and generated test artifacts.
- Run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run data:validate`, and `npm run build` on the exact commit to publish.
- Run `npm run build:e2e` and `npm run test:e2e:run` in browser-capable CI; preserve HTML report, trace, screenshot, and Lighthouse artifacts.
- Confirm `dist/index.html`, manifest, icons, robots, sitemap, data, and service worker work under `/waypointr/`; verify hash deep links and shared route links.
- Check that the generated service-worker precache list contains every hashed JS, worker, and CSS chunk; verify its version changes with bundle file names.
- Confirm GitHub Pages workflow checks completed and the deployed source SHA matches the reviewed build SHA.
- In a real browser session, verify OpenFreeMap style, glyph, sprite and tile access; then repeat the route-search and map-unavailable smoke test with tile requests blocked.
- Run a fresh production URL Lighthouse set. Keep tile-available and tile-blocked results separate; do not substitute fixture results for live map evidence.
- Verify a returning visitor retains local saved routes/places after service-worker activation and that a previously open tab does not remain on a broken mixed-version shell.

## Release decision for the current local state

Do not publish from this phase yet. The final Phase 6 report must include the post-code-split browser and Lighthouse results, and map renderability on physical browsers remains an external release check. Unverified transportation records remain disclosed in the existing data reports.

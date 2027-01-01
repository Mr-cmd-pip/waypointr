# PWA update and storage verification

## Update flow

The worker continues waiting by default. A user-facing accessible banner offers **Later** and **Update now**. Only the explicit Update now action posts `SKIP_WAITING`; the app reloads after the new worker takes control. Dismissing hides the current prompt without activating the worker. Initial install/controller changes do not cause a reload loop.

The desktop Chromium E2E test uses an isolated local browser profile, saves route 12L, installs the current worker, changes only the generated local `dist/sw.js` with a temporary comment to produce a controlled worker update, exercises Later, then Update now, and confirms the route and saved state remain. The test restores the generated file in a `finally` block. It passed in the complete suite. Four non-desktop-Chromium instances are intentional project skips; general offline and navigation tests run across all five projects.

## Storage and network failure behavior

- Hook unit tests simulate `QuotaExceededError` on localStorage writes and `SecurityError` on reads; in-memory app state remains usable.
- The service worker catches Cache Storage and cache-write failures, falls back to network where possible, and returns an explicit unavailable response if both paths fail.
- Corrupt cached transportation JSON is covered by Playwright; offline cached route browsing and planning and reconnection recovery are also covered.
- Tile and style failure is covered separately; map failure does not prevent the non-map commuter flows.

## Not verified

Actual browser Cache Storage quota exhaustion, complete Cache Storage API denial in each engine, mobile OS install/update lifecycle and physical-device storage pressure were not induced. Unit-level localStorage exceptions do not substitute for a real full-quota browser profile. Offline map tiles are intentionally not bulk downloaded; basemap availability offline is not promised.

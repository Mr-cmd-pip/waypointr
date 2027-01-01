# Main-thread optimization

## Changes

- Core route, stop, place and metadata readiness no longer waits for optional landmark JSON parsing. Landmark data is fetched concurrently, parsed after core records are available through an idle callback (with timer fallback), and reported as `ready` or `unavailable`.
- Location-index completion no longer reconstructs the memoized route grouping and graph setup. Those core structures are memoized separately from the enriched search index.
- MapLibre source/layer lifecycle remains stable. Place marker DOM elements are only attached when their projected locations fall within a padded viewport; panning/zooming synchronizes nearby markers without altering route coordinates.
- Startup and search/directory/map readiness have reproducible browser measurements in `artifacts/performance/startup-cpu-profile.json`. On the deterministic desktop fixture: search 200 ms, directory 322 ms, map 540 ms. Mobile fixture: search 87 ms, directory 176 ms, map 307 ms.
- Deterministic production-like E2E confirms map provider failure does not block route search, trip planning or route details and exposes a compact retry action.

## Results and remaining work

The initial 6.5 Lighthouse matrix still showed substantial available-tile startup tasks: cold desktop TBT 1,294 ms and cold mobile TBT 235 ms; warm medians were lower. Blocked-tile cases were much faster, confirming that MapLibre's successful style/tile path is a meaningful cost. The final verified build's result table is in `FINAL_LIGHTHOUSE_REPORT.md`.

No work was deferred solely beyond Lighthouse's observation window. Search and route-directory readiness are measured explicitly, while the map remains loaded in the default map-first experience. The full map package and 2.8 MB raw transportation corpus are retained for functionality and offline use.

## Limitation

Targets of TBT ≤200 ms and Lighthouse ≥95 desktop / ≥90 mobile are not assumed achieved. The user-facing app is usable before map readiness; the live visual map is not ready until MapLibre reports its initialized state.

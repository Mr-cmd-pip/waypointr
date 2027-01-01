# Bundle and transportation data analysis

Sizes below are from the normal production build. Compression is calculated locally with Node's gzip and Brotli implementations; actual HTTP transfer may differ based on Pages/CDN compression and cache state.

## JavaScript and assets

| Asset | Raw | gzip | Brotli |
|---|---:|---:|---:|
| App entry (before recorded baseline) | 326,542 B | 101,467 B | — |
| App entry (Phase 6 baseline) | 258,502 B | 81,264 B | 70,651 B |
| App entry (Phase 6.5 production build) | 261,305 B | 82,054 B | 71,238 B |
| MapLibre vendor chunk | 1,105,871 B | 300,113 B | 246,031 B |
| MapLibre worker | 556,631 B | 160,400 B | 131,893 B |
| MapView chunk | 30,034 B | 9,105 B | 8,063 B |
| TripPlanner chunk | 23,144 B | 7,315 B | 6,469 B |
| Planner algorithm chunk | 12,713 B | 5,150 B | 4,723 B |
| RouteDetail chunk | 11,581 B | 4,018 B | 3,531 B |
| Places chunk | 11,002 B | 3,485 B | 3,130 B |
| Routing graph chunk | 4,870 B | 2,150 B | 1,966 B |
| App CSS | 127,611 B | 21,394 B | 17,714 B |

Entry JS fell 20.8% raw and 20.0% gzip from the comparable baseline. Route planner and detailed route UI code are separate chunks. MapLibre remains the largest required dependency and is loaded when the default map initializes; removing it or serving a no-map Lighthouse variant was rejected as a false optimization.

Phase 6.5 adds the current build above; the tiny entry increase is update UI / fallback feedback and does not replace the previous like-for-like Phase 6 reduction. Current compression is Node zlib `gzipSync` / `brotliCompressSync`; Vite's printed gzip estimate uses a different compressor and may differ slightly. The MapLibre vendor chunk remains 1,105,871 B raw / 300,113 B gzip / 246,031 B Brotli, and its worker remains 556,631 B raw / 160,400 B gzip / 131,893 B Brotli.

## Transportation JSON

| File | Raw | gzip | Brotli |
|---|---:|---:|---:|
| routes.json | 1,146,439 B | 212,693 B | 96,415 B |
| stops.json | 672,508 B | 53,793 B | 33,832 B |
| places.json | 87,627 B | 9,883 B | 7,650 B |
| landmarks.json | 928,703 B | 101,295 B | 75,128 B |
| meta.json | 616 B | 449 B | 347 B |
| **Total** | **2,835,893 B** | **378,113 B** | **213,372 B** |

The data is still precached for offline route search and planning. Splitting geometry from the directory or dropping source/uncertainty metadata was not done because it would change data integrity or offline semantics without a measured product-safe replacement.

## Startup work

The locality context helper produces exactly the same output for all 4,860 indexed locations (digest `518ea7dc5f1821b9`). Latest local medians: full legacy enrichment 9,253.7 ms; spatial-grid enrichment 112.1 ms (82.6× lower). The first Phase 6 run measured graph initialization at 1,358 ms while Lighthouse and other CPU-heavy jobs ran concurrently; the isolated routing benchmark measured 93.2 ms. Use the isolated number as the reproducible algorithm baseline, and retain the contended audit number as a warning about CPU contention rather than an app regression.

## Production-only instrumentation

The MapLibre camera hook is guarded by Vite's `e2e` mode and must not ship in the normal build. Verify the normal `dist/` output before deployment with `rg '__waypointrE2EMap' dist`; test code in `tests/` is outside the production graph.

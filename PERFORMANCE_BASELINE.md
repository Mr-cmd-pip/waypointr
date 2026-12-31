# Performance baseline

Measured offline on 2026-12-31 with Node.js v26.13.0, darwin/arm64, current local dataset (154 routes / 2,696 stops / 175 directed graph patterns). Values are machine-specific.

The previous Phase 4 baseline recorded graph initialization 81.6 ms, search median 9.3 ms, and journey medians 9.6–18.5 ms. This fresh sequential run is within the same range; cold calls and heap deltas vary between runs.

## Routing and search

| Measure | Result |
|---|---:|
| Graph initialization | 78.618 ms |
| Approximate graph heap delta | 21.56 MiB |
| Search, 100 calls: first | 9.737 ms |
| Search median / p95 / p99 | 9.495 / 10.097 / 11.670 ms |

Journey values use one cold call plus 39 repeated calculations per OD pair:

| Journey | Cold | Median | p95 | p99 / worst |
|---|---:|---:|---:|---:|
| CIT-U → Ayala | 29.022 ms | 9.468 ms | 12.768 ms | 16.755 ms |
| CIT-U → IT Park | 11.738 ms | 10.477 ms | 12.127 ms | 13.582 ms |
| Pier 1 → Tagbilaran | 43.840 ms | 18.557 ms | 21.573 ms | 31.411 ms |
| North Bus Terminal → IT Park | 10.136 ms | 10.196 ms | 11.299 ms | 12.049 ms |

The independent 500-case stress run measured median 0.180 ms, p95 291.865 ms, p99 631.171 ms, worst 789.968 ms, with approximate process heap delta 30.61 MiB. The larger tail comes from variable dataset anchor/route searches; all 500 cases completed without a recorded invariant violation. No GC was forced and this is not a leak test.

## Lighthouse and browser performance

Lighthouse is not installed (`npm ls lighthouse --depth=0` is empty); `npm run audit:lighthouse` was attempted and exits `ERR_MODULE_NOT_FOUND` for `lighthouse`. A score cannot be produced from the current lockfile without dependency installation. No Lighthouse score is claimed. Playwright screenshots and browser test execution verify functionality, not a stable frame-time benchmark. Browser/GPU memory growth was not measurable in this phase.

## Repeatability

Run `npm run routing:benchmark` and `npm run routing:stress`. The stress seed is `0x57a921`. Compare on the same machine/runtime and dataset before interpreting changes. Tile-provider network latency and real-world transport performance are outside these measurements.

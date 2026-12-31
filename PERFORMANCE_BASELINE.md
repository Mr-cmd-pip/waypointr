# Performance baseline

Measured offline on 2026-12-31 with Node.js v26.13.0, darwin/arm64, current local dataset (154 routes / 2,696 stops / 175 directed graph patterns). Values are machine-specific.

The previous Phase 4 baseline recorded graph initialization 81.6 ms, search median 9.3 ms, and journey medians 9.6–18.5 ms. A fresh Phase 5 run on the same host is still in the tens-of-milliseconds range for representative repeated queries, but is slower than that baseline. No routing code or transport data changed in Phase 5, so this is recorded as measured variation rather than attributed to the UI edits. Cold calls and heap deltas vary between runs.

## Routing and search

| Measure | Result |
|---|---:|
| Graph initialization | 86.020 ms |
| Approximate graph heap delta | 20.60 MiB |
| Search, 100 calls: first | 14.930 ms |
| Search median / p95 / p99 | 14.714 / 17.132 / 19.815 ms |

Journey values use one cold call plus 39 repeated calculations per OD pair:

| Journey | Cold | Median | p95 | p99 / worst |
|---|---:|---:|---:|---:|
| CIT-U → Ayala | 31.521 ms | 11.783 ms | 16.513 ms | 19.670 ms |
| CIT-U → IT Park | 15.470 ms | 14.532 ms | 16.372 ms | 16.449 ms |
| Pier 1 → Tagbilaran | 50.350 ms | 26.226 ms | 31.040 ms | 39.970 ms |
| North Bus Terminal → IT Park | 15.035 ms | 14.743 ms | 17.044 ms | 17.289 ms |

The Phase 4.5 stress run measured median 0.180 ms, p95 291.865 ms, p99 631.171 ms, worst 789.968 ms. The fresh Phase 5 run measured median 0.534 ms, p95 843.734 ms, p99 2,025.299 ms, worst 5,026.751 ms, with approximate heap delta 9.26 MiB. This variable tail comes from broad sampled anchor/route combinations; all 500 cases completed with zero invariant violations. Typical benchmark query medians remain 11.8–26.2 ms. No GC was forced and heap deltas are not leak measurements. The repeated-run variability warrants a future profiler pass if it reproduces in interactive browser measurements.

## Lighthouse and browser performance

Lighthouse is not installed (`npm ls lighthouse --depth=0` is empty); `npm run audit:lighthouse` was attempted and exits `ERR_MODULE_NOT_FOUND` for `lighthouse`. A score cannot be produced from the current lockfile without dependency installation. No Lighthouse score is claimed. Playwright screenshots and browser test execution verify functionality, not a stable frame-time benchmark. Browser/GPU memory growth was not measurable in this phase.

## Repeatability

Run `npm run routing:benchmark` and `npm run routing:stress`. The stress seed is `0x57a921`. Compare on the same machine/runtime and dataset before interpreting changes. Tile-provider network latency and real-world transport performance are outside these measurements.

## Phase 5.5 Lighthouse update (2027-01-01)

Lighthouse 13.9.1 is now a development-only dependency. `npm run audit:lighthouse` runs against a local regular production build using Chromium and a Vite preview on 127.0.0.1:4174. Its preview uses Vite `--bypass-lock` because Playwright can keep a same-project preview on 4173 alive.

| Preset | Performance | Accessibility | Best practices | SEO |
|---|---:|---:|---:|---:|
| Desktop | 69 | 100 | 100 | 92 |
| Mobile | 69 | 100 | 100 | 92 |

These are single local runs, not before/after performance evidence. The external style/tile host could not resolve in this environment; map fallback/network behavior can affect the measured page and live-map performance is not established. Performance remains below the requested 90 target; performance optimization is reserved for Phase 6. Accessibility score is an automated Lighthouse result, not WCAG certification. HTML reports are generated under the ignored `artifacts/lighthouse/` directory.

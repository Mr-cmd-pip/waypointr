# Phase 6 performance audit

## Method

The audit used the normal Vite production build, local preview on Node.js 26.13.0 / macOS arm64, Lighthouse 13.9.1, and three runs per device and tile condition (first run cold, later two warm). Public OpenFreeMap tile requests were checked from Chrome's network records. Tile-blocked runs intercepted `tiles.openfreemap.org` only. Results are local synthetic Lighthouse measurements, not field Core Web Vitals.

## Results

| Profile | Tile condition | Perf median | FCP | LCP | TBT | CLS | Speed Index | cold transfer |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Desktop | Available | 75 | 644 ms | 644 ms | 1,351 ms | .016 | 1,650 ms | 682 KB |
| Desktop | Blocked | 77 | 645 ms | 1,713 ms | 1,127 ms | .000 | 1,520 ms | 784 KB |
| Mobile | Available | 73 | 646 ms | 646 ms | 1,714 ms | .010 | 1,723 ms | 849 KB |
| Mobile | Blocked | 71 | 647 ms | 1,843 ms | 1,492 ms | .000 | 1,709 ms | 849 KB |

The isolated three-run score range was desktop 74–75 with tiles available and 51–78 blocked; mobile 73–75 available and 52–74 blocked. Cold blocked runs had LCP 6.2 s desktop and 6.5 s mobile, while warm blocked LCP was 1.7 s and 1.8 s. Available-tile runs had 7/7 map resources return HTTP 200 and still reported 1.35–1.71 s median TBT, so map-provider failure is not the only contributor.

The previous note that public tile DNS was unavailable described a shell DNS probe. Chrome's Lighthouse captures contradict that as a browser condition: style, sprite, glyph and tile requests succeeded in all three available-tile samples. The blocked condition is retained separately as a failure-mode test. An earlier matrix ran while route/data audits competed for CPU and measured 69/69 with much higher TBT; those values are retained under `artifacts/lighthouse/phase6/final/` as evidence of host contention, but the isolated `final-isolated` matrix is the release baseline.

## Diagnosis and changes

- The first controlled Lighthouse baseline recorded TBT 12.65 s desktop / 12.60 s mobile and performance 62 / 63. The isolated final run records 1.35 s / 1.71 s and 75 / 73. This is a measured TBT reduction of 89.3% desktop and 86.4% mobile, though score targets are still missed.
- Search-result locality enrichment scanned and sorted town-hall landmarks for thousands of search index entries. A spatial grid now preserves the exact 4,860-result output (same SHA-256 digest) while reducing measured median construction/enrichment time from 9,253.7 ms to 112.1 ms in the latest repeat.
- Trip planner, timezone conversion, graph construction, route detail, places and saved views are split into demand-loaded chunks. The production entry chunk is 258.5 KB raw / 81.3 KB gzip, versus the recorded 326.5 KB / 101.5 KB baseline.
- Added correct robots and sitemap resources; Lighthouse SEO moved from 92 to 100. Accessibility and best practices remained 100.

## Remaining bottlenecks

The isolated cold desktop trace attributed about 5.25 s total main-thread work: 2.22 s script evaluation, 1.59 s style/layout and 1.06 s other work. Boot-up attribution included the application entry (1.92 s total), MapView (1.08 s), and MapLibre (0.77 s). Lighthouse listed about 191 KB of unused JavaScript in that trace. Those are the highest-impact follow-up opportunities, but arbitrary deferral of map work would change the map-first product behavior and was not used to inflate scores.

The isolated routing benchmark completed 500 seeded cases with 0 invariant violations (median 0.69 ms, p95 1,151.64 ms, p99 2,531.48 ms, maximum 3,696.25 ms). The high tail is concentrated in difficult random multimodal searches; representative route benchmark medians remained 12.8–29.7 ms. Full numbers are in `ROUTING_STRESS_TEST.md` and `ROUTING_PERFORMANCE.md`.

Targets of desktop ≥95, mobile ≥90, LCP ≤2.5 s and TBT ≤200 ms are not met consistently. Current local synthetic results are not a release-performance pass.

## Evidence

Raw per-run HTML, traces and `summary.json` are under `artifacts/lighthouse/phase6/{baseline,after,final}/`. See [LIGHTHOUSE_REPORT.md](LIGHTHOUSE_REPORT.md), [BUNDLE_ANALYSIS.md](BUNDLE_ANALYSIS.md), and [MAP_RUNTIME_PERFORMANCE.md](MAP_RUNTIME_PERFORMANCE.md).

## Phase 6.5 follow-up

Phase 6.5 added independent startup profiling, five-cycle memory checks, a top-50 routing tail CSV, and a five-run-per-profile/condition Lighthouse matrix. The new matrix supersedes the numbers above for current code; historical Phase 6 observations remain for comparison. Current available-tile performance medians are desktop 97 and mobile 81; blocked medians are 87 and 89. Desktop available-tile TBT is 183 ms median; mobile is 798 ms. Blocked-tile LCP is now below 1 second in both profiles. The mobile TBT / score target remains unmet. See [FINAL_LIGHTHOUSE_REPORT.md](FINAL_LIGHTHOUSE_REPORT.md), [PERFORMANCE_BOTTLENECKS.md](PERFORMANCE_BOTTLENECKS.md), and [RELEASE_READINESS_FINAL.md](RELEASE_READINESS_FINAL.md).

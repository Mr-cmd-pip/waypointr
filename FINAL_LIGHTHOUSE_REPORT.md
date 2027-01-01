# Final Lighthouse report — Phase 6.5

## Conditions

Ran five production-build audits per profile and tile condition (20 total) with Lighthouse 13.9.1 against local Vite preview on Node 26.13.0 / macOS arm64. First run per profile/condition used a cold browser cache; four subsequent runs used the same profile's warm cache. The `tiles-available` condition had OpenFreeMap responses in the browser; `tiles-blocked` explicitly intercepted that host. Results are synthetic local lab runs, not field Core Web Vitals or production GitHub Pages measurements. Main-thread load varied considerably between sequential Lighthouse samples.

The matrix was run immediately before a final instrumentation-only indexed-heap change that counts true inserts separately from decrease-key updates. The operation ordering and initial page path are unchanged; type, unit, routing stress and complete Playwright verification ran after that change. No claim is made that Lighthouse was repeated after this counter-only code adjustment.

## Five-run medians

| Profile | Map condition | Performance (range) | A11y | Best practices | SEO | FCP | LCP | TBT | CLS | Speed Index |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Desktop | Tiles available | **97 (90–98)** | 100 | 100 | 100 | 642 ms | 642 ms | 183 ms | .010 | 997 ms |
| Desktop | Tiles blocked | 87 (77–89) | 100 | 100 | 100 | 643 ms | 643 ms | 534 ms | .000 | 1,253 ms |
| Mobile | Tiles available | 81 (79–84) | 100 | 100 | 100 | 648 ms | 648 ms | 798 ms | .010 | 1,389 ms |
| Mobile | Tiles blocked | 89 (88–94) | 100 | 100 | 100 | 646 ms | 646 ms | 438 ms | .000 | 1,139 ms |

These are medians across each condition's one cold plus four warm runs. Cold sample values are separate:

| Profile / condition | Cold performance | FCP / LCP | TBT | Speed Index | Transfer bytes (network resource bytes) |
|---|---:|---:|---:|---:|---:|
| Desktop available | 90 | 903 / 903 ms | 410 ms | 2,963 ms | 854 KB (5.38 MB) |
| Desktop blocked | 77 | 909 / 909 ms | 1,059 ms | 3,148 ms | 850 KB (4.99 MB) |
| Mobile available | 80 | 906 / 906 ms | 798 ms | 3,037 ms | 854 KB (5.38 MB) |
| Mobile blocked | 88 | 905 / 905 ms | 466 ms | 2,899 ms | 850 KB (4.99 MB) |

The warm-run values are the other four samples in the raw summary. Warm transfer-size entries report zero because the browser cache served resources in this controlled run. Lighthouse records source requests across 7–11 available-condition map requests; some use cached/not-200 status codes, and the blocked condition records the intended intercepted request.

## Findings

- The earlier 6.16–6.50 second tile-blocked LCP is no longer reproduced. Across final runs, blocked LCP is 643 ms desktop and 646 ms mobile median; the cold values are below 910 ms. The LCP breakdown identifies a route-directory description paragraph (`Search by route code, landmark, or destination.`), not the map failure banner. The compact failure status and retry control keep the fallback state usable without making it the large page candidate.
- Desktop with available tiles clears the ≥95 performance target by median; mobile available tiles (81) and both blocked medians (87/89) miss their score targets. Desktop available TBT median is 183 ms, but its cold sample is 410 ms. Mobile TBT medians are 798 ms available and 438 ms blocked; the ≤200 ms target is not achieved consistently.
- Available-tile cold samples saw 7/7 map requests with HTTP 200. MapLibre/style work contributes to available-tile main-thread work. Blocked-tile TBT remains significant and is mostly application entry/script work: the largest recorded blocked cold long task was 409 ms in the application entry chunk. This means failed tiles are not the only CPU bottleneck.
- Normal app startup and directory/search readiness precede the map-ready point in the deterministic fixture (desktop 200/322/540 ms; mobile 87/176/307 ms), and the route planner remains available in map failure tests.
- Lighthouse's built-in `largest-contentful-paint-element` audit returned no legacy detail rows; the Lighthouse 13 LCP breakdown insight supplied the selector and text. It reports a small element-render delay after a fast local response. No production URL or physical network claim is inferred from the local preview.

## Before / after

| Metric | Phase 6 baseline | Phase 6.5 current | Evidence |
|---|---:|---:|---|
| Desktop performance, available tiles | 75 | 97 median | Five-run local matrix |
| Mobile performance, available tiles | 73 | 81 median | Five-run local matrix |
| Desktop TBT, available tiles | 1,350 ms | 183 ms median; 410 ms cold | Five-run local matrix |
| Mobile TBT, available tiles | 1,710 ms | 798 ms median; 798 ms cold | Five-run local matrix |
| Tile-blocked LCP desktop/mobile | 6.16 / 6.50 s | 643 / 646 ms median | Five-run local matrix |
| A11y / best practices / SEO | 100 / 100 / 100 | 100 / 100 / 100 | Lighthouse categories |

Raw HTML, trace data and JSON are local under `artifacts/lighthouse/phase65/final-verified/`. Scores are not represented as a guaranteed repeatable production score; report ranges show real host/browser variance. The mobile TBT and score targets remain unmet.

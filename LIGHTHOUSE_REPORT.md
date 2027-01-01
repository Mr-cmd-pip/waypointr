# Lighthouse report — Phase 6

This file preserves the historical Phase 6 baseline. It is superseded for current implementation by the five-run Phase 6.5 matrix in [FINAL_LIGHTHOUSE_REPORT.md](FINAL_LIGHTHOUSE_REPORT.md). The current local result no longer reproduces the multi-second blocked-tile LCP; mobile TBT remains above target.

Lighthouse 13.9.1 ran on the production build at `http://127.0.0.1:4174/`. Each device/condition had three runs (cold, warm, warm); the report uses the median. The tile-available runs recorded 7/7 successful OpenFreeMap requests. Tile-blocked runs intercepted the public tile host. The user agent was local Headless Chrome 161; this is not a physical-device or public-URL run.

| Device | Tiles | Performance | Accessibility | Best practices | SEO | FCP | LCP | TBT | CLS | Speed Index |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Desktop | Available | 75 | 100 | 100 | 100 | 644 ms | 644 ms | 1,351 ms | .016 | 1,650 ms |
| Desktop | Blocked | 77 | 100 | 100 | 100 | 645 ms | 1,713 ms | 1,127 ms | .000 | 1,520 ms |
| Mobile | Available | 73 | 100 | 100 | 100 | 646 ms | 646 ms | 1,714 ms | .010 | 1,723 ms |
| Mobile | Blocked | 71 | 100 | 100 | 100 | 647 ms | 1,843 ms | 1,492 ms | .000 | 1,709 ms |

## Per-run variation

| Profile | Available scores | Blocked scores | Cold blocked LCP |
|---|---|---|---:|
| Desktop | 75, 75, 74 | 51, 78, 77 | 6,157 ms |
| Mobile | 75, 73, 73 | 52, 74, 71 | 6,502 ms |

Blocked results vary because the cold run includes map style/tile failure and its recovery UI, while subsequent runs benefit from browser and application caches. A tile failure is therefore a real cold-start contributor. Available-tile runs still have 1.35–1.71 s median TBT, so public tile DNS does not explain the score by itself.

## SEO finding

The earlier score of 92 was caused by `/robots.txt` returning the SPA HTML fallback, which Lighthouse parsed as invalid robots syntax. A real `robots.txt` and root-only sitemap now ship at the GitHub Pages base path; the final SEO category is 100 in all 12 runs. The sitemap intentionally lists only the static app root; hash routes are not separate indexable resources.

## Network note

The isolated cold Lighthouse transfer audit reports 682,109 B desktop and 848,538 B mobile with live tiles; the resource inventory totals about 5.37 MB across transferred/cached records. Warm Lighthouse `total-byte-weight` values report 0 B because the tool's warm-cache audit uses cached transfer accounting; do not interpret that as zero payload. Per-run reports and network rows are in `artifacts/lighthouse/phase6/final-isolated/`.

## Interpretation

Performance targets remain unmet. The clear remaining signal is CPU: the isolated desktop cold trace attributes 2.22 s to script evaluation and 1.59 s to style/layout; the initial entry, MapView and MapLibre dominate boot-up attribution. CLS is within the 0.1 target in all medians; LCP medians are under 2.5 s except blocked cold runs. Raw Lighthouse reports are retained for inspection.

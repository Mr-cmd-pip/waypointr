# Routing performance

Generated 2026-12-31T04:39:10.165Z. Offline Node benchmark; timings are machine-specific.

- Runtime: Node.js v26.13.0, darwin/arm64
- Dataset: 154 routes, 2696 stops, 175 directed graph patterns
- Graph initialization: 81.643 ms
- Approximate graph heap delta: 18.62 MiB
- Search response (100 calls): first 10.227 ms; median 9.327 ms; p95 10.340 ms

## Journey calculation

Each row is one origin/destination pair. The first call is shown separately as cold; median and p95 use the remaining 39 repeated calculations.

| Origin | Destination | Cold (ms) | Median (ms) | p95 (ms) |
|---|---|---:|---:|---:|
| CIT-U | Ayala | 27.458 | 9.602 | 13.899 |
| CIT-U | IT Park | 11.000 | 10.505 | 11.392 |
| Cebu Pier 1 | Tagbilaran | 40.746 | 18.532 | 22.549 |
| Cebu North Bus Terminal | Cebu IT Park | 10.684 | 9.795 | 11.671 |

## Limits

Process heap delta is a coarse Node heap measurement, not browser GPU or resident memory. Timings are local offline algorithm timings and do not measure map tiles, network latency, or real-world service correctness.

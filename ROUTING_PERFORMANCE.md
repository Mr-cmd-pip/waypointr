# Routing performance

Generated 2027-01-01T14:04:16.798Z. Offline Node benchmark; timings are machine-specific.

- Runtime: Node.js v26.13.0, darwin/arm64
- Dataset: 154 routes, 2696 stops, 175 directed graph patterns
- Graph initialization: 76.719 ms
- Approximate graph heap delta: 21.01 MiB
- Search response (100 calls): first 9.426 ms; median 9.254 ms; p95 9.450 ms; p99 9.879 ms; worst 9.879 ms

## Journey calculation

Each row is one origin/destination pair. The first call is shown separately as cold; median, p95 and p99 use the remaining 39 repeated calculations.

| Origin | Destination | Cold (ms) | Median (ms) | p95 (ms) | p99 (ms) | Worst (ms) |
|---|---|---:|---:|---:|---:|---:|
| CIT-U | Ayala | 24.014 | 6.608 | 8.633 | 13.245 | 13.245 |
| CIT-U | IT Park | 7.708 | 7.325 | 8.415 | 8.881 | 8.881 |
| Cebu Pier 1 | Tagbilaran | 25.110 | 9.297 | 15.158 | 19.091 | 19.091 |
| Cebu North Bus Terminal | Cebu IT Park | 6.652 | 6.026 | 6.290 | 6.760 | 6.760 |

## Limits

Process heap delta is a coarse Node heap measurement, not browser GPU or resident memory. Timings are local offline algorithm timings and do not measure map tiles, network latency, or real-world service correctness.

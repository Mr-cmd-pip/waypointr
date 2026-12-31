# Routing performance

Generated 2026-12-31T14:33:01.540Z. Offline Node benchmark; timings are machine-specific.

- Runtime: Node.js v26.13.0, darwin/arm64
- Dataset: 154 routes, 2696 stops, 175 directed graph patterns
- Graph initialization: 86.02 ms
- Approximate graph heap delta: 20.6 MiB
- Search response (100 calls): first 14.930 ms; median 14.714 ms; p95 17.132 ms; p99 19.815 ms; worst 19.815 ms

## Journey calculation

Each row is one origin/destination pair. The first call is shown separately as cold; median, p95 and p99 use the remaining 39 repeated calculations.

| Origin | Destination | Cold (ms) | Median (ms) | p95 (ms) | p99 (ms) | Worst (ms) |
|---|---|---:|---:|---:|---:|---:|
| CIT-U | Ayala | 31.521 | 11.783 | 16.513 | 19.670 | 19.670 |
| CIT-U | IT Park | 15.470 | 14.532 | 16.372 | 16.449 | 16.449 |
| Cebu Pier 1 | Tagbilaran | 50.350 | 26.226 | 31.040 | 39.970 | 39.970 |
| Cebu North Bus Terminal | Cebu IT Park | 15.035 | 14.743 | 17.044 | 17.289 | 17.289 |

## Limits

Process heap delta is a coarse Node heap measurement, not browser GPU or resident memory. Timings are local offline algorithm timings and do not measure map tiles, network latency, or real-world service correctness.

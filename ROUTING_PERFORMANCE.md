# Routing performance

Generated 2027-01-01T08:23:31.641Z. Offline Node benchmark; timings are machine-specific.

- Runtime: Node.js v26.13.0, darwin/arm64
- Dataset: 154 routes, 2696 stops, 175 directed graph patterns
- Graph initialization: 93.228 ms
- Approximate graph heap delta: 20.54 MiB
- Search response (100 calls): first 19.700 ms; median 19.326 ms; p95 25.053 ms; p99 25.546 ms; worst 25.546 ms

## Journey calculation

Each row is one origin/destination pair. The first call is shown separately as cold; median, p95 and p99 use the remaining 39 repeated calculations.

| Origin | Destination | Cold (ms) | Median (ms) | p95 (ms) | p99 (ms) | Worst (ms) |
|---|---|---:|---:|---:|---:|---:|
| CIT-U | Ayala | 34.487 | 12.783 | 16.457 | 19.232 | 19.232 |
| CIT-U | IT Park | 17.971 | 16.618 | 18.162 | 20.050 | 20.050 |
| Cebu Pier 1 | Tagbilaran | 62.371 | 29.745 | 32.948 | 41.052 | 41.052 |
| Cebu North Bus Terminal | Cebu IT Park | 16.460 | 19.275 | 21.534 | 21.646 | 21.646 |

## Limits

Process heap delta is a coarse Node heap measurement, not browser GPU or resident memory. Timings are local offline algorithm timings and do not measure map tiles, network latency, or real-world service correctness.

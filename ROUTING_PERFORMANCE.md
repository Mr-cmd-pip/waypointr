# Routing performance

Generated 2026-12-31T10:48:52.482Z. Offline Node benchmark; timings are machine-specific.

- Runtime: Node.js v26.13.0, darwin/arm64
- Dataset: 154 routes, 2696 stops, 175 directed graph patterns
- Graph initialization: 78.618 ms
- Approximate graph heap delta: 21.56 MiB
- Search response (100 calls): first 9.737 ms; median 9.495 ms; p95 10.097 ms; p99 11.670 ms; worst 11.670 ms

## Journey calculation

Each row is one origin/destination pair. The first call is shown separately as cold; median, p95 and p99 use the remaining 39 repeated calculations.

| Origin | Destination | Cold (ms) | Median (ms) | p95 (ms) | p99 (ms) | Worst (ms) |
|---|---|---:|---:|---:|---:|---:|
| CIT-U | Ayala | 29.022 | 9.468 | 12.768 | 16.755 | 16.755 |
| CIT-U | IT Park | 11.738 | 10.477 | 12.127 | 13.582 | 13.582 |
| Cebu Pier 1 | Tagbilaran | 43.840 | 18.557 | 21.573 | 31.411 | 31.411 |
| Cebu North Bus Terminal | Cebu IT Park | 10.136 | 10.196 | 11.299 | 12.049 | 12.049 |

## Limits

Process heap delta is a coarse Node heap measurement, not browser GPU or resident memory. Timings are local offline algorithm timings and do not measure map tiles, network latency, or real-world service correctness.

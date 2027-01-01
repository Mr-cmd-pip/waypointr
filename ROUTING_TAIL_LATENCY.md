# Routing tail latency

## Before and after

The same deterministic 500-case stress generator and full dataset were used. The before results are the Phase 6 benchmark. The after run used Node 26.13.0, macOS arm64, no browser, no network, and no concurrent workload.

| Metric | Phase 6 baseline | Phase 6.5 result |
|---|---:|---:|
| Median | 0.69 ms | 0.18 ms |
| P95 | 1,151.64 ms | 272.87 ms |
| P99 | 2,531.48 ms | 458.44 ms |
| Maximum | 3,696.25 ms | 550.65 ms |
| Invariant violations | 0 | 0 |

All three requested tail targets were met in this single seeded batch: P95 <300 ms, P99 <750 ms, maximum <1.5 s. This is algorithm execution only; it excludes browser rendering, map paint and network.

## Expensive cases and cause

The 50 slowest exact input rows, their departure/walking/mode settings, search counters, queue pushes, candidate count and transfer-set counts are in [`ROUTING_TAIL_LATENCY.csv`](ROUTING_TAIL_LATENCY.csv). Slow cases are predominantly far-apart or cross-island locations with permissive mode and walking choices. Some are candidate-free. The initial traces showed 25k–27k popped nodes, roughly 0.77m–0.88m edge examinations and 15k+ stale priority-queue pops for the most expensive cases.

The binary heap now keeps a node-position index and performs decrease-key updates, removing stale queue entries. Planner diagnostics count queue operations. The repeated route-penalty pass now stops when a pass did not admit an additional candidate, avoiding identical subsequent searches. No arbitrary node/transfer cap or route blacklist was added.

## Representative routing benchmark

Final local benchmark: graph initialization 76.72 ms, graph heap delta 21.01 MB; medians for CIT-U→Ayala 6.61 ms, CIT-U→IT Park 7.33 ms, Cebu Pier 1→Tagbilaran 9.30 ms, North Bus Terminal→IT Park 6.03 ms; search median 9.25 ms (P95 9.45 ms). Forty journey samples per representative scenario and 100 search samples were used. See `ROUTING_PERFORMANCE.md` for further context.

## Correctness

All 500 cases had zero negative/non-finite/invalid-coordinate or unsupported-direction invariants. Routing output remained deterministic in the existing regression coverage. Algorithmic validity is not independent verification that a Cebu service currently operates or accepts passengers at each inferred point; the 132 data reviews and 24 insufficient-data journey outcomes remain open.

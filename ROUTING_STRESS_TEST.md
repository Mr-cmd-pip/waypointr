# Routing stress test

Generated 2026-12-31T10:49:13.832Z. Deterministic offline invariant test; seed `0x57a921`, 500 origin/destination combinations, 154 routes, 2696 stops. No result is a real-world service verification.

## Sampling

| Combination family | Count |
|---|---:|
| identical | 50 |
| nearby | 50 |
| random-dataset-pair | 280 |
| missing-or-empty-geometry | 1 |
| cross-island | 70 |
| route-endpoint-pair | 49 |

Runs rotate through 5 mode filters (all, jeepney, bus, ferry, all modes), 3 walking preferences, and Monday morning, Sunday afternoon, and Monday late-night departure times. Inputs include identical points, short synthetic near-point offsets, route endpoint pairs, randomized records from the existing place/landmark/stop dataset, cross-island cases where sampled, and routes without geometry. The PRNG is xorshift32.

## Timing and memory

- Median plan calculation: 0.180 ms
- p95: 291.865 ms
- p99: 631.171 ms
- Worst observed: 789.968 ms
- Approximate process heap delta: 30.61 MiB (GC is not forced; not a leak measurement)

## Invariants

- Exceptions: 0
- Invalid/negative duration, distance, fare, coordinates, fare-completeness mismatch, filtered mode, unsupported reverse, cross-island walk, or duplicate adjacent walk violations: 0

All measured algorithmic invariants passed. This does not verify route operation, exact boarding permissions, transfer accessibility, or geographic truth.

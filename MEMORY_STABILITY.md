# Memory stability

## Method

Five cycles ran in desktop Chromium at 1366×768 against a deterministic MapLibre style. Each cycle performed 10 route selections, 10 variant switches, 5 planner recalculations, 20 zoom/pan states, 5 panel open/close pairs, 4 theme changes and section navigation. Heap was sampled after equivalent idle/forced-GC points. This is not a physical phone or live-tile test.

## Results

- Post-GC JS heap: 33.1 MB at baseline and after all five cycles; observed range 0 bytes.
- DOM nodes after checkpoints: 3,211–3,337, varying with route and viewport marker content.
- Mounted nearby place markers: 38–62, changing with the camera's geography.
- Fixture MapLibre sources/layers: 7/15 at every checkpoint.
- Worker resource entries: 1 at each checkpoint.
- Page errors: 0.
- Each cycle took 4.64–6.14 seconds, including test-driven interactions and waits.

The broader browser stress run completed 100 route selections, 100 variant switches, 100 zoom jumps, 50 planner recalculations, 50 panel pairs and 50 theme changes with no page errors. Its one end-of-run heap sample was 86.4 MB; without equivalent forced-GC checkpoints it is not treated as a leak measurement.

## Limits

Browser-private detached DOM counts, event-listener totals and GPU memory were not available from the supported test harness. A stable forced-GC heap and stable map resource counts do not prove every long-session memory path is leak-free. Physical-device and long-duration manual checks remain outstanding.

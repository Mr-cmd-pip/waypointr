# Live production Lighthouse report

Measured against <https://mr-cmd-pip.github.io/waypointr/> on 2027-01-02 PHT with the repeatable `scripts/run-lighthouse.mjs` runner, headless Chromium, three runs per profile and map condition. Run 1 reset storage and is reported separately as the cold visit; runs 2–3 retained browser storage and are warm-cache visits. The “tiles blocked” condition blocked OpenFreeMap requests. These are browser-emulated Lighthouse results, not physical-device measurements.

## Three-run summary

The median column uses all three runs, so warm cache affects it. Cold values are shown separately to make first-visit cost clear. Ranges are min–max across the three runs.

| Profile / map condition | Performance median (range) | Accessibility | Best practices | SEO | FCP/LCP median (cold) | TBT median (range; cold) | CLS | Speed Index median (cold) | Cold transfer; warm median | Map requests |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Desktop, tiles available | 97 (88–99) | 100 | 100 | 100 | 18 ms (1,081 ms) | 188 ms (127–448; 448) | 0.010 | 711 ms (2,770 ms) | 1.12 MB; 0 B | 7/7 cold successful; warm 7–11/11 successful |
| Mobile, tiles available | 97 (95–99) | 100 | 100 | 100 | 18 ms (1,077 ms) | 201 ms (129–229; 229) | 0.010 | 719 ms (2,796 ms) | 1.12 MB; 0 B | 7/7 cold successful; warm 7–11/11 successful |
| Desktop, tiles blocked | 99 (95–99) | 100 | 100 | 100 | 18 ms (1,139 ms) | 116 ms (113–234; 234) | 0.000 | 606 ms (2,642 ms) | 0.86 MB; 0 B | 0 successful; provider request blocked |
| Mobile, tiles blocked | 94 (92–100) | 100 | 100 | 100 | 18 ms (1,086 ms) | 301 ms (92–346; 346) | 0.000 | 708 ms (2,598 ms) | 0.86 MB; 0 B | 0 successful; provider request blocked |

Warm FCP/LCP and transfer medians are cache-dominated. The cold visit is a better indicator of first access: all four cold LCP observations were 1.08–1.14 seconds, below 2.5 seconds. All three live-tile cold runs returned successful map requests. No synthetic test fixture was used for these production measurements.

## Interpretation

- Production desktop and mobile performance medians meet the stated 95/90 targets under this 3-run method. The mobile tiles-blocked median is 94. Accessibility, best practices and SEO were 100 in every run.
- TBT is not consistently below 200 ms. Mobile live-tile cold TBT was 229 ms; mobile blocked median was 301 ms. Desktop cold TBT was 448 ms with tiles available and 234 ms with requests blocked. The warm-cache desktop/mobile available medians were 157.5/165 ms; warm blocked medians were 114.5/196.5 ms.
- The Phase 6.5 local 5-run reference was desktop 97, mobile 81 and mobile TBT 798 ms. The deployed 3-run mobile median is higher, but the run count, cache mix and public CDN conditions differ, so this is not a controlled before/after experiment.
- Tile failure no longer prevents the app shell from rendering. The blocked condition had a cold LCP of 1.09–1.14 seconds, and browser smoke confirmed route and detail screens remain usable.
- “Warm transfer 0 B” means Lighthouse reused cached resources in this runner. It is not a claim that a new visitor downloads zero bytes.

## Limitations

These runs used a headless desktop browser with Lighthouse mobile emulation. They do not establish performance on physical Android/iOS devices, lower-end hardware, or every network. The test runner and public CDN/tile-provider availability affect scores. See `PRODUCTION_VERIFICATION.md` for live browser checks and physical-device status.

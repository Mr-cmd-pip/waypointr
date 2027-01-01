# Live Lighthouse report

Production Lighthouse measurements belong here after deployment. The Phase 6.5 local baseline is not a production measurement.

## Phase 6.5 local reference

Five runs/profile under the documented local macOS preview conditions:

| Profile | Map condition | Performance median | Accessibility | Best practices | SEO | TBT median | LCP median |
|---|---|---:|---:|---:|---:|---:|---:|
| Desktop | Public tiles available | 97 | 100 | 100 | 100 | 183 ms | 642 ms |
| Mobile | Public tiles available | 81 | 100 | 100 | 100 | 798 ms | 648 ms |

These conditions used local preview and public map hosts. They do not represent the deployed GitHub Pages CDN or physical phones. Tile-blocked results remain separately documented in `FINAL_LIGHTHOUSE_REPORT.md`.

## Production measurements

Run at least three desktop and three mobile measurements under consistent, recorded conditions. Keep cache state and tile availability separate. Do not fill values from a fixture run.

| Profile / condition | Runs | Performance median (range) | A11y | Best practices | SEO | FCP | LCP | TBT | CLS | Speed Index | Notes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Desktop, public tiles | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending |
| Mobile, public tiles | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending |
| Desktop, map requests blocked | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending |
| Mobile, map requests blocked | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending |

**Status:** do not report a production Lighthouse score until the deployed URL has actually been measured.

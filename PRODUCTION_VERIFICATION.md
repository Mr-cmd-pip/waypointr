# Production verification

This report tracks the Phase 7 publication against the actual GitHub Pages origin. Local preview and fixture screenshots are not evidence of production map rendering.

## Production reference before release

| Item | Value |
|---|---|
| Previous production branch | `main` |
| Previous production commit | `f48804414cddeb8f703bfcdacfe2440c8dfb31d8` |
| Previous successful Pages workflow | [52714489003](https://github.com/Mr-cmd-pip/waypointr/actions/runs/52714489003) |
| Previous deployment commit | `f48804414cddeb8f703bfcdacfe2440c8dfb31d8` |
| Rollback reference | `f48804414cddeb8f703bfcdacfe2440c8dfb31d8` |
| Production URL | <https://mr-cmd-pip.github.io/waypointr/> |

## Release candidate result

Update this section only from observed GitHub and production evidence.

| Item | Result |
|---|---|
| Release commit / tag | Pending |
| GitHub Actions browser run | Pending |
| GitHub Pages deploy run | Pending |
| Deployment status and UTC time | Pending |
| Confirmed live deployed SHA | Pending |
| Fresh profile smoke test | Pending |
| Returning profile / service-worker update | Pending |
| Live map assets and tiles | Pending |
| Shared 12L URL | Pending |
| Console, required-resource and MIME checks | Pending |
| Mobile browser emulation | Pending; not physical-device verification |

## Release checklist

- [ ] Production `/waypointr/` path loads JS, CSS, map worker, data, icon and manifest assets.
- [ ] Route and place hash links survive refresh and browser history.
- [ ] Route directory and trip planner remain usable with blocked map style/tile requests.
- [ ] Default map has no application-generated route overlay; explicit selection and clear/reset work.
- [ ] 12L shared URL opens the combined overview without an unsupported directional reversal.
- [ ] Saved information survives the tested service-worker update.
- [ ] Fresh and returning contexts were tested independently.
- [ ] No unexplained production exception or failed required resource remains.

Production claims must state which browsers and conditions were actually executed. Headless device emulation is not a physical-device test.

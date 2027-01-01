# Post-release backlog

Priorities are based on commuter impact and current evidence. Data verification needs authoritative evidence before implementation.

| Priority | Work | Impact | Effort | Acceptance evidence |
|---|---|---|---|---|
| P0 | Review the 53 high map findings with local operators/LGU sources; resolve or annotate high-impact 12L/17B/12G/17C/17D, 04D variants, CEBRT, ferry and terminal issues | Very high | High / ongoing | Versioned sources, direction-specific stops and geometry review; no inferred value labelled verified |
| P0 | Independently verify the 10 changed journey first-route choices and expand boarding/alighting source coverage | Very high | Medium–high | Dated evidence for direction and passenger stops; safe alternative or honest unavailable state otherwise |
| P1 | Profile and lower mobile main-thread blocking on a lower-end physical Android device | High | High | Repeatable trace, representative device model, TBT/INP and no loss of map/search behavior |
| P1 | Validate Cache Storage quota exhaustion, denied storage and PWA update on current iOS/Android browsers | High | Medium | Isolated physical-device/profile test; saved data preserved through update and failures |
| P1 | Validate the shared-corridor route chooser on a reachable production state and continue bounding live route/mode checks | High | Medium | All matching route variants are selectable and CI checks finish deterministically without excessive provider load |
| P1 | Replace inferred/third-party fare data with current LTFRB/operator-published matrices and note fare classes/fees | High | High | Dated official URL/document, applicable class and transparent fare breakdown |
| P2 | Add curated aliases for the remaining unresolved location-search outcomes when evidence supports them | Medium | Low–medium | Municipality-aware suggestions and no silent ambiguous selection |
| P2 | Gather commuter feedback on public landmarks, transfers and common route searches | Medium | Ongoing | Privacy-safe issue reports with reviewed provenance; no automatic acceptance of claims |
| P3 | Cebuano/Bisaya translation and optional install/onboarding polish | Medium | Medium | Native-speaker review and accessibility validation |

Do not add live tracking, traffic or arrival-time claims until a reliable feed is available.

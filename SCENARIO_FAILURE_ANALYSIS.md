# Trip scenario failure analysis

## Baseline

The deterministic local graph audit includes 32 configured journeys. Current result: 31/32 origin/destination anchor pairs resolve and 29/32 return one or more candidate itineraries. This is an algorithmic smoke test over the bundled dataset, not a field-verified service audit. Estimated travel times/fares are not confirmation of service.

The three no-candidate or unresolved scenarios were inspected individually:

| Scenario | Result | Cause assessment | Action |
|---|---|---|---|
| Talisay City Hall → SM Seaside City Cebu | Anchors resolve; no candidate | The current eligible-stop graph has no connected ride/walk chain between the selected anchor catchments. Candidate nearest derived stop samples are about 188 m from Talisay City Hall and 163 m from the SM Seaside place point, but samples are not proof of boardability and do not establish an intervening supported service. Missing coverage or route/stop association is plausible; cause is not independently settled. | No route invented and walking thresholds unchanged. Improve only when boardable stops and a sourced connecting route are available. |
| Bare “Colon” → Cebu IT Park | Anchors resolve; no candidate | The sole exact `Colon` record in the scenario's static lookup is an OSM node at `[123.76149, 10.21989]`, well outside the downtown Colon area. This is an anchor-resolution ambiguity/data naming problem, not evidence that downtown Colon has no service. | Keep the audit scenario as a negative ambiguity case. Use `Colon Obelisk` for a downtown itinerary test and require the user to disambiguate the bare search. |
| Unsupported destination fixture → CIT-U | Anchor unresolved | `Unmapped destination test fixture` does not exist in places, landmarks or mapped stops. This is an intentional unsupported-destination case, not a graph failure. | Preserve the no-match behavior; UI should explain no mapped location/route is available rather than fabricate a destination. |

## Direction safety

The PTv1 combined records 12L, 17B, 12G, 17C and 17D have derived coordinate samples, not passenger stop order; the planner excludes them. The same rule now applies to unsequenced legacy `both` records 22I, 21D odd and 21D even. Consequently, none of these geometry overview records can produce a claimed direction-specific passenger itinerary. Ferry endpoint support remains unchanged.

No routing constraint was relaxed to raise the success count. The scenario audit was rerun after changes and remained 29/32 candidates, 31/32 resolved; remaining failures are not validated journeys.

## Other interpretation limits

- A “resolved” anchor means a matching local place/stop entry exists, not that its coordinate or name is current.
- An itinerary candidate only proves the graph can connect configured stop records under the algorithm's rules.
- Stop IDs tagged `derived` remain uncertain boarding samples, subject to mode eligibility.
- Service status, current route operation, transfer usability, walking paths, official fares and schedule availability are not confirmed by this audit.

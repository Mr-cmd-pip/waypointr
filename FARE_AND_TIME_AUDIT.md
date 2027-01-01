# Fare and travel-time audit

## Dataset coverage

Current data: 154 routes; 116 records have a numeric fare or formula, 38 do not; 15 have schedule metadata. Coverage does not equal verification. Some values are rule-derived and some have citations to secondary reporting; route-specific applicability, class, discounts, fees, and current operator practice remain uncertain.

## Fare calculation

`legFare` applies a route fare formula to the modeled in-vehicle distance and rounds formula output to the nearest ₱0.25; a flat tagged amount is returned unchanged. A missing fare returns `null`. The planner marks a total incomplete when any ride lacks a fare, a route source explicitly marks its value partial, or an inferred local transport leg is present. A separately stored comparison-eligibility flag prevents explicitly unverified listings from winning a lowest-estimated-fare comparison. The OceanJet third-party ₱960 listing is still displayed as a reported amount, but as an incomplete total; the interface says “Reported ₱960; total unverified.” It excludes a reported terminal fee. The March 2026 CEBRT matrix is likewise marked incomplete and not comparison-eligible because its source says it was not adjusted for the 28 September 2026 fare change and current fare-free program status is uncertain. The planner does not model passenger discounts, multiple fare classes, booking fees, port fees, or ticket conditions. Provincial ordinary-class rate data must not be treated as an air-conditioned fare.

The override data lists reported LTFRB fare rule sources and effective dates. No live official agency fare document was independently retrieved for this phase; records should remain estimates until source and route applicability are checked.

## Time model

Times combine walking at a configured average speed, an estimated mode speed, default waiting assumptions for unscheduled routes, transfer penalties, and weekday time-of-day multipliers. This is a ranking estimate, not a prediction from live traffic. Ferries use mapped duration when available; a scheduled route uses its stored service window and departure metadata. Schedule completeness is low (15/154 records), and unknown frequency is not turned into a confirmed departure.

All date/time input and schedule day checks use `Asia/Manila`. A next mapped departure more than 24 hours away is not offered as a practical current trip. No arrival guarantee or live availability is implied.

## Comparison labels

Fastest/fewest-transfer/least-walking comparisons use modeled quantities. A lowest-estimated-fare label is withheld if any compared itinerary is incomplete or explicitly ineligible for comparison. These are relative comparisons within the returned local candidates, not claims that the itinerary is objectively cheapest or fastest in Cebu.

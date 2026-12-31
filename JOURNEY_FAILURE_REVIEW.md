# Representative journey review

Generated 2026-12-31T10:48:08.370Z from the deterministic 169-row audit. This is static itinerary/graph inspection, not rendered-map verification or operator confirmation.

## 33 representative rows

The selection includes direct rides, transfers, walking, local/provincial buses, ferries, same-place, and unavailable/incomplete data cases. “Model-complete” fare only means each ride has a stored/computed value; it is not official fare verification.

The full audit contains 136 plausible-but-unverified candidates, 24 insufficient-data outcomes, 5 correctly unavailable outcomes, 2 unresolved ambiguous-Colon prompts, 2 same-place outcomes, and no algorithm-failure classifications. The 24 insufficient-data rows group into 8 Talisay↔Colon/SM Seaside rows with only non-boardable derived geometry, 6 Maya/Samboan endpoint-access rows without usable passenger stops, 4 Pier 1↔Ormoc rows with an unmapped ferry landing, 4 Panglao↔Talibon rows without a source-backed transfer, and 2 intentionally absent test-anchor rows.

| Journey | Resolved anchors | Candidate | Board → alight | Transfers | Walk | Fare | Duration | Classification |
|---|---|---|---|---:|---:|---|---|---|
| CIT-U → Ayala Center Cebu | Cebu Institute of Technology - University → Ayala Center Cebu | CEBRT [city_bus] | CIT → Pag-IBIG | 0 | 546 m est. | ₱19.25 est. (model-complete) | 35 est. min | plausible but unverified itinerary |
| CIT-U → Cebu IT Park | Cebu Institute of Technology - University → Cebu IT Park Transport Terminal | CEBRT [city_bus] | CIT → IT Park BRT Stop | 0 | 307 m est. | ₱30 est. (model-complete) | 44 est. min | plausible but unverified itinerary |
| CIT-U → SM City Cebu | Cebu Institute of Technology - University → SM City Cebu | 10H [jeep_traditional] | CIT → SM City Cebu | 0 | 477 m est. | ₱15.75 est. (model-complete) | 32 est. min | plausible but unverified itinerary |
| CIT-U → Colon | Cebu Institute of Technology - University → Colon Obelisk | 09F [jeep_traditional] | CIT → Colon Obelisk | 0 | 284 m est. | ₱14 est. (model-complete) | 20 est. min | plausible but unverified itinerary |
| CIT-U → SM Seaside | Cebu Institute of Technology - University → SM Seaside City Cebu | 01Kx [jeep_traditional] | Salazar Colleges → SM Arena | 0 | 574 m est. | ₱14 est. (model-complete) | 20 est. min | plausible but unverified itinerary |
| CIT-U → Fuente Osmeña | Cebu Institute of Technology - University → Fuente | CEBRT [city_bus] | CIT → Fuente BRT Station | 0 | 352 m est. | ₱18 est. (model-complete) | 24 est. min | plausible but unverified itinerary |
| Labangon → Ayala | Labangon → Ayala Center Cebu | CEBRT [city_bus] | CIT → Pag-IBIG | 0 | 1099 m est. | ₱19.25 est. (model-complete) | 43 est. min | plausible but unverified itinerary |
| Talamban → Colon | Talamban → Colon Obelisk | 13C [jeep_traditional] | Talamban → Museo Pari-an | 0 | 188 m est. | ₱25.5 est. (model-complete) | 49 est. min | plausible but unverified itinerary |
| Urgello → Parkmall | Ascension & V. Urgello → Parkmall | 01Kx [jeep_traditional] | Ascension & V. Urgello → Parkmall | 0 | 0 m est. | ₱22.75 est. (model-complete) | 41 est. min | plausible but unverified itinerary |
| Tamiya → IT Park | Tamiya Terminal → Cebu IT Park Transport Terminal | MI-04A [jeep_traditional] → 20A [jeep_traditional] → 04L [jeep_traditional] | Tamiya Terminal → Coca-Cola Bottling Plant → Carmelite Monastery → Colegio de la Inmaculada Concepcion - Mandaue → Carmelite Monastery → Honda Cebu | 2 | 699 m est. | ₱47.5 est. (model-complete) | 72 est. min | plausible but unverified itinerary |
| Cebu City → Mactan Airport | Cebu City Hall → Mactan–Cebu International Airport | 02B [jeep_traditional] → Cebu city - Lapu Lapu City (Metro Ferry) [ferry] | Cebu Metropolitan Cathedral → Cebu Pier 3 → Pier 3 → Mactan-Cebu Ferry Terminal | 1 | 811 m est. | ₱14 est. (partial) | 83 est. min | plausible but unverified itinerary |
| Cebu Pier 1 → Tagbilaran | Cebu Pier 1 → Tagbilaran Passenger Ferry Terminal | OceanJet: Cebu – Tagbilaran [ferry] | Cebu Pier 1 → Tagbilaran Passenger Ferry Terminal | 0 | 0 m est. | ₱960 est. (model-complete) | 150 est. min | plausible but unverified itinerary |
| Cebu Pier 1 → Tubigon | Cebu Pier 1 → Tubigon | Cebu – Tubigon [ferry] | Cebu Pier 1 → Tubigon | 0 | 0 m est. | unknown | 126 est. min | plausible but unverified itinerary |
| Cebu City → Hagnaya | Cebu North Bus Terminal → Hagnaya Bus Terminal | 01K [jeep_traditional] → 23 [jeep_traditional] → Ceres Liner: Cebu City → Hagnaya [provincial_bus] | F. Cabahug → near University of Cebu Medical Center → Umapad → E.O. Perez-F. F. Cruz → near Umapad Barangay Hall → Hagnaya Bus Terminal | 2 | 511 m est. | ₱260 est. (model-complete) | 231 est. min | plausible but unverified itinerary |
| Hagnaya → Cebu City | Hagnaya Bus Terminal → Cebu North Bus Terminal | Ceres Liner: Hagnaya → Cebu City [provincial_bus] → 21A [jeep_traditional] | Hagnaya Bus Terminal → Plaridel 1 Crossing → Mandaue City → F. Cabahug | 1 | 387 m est. | ₱247.25 est. (model-complete) | 224 est. min | plausible but unverified itinerary |
| Cebu City → Maya | Cebu North Bus Terminal → Maya Bus Terminal | 22D [jeep_traditional] → 25 [jeep_traditional] → Ceres Liner: Cebu City → Maya via Bagay [provincial_bus] | F. Cabahug → near City Time Square → Canduman → Tipolo National High School → near Consuelo Village → osm-n5691665721 | 2 | 666 m est. | ₱319 est. (model-complete) | 280 est. min | plausible but unverified itinerary |
| Maya → Cebu City | Maya Bus Terminal → Cebu North Bus Terminal | insufficient data | — → — | — | — | unknown | unknown | insufficient data |
| Cebu North Bus Terminal → Camotes | Cebu North Bus Terminal → Consuelo Port | 22D [jeep_traditional] → 25 [jeep_traditional] → Ceres Liner: Cebu City → Maya via Bagay [provincial_bus] → Danao - Consuelo [ferry] | F. Cabahug → near City Time Square → Canduman → Danao City → Tipolo National High School → near Consuelo Village → Danao City → Consuelo Port | 3 | 1058 m est. | ₱81.25 est. (partial) | 222 est. min | plausible but unverified itinerary |
| Camotes → Cebu North Bus Terminal | Consuelo Port → Cebu North Bus Terminal | Danao - Consuelo [ferry, reverse] → Ceres Liner: Hagnaya → Cebu City [provincial_bus] → 21A [jeep_traditional] | Consuelo Port → Danao City → Plaridel 1 Crossing → Danao City → Mandaue City → F. Cabahug | 2 | 824 m est. | ₱77.5 est. (partial) | 215 est. min | plausible but unverified itinerary |
| USC Talamban → Ayala | University of San Carlos Talamban Campus → Ayala Center Cebu | 13B [jeep_traditional] | USC Talamban Campus → Pag-IBIG | 0 | 1116 m est. | ₱14 est. (model-complete) | 36 est. min | plausible but unverified itinerary |
| University of Cebu Main → IT Park | University of Cebu - Main Campus → Cebu IT Park Transport Terminal | 13C [jeep_traditional] | PSBank Colon → Cebu Country Club | 0 | 781 m est. | ₱16 est. (model-complete) | 37 est. min | plausible but unverified itinerary |
| Guadalupe → Carbon Market | Guadalupe → Carbon Market Unit 3 | 06B [jeep_traditional] | Puregold Guadalupe → Carbon Market Unit 3 | 0 | 96 m est. | ₱15.25 est. (model-complete) | 26 est. min | plausible but unverified itinerary |
| Parkmall → IT Park | Parkmall → Cebu IT Park Transport Terminal | 01K [jeep_traditional] → 04L [jeep_traditional] | Parkmall → SM City Cebu → SM City Cebu → Honda Cebu | 1 | 580 m est. | ₱28 est. (model-complete) | 40 est. min | plausible but unverified itinerary |
| Talisay City → SM Seaside | Talisay City Hall → SM Seaside City Cebu | insufficient data | — → — | — | — | unknown | unknown | insufficient data |
| Samboan → Cebu City | Samboan Municipal Hall → Cebu South Bus Terminal | insufficient data | — → — | — | — | unknown | unknown | insufficient data |
| Cebu Pier 1 → Ormoc | Cebu Pier 1 → Ferry landing (unmapped) | insufficient data | — → — | — | — | unknown | unknown | insufficient data |
| Panglao → Talibon | Panglao → Talibon | insufficient data | — → — | — | — | unknown | unknown | insufficient data |
| Cebu Normal University → same place | Cebu Normal University → Cebu Normal University | walking only | — → — | 0 | 0 m est. | unknown | 0 est. min | valid supported itinerary |
| Colon Obelisk → Carbon Market Unit 3 | Colon Obelisk → Carbon Market Unit 3 | 13B [jeep_traditional] | Colon Obelisk → Carbon Market Unit 3 | 0 | 0 m est. | ₱14 est. (model-complete) | 10 est. min | plausible but unverified itinerary |
| Outside mapped coverage → CIT-U | Outside mapped coverage → Cebu Institute of Technology - University | correctly unavailable | — → — | — | — | unknown | unknown | correctly unavailable |
| Cebu Pier 1 → Tagbilaran | Cebu Pier 1 → Tagbilaran Passenger Ferry Terminal | correctly unavailable | — → — | — | — | unknown | unknown | correctly unavailable |
| CIT-U → Unmapped destination test fixture | — → — | insufficient data | — → — | — | — | unknown | unknown | insufficient data |
| Cebu–Hilongos ferry → service window check | Cebu Pier 1 → Hilongos | correctly unavailable | — → — | — | — | unknown | unknown | correctly unavailable |

## Failure and uncertainty review

- **Colon:** bare search returns distinct locations and requires an explicit user choice; Colon Street resolves to Colon Obelisk. The synthetic missing destination is absent by design and remains insufficient data.
- **Hagnaya:** two same-named landmarks exist. The fixture now uses the named Hagnaya Bus Terminal at 123.94581, 11.09277, an explicit Ceres endpoint. Four time-direction rows now return candidates. Their indirect routes remain unverified; route data was unchanged.
- **Talisay:** nearby MY02 points are derived geometry samples with no boarding edges. Talisay Hall has nearby route entries but zero boardable patterns. This is data insufficiency, not proof of no service.
- **Maya → Cebu North Terminal:** Ceres has mapped route points but the Cebu-side points are derived samples, not confirmed terminal access. No passenger stop connection is established.
- **Samboan ↔ Cebu:** no stop is within current access limits of the town-hall anchor; closest mapped route stop Bato is about 7.7 km away. No inferred local ride is created.
- **Ormoc ↔ Cebu Pier 1:** the Ormoc endpoint is a derived “Ferry landing (unmapped)” point. Outside-coverage access is intentionally withheld without a named passenger landing.
- **Panglao ↔ Talibon:** both ends have Bohol route records, but the local Panglao service and Tagbilaran–Talibon bus do not have a source-backed terminal transfer connection.
- **Unavailable cases:** outside coverage, ferry excluded by a mode filter, and a route-specific Cebu–Hilongos service-window guard are unavailable only in the local model. The next mapped departure is 2,820 minutes away; that schedule itself is not independently confirmed.
- **Same-place / short walk:** identical CNU coordinates yield a 0 m walk, no fare, and no arbitrary transit ride. Colon Obelisk → Carbon is an estimated walk without a verified sidewalk path.

## Rendered verification boundary

The 33 rows were statically checked against generated route IDs, stop sequences, fare completeness and graph eligibility. The production-built E2E app was exercised by the cross-browser suite with deterministic MapLibre fixtures, and the ordinary production bundle received a Chromium smoke check (HTTP 200, route search and explicit Colon suggestion rendered, zero page errors, map tile requests blocked to exercise fallback). This does not establish live-tile placement or independently verify that an operator serves each itinerary. Per-scenario recommendations are not individually asserted by a rendered-map oracle; this is an algorithm/data review, not proof of real-world correctness.

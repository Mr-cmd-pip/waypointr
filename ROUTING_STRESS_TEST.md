# Routing stress test

Generated 2027-01-01T14:04:13.868Z. Deterministic offline invariant test; seed `0x57a921`, 500 origin/destination combinations, 154 routes, 2696 stops. No result is a real-world service verification.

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

- Median plan calculation: 0.185 ms
- p95: 272.872 ms
- p99: 458.437 ms
- Worst observed: 550.654 ms
- Approximate process heap delta: 22.79 MiB (GC is not forced; not a leak measurement)

## Invariants

- Exceptions: 0
- Invalid/negative duration, distance, fare, coordinates, fare-completeness mismatch, filtered mode, unsupported reverse, cross-island walk, or duplicate adjacent walk violations: 0

All measured algorithmic invariants passed. This does not verify route operation, exact boarding permissions, transfer accessibility, or geographic truth.

## 50 slowest cases

Expanded coordinates, filters, preferences and operation counts are in `ROUTING_TAIL_LATENCY.csv`. These are complete planner wall times including access-stop lookup, Dijkstra profiles and itinerary construction.

| # | Origin → destination | ms | dijkstra runs | nodes popped | edges examined | stale pops | candidates | result |
|---:|---|---:|---:|---:|---:|---:|---:|---|
| 239 | Saint Louis Marillac College of Bogo High School Department [lm-w396819247] → near Dao [d-man-bohol-ssbt-tag-uba-bc-0] | 550.65 | 6 | 25083 | 768541 | 0 | 4 | candidate |
| 135 | Cebu North Bus Terminal [pl-w1154306407] → near Bahay Pamahalaan ng Barangay Malubog [d-14140743-30] | 486.60 | 7 | 27180 | 877140 | 0 | 5 | candidate |
| 19 | Calderohan [lm-n13055493001] → near Il Corso [d-6197178-12] | 477.46 | 7 | 25453 | 865658 | 0 | 4 | candidate |
| 4 | San Isidro Barangay Hall [lm-w1144769111] → near Punta Engaño [d-3172364-73] | 473.27 | 6 | 24699 | 762799 | 0 | 5 | candidate |
| 305 | Talenceras [lm-n2527307195] → near Tiguib [d-3171936-30] | 467.92 | 6 | 23807 | 759358 | 0 | 3 | candidate |
| 269 | USC South Campus V. Rama Entrance [osm-n13761760741] → Maya Bus Terminal [pl-n410065679] | 458.44 | 6 | 24757 | 767634 | 0 | 5 | candidate |
| 115 | Bulacao [osm-n14114354083] → Bahay Pamahalaan ng Barangay Totolan [lm-w417085903] | 458.03 | 6 | 24487 | 760893 | 0 | 1 | candidate |
| 449 | Bamboo [lm-n5846428319] → near Palalay Compound [d-3171851-0] | 449.66 | 6 | 20879 | 741266 | 0 | 5 | candidate |
| 375 | Danao City [pl-n313341355] → near Dao [d-man-bohol-tag-car-0] | 441.46 | 6 | 24217 | 756840 | 0 | 3 | candidate |
| 124 | Mabolo [lm-n536531084] → Cebu Technological University - Naga Extension [lm-w1136367107] | 426.43 | 6 | 23974 | 759277 | 0 | 5 | candidate |
| 235 | Basdio [lm-n6307939251] → near Luray Ⅱ [d-15029535-58] | 388.09 | 4 | 17365 | 510544 | 0 | 0 | no candidate |
| 265 | Cebu Pier 4 [st-pl-n412464358] → near Opao [d-3172364-44] | 382.00 | 6 | 20934 | 733475 | 0 | 5 | candidate |
| 224 | Mansasa [lm-n3655098913] → Candulawan Barangay Hall [lm-w1147543900] | 369.64 | 6 | 20747 | 720359 | 0 | 5 | candidate |
| 409 | Securities and Exchange Commision [osm-n13761760734] → near Alang-alang [d-3172364-75] | 353.97 | 6 | 18767 | 687071 | 0 | 5 | candidate |
| 436 | University of Visayas [lm-n355114371] → Quiot Pardo [lm-n6241376162] | 348.25 | 6 | 20118 | 726601 | 0 | 5 | candidate |
| 194 | Raintree Mall [lm-w202730464] → Camanaga [lm-n7567877989] | 340.52 | 4 | 17717 | 515168 | 0 | 0 | no candidate |
| 374 | Bahay Pamahalaan ng Barangay San Jose [lm-w1324941308] → Pooc [lm-n9567237450] | 331.85 | 4 | 17720 | 515240 | 0 | 0 | no candidate |
| 279 | Bulacao [lm-n9179343219] → Na-alad [lm-n9181812982] | 321.39 | 4 | 17229 | 507386 | 0 | 0 | no candidate |
| 155 | Island City Mall [lm-w242260511] → Pooc [lm-n9567237450] | 317.67 | 4 | 17752 | 515312 | 0 | 0 | no candidate |
| 366 | GP Sy Building [osm-n13148912637] → Hinlayagan Ilaya [lm-n9162182388] | 299.83 | 4 | 15462 | 499049 | 0 | 0 | no candidate |
| 336 | Bahay Pamahalaan ng Barangay Poblacion Pardo [lm-w1361633447] → Dimiao [lm-n198497515] | 287.11 | 4 | 15457 | 498417 | 0 | 0 | no candidate |
| 84 | Purok 2 [lm-n6862596493] → Tubigon Loom Weaving Multi Purpose Cooperative [lm-n1758067601] | 285.49 | 4 | 15458 | 496696 | 0 | 0 | no candidate |
| 389 | Cogon Ramos [lm-n5812892049] → Parkmall - Pueblo Verde Jeepney Terminal [pl-n5458453421] | 284.32 | 6 | 14800 | 625706 | 0 | 5 | candidate |
| 106 | Quiot Pardo [osm-n14102393303] → near Poblacion [d-10722276-67] | 283.49 | 4 | 15561 | 502697 | 0 | 0 | no candidate |
| 346 | Museo Pari-an [osm-n14104740248] → Dauis Municipal Hall [lm-w1302817853] | 282.94 | 4 | 15573 | 503600 | 0 | 0 | no candidate |
| 236 | Gaisano Savemart Inayawan [osm-n14158689223] → Cristal E- College [lm-n4597263889] | 272.87 | 4 | 15822 | 509333 | 0 | 0 | no candidate |
| 276 | Gothong High School [osm-n14048307488] → near Babag Barangay Hall [d-3171851-11] | 265.31 | 5 | 13465 | 517163 | 0 | 2 | candidate |
| 479 | Cogon Bus Terminal [pl-n5630647426] → near Gaisano Capital Tisa [d-3203041-12] | 250.87 | 5 | 13403 | 548624 | 0 | 5 | candidate |
| 74 | Luz [osm-n10251749633] → Happy Valley [lm-n2868354660] | 241.42 | 6 | 13602 | 630864 | 0 | 5 | candidate |
| 264 | Day-as Barangay Hall [osm-n10250495124] → Jose Rizal Memorial Library [osm-n10250495111] | 179.72 | 6 | 8692 | 470938 | 0 | 6 | candidate |
| 54 | Panaghi-usa [lm-n9890778926] → Marina Mall [osm-n13779441611] | 163.31 | 4 | 8839 | 362477 | 0 | 1 | candidate |
| 119 | Calderohan [lm-n13055493001] → near Cogon Ramos [d-3203945-26] | 150.75 | 6 | 9568 | 488449 | 0 | 5 | candidate |
| 134 | Sawang [lm-n6128677956] → Cebu City Sports Institute [osm-n14102393310] | 126.10 | 6 | 7197 | 395503 | 0 | 5 | candidate |
| 401 | Holy Family Village [lm-n534507099] → Holy Family Village nearby [synthetic] | 125.78 | 6 | 5804 | 219844 | 0 | 1 | candidate |
| 156 | Greenbelt Subdivision [osm-n14102354700] → Tres de Abril Village [lm-n13988414968] | 122.07 | 5 | 5552 | 280716 | 0 | 4 | candidate |
| 404 | Plaza Ville [lm-n4589608892] → Cebu Metropolitan Cathedral [osm-n10250495123] | 121.09 | 6 | 8469 | 461575 | 0 | 5 | candidate |
| 215 | Bahay Pamahalaan ng Barangay Babag [lm-w1417460833] → near University of Cebu - Main Campus - Jones Extension [d-3204007-9] | 110.30 | 6 | 6196 | 233618 | 0 | 5 | candidate |
| 361 | USC South Campus [osm-n13760438068] → USC South Campus nearby [synthetic] | 83.86 | 6 | 5573 | 256920 | 0 | 1 | candidate |
| 321 | Nalupi [lm-n9845593709] → Nalupi nearby [synthetic] | 82.52 | 5 | 4725 | 145808 | 0 | 1 | candidate |
| 125 | Imus Avenue [osm-n14104740250] → near Colonnade Mall [d-3171907-63] | 80.61 | 7 | 3676 | 285393 | 0 | 5 | candidate |
| 471 | Tugas [lm-n14064806259] → Tugas nearby [synthetic] | 68.51 | 6 | 4423 | 135189 | 0 | 1 | candidate |
| 91 | Guizo [lm-n2257770163] → Guizo nearby [synthetic] | 68.14 | 6 | 4584 | 166633 | 0 | 5 | candidate |
| 81 | Ayala Center Cebu [lm-w29261598] → Ayala Center Cebu nearby [synthetic] | 46.14 | 7 | 2565 | 124307 | 0 | 1 | candidate |
| 291 | P. Abella [osm-n14048307486] → P. Abella nearby [synthetic] | 45.98 | 7 | 3075 | 162898 | 0 | 2 | candidate |
| 151 | Bahay Pamahalaan ng Barangay Sawang Calero [lm-w1418598000] → Bahay Pamahalaan ng Barangay Sawang Calero nearby [synthetic] | 44.55 | 6 | 2881 | 233935 | 0 | 2 | candidate |
| 44 | Carmen Municipal Hall [lm-w397897937] → near City Time Square [d-3210109-1] | 42.32 | 4 | 1990 | 56490 | 0 | 2 | candidate |
| 281 | SMEAG Global Education [osm-n14048307462] → SMEAG Global Education nearby [synthetic] | 37.39 | 7 | 2955 | 171334 | 0 | 1 | candidate |
| 79 | Laguna [lm-n13033684279] → PSBank Colon [osm-n14104740251] | 36.38 | 7 | 2358 | 190781 | 0 | 6 | candidate |
| 301 | St. Paul College High School [osm-n10250495129] → St. Paul College High School nearby [synthetic] | 32.29 | 7 | 2613 | 194048 | 0 | 3 | candidate |
| 306 | Tiburcio Padilla Public Market [osm-n14114354074] → Carreta Elementary School [osm-n13185519439] | 30.56 | 7 | 2075 | 174514 | 0 | 6 | candidate |

# Known limitations — Public beta

WayPointr is an informational beta built from a local mapped dataset. It is not an operator timetable or live dispatch system.

## Transportation information

- The current dataset has 154 route records, 153 with geometry. There are 132 validator review items and 520 map findings (53 high, 127 medium and 340 informational). These counts overlap across audits and are not 652 unique defects.
- 41 high-severity map findings are disconnected-geometry segment findings across a smaller set of route records. Route planning splits ride patterns at unsupported component transitions instead of inventing a connector; a mapped route may consequently appear or be available only in partial segments.
- Seven high map findings have missing endpoint metadata. Where stop sequences still exist, those sequences are not renamed into verified origins/destinations. Some records may be hard to interpret or may not form an actionable pattern.
- Three high stop-alignment findings are around Cebu Pier 1 (ferry landing), APM Mall (Ceres Hagnaya route) and Il Corso BRT Terminal (CEBRT). These may involve terminal/platform access or a genuine mismatch; no point was moved without source evidence. Long walks/boarding instructions must be treated as estimates.
- OceanJet Cebu–Tagbilaran has endpoint records but no mapped sailing geometry. It is not drawn as a verified sailing path. The ₱960 amount is an explicitly unverified third-party listing, excludes a reported terminal fee and is marked as an incomplete total; the planner does not use it to claim the lowest fare. Any route option based on it remains unverified and should be confirmed with the operator.
- The 169-row journey audit includes 24 insufficient-data outcomes and two search-resolution outcomes. A bare “Colon” requires a choice between places; a synthetic unsupported anchor is not in the index. An itinerary candidate is not proof a service is operating or accepts boarding at an inferred point.
- There is no separately classified modern-jeepney record today.

## Fares, time and service

- Some fares are estimated, partially known or based on dated third-party information; ferry/MyBus and some provincial fare details are incomplete. The dated March 2026 CEBRT matrix and unverified OceanJet listing remain visible as reported estimates but are marked incomplete and excluded from lowest-fare comparisons. Air-conditioned bus class surcharges and terminal charges may not be included.
- Travel duration uses the local routing model and may use typical speed, wait or rush-hour assumptions. It is not live traffic or an arrival promise.
- Schedules are sparse. An absent schedule means unavailable in this dataset, not that a service does not run.
- Route changes, closures and day-of-service variations may not yet be reflected.

## Map and devices

- Public map style, glyph and vector tile availability depends on the provider and network. Search, route details, saved information and local trip planning continue without WebGL/map tiles after the app data is available.
- The app does not bulk-cache basemap tiles. A first-time offline visit cannot fetch missing app data or map tiles.
- Three-run production Lighthouse medians are 97 desktop and 97 mobile with tiles available, and 99 desktop / 94 mobile with tiles blocked. Cold mobile TBT was 229 ms with tiles and blocked-condition median was 301 ms; these do not consistently meet the 200 ms target. See [`LIVE_LIGHTHOUSE_REPORT.md`](LIVE_LIGHTHOUSE_REPORT.md). No physical Android/iOS device session has been completed.
- Persistent storage quota failure has unit-level coverage for localStorage state and guarded service-worker cache writes, but actual full Cache Storage exhaustion has not been induced.

## Feedback privacy

GitHub reports are public. Avoid home addresses, phone numbers, credentials, saved-place screenshots or other sensitive information. Use public landmarks and route IDs. Reports are never submitted automatically, and geolocation is not attached.

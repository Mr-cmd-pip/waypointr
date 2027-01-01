# WayPointr v0.9.0-beta.1 — Public Beta

**Every route to and from Cebu.**

WayPointr is a map-first public transportation explorer and local trip planner for Cebu and mapped destinations on nearby islands.

## Highlights

- Browse mapped jeepney, city bus, provincial bus and ferry records, terminals, route variants, and saved places.
- Plan journeys from the bundled dataset, compare available options, and review walking, riding and transfer steps.
- View selected route geometry on MapLibre, share route links, and use route search/planning if WebGL2 or map tiles are unavailable.
- Use light and dark themes, install the PWA, and retain cached transport data for return visits. App updates ask before activation.
- Send route corrections, missing-route requests, bug reports and suggestions through public GitHub issue forms.

## Data and service limitations

WayPointr is in beta. Its records are based on mapped and documented data; they are not a complete official timetable. Route geometry does not prove a vehicle accepts passengers at every point. Some directions, service status, pickup positions, fares and schedules are uncertain, estimated, incomplete or may have changed. Confirm uncertain details with the operator. There is no live tracking, live traffic or confirmed arrival information. Basemap tiles need a network connection and are not bulk-cached for offline use.

The current data review contains 132 items; findings overlap and do not represent 132 confirmed defects. No claim of independently verified real-world route accuracy is made. See [`KNOWN_LIMITATIONS.md`](KNOWN_LIMITATIONS.md) and [`ROUTE_REVIEW_REGISTRY.csv`](ROUTE_REVIEW_REGISTRY.csv).

## Verification

- Final GitHub quality workflow: 190 unit tests passed; Playwright 180 passed, 60 documented environment/capability-gated skips, 0 failed; typecheck, lint, data/scenario checks and production builds passed.
- Separate production browser checks covered Chromium, Firefox and WebKit mapless commuter flows, plus live WebGL2/MapLibre 12L rendering in all three engines and representative buses/ferries/routes in Chromium.
- Three-run production Lighthouse measurements are documented in [`LIVE_LIGHTHOUSE_REPORT.md`](LIVE_LIGHTHOUSE_REPORT.md). Physical iOS/Android checks were not performed.

## Try it and share feedback

- [Open WayPointr](https://mr-cmd-pip.github.io/waypointr/)
- [Report a bug](https://github.com/Mr-cmd-pip/waypointr/issues/new?template=bug_report.yml)
- [Report transportation data](https://github.com/Mr-cmd-pip/waypointr/issues/new?template=correction.yml)
- [Request a route](https://github.com/Mr-cmd-pip/waypointr/issues/new?template=missing_route.yml)
- [Suggest a feature](https://github.com/Mr-cmd-pip/waypointr/issues/new?template=feature_suggestion.yml)

GitHub issues are public. Do not include private addresses, credentials, phone numbers or sensitive location information. Feedback is not submitted automatically and geolocation is not attached.

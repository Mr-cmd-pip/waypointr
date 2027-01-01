# Changelog

This project follows semantic versioning for published releases. Unreleased work may be recorded under the next release heading.

## [0.9.0-beta.1] — 2027-01-02

First public beta of WayPointr.

### Added

- Map-first Cebu transport route directory, public landmark/terminal search, saved routes and places, and local trip planning across mapped jeepney, bus and ferry records.
- Map failure containment and a useful mapless fallback; route overlays remain hidden until selected.
- Accessible, user-controlled service-worker update prompt and offline cached route-data behavior.
- Public GitHub issue forms for route/data corrections, missing routes, application bugs and feature suggestions.
- Release data disclosures, source attribution and repeatable browser, routing and performance audits.

### Improved

- Route direction eligibility, disconnected geometry handling, route variant choice and explainable journey suggestions.
- Search and route-data startup ordering, map marker attachment, and worst-case planner priority-queue performance.
- Light/dark theme, responsive itinerary instructions, accessibility checks and error recovery.

### Known limitations

- Route data is not independently verified end to end. Pickup points, direction details, service operation, fares and schedules can be incomplete, estimated or approximate.
- Some routes have disconnected mapped geometry; the planner avoids connecting disconnected pieces with fabricated rides.
- No modern-jeepney route is currently separately classified.
- Live vehicle locations, traffic, confirmed arrivals and comprehensive offline basemap tiles are not provided.
- Mobile Lighthouse TBT and physical-device performance remain below/without the intended release evidence.

# Transfer and walking validation

## Current implementation

- Stop proximity uses geographic distance in meters. Transfer walk edges are only created up to the configured graph ceiling; a trip preference applies its tighter transfer radius.
- Origin/destination access uses `minimum` (800 m access radius, 300 m transfer), `balanced` (1,600 m, 400 m), and `extended` (3,000 m, 800 m). Distances are expanded by the configured 1.25 detour factor for display/cost.
- Stops must fall on the same recognized island to receive ordinary walk links. Unrecognized/outside-coverage places do not get generic local access. Explicit named mapped stops can be used at exact coordinates, but that does not create a surrounding walk network.
- Port links are a limited inferred local-transport connection between mapped ferry endpoints and nearby land stops; they are not presented as official feeder services.
- Walking is estimated from straight-line distance times a detour factor. It is not street-level pedestrian navigation.

## Safeguards and known gaps

The planner does not intentionally connect opposite islands by walking, and route-pattern splitting prevents a land ride from jumping between disconnected geometry components. Current barriers are incomplete: there is no pedestrian graph to detect private compounds, airport restricted zones, inaccessible highways, gated properties, stairs, or actual crossings. The coarse island polygons do not prove safe access. Transfer proximity does not confirm that a terminal is open, that platforms are connected, or that a rider can make a schedule.

## Result

No official pedestrian-routing source is included in the static GitHub Pages dataset. The UI must continue to label walking distances as estimates and avoid street-by-street instructions. Route operators/municipalities need to verify terminal entrances, transfer access, and passenger-side connections before those can be marked confirmed.

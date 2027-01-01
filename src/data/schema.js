/**
 * WayPointr data schema.
 *
 * Every record produced by `scripts/fetch-osm.mjs` follows these shapes. The
 * generated files live in `public/data/` and are loaded at runtime by
 * `src/hooks/useTransitData.js`. Nothing in these files is invented: values
 * that OpenStreetMap does not provide are `null` (and surface as "unverified"
 * in the UI).
 *
 * This file only contains JSDoc typedefs and a few enums; it has no runtime
 * dependencies so it can be imported from Node scripts and the browser alike.
 */

/** @typedef {[number, number]} LngLat  Longitude, latitude (GeoJSON order). */

/**
 * @typedef {'jeep_traditional'|'jeep_modern'|'city_bus'|'provincial_bus'|'ferry'} Mode
 */

/**
 * Direction relative to Cebu City (centre ≈ Cebu City Hall).
 * - `outbound`: the mapped trip starts nearer Cebu City centre than it ends.
 * - `inbound`:  the mapped trip ends nearer Cebu City centre.
 * - `both`:     one OSM relation covers both directions (typical of PTv1).
 * @typedef {'outbound'|'inbound'|'both'} Direction
 */

/**
 * Provenance for a record. Required on every record.
 * @typedef {Object} Source
 * @property {'osm'|'derived'|'manual'} type   Where the data came from.
 * @property {string} [url]        Link to the source object (e.g. OSM relation).
 * @property {string[]} [urls]     All sources, when several back one value (fare rules).
 * @property {number} [osmId]
 * @property {'node'|'way'|'relation'} [osmType]
 * @property {string} [license]    e.g. "ODbL 1.0 — © OpenStreetMap contributors"
 * @property {string} [note]       How a derived value was computed.
 */

/**
 * @typedef {Object} Fare
 * @property {number|null} amount   Numeric amount if parseable.
 * @property {string} currency      ISO code, usually "PHP".
 * @property {string} text          Raw value as tagged (e.g. "13 PHP").
 * @property {{base:number, baseKm:number, perKm:number}|null} formula
 *   Distance-based fare, e.g. "13 PHP/4 km + 1.80 PHP/km" or an LTFRB matrix rule.
 * @property {'osm-tag'|'mode-rule'|'route-override'} basis  Where the fare came from.
 * @property {string} [effective]   Effective date of a fare rule (ISO).
 * @property {string} [label]       e.g. "LTFRB fare matrix, traditional jeepney (PUJ)".
 * @property {string|null} [note]   Caveats (e.g. ordinary-class minimum).
 * @property {boolean} [complete] Whether the amount is a complete payable total; false for partial listings.
 * @property {boolean} [comparisonEligible] Whether this value is sufficiently
 *   supported to compare against other complete estimated fares. Defaults true
 *   for existing sourced fare rules; explicitly false for known unverified listings.
 * @property {Source} source
 */

/**
 * Schedule info, only when tagged in OSM (`opening_hours`, `interval`, `duration`).
 * @typedef {Object} Schedule
 * @property {string|null} openingHours
 * @property {string|null} interval
 * @property {string|null} duration
 */

/**
 * A stop served by at least one route.
 * `derived: true` marks a boarding point sampled along a route line because
 * OSM has no mapped stops for that route (jeepneys in Cebu generally pick up
 * along the route). Derived points are never shown as official stops.
 * @typedef {Object} Stop
 * @property {string} id
 * @property {string|null} name
 * @property {LngLat} coord
 * @property {boolean} derived
 * @property {string[]} routeIds
 * @property {Source} source
 * @property {string|null} lastVerified  ISO date.
 */

/**
 * A reference to a stop inside a route, in travel order.
 * @typedef {Object} RouteStop
 * @property {string} stopId
 * @property {'stop'|'platform'|'derived'} role
 */

/**
 * One direction (or one bidirectional PTv1 relation) of a transit line.
 * @typedef {Object} Route
 * @property {string} id                 e.g. "osm-r3179695"
 * @property {string} groupId            Shared by the directions of one line.
 * @property {string|null} code          Route code, e.g. "13C", "MY01".
 * @property {string} name
 * @property {string|null} from
 * @property {string|null} to
 * @property {Mode} mode
 * @property {'tag'|'inferred'} modeSource  How `mode` was determined.
 * @property {string|null} operator
 * @property {string|null} network
 * @property {Direction} direction
 * @property {boolean} reverseMapped     Whether the opposite direction exists in OSM.
 * @property {1|2|null} ptVersion        OSM public_transport:version.
 * @property {LngLat[][]} geometry       MultiLineString coordinates.
 * @property {RouteStop[]} stops         Ordered stops (may be derived).
 * @property {number[]|null} stopDistM  Metres along the line for each stop, when measurable.
 * @property {'osm'|'mixed'|'derived'} stopsSource  `mixed`: OSM stops plus derived points.
 * @property {Fare|null} fare
 * @property {Schedule|null} schedule
 * @property {string[]} notes
 * @property {number} lengthKm
 * @property {[number, number, number, number]} bbox  [minLng, minLat, maxLng, maxLat]
 * @property {Source} source
 * @property {string|null} lastVerified  OSM `check_date`, else last OSM edit date.
 */

/**
 * A terminal, port, pier or station.
 * @typedef {Object} Place
 * @property {string} id
 * @property {'bus_terminal'|'ferry_terminal'|'port'|'station'} kind
 * @property {string} name
 * @property {LngLat} coord
 * @property {string|null} operator
 * @property {string[]} routeIds        Routes that start or end here.
 * @property {string[]} nearbyRouteIds  Routes with a mapped stop within ~200 m.
 * @property {boolean} featured         Major hub (Cebu North/South Bus Terminal, Cebu piers).
 * @property {string[]} notes
 * @property {Schedule|null} schedule
 * @property {Source} source
 * @property {string|null} lastVerified
 */

/**
 * A named landmark used only for search (neighbourhoods, malls, campuses…).
 * @typedef {Object} Landmark
 * @property {string} id
 * @property {string} name
 * @property {string} category
 * @property {LngLat} coord
 * @property {Source} source
 * @property {null} lastVerified        Landmarks are only used for search.
 */

/**
 * @typedef {Object} DatasetMeta
 * @property {string} generatedAt
 * @property {string|null} osmBaseTimestamp
 * @property {string} endpoint
 * @property {{routes:number, stops:number, places:number, landmarks:number}} counts
 * @property {string} license
 * @property {{percent:number, eligible:string[], note:string, sources:string[]}|null} discounts
 */

/** @type {Mode[]} */
export const MODES = ['jeep_traditional', 'jeep_modern', 'city_bus', 'provincial_bus', 'ferry'];

export const OSM_LICENSE = 'ODbL 1.0 — © OpenStreetMap contributors';

/** Approximate centre of Cebu City (City Hall), used to label directions. */
export const CEBU_CITY_CENTER = /** @type {LngLat} */ ([123.9019, 10.2929]);

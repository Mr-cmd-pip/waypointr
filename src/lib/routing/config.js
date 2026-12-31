/**
 * Planner assumptions. These are estimates for ranking and displaying trips,
 * not published figures, and the UI labels every derived time "est.".
 * @typedef {import('../../data/schema.js').Mode} Mode
 */

/** Average in-vehicle speed incl. stops and traffic, km/h. */
export const SPEED_KMH = /** @type {Record<Mode, number>} */ ({
  jeep_traditional: 14,
  jeep_modern: 15,
  city_bus: 18,
  provincial_bus: 38,
  ferry: 25,
});

/** Expected wait when boarding, minutes (no timetables available). */
export const WAIT_MIN = /** @type {Record<Mode, number>} */ ({
  jeep_traditional: 5,
  jeep_modern: 7,
  city_bus: 10,
  provincial_bus: 20,
  ferry: 30,
});

/**
 * Modes that may board at a sampled point when OSM supplies no stop node.
 * Local jeepneys commonly board along their route; sampled bus points are
 * geometry aids only. Ferries use only their first and last derived points as
 * landings, never intermediate points.
 */
export const DERIVED_BOARDING_MODES = /** @type {ReadonlySet<string>} */ (new Set(['jeep_traditional', 'jeep_modern']));

/** Ferry route geometry supplies landing endpoints, but no intermediate stops. */
export const DERIVED_ENDPOINT_MODES = /** @type {ReadonlySet<string>} */ (new Set(['ferry']));

export const DEFAULTS = {
  /** Walking speed, metres per minute (≈ 4.5 km/h). */
  walkSpeed: 75,
  /** Street distance ≈ straight-line × this. */
  walkDetour: 1.25,
  /** In-vehicle distance ≈ straight-line × this when the line can't be measured. */
  rideDetour: 1.3,
  /** Max walk between two stops for a transfer, metres. */
  transferRadius: 800,
  /** Walking links are built to this ceiling; each trip preference applies a smaller limit. */
  maxTransferRadius: 800,
  /** Extra minutes charged per transfer (in addition to wait time). */
  transferPenalty: 6,
  /** Walking minutes are weighted by this when ranking (people prefer riding). */
  walkWeight: 1.5,
  /** Maximum wait accepted for a dated schedule; longer waits are not a useful current itinerary. */
  maxScheduledWaitMin: 24 * 60,
  /** Penalty added to already-used routes when searching for alternatives. */
  alternativePenalty: 20,
  /** Number of options to return. */
  maxOptions: 3,
  /** If origin and destination are this close, offer a walk-only option. */
  walkOnlyMax: 2000,
};

/** User-facing walking preferences: estimates, not pedestrian routing. */
export const WALKING_PREFERENCES = {
  minimum: { label: 'Minimum walking', walkWeight: 3, accessRadius: 800, transferRadius: 300 },
  balanced: { label: 'Balanced', walkWeight: DEFAULTS.walkWeight, accessRadius: 1600, transferRadius: 400 },
  extended: { label: 'Extended walking', walkWeight: 1, accessRadius: 3000, transferRadius: 800 },
};

/**
 * Road traffic: in-vehicle time multiplier by time of day (weekdays).
 * Assumed values for Metro Cebu peaks, not measured; ferries are unaffected.
 * @type {{days:number[], from:string, to:string, factor:number, label:string}[]}
 */
export const TRAFFIC = [
  { days: [0, 1, 2, 3, 4], from: '06:30', to: '09:30', factor: 1.5, label: 'morning rush hour' },
  { days: [0, 1, 2, 3, 4], from: '16:30', to: '19:30', factor: 1.6, label: 'evening rush hour' },
  { days: [0, 1, 2, 3, 4, 5, 6], from: '22:00', to: '05:00', factor: 0.8, label: 'light night traffic' },
];

/** Profiles the planner runs to offer different kinds of options. */
export const PROFILES = {
  fastest: {},
  fewestTransfers: { transferPenalty: 25 },
  leastWalking: { walkWeight: 4 },
};

/**
 * Local transport: the tricycles, taxis, habal-habal and unmapped buses that
 * connect a port to the mapped network, or the far side of a crossing to the
 * destination. Not in OSM, so speed, wait and reach are assumptions, and the
 * UI shows these legs as estimates with an unknown fare.
 */
export const LOCAL = {
  /** Average door-to-door speed, km/h. */
  speedKmh: 25,
  /** Expected wait to find a ride, minutes. */
  waitMin: 10,
  /** Road distance ≈ straight-line × this. */
  detour: 1.3,
  /** Furthest inferred port ↔ nearby network connection, metres. */
  portLinkMaxM: 5000,
  /** Furthest inferred local ride from an endpoint to a ferry port, metres. */
  portAccessMaxM: 5000,
  /** Gaps up to this many metres are walked rather than ridden. */
  walkMaxM: 1500,
  /** A port links to at most this many of its nearest land stops. */
  links: 4,
};

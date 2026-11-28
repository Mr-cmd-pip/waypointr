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

export const DEFAULTS = {
  /** Walking speed, metres per minute (≈ 4.5 km/h). */
  walkSpeed: 75,
  /** Street distance ≈ straight-line × this. */
  walkDetour: 1.25,
  /** In-vehicle distance ≈ straight-line × this when the line can't be measured. */
  rideDetour: 1.3,
  /** Max walk between two stops for a transfer, metres. */
  transferRadius: 400,
  /** Walk radius from the origin / to the destination, metres (grows if nothing is found). */
  accessRadii: [800, 1600, 3000, 6000],
  /** Extra minutes charged per transfer (in addition to wait time). */
  transferPenalty: 6,
  /** Walking minutes are weighted by this when ranking (people prefer riding). */
  walkWeight: 1.5,
  /** Extra minutes for riding a direction that OSM does not map (assumed return trip). */
  assumedReversePenalty: 8,
  /** Penalty added to already-used routes when searching for alternatives. */
  alternativePenalty: 20,
  /** Number of options to return. */
  maxOptions: 3,
  /** If origin and destination are this close, offer a walk-only option. */
  walkOnlyMax: 2000,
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

/**
 * Fares come only from tagged OSM data (or verified overrides). If a route has
 * no fare, the result is null and the UI says "unverified".
 * @typedef {import('../../data/schema.js').Fare} Fare
 */

/**
 * Fare for riding `distM` metres on a route.
 * - formula ("13 PHP/4 km + 1.80 PHP/km"): base + perKm × km beyond baseKm, rounded to ₱0.25
 * - flat amount: that amount
 * @param {Fare|null|undefined} fare
 * @param {number} distM
 * @returns {number|null}
 */
export function legFare(fare, distM) {
  if (!fare) return null;
  if (fare.formula) {
    const km = distM / 1000;
    const f = fare.formula.base + Math.max(0, km - fare.formula.baseKm) * fare.formula.perKm;
    return Math.round(f * 4) / 4;
  }
  return fare.amount ?? null;
}

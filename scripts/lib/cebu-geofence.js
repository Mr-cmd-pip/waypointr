/**
 * Coarse geofence for Cebu province: Cebu Island, Mactan/Olango, Bantayan and
 * the Camotes Islands. The polygons live in src/lib/regions.js with the other
 * covered areas; this module keeps the Cebu-only view.
 * Coordinates: [lng, lat].
 */
import { AREAS, regionOf } from '../../src/lib/regions.js';

/** @type {[number, number][][]} */
export const CEBU_POLYGONS = AREAS.filter((a) => a.region === 'cebu').map((a) => a.polygon);

/** @param {[number, number]} p */
export function inCebu(p) {
  return regionOf(p) === 'cebu';
}

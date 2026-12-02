/**
 * Areas WayPointr covers, shared by the data pipeline and the trip planner.
 *
 * A *region* is a province (cebu, bohol): it decides which routes, places and
 * landmarks are kept, labels routes in the UI, and limits fare rules to trips
 * that stay inside one province. An *island* is a piece of land connected by
 * road (Mactan is bridged to Cebu, Panglao to Bohol): the planner only joins a
 * port to land stops on the same island, so no local-transport leg crosses
 * water.
 *
 * Polygons are hand-drawn and generous by ~2–3 km so coastal piers fall
 * inside. They are not boundaries. Coordinates: [lng, lat].
 * @typedef {[number, number]} LngLat
 * @typedef {'cebu'|'bohol'} Region
 * @typedef {{region: Region, island: string, polygon: LngLat[]}} Area
 */

/** @type {Record<Region, string>} */
export const REGION_NAMES = { cebu: 'Cebu', bohol: 'Bohol' };

/** @type {Area[]} */
export const AREAS = [
  {
    region: 'cebu',
    island: 'cebu',
    polygon: [
      [123.29, 9.38], [123.47, 9.52], [123.62, 9.86], [123.80, 10.12], [123.93, 10.24],
      [124.06, 10.40], [124.10, 10.62], [124.11, 10.95], [124.10, 11.30], [123.97, 11.33],
      [123.89, 11.08], [123.74, 10.74], [123.62, 10.48], [123.49, 10.24], [123.37, 9.98],
      [123.26, 9.62], [123.29, 9.38],
    ],
  },
  // Mactan & Olango, bridged to Cebu
  { region: 'cebu', island: 'cebu', polygon: [[123.92, 10.22], [124.10, 10.22], [124.10, 10.42], [123.92, 10.42], [123.92, 10.22]] },
  { region: 'cebu', island: 'bantayan', polygon: [[123.62, 11.08], [123.86, 11.08], [123.86, 11.34], [123.62, 11.34], [123.62, 11.08]] },
  { region: 'cebu', island: 'camotes', polygon: [[124.22, 10.52], [124.47, 10.52], [124.47, 10.78], [124.22, 10.78], [124.22, 10.52]] },
  // Bohol with Panglao (bridged) and the small islands off its north coast
  {
    region: 'bohol',
    island: 'bohol',
    polygon: [
      [123.72, 9.52], [123.72, 9.85], [123.84, 10.02], [123.93, 10.12], [124.05, 10.20],
      [124.30, 10.21], [124.45, 10.17], [124.62, 10.05], [124.65, 9.80], [124.60, 9.68],
      [124.40, 9.58], [124.05, 9.52], [123.72, 9.52],
    ],
  },
];

/**
 * Ray-casting point-in-polygon.
 * @param {LngLat} p
 * @param {LngLat[]} poly
 */
function inPolygon([x, y], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** @param {LngLat} p @returns {Area|null} */
const areaOf = (p) => AREAS.find((a) => inPolygon(p, a.polygon)) || null;

/** @param {LngLat} p @returns {Region|null} */
export const regionOf = (p) => areaOf(p)?.region ?? null;

/** @param {LngLat} p @returns {string|null} */
export const islandOf = (p) => areaOf(p)?.island ?? null;

/** Whether a point is in any covered region. @param {LngLat} p */
export const covered = (p) => areaOf(p) !== null;

/**
 * Label for what a route or place serves outside Cebu: "Bohol", or
 * "Cebu and Bohol" for a crossing. Null when everything is in Cebu (or outside
 * coverage), so Cebu routes read as before.
 * @param {LngLat[]} coords
 * @returns {string|null}
 */
export function areaLabel(coords) {
  const regs = [...new Set(coords.map(regionOf).filter((r) => r !== null))];
  if (!regs.length || (regs.length === 1 && regs[0] === 'cebu')) return null;
  const order = Object.keys(REGION_NAMES);
  return regs.sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((r) => REGION_NAMES[r]).join(' and ');
}

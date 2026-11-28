/**
 * Coarse geofence for Cebu province: Cebu Island, Mactan/Olango, Bantayan and
 * the Camotes Islands. Hand-drawn and generous by ~2–3 km so coastal piers
 * fall inside. It is only used to drop routes that never touch Cebu (e.g.
 * Bohol- or Negros-only lines) from the bbox query; it is not a boundary.
 * Coordinates: [lng, lat].
 */
/** @type {[number, number][][]} */
export const CEBU_POLYGONS = [
  // Cebu Island
  [
    [123.29, 9.38], [123.47, 9.52], [123.62, 9.86], [123.80, 10.12], [123.93, 10.24],
    [124.06, 10.40], [124.10, 10.62], [124.11, 10.95], [124.10, 11.30], [123.97, 11.33],
    [123.89, 11.08], [123.74, 10.74], [123.62, 10.48], [123.49, 10.24], [123.37, 9.98],
    [123.26, 9.62], [123.29, 9.38],
  ],
  // Mactan & Olango
  [[123.92, 10.22], [124.10, 10.22], [124.10, 10.42], [123.92, 10.42], [123.92, 10.22]],
  // Bantayan group
  [[123.62, 11.08], [123.86, 11.08], [123.86, 11.34], [123.62, 11.34], [123.62, 11.08]],
  // Camotes group
  [[124.22, 10.52], [124.47, 10.52], [124.47, 10.78], [124.22, 10.78], [124.22, 10.52]],
];

/**
 * Ray-casting point-in-polygon.
 * @param {[number, number]} p
 * @param {[number, number][]} poly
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

/** @param {[number, number]} p */
export function inCebu(p) {
  return CEBU_POLYGONS.some((poly) => inPolygon(p, poly));
}

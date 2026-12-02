/**
 * Local search (no geocoding API): routes by code/name/endpoints/stops, and
 * locations from terminals, ports, landmarks and named stops.
 */

/** @param {string} s */
export const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Score how well `query` matches `text` (0 = no match).
 * @param {string} q normalised query
 * @param {string} text normalised text
 */
export function score(q, text) {
  if (!q || !text) return 0;
  if (text === q) return 100;
  if (text.startsWith(q)) return 80;
  if (text.includes(` ${q}`)) return 60;
  if (text.includes(q)) return 40;
  const words = q.split(' ');
  if (words.length > 1 && words.every((w) => text.includes(w))) return 30;
  return 0;
}

/**
 * @typedef {Object} RouteGroup
 * @property {string} id
 * @property {import('../data/schema.js').Route[]} routes
 * @property {import('../data/schema.js').Route} primary
 * @property {string} searchText
 * @property {string|null} area  "Bohol", "Cebu and Bohol"; null for Cebu-only routes
 */

/**
 * @param {RouteGroup[]} groups
 * @param {string} query
 * @param {Set<string>} modes  empty = all
 */
export function filterGroups(groups, query, modes) {
  const q = norm(query);
  const list = groups.filter((g) => !modes.size || modes.has(g.primary.mode));
  if (!q) return list;
  return list
    .map((g) => {
      const code = norm(g.primary.code || '');
      const s = code === q ? 200 : code.startsWith(q) ? 150 : score(q, g.searchText);
      return { g, s };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.g);
}

/**
 * @typedef {{id:string, name:string, kind:string, coord:[number, number], detail?:string}} LocationHit
 * @param {LocationHit[]} index
 * @param {string} query
 * @param {number} [limit]
 */
export function searchLocations(index, query, limit = 8) {
  const q = norm(query);
  if (q.length < 2) return [];
  const rank = { saved: 6, bus_terminal: 5, ferry_terminal: 5, port: 4, station: 3, landmark: 2, stop: 1 };
  const seen = new Set();
  return index
    .map((h) => ({ h, s: score(q, norm(h.name)) + (rank[h.kind] || 0) }))
    .filter((x) => x.s > 6)
    .sort((a, b) => b.s - a.s)
    .filter(({ h }) => {
      const k = norm(h.name);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, limit)
    .map((x) => x.h);
}

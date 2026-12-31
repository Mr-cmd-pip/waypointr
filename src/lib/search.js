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

// Common commuter names for locations already present in the local dataset.
// These aliases do not add locations or coordinates; the canonical record remains
// the source of the displayed pin. Keep names normalized through `norm`.
const LOCATION_ALIASES = new Map([
  ['colon obelisk', ['colon street']],
  ['cebu institute of technology university', ['cit u', 'cit university', 'cit u university']],
  ['cebu it park transport terminal', ['it park']],
  ['sm city cebu', ['sm cebu']],
  ['sm seaside city cebu', ['sm seaside']],
  ['cebu south bus terminal', ['south bus terminal']],
  ['cebu north bus terminal', ['north bus terminal']],
  ['mactan cebu international airport', ['mactan airport', 'airport']],
  ['university of san carlos downtown campus', ['usc', 'usc downtown', 'usc main']],
  ['university of san carlos talamban campus', ['usc', 'usc talamban']],
  ['university of san jose recoletos', ['usj r', 'usjr', 'usj recoletos']],
  ['university of san jose recoletos basak campus', ['usj r basak', 'usjr basak']],
]);

/** Bounded Damerau-Levenshtein distance for typo-tolerant token matching. */
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, current[j]);
    }
    if (rowMin > max) return max + 1;
    previous = current;
  }
  return previous[b.length];
}

function fuzzyScore(query, text) {
  const qWords = query.split(' ').filter(Boolean);
  const textWords = text.split(' ').filter(Boolean);
  if (!qWords.length) return 0;
  const max = qWords.length > 1 ? 1 : (qWords[0].length >= 8 ? 2 : 1);
  const matched = qWords.filter((word) => textWords.some((candidate) => candidate === word || editDistance(word, candidate, max) <= max));
  return matched.length === qWords.length ? 24 : 0;
}

function locationTextScore(query, text) {
  if (text === query) return 100;
  if (text.startsWith(`${query} `)) return 80;
  if (text.includes(` ${query} `) || text.endsWith(` ${query}`)) return 60;
  const queryWords = query.split(' ').filter(Boolean);
  const textWords = new Set(text.split(' ').filter(Boolean));
  return queryWords.length > 1 && queryWords.every((word) => textWords.has(word)) ? 30 : 0;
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
 * @param {{near?:[number, number]}} [options] Nearby coordinate is only supplied after an explicit location choice.
 */
export function searchLocations(index, query, limit = 8, options = {}) {
  const q = norm(query);
  if (q.length < 2) return [];
  const rank = { saved: 6, bus_terminal: 5, ferry_terminal: 5, port: 4, station: 3, landmark: 2, stop: 1 };
  const seen = new Set();
  const scored = index
    .map((h) => {
      const name = norm(h.name);
      const aliases = LOCATION_ALIASES.get(name) || [];
      const alias = aliases.reduce((best, value) => Math.max(best, score(q, value)), 0);
      const textScore = locationTextScore(q, name) || fuzzyScore(q, name);
      const distance = options.near ? Math.hypot((h.coord[0] - options.near[0]) * 111_000 * Math.cos(options.near[1] * Math.PI / 180), (h.coord[1] - options.near[1]) * 111_000) : Infinity;
      return { h, s: Math.max(textScore, alias) + (rank[h.kind] || 0) + (distance < 2000 ? (2000 - distance) / 1000 : 0) };
    })
    .filter((x) => x.s > 6)
    .sort((a, b) => b.s - a.s || a.h.name.localeCompare(b.h.name));
  const matchingNameCounts = new Map();
  for (const { h } of scored) {
    const key = norm(h.name);
    matchingNameCounts.set(key, (matchingNameCounts.get(key) || 0) + 1);
  }
  return scored
    .filter(({ h }) => {
      // Collapse duplicate OSM representations of the same point, while retaining
      // distinct same-name destinations so users can disambiguate them.
      const k = `${norm(h.name)}:${h.coord[0].toFixed(4)}:${h.coord[1].toFixed(4)}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, limit)
    .map(({ h }) => {
      if ((matchingNameCounts.get(norm(h.name)) || 0) < 2) return h;
      return { ...h, detail: `${h.detail || h.kind} · ${h.coord[1].toFixed(3)}, ${h.coord[0].toFixed(3)}` };
    });
}

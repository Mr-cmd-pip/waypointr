/**
 * Helpers that turn routes into things the UI shows: direction variants,
 * ordered stops and map geometry for trip legs.
 * @typedef {import('../data/schema.js').Route} Route
 * @typedef {import('../data/schema.js').Stop} Stop
 */
import { haversine, projectOnLine } from './geo.js';
import { CEBU_CITY_CENTER } from '../data/schema.js';

/**
 * @typedef {Object} Variant
 * @property {string} key          `${routeId}` or `${routeId}~rev`
 * @property {Route} route
 * @property {boolean} reversed    Showing the relation in reverse order.
 * @property {'outbound'|'inbound'|'combined'} label
 * @property {string|null} from
 * @property {string|null} to
 * @property {'mapped'|'same-relation'|'unmapped'|'combined'} status
 */

/**
 * Every direction the UI can toggle between for one line.
 * @param {Route[]} routes  routes of one group
 * @param {Map<string, Stop>} stopById
 * @returns {Variant[]}
 */
export function directionVariants(routes, stopById) {
  /** @type {Variant[]} */
  const out = [];
  for (const r of routes) {
    // An unsequenced route represented by generated sample points is a combined
    // geographic overview, not evidence for two passenger directions. PTv1 is
    // the common case, but legacy records can lack a protocol version too.
    if (r.direction === 'both' && r.mode !== 'ferry' && (r.stopsSource === 'derived' || r.ptVersion === 1)) {
      out.push({ ...variant(r, false, 'combined', stopById), label: 'combined', from: r.from, to: r.to });
      continue;
    }
    const fwd = variant(r, false, r.direction === 'both' ? 'same-relation' : 'mapped', stopById);
    if (r.direction !== 'both') fwd.label = r.direction; // pair-aware label from the dataset
    out.push(fwd);
    const opposite = fwd.label === 'outbound' ? 'inbound' : 'outbound';
    if (r.direction === 'both') out.push({ ...variant(r, true, 'same-relation', stopById), label: opposite });
    else if (!r.reverseMapped) out.push({ ...variant(r, true, 'unmapped', stopById), label: opposite });
  }
  return out.sort((a, b) => (a.label === b.label ? 0 : a.label === 'outbound' ? -1 : 1));
}

/** Resolve a requested direction, preferring an actually mapped variant when
 * no route/direction was explicitly requested. */
export function resolveVariant(variants, key = '') {
  if (!variants.length) return null;
  return variants.find((v) => v.key === key) || variants.find((v) => v.status !== 'unmapped') || variants[0];
}

function variant(r, reversed, status, stopById) {
  const coords = r.stops.map((s) => stopById.get(s.stopId)?.coord).filter(Boolean);
  const first = reversed ? coords.at(-1) : coords[0];
  const last = reversed ? coords[0] : coords.at(-1);
  /** @type {Variant['label']} */
  const label = first && last && haversine(first, CEBU_CITY_CENTER) > haversine(last, CEBU_CITY_CENTER) ? 'inbound' : 'outbound';
  return {
    key: reversed ? `${r.id}~rev` : r.id,
    route: r,
    reversed,
    label,
    from: reversed ? r.to : r.from,
    to: reversed ? r.from : r.to,
    status,
  };
}

/**
 * Ordered stops for a variant.
 * @param {Route} route
 * @param {boolean} reversed
 * @param {Map<string, Stop>} stopById
 */
export function orderedStops(route, reversed, stopById) {
  const list = route.stops.map((s) => ({ ...s, stop: stopById.get(s.stopId) })).filter((s) => s.stop);
  return reversed ? list.reverse() : list;
}

/**
 * Map line for a ride leg that follows the route's road geometry.
 * Each stop-to-stop hop is cut from whichever segment of the route line passes
 * both stops (in either direction, so PTv1 and gappy relations work too).
 * A hop falls back to a straight line only if no segment fits.
 * @param {Route} route
 * @param {{from:{coord:[number, number]}, to:{coord:[number, number]}, stopIds:string[]}} leg
 * @param {Map<string, Stop>} stopById
 * @returns {[number, number][]}
 */
export function legLine(route, leg, stopById) {
  const out = [];
  for (const p of legPieces(route, leg, stopById)) out.push(...(out.length ? p.coords.slice(1) : p.coords));
  return out;
}

/** Hops longer than this with no matching route line count as an OSM gap. */
const GAP_MIN_M = 250;

/**
 * Like `legLine`, but split into on-road pieces and `gap` pieces where the OSM
 * route line is missing (so the map can draw those as "unmapped").
 * @param {Route} route
 * @param {{stopIds:string[]}} leg
 * @param {Map<string, Stop>} stopById
 * @returns {{kind:'ride'|'gap', coords:[number, number][]}[]}
 */
export function legPieces(route, leg, stopById) {
  const coords = leg.stopIds.map((id) => stopById.get(id)?.coord).filter(Boolean);
  if (coords.length < 2) return [];
  if (!route.geometry.length) return [{ kind: 'gap', coords }];
  /** @type {{kind:'ride'|'gap', coords:[number, number][]}[]} */
  const pieces = [];
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1], b = coords[i];
    const piece = followBetween(route.geometry, a, b);
    const kind = piece.length === 2 && piece[0] === a && haversine(a, b) > GAP_MIN_M ? 'gap' : 'ride';
    const last = pieces[pieces.length - 1];
    if (last && last.kind === kind) last.coords.push(...piece.slice(1));
    else pieces.push({ kind, coords: last ? [last.coords.at(-1), ...piece.slice(1)] : piece });
  }
  return pieces;
}

/**
 * Part of the route line between two points, in travel order.
 * @param {[number, number][][]} segs
 * @param {[number, number]} a
 * @param {[number, number]} b
 * @returns {[number, number][]}
 */
export function followBetween(segs, a, b) {
  const direct = haversine(a, b);
  let best = null;
  for (const line of segs) {
    if (line.length < 2) continue;
    const pa = projectOnLine(a, line);
    const pb = projectOnLine(b, line);
    if (pa.distance > 60 || pb.distance > 60) continue;
    const len = Math.abs(pb.along - pa.along);
    if (len > direct * 4 + 300) continue; // matched the far side of a loop
    const score = pa.distance + pb.distance + len * 0.01;
    if (!best || score < best.score) best = { line, from: pa.along, to: pb.along, score };
  }
  if (!best) return [a, b];
  return best.from <= best.to
    ? sliceLine(best.line, best.from, best.to)
    : sliceLine(best.line, best.to, best.from).reverse();
}

/** @param {[number, number][]} line @param {number} from @param {number} to metres */
export function sliceLine(line, from, to) {
  /** @type {[number, number][]} */
  const out = [];
  let acc = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const d = haversine(a, b);
    const s = acc, e = acc + d;
    if (e >= from && s <= to) {
      const t0 = d ? Math.max(0, (from - s) / d) : 0;
      const t1 = d ? Math.min(1, (to - s) / d) : 1;
      if (!out.length) out.push(lerp(a, b, t0));
      out.push(lerp(a, b, t1));
    }
    acc = e;
    if (acc > to) break;
  }
  return out;
}
const lerp = (a, b, t) => /** @type {[number, number]} */ ([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);

/** Bounding box of coordinate lists. @param {[number, number][][]} lines */
export function boundsOf(lines) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const l of lines) for (const [x, y] of l) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return Number.isFinite(a) ? /** @type {[number, number, number, number]} */ ([a, b, c, d]) : null;
}

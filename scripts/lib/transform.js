/**
 * Converts raw Overpass responses into the WayPointr dataset.
 * Pure functions only (no I/O) so they can be unit-tested.
 *
 * Handles both OSM public-transport tagging schemes:
 *  - PTv2: ordered ways + `stop`/`platform` member roles, one relation per direction.
 *  - PTv1: unordered ways (roles "", forward, backward), stops tagged
 *    `highway=bus_stop` with empty roles, often one relation for both directions.
 * Where stops are missing, boarding points are derived along the line and
 * flagged `derived: true`.
 *
 * @typedef {import('../../src/data/schema.js').Route} Route
 * @typedef {import('../../src/data/schema.js').Stop} Stop
 * @typedef {import('../../src/data/schema.js').Place} Place
 * @typedef {import('../../src/data/schema.js').Landmark} Landmark
 * @typedef {import('../../src/data/schema.js').Mode} Mode
 * @typedef {[number, number]} LngLat
 */
import { haversine, simplify, sampleAlong, bboxOf, lineLength, projectOnLine, GridIndex } from '../../src/lib/geo.js';
import { CEBU_CITY_CENTER, OSM_LICENSE } from '../../src/data/schema.js';
import { covered, regionOf } from '../../src/lib/regions.js';
import { buildAddedRoutes } from './added-routes.js';

const OSM = 'https://www.openstreetmap.org';
const round5 = (n) => Math.round(n * 1e5) / 1e5;
/** @returns {LngLat} */
const rc = (p) => [round5(p[0]), round5(p[1])];

/* ------------------------------------------------------------------ */
/* Classification                                                      */
/* ------------------------------------------------------------------ */

const RE_MODERN = /\bbeep\b|peoples\s?jeep|modern\s*(puj|jeep)|e-?jeep|\bmpuj\b/i;
const RE_CITY_BUS = /\bmybus\b|\bcebrt\b|bus rapid transit|metro rapid transit|airport/i;
const RE_PROVINCIAL = /ceres|vallacar|chan transit|sunrays|bachelor|\bliner\b|\btours\b|provincial/i;
const RE_JEEP = /jeepney|\bjeep\b|\bpuj\b/i;
const RE_PUJ_CODE = /^(\d{2}[A-Z]?|MI-?\d{2}[A-Z]?(-[A-Z])?)$/i;

/**
 * Decide the mode of a route relation. Tag/name evidence wins; otherwise the
 * Metro Cebu PUJ code pattern or length is used and marked `inferred`.
 * @param {Record<string,string>} tags
 * @param {number} lengthKm
 * @returns {{mode: Mode, modeSource: 'tag'|'inferred'}}
 */
export function classifyMode(tags, lengthKm = 0) {
  if (tags.route === 'ferry') return { mode: 'ferry', modeSource: 'tag' };
  const text = [tags.name, tags.operator, tags.network, tags.brand, tags.ref, tags.description].filter(Boolean).join(' | ');
  if (RE_MODERN.test(text) || /modern/i.test(tags.jeepney || '')) return { mode: 'jeep_modern', modeSource: 'tag' };
  if (RE_CITY_BUS.test(text)) return { mode: 'city_bus', modeSource: 'tag' };
  if (RE_PROVINCIAL.test(text)) return { mode: 'provincial_bus', modeSource: 'tag' };
  // In Philippine OSM practice `bus=share_taxi` marks a jeepney (PUJ).
  if (RE_JEEP.test(text) || tags.bus === 'share_taxi' || tags.route === 'share_taxi' || tags.route === 'jeepney')
    return { mode: 'jeep_traditional', modeSource: 'tag' };
  if (RE_PUJ_CODE.test((extractCode(tags) || '').replace(/[a-z]$| (odd|even)$/, ''))) return { mode: 'jeep_traditional', modeSource: 'inferred' };
  return { mode: lengthKm > 60 ? 'provincial_bus' : 'city_bus', modeSource: 'inferred' };
}

/**
 * Extract a clean route code from `ref` or the name.
 * @param {Record<string,string>} tags
 * @returns {string|null}
 */
export function extractCode(tags) {
  const ref = (tags.ref || '').trim();
  const m0 = /^([A-Z]{0,4}-?\d{1,3}[A-Z]?)([a-z]?)((?:-[A-Z])?)((?: (?:odd|even))?)$/i.exec(ref);
  if (m0) return m0[1].toUpperCase() + m0[2].toLowerCase() + m0[3].toUpperCase() + m0[4].toLowerCase();
  if (/^[A-Z]{3,6}$/.test(ref)) return ref;
  const m = /\b(\d{2}[A-Z])\b/.exec(tags.name || '') || /\b(\d{2}[A-Z])\b/.exec(ref);
  return m ? m[1].toUpperCase() : null;
}

/**
 * Parse `charge`/`fee`-style tags. Returns null when no amount is tagged.
 * @param {Record<string,string>} tags
 * @param {import('../../src/data/schema.js').Source} source
 * @returns {import('../../src/data/schema.js').Fare|null}
 */
export function parseFare(tags, source) {
  const raw = tags.charge || tags['charge:adult'] || tags.fare || null;
  if (!raw) return null;
  const num = /(\d+(?:\.\d+)?)/.exec(raw.replace(/,/g, ''));
  const currency = /usd|\$/i.test(raw) ? 'USD' : 'PHP';
  // Distance-based formula, e.g. "13 PHP/4 km + 1.80 PHP/km"
  const f = /(\d+(?:\.\d+)?)\s*PHP\s*\/\s*(\d+(?:\.\d+)?)\s*km\s*\+\s*(\d+(?:\.\d+)?)\s*PHP\s*\/\s*km/i.exec(raw);
  if (f) {
    const formula = { base: Number(f[1]), baseKm: Number(f[2]), perKm: Number(f[3]) };
    return { amount: formula.base, currency, text: raw, formula, basis: 'osm-tag', source };
  }
  return { amount: num ? Number(num[1]) : null, currency, text: raw, formula: null, basis: 'osm-tag', source };
}

/**
 * @param {Record<string,string>} tags
 * @returns {import('../../src/data/schema.js').Schedule|null}
 */
export function parseSchedule(tags) {
  const s = {
    openingHours: tags.opening_hours || null,
    interval: tags.interval || null,
    duration: tags.duration || null,
  };
  return s.openingHours || s.interval || s.duration ? s : null;
}

/**
 * Split "Jeepney 12L: Ayala - Escario - Labangon" into endpoints.
 * @param {Record<string,string>} tags
 * @returns {{from: string|null, to: string|null}}
 */
export function parseEndpoints(tags) {
  if ((tags.from || tags.to) && !(tags.from === tags.to && tags.roundtrip !== 'yes'))
    return { from: tags.from || null, to: tags.to || null };
  let name = tags.name || '';
  if (tags.ref) name = name.split(tags.ref).join('');
  name = name.replace(/^\s*jeepney\b\s*/i, '');
  name = name.replace(/^.*?:\s*/, '').replace(/\([^)]*\)/g, '').replace(/\s+via\s+.*$/i, '');
  name = name.replace(/\b(odd|even|southbound|northbound|eastbound|westbound|inbound|outbound)\b/gi, '');
  const parts = name.split(/\s*(?:→|->|–|—|\s-\s|-(?=[A-Z]))\s*/).map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return { from: null, to: null };
  return { from: parts[0], to: parts[parts.length - 1] };
}

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

const same = (a, b) => a[0] === b[0] && a[1] === b[1];

/**
 * Join way geometries into as few continuous lines as possible, keeping the
 * member order (PTv2) and reversing ways where needed. Unordered PTv1 ways
 * simply produce more segments.
 * @param {LngLat[][]} ways
 * @returns {LngLat[][]}
 */
export function stitchWays(ways) {
  /** @type {LngLat[][]} */
  const segs = [];
  let cur = null;
  let curWays = 0; // number of ways in the current chain (a 1-way chain may be flipped)
  for (const w of ways) {
    if (!w || w.length < 2) continue;
    if (cur) {
      const end = cur[cur.length - 1];
      if (same(end, w[0])) { cur.push(...w.slice(1)); curWays++; continue; }
      if (same(end, w[w.length - 1])) { cur.push(...w.slice().reverse().slice(1)); curWays++; continue; }
      if (curWays === 1 && same(cur[0], w[0])) { cur.reverse(); cur.push(...w.slice(1)); curWays++; continue; }
      if (curWays === 1 && same(cur[0], w[w.length - 1])) { cur.reverse(); cur.push(...w.slice().reverse().slice(1)); curWays++; continue; }
    }
    cur = w.slice();
    curWays = 1;
    segs.push(cur);
  }
  return segs;
}

/**
 * Re-order PTv1 way members into continuous trails using exact shared OSM
 * endpoints. This repairs member-list ordering only: it never snaps points or
 * inserts a connector. Branches are emitted as separate trails sharing their
 * real junction coordinate; genuinely disconnected ways remain separate.
 * Every usable input way is consumed exactly once.
 * @param {LngLat[][]} ways
 * @returns {LngLat[][]}
 */
export function stitchWaysTopologically(ways) {
  const edges = ways.map((coords, id) => ({ id, coords: coords?.filter(Boolean) || [] }))
    .filter((edge) => edge.coords.length >= 2);
  const pointKey = (point) => `${point[0]},${point[1]}`;
  const incident = new Map();
  for (const edge of edges) {
    for (const point of [edge.coords[0], edge.coords.at(-1)]) {
      const key = pointKey(point);
      if (!incident.has(key)) incident.set(key, []);
      incident.get(key).push(edge);
    }
  }
  const used = new Set();
  const trails = [];
  const extend = (seed, fromKey) => {
    const coords = pointKey(seed.coords[0]) === fromKey ? seed.coords.slice() : seed.coords.slice().reverse();
    used.add(seed.id);
    while (true) {
      const endKey = pointKey(coords.at(-1));
      const next = (incident.get(endKey) || []).find((edge) => !used.has(edge.id));
      if (!next) break;
      const oriented = pointKey(next.coords[0]) === endKey ? next.coords : next.coords.slice().reverse();
      coords.push(...oriented.slice(1));
      used.add(next.id);
      // Stop at a real branch; let each branch leave as its own visible trail.
      if ((incident.get(pointKey(coords.at(-1))) || []).filter((edge) => !used.has(edge.id)).length > 1) break;
    }
    return coords;
  };
  const starts = edges.filter((edge) => [edge.coords[0], edge.coords.at(-1)]
    .some((point) => (incident.get(pointKey(point)) || []).length !== 2));
  for (const edge of [...starts, ...edges]) {
    if (used.has(edge.id)) continue;
    const ends = [edge.coords[0], edge.coords.at(-1)];
    const start = ends.find((point) => (incident.get(pointKey(point)) || []).length !== 2) || ends[0];
    trails.push(extend(edge, pointKey(start)));
  }
  return trails;
}

/* ------------------------------------------------------------------ */
/* Relations → routes                                                  */
/* ------------------------------------------------------------------ */

const STOP_ROLE = /^(stop|platform)(_entry_only|_exit_only)?$/;
const PTV1_ROLE = /^(|forward|backward|stop|forward_stop|backward_stop)$/;

/** @param {Record<string,string>} t */
function isStopTagged(t = {}) {
  return (
    t.highway === 'bus_stop' ||
    t.public_transport === 'platform' ||
    t.public_transport === 'stop_position' ||
    t.public_transport === 'station' ||
    t.amenity === 'ferry_terminal' ||
    t.amenity === 'bus_station'
  );
}

/**
 * Ordered stops of a relation (PTv2 roles first, PTv1 tagged nodes otherwise),
 * with stop_position + platform pairs collapsed.
 * @param {any} rel
 * @param {Map<number, any>} nodes
 * @returns {{osmType:'node'|'way', osmId:number, role:'stop'|'platform', coord:LngLat, name:string|null, tags:object}[]}
 */
export function extractStops(rel, nodes) {
  const out = [];
  const hasV2 = rel.members.some((m) => STOP_ROLE.test(m.role));
  for (const m of rel.members) {
    let coord = null;
    let tags = {};
    if (m.type === 'node') {
      const n = nodes.get(m.ref);
      tags = n?.tags || {};
      if (m.lat != null) coord = [m.lon, m.lat];
      else if (n) coord = [n.lon, n.lat];
    } else if (m.type === 'way' && m.geometry && STOP_ROLE.test(m.role)) {
      const g = m.geometry.filter(Boolean);
      if (!g.length) continue;
      coord = [g.reduce((s, p) => s + p.lon, 0) / g.length, g.reduce((s, p) => s + p.lat, 0) / g.length];
    } else continue;
    if (!coord) continue;
    const ok = hasV2 ? STOP_ROLE.test(m.role) : m.type === 'node' && PTV1_ROLE.test(m.role) && isStopTagged(tags);
    if (!ok) continue;
    const role = /platform/.test(m.role) || tags.public_transport === 'platform' || tags.highway === 'bus_stop' ? 'platform' : 'stop';
    const prev = out[out.length - 1];
    if (prev && haversine(prev.coord, coord) < 40) {
      if (!prev.name && tags.name) prev.name = tags.name;
      continue;
    }
    out.push({ osmType: m.type, osmId: m.ref, role, coord: rc(coord), name: tags.name || null, tags });
  }
  return out;
}

/** @param {any} el */
function lastVerifiedOf(el) {
  const t = el.tags || {};
  const check = t.check_date || t['survey:date'] || t['source:date'];
  if (check) return { date: check, how: 'check_date' };
  if (el.timestamp) return { date: el.timestamp.slice(0, 10), how: 'last OSM edit' };
  return { date: null, how: 'unknown' };
}

/**
 * Cumulative distance (m) of each stop along the route if the geometry is one
 * continuous line and stops project onto it in increasing order; else null.
 * @param {LngLat[][]} segs
 * @param {LngLat[]} stopCoords
 */
export function stopDistances(segs, stopCoords) {
  if (segs.length !== 1 || stopCoords.length < 2) return null;
  const line = segs[0];
  const d = [];
  for (const c of stopCoords) {
    const p = projectOnLine(c, line);
    if (p.distance > 120) return null;
    d.push(Math.round(p.along));
  }
  for (let i = 1; i < d.length; i++) if (d[i] < d[i - 1]) return null;
  return d;
}

/* ------------------------------------------------------------------ */
/* Places & landmarks                                                  */
/* ------------------------------------------------------------------ */

/**
 * @param {Record<string,string>} t
 * @returns {Place['kind']|null}
 */
export function placeKind(t) {
  if (t.highway === 'bus_stop' || t.shop) return null;
  if (/\b(petron|shell|caltex|oil|fuel|depot|lpg)\b/i.test(t.name || '')) return null;
  if (t.amenity && !['bus_station', 'ferry_terminal'].includes(t.amenity)) return null;
  if (t.amenity === 'bus_station') return 'bus_terminal';
  if (t.amenity === 'ferry_terminal' || (t.public_transport === 'station' && t.ferry === 'yes')) return 'ferry_terminal';
  if (t.man_made === 'pier' || t.landuse === 'port' || t.harbour === 'yes' || t.industrial === 'port') return 'port';
  if (t.public_transport === 'station') return t.bus === 'yes' ? 'bus_terminal' : 'station';
  const n = t.name || '';
  if (/bus terminal/i.test(n)) return 'bus_terminal';
  if (/\b(pier|port|seaport|wharf)\b/i.test(n)) return 'port';
  return null;
}

/** Major hubs highlighted in the UI (matched by OSM name, never added if absent). */
const FEATURED = /^(cebu (north|south) bus terminal|cebu (port )?pier \d|mactan-cebu ferry terminal|cebu-mactan ferry passenger terminal)/i;

const KIND_RANK = { bus_terminal: 3, ferry_terminal: 3, port: 2, station: 1 };

/** @param {any} el @returns {LngLat|null} */
const coordOf = (el) => (el.lat != null ? [el.lon, el.lat] : el.center ? [el.center.lon, el.center.lat] : null);

const typeLetter = { node: 'n', way: 'w', relation: 'r' };

/** @param {any} el @returns {import('../../src/data/schema.js').Source} */
function osmSource(el) {
  return { type: 'osm', osmType: el.type, osmId: el.id, url: `${OSM}/${el.type}/${el.id}`, license: OSM_LICENSE };
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

/**
 * A route belongs in the dataset if it serves a covered region (Cebu, Bohol):
 * a stop in one, or (when no stops are mapped) a line end in one. Land routes
 * may also qualify by any point in one. Ferries that merely sail past are
 * excluded.
 */
function touchesCoverage(tags, wayGeoms, rawStops) {
  if (rawStops.some((s) => covered(s.coord))) return true;
  if (tags.route !== 'ferry') return wayGeoms.some((w) => w.some(covered));
  if (rawStops.length >= 2) return false;
  return wayGeoms.some((w) => w.length && (covered(w[0]) || covered(w[w.length - 1])));
}

/**
 * Simplification tolerance in metres. Land routes stay within ~1 m of the OSM
 * road geometry so lines sit on the streets at full zoom; ferries (open water)
 * can be coarser.
 */
const TOLERANCE = { jeep_traditional: 1, jeep_modern: 1, city_bus: 1, provincial_bus: 2, ferry: 60 };
/** Metres between derived boarding points. */
const DERIVED_STEP = { jeep_traditional: 400, jeep_modern: 400, city_bus: 500, provincial_bus: 2000, ferry: Infinity };
/** If mapped stops are sparser than this (m), add derived points between them. */
const SPARSE_SPACING = { jeep_traditional: 2000, jeep_modern: 2000, city_bus: 2500, provincial_bus: 15000, ferry: Infinity };

/**
 * @param {{routes:any, places:any, landmarks:any, roads?:any}} raw  Overpass JSON responses.
 * @param {{overrides?: any, endpoint?: string}} [opts]
 */
export function buildDataset(raw, opts = {}) {
  const els = raw.routes.elements;
  /** @type {Map<number, any>} */
  const nodes = new Map(els.filter((e) => e.type === 'node').map((n) => [n.id, n]));
  const masters = els.filter((e) => e.type === 'relation' && e.tags?.type === 'route_master');
  /** @type {Map<number, any>} */
  const masterOf = new Map();
  for (const m of masters) for (const mem of m.members || []) if (mem.type === 'relation') masterOf.set(mem.ref, m);
  const rels = els.filter((e) => e.type === 'relation' && e.tags?.type === 'route');

  /* ---- landmarks first (used to name derived points) ---- */
  /** @type {Landmark[]} */
  const landmarks = [];
  const lmIndex = new GridIndex(0.01);
  const seenLm = new Set();
  for (const el of raw.landmarks?.elements || []) {
    const t = el.tags || {};
    const c = coordOf(el);
    if (!c || !t.name || !covered(c)) continue;
    const key = `${t.name.toLowerCase()}|${c[0].toFixed(2)}|${c[1].toFixed(2)}`;
    if (seenLm.has(key)) continue;
    seenLm.add(key);
    const category = t.place || t.shop || t.amenity || (t.aeroway ? 'airport' : 'place');
    /** @type {Landmark} */
    const lm = { id: `lm-${typeLetter[el.type]}${el.id}`, name: t.name, category, coord: rc(c), source: { type: /** @type {const} */ ('osm'), url: `${OSM}/${el.type}/${el.id}`, note: 'search only; not verified' }, lastVerified: null };
    landmarks.push(lm);
    if (t.place && t.place !== 'city' && t.place !== 'town') lmIndex.insert(lm.coord, lm);
    else if (t.shop || t.amenity) lmIndex.insert(lm.coord, lm);
  }
  const nearName = (c) => lmIndex.within(c, 800)[0]?.value.name || null;

  /* ---- places (terminals, ports) ---- */
  /** @type {Place[]} */
  let places = [];
  for (const el of raw.places?.elements || []) {
    const t = el.tags || {};
    const c = coordOf(el);
    const kind = placeKind(t);
    if (!c || !kind || !t.name || !covered(c)) continue;
    const lv = lastVerifiedOf(el);
    places.push({
      id: `pl-${typeLetter[el.type]}${el.id}`,
      kind,
      name: t.name,
      coord: rc(c),
      operator: t.operator || null,
      routeIds: [],
      nearbyRouteIds: [],
      featured: false,
      notes: [t.description, t.note].filter(Boolean),
      schedule: parseSchedule(t),
      source: { ...osmSource(el), note: `lastVerified = ${lv.how}` },
      lastVerified: lv.date,
    });
  }
  // de-duplicate the same terminal mapped as node + building, etc.
  places.sort((a, b) => KIND_RANK[b.kind] - KIND_RANK[a.kind] || (a.source.osmType === 'node' ? 1 : -1));
  const normName = (n) => n.toLowerCase().replace(/\b(port|building|the)\b/g, '').replace(/[^a-z0-9]/g, '');
  const kept = [];
  for (const p of places) {
    const dup = kept.find((k) => haversine(k.coord, p.coord) < 400 && normName(k.name) === normName(p.name));
    if (!dup) kept.push(p);
  }
  places = kept;
  for (const p of places) p.featured = FEATURED.test(p.name);
  const ferryPlaces = places.filter((p) => p.kind === 'ferry_terminal' || p.kind === 'port');

  /* ---- routes ---- */
  /** @type {Map<string, Stop>} */
  const stops = new Map();
  /** @type {Route[]} */
  const routes = [];
  /** @type {Map<string, any>} */
  const relMeta = new Map();

  const addStop = (id, name, coord, derived, source, lastVerified) => {
    let s = stops.get(id);
    if (!s) {
      s = { id, name, coord, derived, routeIds: [], source, lastVerified };
      stops.set(id, s);
    }
    return s;
  };

  for (const rel of rels) {
    const t = rel.tags || {};
    const wayGeoms = rel.members
      .filter((m) => m.type === 'way' && m.geometry && !STOP_ROLE.test(m.role))
      .map((m) => m.geometry.filter(Boolean).map((p) => [p.lon, p.lat]));
    const rawStops = extractStops(rel, nodes);
    if (!touchesCoverage(t, wayGeoms, rawStops)) continue;
    const hasV2Roles = rel.members.some((m) => STOP_ROLE.test(m.role));
    const tagV = Number(t['public_transport:version']);
    const ptVersion = tagV === 1 || tagV === 2 ? tagV : hasV2Roles ? 2 : rawStops.length ? 1 : null;

    // PTv1 relations commonly have unordered member ways. Preserve the source
    // roads but reconstruct continuous geometry from exact endpoint topology.
    const segsFull = ptVersion === 1 ? stitchWaysTopologically(wayGeoms) : stitchWays(wayGeoms);
    const lengthKm = segsFull.reduce((s, l) => s + lineLength(l), 0) / 1000;
    const { mode, modeSource } = classifyMode(t, lengthKm);
    const segs = segsFull
      .map((l) => simplify(l, mode === 'ferry' ? Math.max(TOLERANCE.ferry, lengthKm * 0.4) : TOLERANCE[mode]).map(rc))
      .filter((l) => l.length >= 2);
    if (!segs.length && rawStops.length < 2) continue;

    const id = `osm-r${rel.id}`;
    const lv = lastVerifiedOf(rel);
    const source = { ...osmSource(rel), note: `lastVerified = ${lv.how}` };
    const code = extractCode(t);
    let ends = parseEndpoints(t);
    const notes = [];

    /** @type {import('../../src/data/schema.js').RouteStop[]} */
    let routeStops = [];
    /** @type {Route['stopsSource']} */
    let stopsSource = 'osm';
    const step = DERIVED_STEP[mode];
    const sparse = rawStops.length >= 2 && mode !== 'ferry' && (lengthKm * 1000) / (rawStops.length - 1) > SPARSE_SPACING[mode];
    const deriveAlong = () => {
      const out = [];
      let i = 0;
      for (const seg of segs)
        for (const p of sampleAlong(seg, step)) {
          const nn = nearName(p);
          const st = addStop(`d-${rel.id}-${i++}`, nn ? `near ${nn}` : null, rc(p), true, { type: 'derived', note: `every ${step} m along ${OSM}/relation/${rel.id}` }, null);
          st.routeIds.push(id);
          out.push({ stopId: st.id, role: 'derived', coord: st.coord });
        }
      return out;
    };
    if (rawStops.length >= 2) {
      for (const s of rawStops) {
        const sid = `osm-${typeLetter[s.osmType]}${s.osmId}`;
        const st = addStop(sid, s.name, s.coord, false, { type: 'osm', url: `${OSM}/${s.osmType}/${s.osmId}` }, /** @type {any} */ (s.tags).check_date || null);
        if (!st.routeIds.includes(id)) st.routeIds.push(id);
        routeStops.push({ stopId: sid, role: s.role });
      }
      if (sparse && segs.length === 1) {
        // merge mapped stops with derived pick-up points by position along the line
        const line = segs[0];
        const merged = [
          ...routeStops.map((r) => ({ r, a: projectOnLine(stops.get(r.stopId).coord, line).along })),
          ...deriveAlong().map((d) => ({ r: { stopId: d.stopId, role: d.role }, a: projectOnLine(d.coord, line).along })),
        ].sort((x, y) => x.a - y.a);
        routeStops = merged.map((x) => x.r);
        stopsSource = 'mixed';
        notes.push(`OSM maps only ${rawStops.length} stops on this route; extra pick-up points are sampled along the line and are not official stops.`);
      } else if (sparse) {
        notes.push(`OSM maps only ${rawStops.length} stops on this route, so boarding is shown only at those stops.`);
      }
    } else if (mode === 'ferry') {
      // Ferries: board only at the ends; snap to a mapped terminal/port if one is near.
      stopsSource = 'derived';
      const line = segs.reduce((a, b) => (lineLength(b) > lineLength(a) ? b : a));
      for (const end of [line[0], line[line.length - 1]]) {
        const pl = ferryPlaces.map((p) => ({ p, d: haversine(p.coord, end) })).sort((a, b) => a.d - b.d)[0];
        let st;
        if (pl && pl.d < 3000) st = addStop(`st-${pl.p.id}`, pl.p.name, pl.p.coord, false, pl.p.source, pl.p.lastVerified);
        else st = addStop(`d-${rel.id}-${routeStops.length}`, nearName(end) ? `Ferry landing near ${nearName(end)}` : 'Ferry landing (unmapped)', rc(end), true, { type: 'derived', note: 'End of OSM ferry line; no terminal mapped nearby' }, null);
        if (!st.routeIds.includes(id)) st.routeIds.push(id);
        routeStops.push({ stopId: st.id, role: st.derived ? 'derived' : 'stop' });
      }
      notes.push('No terminals are linked to this ferry route in OSM; landings were matched to the nearest mapped terminal.');
    } else {
      stopsSource = 'derived';
      routeStops = deriveAlong().map((d) => ({ stopId: d.stopId, role: d.role }));
      notes.push('No stops are mapped for this route in OSM. Pick-up points shown are sampled along the line and are not official stops.');
    }
    if (routeStops.length < 2) continue;

    if (ptVersion === 1) notes.push('Mapped with the older PTv1 scheme: one line may cover both directions and stop order can be approximate.');
    if (ptVersion === 2 && segs.length > 1 && mode !== 'ferry') notes.push('The route line has gaps in OSM.');
    if (modeSource === 'inferred') notes.push('Vehicle type is inferred from the route code or length and is unverified.');
    if (t.note) notes.push(t.note);
    if (t.description && t.description !== t.name) notes.push(t.description);

    const stopCoords = routeStops.map((r) => stops.get(r.stopId).coord);
    if (!t.from && !t.to && ptVersion === 2) {
      const named = routeStops.map((r) => stops.get(r.stopId)).filter((s) => !s.derived && s.name);
      if (named.length >= 2 && named[0].name !== named.at(-1).name) {
        ends.from = named[0].name;
        ends.to = named.at(-1).name;
      }
    }
    const allLines = segs.length ? segs : [stopCoords];
    routes.push({
      id,
      groupId: '',
      code,
      name: t.name || [t.operator, code].filter(Boolean).join(' ') || `Route ${rel.id}`,
      from: ends.from,
      to: ends.to,
      mode,
      modeSource,
      operator: t.operator && !/^(jeepney|jeep|bus|puj|share[_ ]taxi)$/i.test(t.operator.trim()) ? t.operator : null,
      network: t.network || null,
      direction: 'both',
      reverseMapped: true,
      ptVersion,
      geometry: segs,
      stops: routeStops,
      stopDistM: stopDistances(segs, stopCoords),
      stopsSource,
      fare: parseFare(t, source),
      schedule: parseSchedule(t),
      notes,
      lengthKm: Math.round(lengthKm * 10) / 10,
      bbox: /** @type {any} */ (bboxOf([...allLines, stopCoords]).map(round5)),
      source,
      lastVerified: lv.date,
    });
    relMeta.set(id, { rel, master: masterOf.get(rel.id), stopCoords });
  }

  /* ---- routes added by hand (overrides.addedRoutes) ---- */
  for (const { route, stopCoords } of buildAddedRoutes(opts.overrides?.addedRoutes, {
    places, landmarks, roads: raw.roads, addStop, nearName, derivedStep: DERIVED_STEP,
  })) {
    if (routes.some((r) => r.id === route.id)) throw new Error(`Added route ${route.id} duplicates an existing id`);
    routes.push(route);
    relMeta.set(route.id, { rel: null, master: null, stopCoords });
  }

  assignGroupsAndDirections(routes, relMeta, stops);
  applyFareRules(routes, opts.overrides?.fareRules, stops);
  applyOverrides(routes, opts.overrides);

  /* ---- link places ↔ routes ---- */
  // routeIds: routes that start or end at the place (each line end goes to the
  // nearest suitable place). nearbyRouteIds: routes with a mapped stop close by.
  const busPlaces = places.filter((p) => p.kind === 'bus_terminal' || p.kind === 'station');
  const link = (list, p, id) => { if (!list.includes(id)) list.push(id); };
  for (const r of routes) {
    const sc = relMeta.get(r.id).stopCoords;
    const ferry = r.mode === 'ferry';
    const pool = ferry ? ferryPlaces : busPlaces;
    const maxD = ferry ? 2500 : 350;
    const ends = [sc[0], sc[sc.length - 1]];
    if (r.geometry.length) ends.push(r.geometry[0][0], r.geometry.at(-1).at(-1));
    for (const end of ends) {
      const ranked = pool.map((p) => ({ p, d: haversine(p.coord, end) })).filter((x) => x.d < maxD).sort((a, b) => a.d - b.d);
      if (!ranked.length) continue;
      // ferries: the single nearest terminal; buses: every terminal at that spot
      const chosen = ferry ? [ranked[0]] : ranked.filter((x) => x.d < ranked[0].d + 150);
      for (const { p } of chosen) link(p.routeIds, p, r.id);
    }
    if (!ferry && r.stopsSource !== 'derived')
      for (const p of busPlaces)
        if (!p.routeIds.includes(r.id) && sc.some((c) => haversine(c, p.coord) < 200)) link(p.nearbyRouteIds, p, r.id);
  }

  const stopList = [...stops.values()];
  const meta = {
    discounts: opts.overrides?.discounts || null,
    generatedAt: new Date().toISOString(),
    osmBaseTimestamp: raw.routes.osm3s?.timestamp_osm_base || null,
    endpoint: opts.endpoint || 'unknown',
    counts: { routes: routes.length, stops: stopList.length, places: places.length, landmarks: landmarks.length },
    license: OSM_LICENSE,
  };
  return { routes, stops: stopList, places, landmarks, meta };
}

/**
 * Group directions of one line and label each relation outbound/inbound
 * relative to Cebu City centre. PTv1 / unordered relations stay `both`.
 * @param {Route[]} routes
 * @param {Map<string, any>} relMeta
 */
export function assignGroupsAndDirections(routes, relMeta, stopsById = new Map()) {
  const norm = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/city$/, '');
  /** @type {Map<string, Route[]>} */
  const groups = new Map();
  for (const r of routes) {
    const { master } = relMeta.get(r.id);
    const endsKey = [norm(r.from), norm(r.to)].sort().join('~');
    const key = master ? `m${master.id}` : `${r.mode}|${r.code || ''}|${norm(r.operator)}|${endsKey || r.name}`;
    r.groupId = key;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  for (const list of groups.values()) {
    const ends = (r) => { const sc = relMeta.get(r.id).stopCoords; return [sc[0], sc[sc.length - 1]]; };
    const oneWays = [];
    for (const r of list) {
      const oneWay = r.ptVersion === 2 && !(r.mode === 'ferry' && list.length === 1);
      if (!oneWay) { r.direction = 'both'; r.reverseMapped = true; continue; }
      oneWays.push(r);
      const [start, end] = ends(r);
      r.direction = haversine(start, CEBU_CITY_CENTER) <= haversine(end, CEBU_CITY_CENTER) ? 'outbound' : 'inbound';
      r.reverseMapped = false;
    }
    // Pair opposite relations (one's start ≈ the other's end) so the pair gets
    // distinct labels and the reverse counts as mapped.
    const paired = new Set();
    for (const r of oneWays) {
      if (paired.has(r)) continue;
      const [rs, re] = ends(r);
      const score = (o) => { const [os, oe] = ends(o); return haversine(os, re) + haversine(oe, rs); };
      const partner = oneWays
        .filter((o) => o !== r && !paired.has(o))
        .filter((o) => { const [os, oe] = ends(o); return haversine(os, re) < 3000 && haversine(oe, rs) < 3000; })
        .sort((a, b) => score(a) - score(b))[0];
      if (!partner) continue;
      paired.add(r); paired.add(partner);
      r.reverseMapped = partner.reverseMapped = true;
      const [ps, pe] = ends(partner);
      const rOut = haversine(rs, CEBU_CITY_CENTER) - haversine(re, CEBU_CITY_CENTER);
      const pOut = haversine(ps, CEBU_CITY_CENTER) - haversine(pe, CEBU_CITY_CENTER);
      r.direction = rOut <= pOut ? 'outbound' : 'inbound';
      partner.direction = r.direction === 'outbound' ? 'inbound' : 'outbound';
      // OSM sometimes tags both directions with the same from/to; the partner runs the other way.
      if (r.from && r.from === partner.from && r.to === partner.to) {
        // Use each relation's own first/last named stops; else mirror the partner.
        const named = (x) => x.stops.map((st) => stopsById.get(st.stopId)).filter((st) => st && !st.derived && st.name);
        const nr = named(r), np = named(partner);
        if (nr.length >= 2 && np.length >= 2 && nr[0].name !== nr.at(-1).name && np[0].name !== np.at(-1).name) {
          [r.from, r.to] = [nr[0].name, nr.at(-1).name];
          [partner.from, partner.to] = [np[0].name, np.at(-1).name];
        } else {
          [partner.from, partner.to] = [r.to, r.from];
        }
      }
    }
    // Fallback: relations whose tagged endpoints are mirror images are a pair,
    // even when their (derived) stop ends don't line up geometrically.
    for (const r of oneWays) {
      if (paired.has(r) || !r.from || !r.to) continue;
      const partner = oneWays.find((o) => o !== r && !paired.has(o) && o.from === r.to && o.to === r.from);
      if (!partner) continue;
      paired.add(r); paired.add(partner);
      r.reverseMapped = partner.reverseMapped = true;
      if (r.direction === partner.direction) partner.direction = r.direction === 'outbound' ? 'inbound' : 'outbound';
    }
    for (const r of oneWays) if (!r.reverseMapped) r.notes.push('The return direction is not mapped in OSM.');
    // stable short group id
    const gid = `g-${list.map((r) => r.id.replace('osm-r', '')).sort()[0]}`;
    for (const r of list) r.groupId = gid;
  }
}

/**
 * Apply mode-wide fare rules (e.g. the LTFRB fare matrix) from
 * data/overrides.json. A rule is a distance formula with its own sources and
 * effective date. It replaces an OSM-tagged fare only if `supersedesOsmTags`
 * (the old tag is kept in the notes). Routes whose vehicle type is inferred get
 * a note saying the fare depends on that guess.
 * @param {Route[]} routes
 * @param {any[]|undefined} rules
 * @param {Map<string, Stop>} stopsById
 */
export function applyFareRules(routes, rules, stopsById) {
  for (const rule of rules || []) {
    if (!rule.sources?.length) throw new Error(`Fare rule ${rule.id} is missing "sources"`);
    for (const r of routes) {
      if (r.mode !== rule.mode) continue;
      if (r.fare && !rule.supersedesOsmTags) continue;
      if (rule.excludeInterIsland) {
        const ends = [r.stops[0], r.stops.at(-1)].map((s) => stopsById.get(s.stopId)?.coord).filter(Boolean);
        const regions = ends.map(regionOf);
        if (regions.some((g) => g === null || g !== regions[0])) {
          r.notes.push(`${rule.label} not applied: this route leaves ${regions[0] === 'bohol' ? 'Bohol' : 'Cebu'} (inter-island fares include the ferry).`);
          continue;
        }
      }
      if (r.fare) r.notes.push(`OSM tags an older fare for this route: "${r.fare.text}". Showing the ${rule.label} (effective ${rule.effective}) instead.`);
      const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
      r.fare = {
        amount: rule.base,
        currency: 'PHP',
        text: `₱${fmt(rule.base)} first ${rule.baseKm} km + ₱${rule.perKm.toFixed(2)}/km`,
        formula: { base: rule.base, baseKm: rule.baseKm, perKm: rule.perKm },
        basis: 'mode-rule',
        effective: rule.effective,
        label: rule.label,
        note: rule.note || null,
        source: { type: 'manual', url: rule.sources[0], urls: rule.sources, note: rule.verified || null },
      };
      if (r.modeSource === 'inferred') r.notes.push('The fare assumes the inferred vehicle type; check before relying on it.');
    }
  }
}

/**
 * Apply verified manual data from data/overrides.json.
 * Shape: { routes: { "<routeId>": { fare?, schedule?, notes?, source } } }
 * Every override must carry its own `source` so provenance is never lost.
 * @param {Route[]} routes
 * @param {any} overrides
 */
export function applyOverrides(routes, overrides) {
  const map = overrides?.routes || {};
  for (const r of routes) {
    const o = map[r.id];
    if (!o) continue;
    if (!o.source) throw new Error(`Override for ${r.id} is missing "source"`);
    const src = { type: 'manual', ...o.source };
    if (o.fare) r.fare = { currency: 'PHP', formula: null, basis: 'route-override', ...o.fare, source: src };
    if (o.schedule) r.schedule = { openingHours: null, interval: null, duration: null, ...o.schedule };
    if (o.notes) r.notes.push(...o.notes);
    if (o.lastVerified) r.lastVerified = o.lastVerified;
  }
}

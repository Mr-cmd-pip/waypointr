/**
 * Small, dependency-free geo helpers shared by the data script and the app.
 * All coordinates are [lng, lat].
 */

const R = 6371008.8; // mean Earth radius, metres
const toRad = (d) => (d * Math.PI) / 180;

/**
 * Great-circle distance in metres.
 * @param {[number, number]} a
 * @param {[number, number]} b
 * @returns {number}
 */
export function haversine(a, b) {
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/**
 * Length of a polyline in metres.
 * @param {[number, number][]} line
 */
export function lineLength(line) {
  let d = 0;
  for (let i = 1; i < line.length; i++) d += haversine(line[i - 1], line[i]);
  return d;
}

/**
 * Local equirectangular projection to metres around a reference latitude.
 * Accurate enough for the short distances we compare (< 50 km).
 * @param {[number, number]} p
 * @param {number} refLat
 */
function toXY(p, refLat) {
  const k = Math.cos(toRad(refLat));
  return [toRad(p[0]) * R * k, toRad(p[1]) * R];
}

/**
 * Project a point onto a polyline.
 * @param {[number, number]} p
 * @param {[number, number][]} line
 * @returns {{distance:number, along:number, point:[number, number]}}
 *   distance from the line (m), distance along the line (m), and nearest point.
 */
export function projectOnLine(p, line) {
  let best = { distance: Infinity, along: 0, point: line[0] };
  let acc = 0;
  const refLat = p[1];
  const P = toXY(p, refLat);
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const A = toXY(a, refLat);
    const B = toXY(b, refLat);
    const dx = B[0] - A[0];
    const dy = B[1] - A[1];
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((P[0] - A[0]) * dx + (P[1] - A[1]) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const X = [A[0] + t * dx, A[1] + t * dy];
    const d = Math.hypot(P[0] - X[0], P[1] - X[1]);
    const segLen = Math.sqrt(len2);
    if (d < best.distance) {
      best = {
        distance: d,
        along: acc + t * segLen,
        point: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])],
      };
    }
    acc += segLen;
  }
  return best;
}

/**
 * Points every `step` metres along a polyline (always includes both ends).
 * @param {[number, number][]} line
 * @param {number} step
 * @returns {[number, number][]}
 */
export function sampleAlong(line, step) {
  if (line.length === 0) return [];
  /** @type {[number, number][]} */
  const out = [line[0]];
  let carry = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const seg = haversine(a, b);
    let pos = step - carry;
    while (pos < seg) {
      const t = pos / seg;
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      pos += step;
    }
    carry = seg - (pos - step);
  }
  const last = line[line.length - 1];
  const prev = out[out.length - 1];
  if (haversine(prev, last) > step * 0.3) out.push(last);
  else out[out.length - 1] = last;
  return out;
}

/**
 * Douglas–Peucker simplification with tolerance in metres.
 * @param {[number, number][]} line
 * @param {number} tolerance
 */
export function simplify(line, tolerance) {
  if (line.length <= 2) return line.slice();
  const refLat = line[0][1];
  const pts = line.map((p) => toXY(p, refLat));
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const stack = [[0, line.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    let maxD = 0;
    let idx = -1;
    const [ax, ay] = pts[s];
    const [bx, by] = pts[e];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    for (let i = s + 1; i < e; i++) {
      // closed loops (start == end) use plain point distance
      const d =
        len < 1e-6
          ? Math.hypot(pts[i][0] - ax, pts[i][1] - ay)
          : Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > tolerance && idx > 0) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return line.filter((_, i) => keep[i]);
}

/**
 * Bounding box of many lines.
 * @param {[number, number][][]} lines
 * @returns {[number, number, number, number]}
 */
export function bboxOf(lines) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const l of lines)
    for (const [x, y] of l) {
      if (x < a) a = x;
      if (y < b) b = y;
      if (x > c) c = x;
      if (y > d) d = y;
    }
  return [a, b, c, d];
}

const metres = new Intl.NumberFormat('en-PH', { style: 'unit', unit: 'meter', maximumFractionDigits: 0 });
const kmOne = new Intl.NumberFormat('en-PH', { style: 'unit', unit: 'kilometer', minimumFractionDigits: 1, maximumFractionDigits: 1 });
const kmWhole = new Intl.NumberFormat('en-PH', { style: 'unit', unit: 'kilometer', maximumFractionDigits: 0 });

/**
 * Format metres as "350 m" / "2.4 km" / "12 km" (Intl unit formatting).
 * @param {number} m
 */
export function formatDistance(m) {
  if (m < 950) return metres.format(Math.max(10, Math.round(m / 10) * 10));
  return (m < 10000 ? kmOne : kmWhole).format(m / 1000);
}

/**
 * Format minutes as "8 min" / "1 h 20 min".
 * @param {number} min
 */
export function formatDuration(min) {
  const m = Math.max(1, Math.round(min));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/**
 * Simple spatial grid index for fast "points within radius" lookups.
 */
export class GridIndex {
  /** @param {number} cellDeg cell size in degrees (~0.005 ≈ 550 m) */
  constructor(cellDeg = 0.005) {
    this.cell = cellDeg;
    /** @type {Map<string, {coord:[number, number], value:any}[]>} */
    this.cells = new Map();
  }
  _key(x, y) {
    return `${Math.floor(x / this.cell)}:${Math.floor(y / this.cell)}`;
  }
  /** @param {[number, number]} coord @param {any} value */
  insert(coord, value) {
    const k = this._key(coord[0], coord[1]);
    let arr = this.cells.get(k);
    if (!arr) this.cells.set(k, (arr = []));
    arr.push({ coord, value });
  }
  /**
   * @param {[number, number]} coord
   * @param {number} radiusM
   * @returns {{value:any, distance:number}[]} sorted by distance
   */
  within(coord, radiusM) {
    const dLat = radiusM / 111320;
    const dLng = radiusM / (111320 * Math.cos(toRad(coord[1])));
    const cx0 = Math.floor((coord[0] - dLng) / this.cell);
    const cx1 = Math.floor((coord[0] + dLng) / this.cell);
    const cy0 = Math.floor((coord[1] - dLat) / this.cell);
    const cy1 = Math.floor((coord[1] + dLat) / this.cell);
    const out = [];
    for (let x = cx0; x <= cx1; x++)
      for (let y = cy0; y <= cy1; y++) {
        const arr = this.cells.get(`${x}:${y}`);
        if (!arr) continue;
        for (const it of arr) {
          const d = haversine(coord, it.coord);
          if (d <= radiusM) out.push({ value: it.value, distance: d });
        }
      }
    return out.sort((p, q) => p.distance - q.distance);
  }
}

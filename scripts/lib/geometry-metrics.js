const RAD = Math.PI / 180;
const EARTH_M = 6_371_008.8;

function project([lon, lat], originLat) {
  return {
    x: lon * RAD * EARTH_M * Math.cos(originLat * RAD),
    y: lat * RAD * EARTH_M,
  };
}

function squaredDistance(a, b) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

function pointSegmentDistanceSquared(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return squaredDistance(p, { x: a.x + t * dx, y: a.y + t * dy });
}

function orientation(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function segmentsIntersect(a, b, c, d) {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  const onSegment = (p, q, r) => Math.abs(orientation(p, q, r)) < 1e-5
    && r.x >= Math.min(p.x, q.x) - 1e-5 && r.x <= Math.max(p.x, q.x) + 1e-5
    && r.y >= Math.min(p.y, q.y) - 1e-5 && r.y <= Math.max(p.y, q.y) + 1e-5;
  return (o1 * o2 < 0 && o3 * o4 < 0)
    || onSegment(a, b, c) || onSegment(a, b, d)
    || onSegment(c, d, a) || onSegment(c, d, b);
}

export function segmentDistanceMeters(a, b, c, d) {
  const originLat = (a[1] + b[1] + c[1] + d[1]) / 4;
  const pa = project(a, originLat);
  const pb = project(b, originLat);
  const pc = project(c, originLat);
  const pd = project(d, originLat);
  if (segmentsIntersect(pa, pb, pc, pd)) return 0;
  return Math.sqrt(Math.min(
    pointSegmentDistanceSquared(pa, pc, pd),
    pointSegmentDistanceSquared(pb, pc, pd),
    pointSegmentDistanceSquared(pc, pa, pb),
    pointSegmentDistanceSquared(pd, pa, pb),
  ));
}

/** Minimum point-to-polyline distance in meters, including segment interiors. */
export function pointToPolylineMeters(point, lines) {
  let best = Infinity;
  for (const line of lines || []) {
    for (let i = 1; i < line.length; i++) {
      best = Math.min(best, segmentDistanceMeters(point, point, line[i - 1], line[i]));
      if (best === 0) return 0;
    }
  }
  return best;
}

export function componentGapMeters(a, b) {
  let best = Infinity;
  for (let i = 1; i < a.length; i++) {
    for (let j = 1; j < b.length; j++) {
      best = Math.min(best, segmentDistanceMeters(a[i - 1], a[i], b[j - 1], b[j]));
      if (best === 0) return 0;
    }
  }
  return best;
}

/** Minimum spanning joins needed to connect line components, measured against
 * complete segments instead of assuming the input array is in route order. */
export function disconnectedComponentGaps(lines, toleranceMeters = 0.5) {
  const edges = [];
  for (let i = 0; i < lines.length; i += 1) {
    for (let j = i + 1; j < lines.length; j += 1) edges.push({ i, j, meters: componentGapMeters(lines[i], lines[j]) });
  }
  const visited = new Set(lines.length ? [0] : []);
  const gaps = [];
  while (visited.size < lines.length) {
    const edge = edges.filter((item) => visited.has(item.i) !== visited.has(item.j)).sort((a, b) => a.meters - b.meters)[0];
    if (!edge) break;
    if (edge.meters > toleranceMeters) gaps.push(edge);
    visited.add(edge.i);
    visited.add(edge.j);
  }
  return gaps;
}


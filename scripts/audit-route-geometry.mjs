#!/usr/bin/env node
/** Geometry connectivity audit for the bundled route GeoJSON. */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const routes = JSON.parse(fs.readFileSync(path.join(root, 'public/data/routes.json'), 'utf8'));
const stops = JSON.parse(fs.readFileSync(path.join(root, 'public/data/stops.json'), 'utf8'));
const rawPath = path.join(root, 'data/raw/routes.json');
const rawElements = fs.existsSync(rawPath) ? JSON.parse(fs.readFileSync(rawPath, 'utf8')).elements : [];
const rawRelations = new Map((rawElements || []).filter((item) => item.type === 'relation').map((item) => [String(item.id), item]));
const stopById = new Map(stops.map((s) => [s.id, s]));
const rad = Math.PI / 180;
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
function project(c, lat0) { return { x: c[0] * rad * 6371008.8 * Math.cos(lat0 * rad), y: c[1] * rad * 6371008.8 }; }
function pointSeg(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return dist2(p, { x: a.x + t * dx, y: a.y + t * dy });
}
function orient(a, b, c) { return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x); }
function intersects(a,b,c,d) {
  const o1=orient(a,b,c), o2=orient(a,b,d), o3=orient(c,d,a), o4=orient(c,d,b);
  const on=(p,q,r)=>Math.abs(orient(p,q,r)) < 1e-8 && r.x >= Math.min(p.x,q.x)-1e-8 && r.x <= Math.max(p.x,q.x)+1e-8 && r.y >= Math.min(p.y,q.y)-1e-8 && r.y <= Math.max(p.y,q.y)+1e-8;
  return (o1*o2 < 0 && o3*o4 < 0) || on(a,b,c) || on(a,b,d) || on(c,d,a) || on(c,d,b);
}
function segmentGap(a,b,c,d) {
  if (intersects(a,b,c,d)) return 0;
  return Math.sqrt(Math.min(pointSeg(a,c,d), pointSeg(b,c,d), pointSeg(c,a,b), pointSeg(d,a,b)));
}
function lineGap(a, b) {
  let minimum = Infinity;
  for (let i=1;i<a.length;i++) for (let j=1;j<b.length;j++) {
    const lat0 = (a[i-1][1]+a[i][1]+b[j-1][1]+b[j][1])/4;
    minimum = Math.min(minimum, segmentGap(project(a[i-1],lat0), project(a[i],lat0), project(b[j-1],lat0), project(b[j],lat0)));
    if (minimum < 0.01) return 0;
  }
  return minimum;
}
function csv(s) { return `"${String(s ?? '').replaceAll('"','""')}"`; }
const records = routes.map((r) => {
  const lines = (r.geometry || []).filter((line) => line.length > 1);
  const coordinateCounts = new Map();
  const segmentCounts = new Map();
  for (const line of lines) for (let i=0;i<line.length;i++) {
    const coordKey = `${line[i][0]},${line[i][1]}`;
    coordinateCounts.set(coordKey, (coordinateCounts.get(coordKey) || 0) + 1);
    if (i) {
      const a = `${line[i-1][0]},${line[i-1][1]}`, b = coordKey;
      const segmentKey = [a,b].sort().join('|');
      segmentCounts.set(segmentKey, (segmentCounts.get(segmentKey) || 0) + 1);
    }
  }
  const duplicateCoordinates = [...coordinateCounts.values()].reduce((n,count)=>n+Math.max(0,count-1),0);
  const duplicateSegments = [...segmentCounts.values()].reduce((n,count)=>n+Math.max(0,count-1),0);
  const gaps = [];
  for (let i=0;i<lines.length;i++) for (let j=i+1;j<lines.length;j++) gaps.push({ i, j, m: lineGap(lines[i], lines[j]) });
  // A component-level minimum spanning tree reports the smallest set of joins
  // needed to connect all components. This counts real disconnected clusters
  // without treating every distant branch pair as another separation.
  const separations = [];
  if (lines.length > 1) {
    const visited = new Set([0]);
    while (visited.size < lines.length) {
      const edge = gaps.filter((g) => visited.has(g.i) !== visited.has(g.j)).sort((a,b)=>a.m-b.m)[0];
      if (!edge) break;
      if (edge.m > 0.1) separations.push(edge);
      visited.add(edge.i); visited.add(edge.j);
    }
  }
  const networkParent = lines.map((_, i) => i);
  const findRoot = (i) => networkParent[i] === i ? i : (networkParent[i] = findRoot(networkParent[i]));
  for (const edge of gaps.filter((item) => item.m <= 0.5)) {
    const a = findRoot(edge.i); const b = findRoot(edge.j);
    if (a !== b) networkParent[b] = a;
  }
  const connectedNetworks = lines.length ? new Set(networkParent.map((_, i) => findRoot(i))).size : 0;
  const totalCoordinates = lines.reduce((sum, line) => sum + line.length, 0);
  const uniqueCoordinates = coordinateCounts.size;
  const relationId = String(r.id || '').match(/-r(\d+)$/)?.[1];
  const sourceWayCount = relationId ? rawRelations.get(relationId)?.members?.filter((member) => member.type === 'way').length ?? null : null;
  const stopDistances = (r.stops || []).map((s) => stopById.get(s.stopId)?.coord).filter(Boolean).map((c) => {
    let best = Infinity;
    for (const line of lines) for (let i=1;i<line.length;i++) best = Math.min(best, lineGap([c,c], line.slice(i-1,i+1)));
    return best;
  });
  const pickupCoordinates = (r.stops || []).map((s) => stopById.get(s.stopId)?.coord).filter((coord) => Array.isArray(coord) && coord.length >= 2);
  const pickupCoordinateCounts = new Map();
  for (const coord of pickupCoordinates) {
    const key = `${coord[0]},${coord[1]}`;
    pickupCoordinateCounts.set(key, (pickupCoordinateCounts.get(key) || 0) + 1);
  }
  const repeatedPickupCoordinates = [...pickupCoordinateCounts.values()].reduce((sum, count) => sum + Math.max(0, count - 1), 0);
  const mode = r.mode || 'unknown';
  let recommended = 'Review route path against source relation';
  let render = lines.length
    ? 'not individually runtime-verified; structural geometry present'
    : 'missing geometry; cannot render route line';
  if (!lines.length) recommended = 'No geometry correction without a sourced path';
  else if (mode === 'ferry' && lines.length === 1) recommended = 'Verify ferry corridor; a single component does not establish navigability';
  else if (separations.some((g) => g.m > 10)) recommended = 'Classify each measured separation; do not bridge without sourced geometry';
  else recommended = 'No structural disconnection detected; verify geographic accuracy independently';
  if (!r.reverseMapped && r.direction !== 'both') render += '; reverse direction unconfirmed';
  const directionConfidence = r.direction === 'both' && r.stopsSource === 'derived' && r.mode !== 'ferry'
    ? 'Combined geometry; passenger direction unsupported'
    : r.reverseMapped ? 'Direction records tagged; passenger operation unverified' : 'Opposite direction not mapped';
  const endpointConsistency = !lines.length ? 'Not measurable; geometry missing'
    : r.stopsSource === 'derived' ? 'Derived samples; endpoint semantics unverified'
      : stopDistances.length ? 'Stops measured against geometry; endpoint meaning requires source review' : 'No stop references to compare';
  return { r, lines, gaps, separations, maxGap: separations.length ? Math.max(...separations.map((g)=>g.m)) : 0, over10: separations.filter((g)=>g.m>10), stopMax: stopDistances.length ? Math.max(...stopDistances) : null, duplicateCoordinates, duplicateSegments, connectedNetworks, totalCoordinates, uniqueCoordinates, sourceWayCount, pickupCoordinateCount: pickupCoordinates.length, uniquePickupCoordinates: pickupCoordinateCounts.size, repeatedPickupCoordinates, directionConfidence, endpointConsistency, recommended, render };
});
const separatedRoutes = records.filter((x)=>x.separations.length);
const separations = records.reduce((n,x)=>n+x.separations.length,0);
const over10 = records.reduce((n,x)=>n+x.over10.length,0);
const missing = records.filter((x)=>!x.lines.length);
const modern = records.filter((x)=>x.r.mode==='jeep_modern');
const outPath = path.join(root, 'ROUTE_GEOMETRY_RESULTS.csv');
const rows = [['Route ID','Route code','Name','Transportation mode','Direction','Source way count','Geometry components','Connected network count (<=0.5m)','Detected separations','Separations >10m','Largest unexplained MST gap (m)','Coordinate count','Unique coordinate count','Duplicate geometry coordinates','Duplicate segments','Pickup/stop coordinate count','Unique pickup/stop coordinates','Repeated pickup/stop coordinates','Maximum stop-to-route distance (m)','Endpoint consistency','Direction confidence','Rendering status','Source verification status','Source URL','Recommended correction'].join(',')];
for (const x of records) rows.push([
  x.r.id,x.r.code,x.r.name,x.r.mode,x.r.direction,x.sourceWayCount ?? '',x.lines.length,x.connectedNetworks,x.separations.length,x.over10.length,x.maxGap.toFixed(1),x.totalCoordinates,x.uniqueCoordinates,x.duplicateCoordinates,x.duplicateSegments,x.pickupCoordinateCount,x.uniquePickupCoordinates,x.repeatedPickupCoordinates,Number.isFinite(x.stopMax) ? x.stopMax.toFixed(1) : '',x.endpointConsistency,x.directionConfidence,x.render,
  x.r.source?.type === 'manual' ? 'documented manual source; independent verification unknown' : 'OSM source; current service/path not independently verified',x.r.source?.url || '',x.recommended,
].map(csv).join(','));
fs.writeFileSync(outPath, `${rows.join('\n')}\n`);
console.log(`Geometry audit: ${routes.length} routes; ${records.filter(x=>x.lines.length).length} with geometry; ${separatedRoutes.length} records with component separations; ${separations} separations; ${over10} >10m; ${missing.length} missing geometry; ${modern.length} modern-vehicle records.`);
for (const x of records.filter(x => x.r.code === '25' || /Toledo|Bachelor Tours|12G|12I|21D.*Odd|21D.*Even|Escalante|Jeepney 17C|Jeepney 44|OceanJet.*Tagbilaran/i.test(x.r.name))) console.log(`${x.r.code || '—'} ${x.r.name}: ${x.lines.length} components; gaps ${x.separations.map(g=>`${g.m.toFixed(1)}m`).join(', ') || 'none'}; max stop gap ${Number.isFinite(x.stopMax) ? x.stopMax.toFixed(1) : 'unavailable'}m`);
console.log(`Wrote ${path.relative(root,outPath)}`);

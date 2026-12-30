import fs from 'node:fs';
import path from 'node:path';
import { disconnectedComponentGaps } from './lib/geometry-metrics.js';

const root = path.resolve(import.meta.dirname, '..');
const dataDir = path.join(root, 'public/data');
const routes = JSON.parse(fs.readFileSync(path.join(dataDir, 'routes.json'), 'utf8'));
const stops = JSON.parse(fs.readFileSync(path.join(dataDir, 'stops.json'), 'utf8'));
const stopById = new Map(stops.map((s) => [s.id, s]));
const issues = [];
const add = (severity, code, routeId, detail) => issues.push({ severity, code, routeId, detail });
const validCoord = (c) => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite) && c[0] >= -180 && c[0] <= 180 && c[1] >= -90 && c[1] <= 90;
const haversineKm = (a, b) => {
  const rad = (x) => x * Math.PI / 180;
  const dLat = rad(b[1] - a[1]); const dLon = rad(b[0] - a[0]);
  const v = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(v), Math.sqrt(1 - v));
};
const idMap = new Map(); const identityMap = new Map(); const groups = new Map();
let geometryLines = 0; let emptyLines = 0; let invalidCoordinates = 0; let disconnectedLines = 0; let implausibleJumps = 0; let missingRefs = 0; let badFares = 0; let stopOrderWarnings = 0;
for (const r of routes) {
  idMap.set(r.id, [...(idMap.get(r.id) || []), r]);
  const identity = [r.mode, r.code || '', r.name].join('|');
  identityMap.set(identity, [...(identityMap.get(identity) || []), r]);
  groups.set(r.groupId, [...(groups.get(r.groupId) || []), r]);
  if (!r.id || !r.groupId || !r.name || !r.mode || !r.direction) add('error', 'missing-required', r.id || '(missing id)', 'Missing id, groupId, name, mode, or direction.');
  if (!['outbound', 'inbound', 'both'].includes(r.direction)) add('error', 'invalid-direction', r.id, `Unexpected direction: ${r.direction}`);
  if (!r.from || !r.to) add('review', 'missing-endpoint', r.id, `from=${r.from || 'missing'}, to=${r.to || 'missing'}`);
  if (!r.code && r.mode !== 'ferry') add('review', 'missing-code', r.id, 'Route code absent; may be legitimately unmapped.');
  if (!r.source?.url) add('review', 'missing-source-url', r.id, 'Source object has no URL.');
  if (r.lastVerified && Number.isNaN(Date.parse(r.lastVerified))) add('error', 'invalid-last-verified', r.id, r.lastVerified);
  if (!r.geometry?.length) add('review', 'missing-geometry', r.id, 'No route geometry.');
  const lines = r.geometry || [];
  for (const [lineIndex, line] of lines.entries()) {
    geometryLines++;
    if (!Array.isArray(line) || line.length < 2) { emptyLines++; add('error', 'short-geometry-line', r.id, `Line ${lineIndex} has fewer than two points.`); continue; }
    for (const c of line) if (!validCoord(c)) { invalidCoordinates++; add('error', 'invalid-coordinate', r.id, JSON.stringify(c)); }
    const jumps = [];
    for (let i = 1; i < line.length; i++) {
      const km = haversineKm(line[i - 1], line[i]);
      if (km > 25) jumps.push({ index: i, km: Number(km.toFixed(1)) });
    }
    if (jumps.length) { implausibleJumps += jumps.length; add('review', 'geometry-jump', r.id, JSON.stringify(jumps)); }
  }
  const separatedComponents = disconnectedComponentGaps(lines);
  disconnectedLines += separatedComponents.length;
  for (const gap of separatedComponents) {
    add('review', 'disconnected-geometry', r.id, `Nearest component network join is ${gap.meters.toFixed(1)} m between lines ${gap.i} and ${gap.j}; classify before any correction.`);
  }
  for (const ref of r.stops || []) if (!stopById.has(ref.stopId)) { missingRefs++; add('error', 'missing-stop-reference', r.id, ref.stopId); }
  if (r.fare) {
    const f = r.fare;
    if (f.amount != null && (!Number.isFinite(f.amount) || f.amount < 0)) { badFares++; add('error', 'invalid-fare', r.id, String(f.amount)); }
    if (!f.currency || !f.source) add('error', 'incomplete-fare', r.id, 'Fare requires currency and provenance.');
  }
  if (Array.isArray(r.stopDistM) && r.stopDistM.some((x, i, a) => !Number.isFinite(x) || x < 0 || (i > 0 && x < a[i - 1]))) {
    stopOrderWarnings++; add('error', 'invalid-stop-order', r.id, 'Stop distances must be finite, non-negative, and nondecreasing.');
  }
}
for (const [id, records] of idMap) if (records.length > 1) for (const r of records) add('error', 'duplicate-id', r.id, `${records.length} records share this ID.`);
for (const [key, records] of identityMap) if (records.length > 1) {
  const dirs = records.map((r) => r.direction).sort().join(',');
  add('review', 'repeated-identity', records.map((r) => r.id).join(','), `${key}; directions=${dirs}; evaluate route geometry and stop sequence before classifying.`);
}
for (const [id, records] of groups) {
  if (records.length > 1 && !(records.some((r) => r.direction === 'inbound') && records.some((r) => r.direction === 'outbound'))) add('review', 'direction-pair-gap', id, `Group has ${records.length} records without both inbound and outbound labels.`);
}
const byCode = new Map();
for (const r of routes.filter((x) => x.code)) byCode.set(`${r.mode}|${r.code}`, [...(byCode.get(`${r.mode}|${r.code}`) || []), r]);
const repeatedIdentities = [...identityMap.entries()].filter(([, list]) => list.length > 1).map(([key, list]) => ({ key, records: list.map((r) => ({ id: r.id, groupId: r.groupId, direction: r.direction, reverseMapped: r.reverseMapped, from: r.from, to: r.to, stops: r.stops.length, lengthKm: r.lengthKm, sourceUrl: r.source?.url })) }));
const counts = {
  routes: routes.length, idsUnique: idMap.size === routes.length, duplicateIds: [...idMap.values()].filter((x) => x.length > 1).length,
  repeatedIdentityKeys: repeatedIdentities.length, repeatedIdentityRecords: repeatedIdentities.reduce((n, x) => n + x.records.length, 0),
  geometry: routes.filter((r) => r.geometry?.length).length, codes: routes.filter((r) => r.code).length,
  endpoints: routes.filter((r) => r.from && r.to).length, numericFares: routes.filter((r) => Number.isFinite(r.fare?.amount)).length,
  schedules: routes.filter((r) => r.schedule).length, sourceUrls: routes.filter((r) => r.source?.url).length,
  geometryLines, invalidCoordinates, emptyLines, disconnectedLines, implausibleJumps, missingStopReferences: missingRefs, invalidFares: badFares, invalidStopOrders: stopOrderWarnings,
  errors: issues.filter((x) => x.severity === 'error').length, reviewItems: issues.filter((x) => x.severity === 'review').length,
};
const checks = [
  ['Route IDs unique', counts.duplicateIds === 0], ['Required geometry coordinates valid', invalidCoordinates === 0],
  ['Stop references valid', missingRefs === 0], ['Fare values valid', badFares === 0], ['Stop distance order valid', stopOrderWarnings === 0],
];
const status = counts.errors ? 1 : 0;
const report = { generatedAt: new Date().toISOString(), counts, checks: checks.map(([name, pass]) => ({ name, status: pass ? 'pass' : 'fail' })), repeatedIdentities, issues };
const jsonOut = process.argv.includes('--json');
if (jsonOut) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
else {
  console.log(`WayPointr data validation: ${counts.routes} routes; ${counts.errors} errors; ${counts.reviewItems} review items`);
  console.log(`IDs ${counts.idsUnique ? 'unique' : 'NOT unique'} (${counts.duplicateIds} duplicate IDs); repeated labels ${counts.repeatedIdentityKeys} keys/${counts.repeatedIdentityRecords} records`);
  console.log(`Geometry ${counts.geometry}/${counts.routes}; invalid coordinates ${invalidCoordinates}; jumps >25 km ${implausibleJumps}; separated geometry pieces ${disconnectedLines}`);
  console.log(`Stop refs missing ${missingRefs}; invalid fares ${badFares}; invalid stop order ${stopOrderWarnings}`);
  for (const i of issues.filter((x) => x.severity === 'error')) console.log(`ERROR ${i.code} ${i.routeId}: ${i.detail}`);
  process.exitCode = status;
}

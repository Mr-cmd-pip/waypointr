#!/usr/bin/env node
/** Structural map data audit. It reports evidence; it never edits route data. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { componentGapMeters, pointToPolylineMeters, segmentDistanceMeters } from './lib/geometry-metrics.js';

const root = path.resolve(import.meta.dirname, '..');
const read = (name) => JSON.parse(fs.readFileSync(path.join(root, `public/data/${name}.json`), 'utf8'));
const routes = read('routes');
const stops = read('stops');
const stopById = new Map(stops.map((stop) => [stop.id, stop]));
const STOP_THRESHOLDS_M = { jeep_traditional: 50, jeep_modern: 50, city_bus: 50, provincial_bus: 100, ferry: 50 };
const validCoord = (coord) => Array.isArray(coord) && coord.length >= 2
  && Number.isFinite(coord[0]) && Number.isFinite(coord[1])
  && coord[0] >= -180 && coord[0] <= 180 && coord[1] >= -90 && coord[1] <= 90;
const coordText = (coord) => validCoord(coord) ? `${coord[1].toFixed(6)}, ${coord[0].toFixed(6)}` : String(coord ?? '');
const csv = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
const haversineMeters = (a, b) => {
  const lat1 = a[1] * Math.PI / 180;
  const lat2 = b[1] * Math.PI / 180;
  const dLat = lat2 - lat1;
  const dLon = (b[0] - a[0]) * Math.PI / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_008.8 * Math.asin(Math.sqrt(h));
};

function canonicalLine(line) {
  const fwd = line.map((c) => `${c[0]},${c[1]}`).join(';');
  const rev = [...line].reverse().map((c) => `${c[0]},${c[1]}`).join(';');
  return fwd < rev ? fwd : rev;
}

function routeThreshold(route) {
  return STOP_THRESHOLDS_M[route.mode] ?? 50;
}

const findings = [];
const alignments = [];
const routeStats = [];
const addFinding = (route, issue, severity, confidence, details = {}) => findings.push({
  route,
  issue,
  severity,
  confidence,
  coord: details.coord,
  distance: details.distance,
  original: details.original ?? '',
  recommendation: details.recommendation ?? 'Keep source data; request manual review against a reliable route source.',
  status: details.status ?? 'Open; no source-backed correction made',
});

for (const route of routes) {
  const rawGeometry = Array.isArray(route.geometry) ? route.geometry : [];
  const badCoords = [];
  for (const line of rawGeometry) {
    if (!Array.isArray(line)) continue;
    for (const coord of line) if (!validCoord(coord)) badCoords.push(coord);
  }
  const lines = rawGeometry.filter((line) => Array.isArray(line) && line.length >= 2 && line.every(validCoord));
  const emptyLines = rawGeometry.filter((line) => !Array.isArray(line) || line.length < 2);
  const coordinateCounts = new Map();
  const segmentCounts = new Map();
  const zeroSegments = [];
  const maxSegment = { meters: 0, coords: null };
  for (const line of lines) {
    for (let i = 0; i < line.length; i++) {
      const key = `${line[i][0]},${line[i][1]}`;
      coordinateCounts.set(key, (coordinateCounts.get(key) || 0) + 1);
      if (!i) continue;
      const prior = `${line[i - 1][0]},${line[i - 1][1]}`;
      const segmentKey = [prior, key].sort().join('|');
      segmentCounts.set(segmentKey, (segmentCounts.get(segmentKey) || 0) + 1);
      const length = haversineMeters(line[i - 1], line[i]);
      if (length > maxSegment.meters) Object.assign(maxSegment, { meters: length, coords: [line[i - 1], line[i]] });
      if (prior === key) zeroSegments.push(line[i]);
    }
  }
  const duplicateVertices = [...coordinateCounts.values()].reduce((sum, n) => sum + Math.max(0, n - 1), 0);
  const duplicateSegments = [...segmentCounts.values()].reduce((sum, n) => sum + Math.max(0, n - 1), 0);
  const componentKeys = new Map();
  for (const line of lines) componentKeys.set(canonicalLine(line), (componentKeys.get(canonicalLine(line)) || 0) + 1);
  const duplicateComponents = [...componentKeys.values()].reduce((sum, n) => sum + Math.max(0, n - 1), 0);

  const componentEdges = [];
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    componentEdges.push({ i, j, meters: componentGapMeters(lines[i], lines[j]) });
  }
  const separations = [];
  if (lines.length > 1) {
    const joined = new Set([0]);
    while (joined.size < lines.length) {
      const edge = componentEdges.filter((item) => joined.has(item.i) !== joined.has(item.j)).sort((a, b) => a.meters - b.meters)[0];
      if (!edge) break;
      if (edge.meters > 0.1) separations.push(edge);
      joined.add(edge.i);
      joined.add(edge.j);
    }
  }

  const routeStops = (route.stops || []).map((ref) => ({ ref, stop: stopById.get(ref.stopId) })).filter(({ stop }) => stop?.coord);
  const stopDistances = routeStops.map(({ ref, stop }) => ({
    ref,
    stop,
    distance: pointToPolylineMeters(stop.coord, lines),
  })).filter((item) => Number.isFinite(item.distance));
  const threshold = routeThreshold(route);

  if (!lines.length) addFinding(route, 'Missing geometry', 'High', 'High', {
    original: JSON.stringify(route.geometry ?? null),
    recommendation: 'Keep route selectable as unmapped; obtain a source-published path before drawing one.',
  });
  for (const coord of badCoords) addFinding(route, 'Invalid coordinate', 'Critical', 'High', { coord: coordText(coord), original: JSON.stringify(coord) });
  for (const line of emptyLines) addFinding(route, 'Empty or unusable component', 'Medium', 'High', { original: JSON.stringify(line) });
  for (const coord of zeroSegments) addFinding(route, 'Duplicate consecutive coordinate', 'Low', 'High', { coord: coordText(coord), original: JSON.stringify(coord), recommendation: 'Remove only if the upstream route relation confirms this is a redundant vertex.' });
  if (duplicateVertices > zeroSegments.length) addFinding(route, 'Repeated coordinate in route geometry', 'Informational', 'High', {
    original: `${duplicateVertices - zeroSegments.length} repeated vertex occurrence(s)`,
    recommendation: 'Review whether the repeated point represents a legitimate loop, shared branch, or redundant vertex.',
  });
  if (duplicateComponents) addFinding(route, 'Duplicate geometry component', 'Medium', 'High', {
    original: `${duplicateComponents} repeated component(s), including reverse-equivalent lines`,
    recommendation: 'Check duplicated relation members and legitimate parallel/direction variants before changing geometry.',
  });
  if (duplicateSegments) addFinding(route, 'Repeated segment (orientation-independent)', 'Medium', 'High', {
    original: `${duplicateSegments} repeated segment occurrence(s)`,
    recommendation: 'Review repeated segments for a legitimate loop or duplicate relation member before editing.',
  });
  for (const gap of separations) addFinding(route, 'Disconnected geometry components', gap.meters > 10 ? 'High' : 'Medium', 'High', {
    coord: `${coordText(lines[gap.i][0])} ↔ ${coordText(lines[gap.j][0])}`,
    distance: gap.meters,
    original: `component ${gap.i + 1} to component ${gap.j + 1}`,
    recommendation: route.mode === 'ferry'
      ? 'Check whether this is a valid port/sea leg or omitted relation geometry; do not join with a straight line.'
      : 'Check upstream relation member order and road connection; do not join without source geometry.',
  });
  for (const item of stopDistances) {
    if (item.distance <= threshold) continue;
    const severity = item.distance > threshold * 2 ? 'High' : 'Medium';
    const row = { route, ref: item.ref, stop: item.stop, distance: item.distance, threshold };
    alignments.push(row);
    addFinding(route, 'Stop to route distance over mode review threshold', severity, 'High', {
      coord: coordText(item.stop.coord), distance: item.distance,
      original: `${item.stop.name || item.stop.id}; ${item.distance.toFixed(1)} m from route; ${threshold} m review threshold`,
      recommendation: route.mode === 'ferry'
        ? 'Verify whether this point is a port entrance, terminal building, or berth; represent a supported walking connection separately.'
        : 'Check stop role and road-side position against the source; retain the original coordinate until confirmed.',
    });
  }
  const longThreshold = route.mode === 'provincial_bus' ? 5000 : route.mode === 'ferry' ? 15000 : 2500;
  if (maxSegment.meters > longThreshold) addFinding(route, 'Long geometry segment needs context review', route.mode === 'ferry' ? 'Informational' : 'Medium', 'Medium', {
    coord: `${coordText(maxSegment.coords[0])} ↔ ${coordText(maxSegment.coords[1])}`,
    distance: maxSegment.meters,
    original: `${maxSegment.meters.toFixed(1)} m single segment`,
    recommendation: route.mode === 'ferry'
      ? 'Treat as an approximate corridor unless the operator publishes a navigational path.'
      : 'Compare with the source relation and road network; sparse geometry alone does not prove a defect.',
  });

  // Self-crossings can be valid loops; record them as informational only.
  let crossingCount = 0;
  for (const line of lines) for (let i = 1; i < line.length; i++) for (let j = i + 2; j < line.length; j++) {
    if (i === 1 && j === line.length - 1 && line[0][0] === line.at(-1)[0] && line[0][1] === line.at(-1)[1]) continue;
    if (segmentDistanceMeters(line[i - 1], line[i], line[j - 1], line[j]) === 0) crossingCount++;
  }
  if (crossingCount) addFinding(route, 'Self-intersection or loop', 'Informational', 'Medium', {
    original: `${crossingCount} non-adjacent segment crossing(s)`,
    recommendation: 'Review against direction and one-way streets; preserve legitimate loops and returns.',
  });

  routeStats.push({ route, components: lines.length, separations: separations.length, maxGap: Math.max(0, ...separations.map((item) => item.meters)), duplicateVertices, duplicateSegments, stopDistances, maxStop: Math.max(0, ...stopDistances.map((item) => item.distance)) });
}

// Emit at least one row per route, including structurally clean records. “No
// structural finding” explicitly does not assert that the service path is true.
const routeHasFinding = new Set(findings.map((finding) => finding.route.id));
for (const stat of routeStats) if (!routeHasFinding.has(stat.route.id)) findings.push({
  route: stat.route,
  issue: 'No structural finding; geographic accuracy unverified',
  severity: 'Informational',
  confidence: 'High for structural checks only',
  coord: '', distance: '', original: 'No structural defect detected by this audit',
  recommendation: 'Independently verify service, road path, direction, and stop roles against current operator or agency sources.',
  status: 'Structurally checked; not independently verified',
});

// Include the existing validator’s field/identity review warnings in the same
// export so the data review is useful to a person doing route-by-route triage.
const validator = JSON.parse(execFileSync(process.execPath, [path.join(root, 'scripts/validate-data.mjs'), '--json'], { encoding: 'utf8' }));
const routesById = new Map(routes.map((route) => [route.id, route]));
const validatorSeverity = {
  'missing-geometry': 'High',
  'missing-endpoint': 'High',
  'missing-code': 'Medium',
  'disconnected-geometry': 'Medium',
  'geometry-jump': 'Medium',
  'direction-pair-gap': 'Medium',
  'repeated-identity': 'Informational',
};
for (const issue of validator.issues.filter((item) => item.severity === 'review')) {
  for (const routeId of String(issue.routeId).split(',')) {
    const route = routesById.get(routeId);
    if (!route) continue;
    addFinding(route, `Existing validator review: ${issue.code}`, validatorSeverity[issue.code] || 'Informational', 'High for the field/rule check; cause may be legitimate', {
      original: issue.detail,
      recommendation: issue.code === 'repeated-identity'
        ? 'Check the paired route directions and source stop order; do not merge direction records automatically.'
        : 'Retain the original data and resolve only with current, attributable transportation evidence.',
      status: 'Open validator review; no source-backed correction made',
    });
  }
}
for (const route of routes) {
  if (!Number.isFinite(route.fare?.amount) && !route.fare?.text) addFinding(route, 'Fare not supplied', 'Informational', 'High for field presence; fare/applicability unverified', {
    original: 'No fare amount or fare text in record',
    recommendation: 'Label fare unavailable; add only an amount and breakdown supported by an authoritative/current source.',
    status: 'Unknown; not treated as zero',
  });
  if (!route.schedule) addFinding(route, 'Schedule metadata not supplied', 'Informational', 'High for field presence; operating status unverified', {
    original: 'No schedule metadata in record',
    recommendation: 'Show schedule unavailable; do not infer service hours from the route geometry.',
    status: 'Unknown; not treated as service unavailable',
  });
}

const headers = ['Route ID', 'Route code', 'Origin', 'Destination', 'Direction', 'Transportation mode', 'Issue type', 'Coordinates', 'Distance from route (m)', 'Severity', 'Confidence', 'Original value', 'Corrected value', 'Supporting source', 'Resolution status', 'Manual review requirement'];
const rows = [headers.join(',')];
for (const finding of findings) {
  const route = finding.route;
  rows.push([
    route.id, route.code, route.from, route.to, route.direction, route.mode,
    finding.issue, finding.coord, Number.isFinite(finding.distance) ? finding.distance.toFixed(1) : '',
    finding.severity, finding.confidence, finding.original, '', route.source?.url || route.source?.urls?.join('; ') || '', finding.status,
    finding.severity === 'Informational' && finding.issue.startsWith('No structural') ? 'Yes; route accuracy not verified' : 'Yes',
  ].map(csv).join(','));
}
fs.writeFileSync(path.join(root, 'ROUTE_DATA_REVIEW.csv'), `${rows.join('\n')}\n`);

const gapRoutes = routeStats.filter((stat) => stat.separations).sort((a, b) => b.maxGap - a.maxGap);
const missing = routeStats.filter((stat) => stat.components === 0);
const totalGaps = routeStats.reduce((sum, stat) => sum + stat.separations, 0);
const stopLines = alignments.sort((a, b) => b.distance - a.distance).map((item) => `| ${item.route.code || '—'} | ${item.route.name} | ${item.stop.name || item.stop.id} | ${coordText(item.stop.coord)} | ${item.distance.toFixed(1)} m | ${item.threshold} m | ${item.distance > item.threshold * 2 ? 'High' : 'Medium'} | Open; position not changed |`);
const stopReport = `# Stop alignment audit\n\n**Dataset:** local public/data/routes.json and stops.json; generated from stored route geometry.\n**Method:** nearest distance to every geometry segment interior, calculated in a local equirectangular projection and reported in meters. This is a geometric proximity check, not proof that a point is an official boarding place.\n\n## Review thresholds\n\n| Mode | Review threshold | Meaning |\n|---|---:|---|\n| Traditional / modern jeepney | 50 m | Screen for wrong side of road, relation mismatch, or nearby pickup-point uncertainty. |\n| City bus | 50 m | Screen for stop/platform mismatch. |\n| Provincial bus | 100 m | Allows a broader terminal access offset. |\n| Ferry | 50 m | Screens stop/route endpoint alignment. Port buildings and berths may be farther apart, so a finding is not proof of a wrong port; check terminal entrance and berth separately. |\n\nThresholds mark records for review; they do not authorize snapping or moving coordinates. No source-backed stop coordinate corrections were made.\n\n## Findings\n\n${alignments.length ? `| Route code | Route | Stop | Stop coordinate (lat, lon) | Distance | Threshold | Severity | Status |\n|---|---|---|---|---:|---:|---|---|\n${stopLines.join('\n')}` : 'No referenced stop exceeded the mode threshold.'}\n\nPotential structural false positives include terminal entrances, road medians, port access points, and stops attached to a related but not identical route variant. See ROUTE_DATA_REVIEW.csv for source URLs and per-finding metadata.\n`;
fs.writeFileSync(path.join(root, 'STOP_ALIGNMENT_AUDIT.md'), stopReport);

const issueFindings = findings.filter((finding) => !finding.issue.startsWith('No structural finding'));
const severityCounts = Object.fromEntries(['Critical', 'High', 'Medium', 'Low', 'Informational'].map((severity) => [severity, issueFindings.filter((finding) => finding.severity === severity).length]));
console.log(`Map data audit: ${routes.length} route records; ${routeStats.filter((stat) => stat.components).length} with usable geometry; ${missing.length} missing geometry; ${routeStats.filter((stat) => stat.components > 1).length} multi-component; ${gapRoutes.length} records with measured separations; ${totalGaps} MST separations; ${alignments.length} stop points over mode thresholds; ${issueFindings.length} findings (Critical ${severityCounts.Critical}, High ${severityCounts.High}, Medium ${severityCounts.Medium}, Low ${severityCounts.Low}, Informational ${severityCounts.Informational}); ${findings.length} CSV rows including structurally clean records.`);
console.log(`Merged ${validator.counts.reviewItems} existing validator rules; missing fares ${routes.filter((route) => !Number.isFinite(route.fare?.amount) && !route.fare?.text).length}; missing schedules ${routes.filter((route) => !route.schedule).length}.`);
console.log(`Wrote ROUTE_DATA_REVIEW.csv and STOP_ALIGNMENT_AUDIT.md; ${routeStats.filter((stat) => stat.components > 0 && !stat.separations).length} geometry-bearing records have no measured separation above 0.1 m (structural result only).`);

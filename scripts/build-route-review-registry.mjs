#!/usr/bin/env node
/** Build a stable, reviewable registry from the prior validator rules and current geometry. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { componentGapMeters } from './lib/geometry-metrics.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const routes = JSON.parse(fs.readFileSync(path.join(root, 'public/data/routes.json'), 'utf8'));
const validate = JSON.parse((await import('node:child_process')).execFileSync(process.execPath, [path.join(root, 'scripts/validate-data.mjs'), '--json'], { encoding: 'utf8' }));
const routeById = new Map(routes.map((route) => [route.id, route]));
const routeByGroup = new Map(routes.map((route) => [route.groupId, route]));
const csv = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
const severityFor = (code) => ({
  'missing-geometry': 'High', 'missing-endpoint': 'High', 'disconnected-geometry': 'Medium',
  'geometry-jump': 'Medium', 'missing-code': 'Low', 'repeated-identity': 'Informational',
  'direction-pair-gap': 'Medium', 'missing-source-url': 'Low',
}[code] || 'Low');
const rows = [];

// Keep all current non-geometry review findings. Their IDs are based on route,
// rule and ordinal, so reruns do not depend on timestamps or report line numbers.
const current = validate.issues.filter((issue) => issue.severity === 'review' && issue.code !== 'disconnected-geometry');
for (const issue of current) {
  const routeId = issue.routeId;
  const route = routeById.get(String(routeId).split(',')[0]) || routeByGroup.get(routeId);
  if (!route) continue;
  rows.push({ routeId, route, code: issue.code, evidence: issue.detail, severity: severityFor(issue.code), status: 'Open', action: 'Review all route IDs listed in this finding against reliable source data; preserve records until evidence supports a correction.', requirement: route.source?.url || 'Authoritative or attributable route evidence required' });
}

// Reconstruct the previous validator's 0.5 km adjacent-array-endpoint findings
// so the registry explains the 168-item baseline rather than silently dropping
// entries when the measurement method is corrected.
for (const route of routes) {
  const lines = (route.geometry || []).filter((line) => Array.isArray(line) && line.length > 1);
  for (let index = 1; index < lines.length; index += 1) {
    const previous = lines[index - 1].at(-1);
    const next = lines[index][0];
    const radians = Math.PI / 180;
    const lat = (previous[1] + next[1]) / 2 * radians;
    const dx = (next[0] - previous[0]) * radians * 6_371_008.8 * Math.cos(lat);
    const dy = (next[1] - previous[1]) * radians * 6_371_008.8;
    const oldEndpointGap = Math.hypot(dx, dy);
    if (oldEndpointGap <= 500) continue;
    const nearestLineGap = componentGapMeters(lines[index - 1], lines[index]);
    const reclassified = nearestLineGap <= 500;
    rows.push({
      routeId: route.id, route, code: 'disconnected-geometry',
      evidence: `Prior array-adjacency warning: line ${index - 1} end to line ${index} start ${oldEndpointGap.toFixed(1)} m; current full-segment minimum ${nearestLineGap.toFixed(1)} m.`,
      severity: 'Medium', status: reclassified ? 'Reclassified: array order/endpoints overstated the gap' : 'Open: components remain more than 500 m apart',
      action: reclassified ? 'Do not connect based on stored adjacency; inspect component ordering and source way connectivity.' : 'Keep the gap visible in data review; correct only with source-backed road/route geometry.',
      requirement: route.source?.url || 'Source way graph or authoritative route geometry required',
    });
  }
}

const occurrences = new Map();
for (const row of rows) {
  const base = `${row.code}|${row.routeId}`;
  const ordinal = (occurrences.get(base) || 0) + 1;
  occurrences.set(base, ordinal);
  row.findingId = `${row.code}:${row.routeId}:${ordinal}`;
}
rows.sort((a, b) => a.findingId.localeCompare(b.findingId));
const header = ['Finding ID', 'Route ID', 'Route code', 'Route name', 'Mode', 'Direction', 'Severity', 'Category', 'Evidence', 'Recommended action', 'Resolution status', 'Verification requirement', 'Source URL'];
const output = [header.map(csv).join(','), ...rows.map((row) => [row.findingId, row.routeId, row.route.code, row.route.name, row.route.mode, row.route.direction, row.severity, row.code, row.evidence, row.action, row.status, row.requirement, row.route.source?.url].map(csv).join(','))].join('\n') + '\n';
fs.writeFileSync(path.join(root, 'ROUTE_REVIEW_REGISTRY.csv'), output);
const reclassified = rows.filter((row) => row.status.startsWith('Reclassified')).length;
console.log(`Review registry: ${rows.length} baseline findings; ${reclassified} prior geometry warnings reclassified; ${rows.length - reclassified} remain open.`);

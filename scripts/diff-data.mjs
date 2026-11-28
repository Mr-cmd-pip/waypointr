#!/usr/bin/env node
/**
 * Summarise what changed in public/data compared with a git revision
 * (default HEAD). Prints Markdown, used as the body of the data-refresh PR.
 *
 *   node scripts/diff-data.mjs [rev]
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const rev = process.argv[2] || 'HEAD';
const load = (f) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'));
const loadOld = (f) => {
  try {
    return JSON.parse(execFileSync('git', ['show', `${rev}:public/data/${f}.json`], { encoding: 'utf8', maxBuffer: 64 << 20 }));
  } catch {
    return [];
  }
};

const label = (r) => `${r.code ? `**${r.code}** ` : ''}${r.name} (${r.mode.replace('_', ' ')}) — [OSM](${r.source.url})`;
const lines = ['## WayPointr data refresh', ''];
const meta = load('meta');
lines.push(`OSM snapshot: \`${meta.osmBaseTimestamp}\``, '');

/** @type {[string, string, (x: any) => string][]} */
const SECTIONS = [
  ['routes', 'id', label],
  ['places', 'id', (p) => `${p.name} (${p.kind.replace('_', ' ')}) — [OSM](${p.source.url})`],
];
for (const [file, key, fmt] of SECTIONS) {
  const now = load(file);
  const old = loadOld(file);
  const oldMap = new Map(old.map((x) => [x[key], x]));
  const nowMap = new Map(now.map((x) => [x[key], x]));
  const added = now.filter((x) => !oldMap.has(x[key]));
  const removed = old.filter((x) => !nowMap.has(x[key]));
  const changed = [];
  if (file === 'routes') {
    for (const r of now) {
      const o = oldMap.get(r.id);
      if (!o) continue;
      const diffs = [];
      if (o.name !== r.name) diffs.push(`name "${o.name}" → "${r.name}"`);
      if (o.stops.length !== r.stops.length) diffs.push(`stops ${o.stops.length} → ${r.stops.length}`);
      if (o.stopsSource !== r.stopsSource) diffs.push(`stops ${o.stopsSource} → ${r.stopsSource}`);
      if (Math.abs(o.lengthKm - r.lengthKm) > 0.2) diffs.push(`length ${o.lengthKm} → ${r.lengthKm} km`);
      if ((o.operator || '') !== (r.operator || '')) diffs.push(`operator "${o.operator || '—'}" → "${r.operator || '—'}"`);
      if (JSON.stringify(o.fare) !== JSON.stringify(r.fare)) diffs.push('fare changed');
      if (JSON.stringify(o.schedule) !== JSON.stringify(r.schedule)) diffs.push('schedule changed');
      if (diffs.length) changed.push(`${label(r)}: ${diffs.join('; ')}`);
    }
  }
  lines.push(`### ${file[0].toUpperCase()}${file.slice(1)}: ${old.length} → ${now.length}`);
  if (added.length) lines.push('', `**Added (${added.length})**`, ...added.map((x) => `- ${fmt(x)}`));
  if (removed.length) lines.push('', `**Removed (${removed.length})**`, ...removed.map((x) => `- ${fmt(x)}`));
  if (changed.length) lines.push('', `**Changed (${changed.length})**`, ...changed.slice(0, 80).map((x) => `- ${x}`), ...(changed.length > 80 ? [`- …and ${changed.length - 80} more`] : []));
  if (!added.length && !removed.length && !changed.length) lines.push('', 'No changes.');
  lines.push('');
}
lines.push('Data © OpenStreetMap contributors (ODbL).');
console.log(lines.join('\n'));

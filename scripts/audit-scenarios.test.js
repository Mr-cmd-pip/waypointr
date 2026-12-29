import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const script = fileURLToPath(new URL('./audit-scenarios.mjs', import.meta.url));
const root = path.resolve(path.dirname(script), '..');
const result = spawnSync(process.execPath, [script, '--json'], { cwd: root, encoding: 'utf8' });
const report = JSON.parse(result.stdout);

describe('Cebu scenario smoke audit', () => {
  it('covers at least 30 distinct commuting and edge-case journeys', () => {
    expect(result.status, result.stderr).toBe(0);
    expect(report.counts.total).toBeGreaterThanOrEqual(30);
    expect(report.scenarios.some((x) => x.from === 'Same place')).toBe(true);
    expect(report.scenarios.some((x) => x.from === 'Unsupported destination' && !x.resolved)).toBe(true);
    expect(report.scenarios.some((x) => x.from === 'Ambiguous “Colon” search')).toBe(true);
  });

  it('keeps the downtown Colon to IT Park candidates local and avoids the Ceres intercity relation', () => {
    const trip = report.scenarios.find((x) => x.from === 'Colon Street' && x.to === 'Cebu IT Park');
    expect(trip.anchors[0]).toBe('Colon Obelisk');
    expect(trip.candidates.length).toBeGreaterThan(0);
    expect(trip.candidates.flatMap((x) => x.rides).map((x) => x.id)).not.toContain('osm-r15029535');
  });
});

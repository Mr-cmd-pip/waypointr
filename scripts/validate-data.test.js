import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const script = fileURLToPath(new URL('./validate-data.mjs', import.meta.url));
const root = path.resolve(path.dirname(script), '..');

describe('transit dataset validation', () => {
  const result = spawnSync(process.execPath, [script, '--json'], { cwd: root, encoding: 'utf8' });
  expect(result.status, result.stderr).toBe(0);
  const report = JSON.parse(result.stdout);
  it('keeps route IDs, coordinates, stop references, fares, and stop ordering valid', () => {
    expect(report.counts.duplicateIds).toBe(0);
    expect(report.counts.invalidCoordinates).toBe(0);
    expect(report.counts.missingStopReferences).toBe(0);
    expect(report.counts.invalidFares).toBe(0);
    expect(report.counts.invalidStopOrders).toBe(0);
  });
  it('does not confuse repeated route labels with duplicate route IDs', () => {
    expect(report.counts.repeatedIdentityKeys).toBeGreaterThan(0);
    expect(report.counts.repeatedIdentityRecords).toBeGreaterThan(report.counts.repeatedIdentityKeys);
    expect(report.counts.duplicateIds).toBe(0);
  });
  it('reports route geometry review candidates without discarding the records', () => {
    expect(report.counts.geometry).toBeGreaterThan(0);
    expect(report.counts.implausibleJumps).toBeGreaterThan(0);
    expect(report.issues.some((x) => x.code === 'geometry-jump')).toBe(true);
  });
});

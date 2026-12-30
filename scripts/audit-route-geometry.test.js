import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

describe('route geometry audit', () => {
  it('reproduces the component-gap baseline and writes a row for every route', () => {
    const output = execFileSync(process.execPath, ['scripts/audit-route-geometry.mjs'], { encoding: 'utf8' });
    expect(output).toMatch(/154 routes; 153 with geometry; 20 records with component separations; 56 separations; 41 >10m; 1 missing geometry; 0 modern-vehicle records/);
    const rows = fs.readFileSync('ROUTE_GEOMETRY_RESULTS.csv', 'utf8').trim().split('\n');
    expect(rows).toHaveLength(155);
    expect(rows[0]).toContain('Maximum stop-to-route distance');
    expect(rows[0]).toContain('Duplicate segments');
    expect(rows.some((row) => row.includes('OceanJet: Cebu'))).toBe(true);
  }, 60_000);

  it('runs the expanded per-record geometry and stop alignment review', () => {
    const output = execFileSync(process.execPath, ['scripts/audit-map-integrity.mjs'], { encoding: 'utf8' });
    expect(output).toMatch(/154 route records; 153 with usable geometry; 1 missing geometry; 27 multi-component; 20 records with measured separations; 56 MST separations; 6 stop points over mode thresholds/);
    const rows = fs.readFileSync('ROUTE_DATA_REVIEW.csv', 'utf8').trim().split('\n');
    expect(rows[0]).toContain('Manual review requirement');
    expect(rows.length).toBeGreaterThan(155);
    const report = fs.readFileSync('STOP_ALIGNMENT_AUDIT.md', 'utf8');
    expect(report).toContain('50 m');
    expect(report).toContain('443.');
  }, 60_000);
});

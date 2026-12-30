import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

describe('route geometry audit', () => {
  it('reproduces the component-gap baseline and writes a row for every route', () => {
    const output = execFileSync(process.execPath, ['scripts/audit-route-geometry.mjs'], { encoding: 'utf8' });
    expect(output).toMatch(/154 routes; 153 with geometry; 20 records with component separations; 57 separations; 41 >10m; 1 missing geometry; 0 modern-vehicle records/);
    const rows = fs.readFileSync('ROUTE_GEOMETRY_RESULTS.csv', 'utf8').trim().split('\n');
    expect(rows).toHaveLength(155);
    expect(rows[0]).toContain('Maximum stop-to-route distance');
    expect(rows[0]).toContain('Duplicate segments');
    expect(rows.some((row) => row.includes('OceanJet: Cebu'))).toBe(true);
  }, 60_000);
});

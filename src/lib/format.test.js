import { describe, it, expect } from 'vitest';
import { peso, pesoRateFmt, formatDate } from './format.js';

describe('format', () => {
  it('formats pesos', () => {
    expect(peso(14)).toBe('₱14');
    expect(peso(28.75)).toBe('₱28.75');
    expect(pesoRateFmt(2)).toBe('₱2.00');
  });
  it('formats dates without timezone drift', () => {
    expect(formatDate('2026-05-01')).toBe('May 1, 2026');
    expect(formatDate(null)).toBe('');
    expect(formatDate('not a date')).toBe('not a date');
  });
});

import { describe, expect, it } from 'vitest';
import { createLocationContext } from './locationContext.js';

describe('createLocationContext', () => {
  it('returns the nearest city and barangay halls inside their existing radii', () => {
    const landmarks = [
      { id: 'c1', name: 'Cebu City Hall', category: 'townhall', coord: [123.902, 10.292] },
      { id: 'c2', name: 'Mandaue City Hall', category: 'townhall', coord: [124.0, 10.34] },
      { id: 'b1', name: 'Barangay Hall', category: 'townhall', coord: [123.901, 10.292] },
      { id: 'other', name: 'Cebu City Hall', category: 'church', coord: [123.901, 10.292] },
    ];
    const context = createLocationContext(landmarks);
    expect(context([123.9, 10.29], 'CIT-U')).toEqual(['near Cebu City Hall', 'near Barangay Hall']);
  });

  it('skips the same-named hall and does not include halls beyond the mode radius', () => {
    const landmarks = [
      { id: 'same', name: 'Cebu City Hall', category: 'townhall', coord: [123.9, 10.3] },
      { id: 'near', name: 'Lapu-Lapu City Hall', category: 'townhall', coord: [123.91, 10.3] },
      { id: 'far', name: 'Danao City Hall', category: 'townhall', coord: [124.0, 10.3] },
      { id: 'barangay-far', name: 'Barangay Hall', category: 'townhall', coord: [123.92, 10.3] },
    ];
    const context = createLocationContext(landmarks);
    expect(context([123.9, 10.3], 'Cebu City Hall')).toEqual(['near Lapu-Lapu City Hall']);
  });

  it('returns no locality hint when there are no eligible town halls nearby', () => {
    const context = createLocationContext([{ id: 'church', name: 'City Hall Church', category: 'church', coord: [123.9, 10.3] }]);
    expect(context([123.9, 10.3], 'CIT-U')).toEqual([]);
  });
});

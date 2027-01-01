import { describe, expect, it } from 'vitest';
import { MinHeap } from './heap.js';

describe('MinHeap indexed decrease-key', () => {
  it('returns values in priority order after decreases without duplicate nodes', () => {
    const heap = new MinHeap(8);
    expect(heap.push(3, 9)).toBe(true);
    expect(heap.push(2, 4)).toBe(true);
    expect(heap.push(5, 7)).toBe(true);
    expect(heap.set(3, 2)).toBe(false); // decrease-key, no extra heap insertion
    expect(heap.set(5, 1)).toBe(false);
    expect(heap.set(2, 8)).toBe(false); // Increasing a known key is ignored; Dijkstra only decreases.
    expect(heap.size).toBe(3);
    expect([heap.pop(), heap.pop(), heap.pop()]).toEqual([
      { val: 5, key: 1 },
      { val: 3, key: 2 },
      { val: 2, key: 4 },
    ]);
    expect(heap.size).toBe(0);
  });

  it('supports nodes inserted after the root has been removed', () => {
    const heap = new MinHeap(4);
    heap.set(1, 1);
    expect(heap.pop()).toEqual({ val: 1, key: 1 });
    heap.set(1, 5);
    heap.set(1, 3);
    expect(heap.pop()).toEqual({ val: 1, key: 3 });
  });
});

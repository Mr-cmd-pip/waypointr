// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLocalStorage } from './useLocalStorage.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('useLocalStorage under storage failures', () => {
  it('keeps in-memory updates when browser storage quota is exhausted', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); });
    const { result } = renderHook(() => useLocalStorage('quota-test', []));
    act(() => result.current[1](['saved in memory']));
    expect(result.current[0]).toEqual(['saved in memory']);
  });

  it('uses the fallback value when local storage cannot be read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('Storage blocked', 'SecurityError'); });
    const { result } = renderHook(() => useLocalStorage('blocked-test', 'memory default'));
    expect(result.current[0]).toBe('memory default');
    act(() => result.current[1]('updated in memory'));
    expect(result.current[0]).toBe('updated in memory');
  });
});

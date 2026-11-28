import { useCallback, useEffect, useState } from 'react';

/**
 * State persisted to localStorage under `waypointr:<key>`, synced across tabs.
 * @template T
 * @param {string} key
 * @param {T} initial
 * @returns {[T, (v: T | ((prev: T) => T)) => void]}
 */
export function useLocalStorage(key, initial) {
  const k = `waypointr:${key}`;
  const read = () => {
    try {
      const v = localStorage.getItem(k);
      return v == null ? initial : JSON.parse(v);
    } catch {
      return initial;
    }
  };
  const [value, setValue] = useState(read);
  const set = useCallback((v) => {
    setValue((prev) => {
      const next = typeof v === 'function' ? v(prev) : v;
      try { localStorage.setItem(k, JSON.stringify(next)); } catch { /* storage blocked: keep in memory */ }
      return next;
    });
  }, [k]);
  useEffect(() => {
    const on = (e) => e.key === k && setValue(read());
    addEventListener('storage', on);
    return () => removeEventListener('storage', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);
  return [value, set];
}

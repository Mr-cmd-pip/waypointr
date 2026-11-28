import { useCallback, useEffect, useState } from 'react';

const KEY = 'waypointr:color-scheme';
const meta = () => document.querySelector('meta[name="color-scheme"]');
const systemDark = () => matchMedia('(prefers-color-scheme: dark)').matches;

/**
 * Two-state theme toggle that follows the system by default.
 * Toggling picks the opposite of what is shown; if that equals the system
 * preference the override is cleared instead of stored.
 * @returns {{scheme:'light'|'dark', toggle:() => void}}
 */
export function useColorScheme() {
  /** @returns {'light'|'dark'} */
  const resolve = () => {
    const c = meta()?.getAttribute('content');
    return c === 'dark' || c === 'light' ? /** @type {'light'|'dark'} */ (c) : systemDark() ? 'dark' : 'light';
  };
  const [scheme, setScheme] = useState(resolve);

  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setScheme(resolve());
    const onStorage = (e) => {
      if (e.key !== KEY) return;
      meta()?.setAttribute('content', e.newValue || 'light dark');
      sync();
    };
    mq.addEventListener('change', sync);
    addEventListener('storage', onStorage);
    return () => { mq.removeEventListener('change', sync); removeEventListener('storage', onStorage); };
  }, []);

  const toggle = useCallback(() => {
    const target = /** @type {'light'|'dark'} */ (resolve() === 'dark' ? 'light' : 'dark');
    const matchesSystem = (target === 'dark') === systemDark();
    try {
      if (matchesSystem) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, target);
    } catch { /* not persisted, still applied */ }
    meta()?.setAttribute('content', matchesSystem ? 'light dark' : target);
    setScheme(target);
  }, []);

  return { scheme, toggle };
}

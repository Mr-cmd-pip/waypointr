import { useCallback, useEffect, useState } from 'react';

const KEY = 'waypointr:color-scheme';
const meta = () => document.querySelector('meta[name="color-scheme"]');
const systemDark = () => matchMedia('(prefers-color-scheme: dark)').matches;

/** Browser-chrome colours; must match --bg in index.css. */
const THEME_COLOR = { light: '#f6f8fa', dark: '#0e1726' };

/**
 * Keep <meta name="theme-color"> in step with the page. The two metas in
 * index.html are media-scoped to the system scheme; a manual override pins
 * both to the chosen scheme, and clearing it restores the media defaults.
 * @param {'light'|'dark'|null} override
 */
export function syncThemeColor(override) {
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) {
    const forDark = (m.getAttribute('media') || '').includes('dark');
    m.setAttribute('content', THEME_COLOR[override || (forDark ? 'dark' : 'light')]);
  }
}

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
    const c = meta()?.getAttribute('content');
    syncThemeColor(c === 'dark' || c === 'light' ? c : null); // apply a stored override on load
    const onStorage = (e) => {
      if (e.key !== KEY) return;
      meta()?.setAttribute('content', e.newValue || 'light dark');
      syncThemeColor(e.newValue === 'dark' || e.newValue === 'light' ? e.newValue : null);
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
    syncThemeColor(matchesSystem ? null : target);
    setScheme(target);
  }, []);

  return { scheme, toggle };
}

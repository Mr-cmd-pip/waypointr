import { useEffect, useState } from 'react';
import { parseHash } from '../lib/router.js';

/** Current hash route; re-renders on navigation. */
export function useHashLocation() {
  const [loc, setLoc] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setLoc(parseHash(location.hash));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return loc;
}

/** @param {string} h */
export const navigate = (h) => { if (location.hash !== h) location.hash = h; };

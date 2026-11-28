import { useEffect, useState } from 'react';
import { getLiveAdapter, onAdapterChange } from '../lib/live/adapter.js';

/**
 * Live positions for a route via the registered adapter.
 * status: 'unavailable' (no feed for this route) | 'connecting' | 'live' | 'error'
 * @param {string|null} routeId
 */
export function useLiveVehicles(routeId) {
  const [adapter, setAdapter] = useState(getLiveAdapter);
  const [state, setState] = useState({ status: 'unavailable', vehicles: /** @type {import('../lib/live/adapter.js').VehiclePosition[]} */ ([]), error: null });
  useEffect(() => onAdapterChange(setAdapter), []);
  useEffect(() => {
    if (!routeId || !adapter.supports(routeId)) {
      setState({ status: 'unavailable', vehicles: [], error: null });
      return undefined;
    }
    setState({ status: 'connecting', vehicles: [], error: null });
    return adapter.subscribe(
      routeId,
      (vehicles) => setState({ status: 'live', vehicles, error: null }),
      (error) => setState((s) => ({ ...s, status: 'error', error })),
    );
  }, [routeId, adapter]);
  return state;
}

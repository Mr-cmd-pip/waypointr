import { useCallback } from 'react';
import { useLocalStorage } from './useLocalStorage.js';

/**
 * @typedef {{id:string, name:string, coord:[number, number], kind:string}} SavedPlace
 */

/** Favourite route groups and saved places, stored in localStorage. */
export function useFavorites() {
  const [routes, setRoutes] = useLocalStorage('fav-routes', /** @type {string[]} */ ([]));
  const [places, setPlaces] = useLocalStorage('fav-places', /** @type {SavedPlace[]} */ ([]));

  const toggleRoute = useCallback((groupId) =>
    setRoutes((list) => (list.includes(groupId) ? list.filter((x) => x !== groupId) : [...list, groupId])), [setRoutes]);

  const togglePlace = useCallback((/** @type {SavedPlace} */ p) =>
    setPlaces((list) => (list.some((x) => x.id === p.id) ? list.filter((x) => x.id !== p.id) : [...list, p])), [setPlaces]);

  return {
    routes, places, toggleRoute, togglePlace,
    isRouteFav: (id) => routes.includes(id),
    isPlaceFav: (id) => places.some((p) => p.id === id),
  };
}

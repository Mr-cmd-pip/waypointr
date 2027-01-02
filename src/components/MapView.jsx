import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import * as maplibregl from 'maplibre-gl';
// Ship MapLibre's worker as a hashed asset (it otherwise resolves next to the
// bundled chunk, where Vite doesn't emit it).
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { MODES, MODE_META, modeColors } from '../lib/modes.js';
import { ModeIcon, modeIconMarkup } from './icons.jsx';
import { kindLabel } from '../hooks/useTransitData.js';
import { href } from '../lib/router.js';
import { isWebGLInitializationError } from '../lib/webgl.js';
import { mapRouteProperties, uniqueMapRouteHits, uniqueStopFeatures } from '../lib/mapRoutes.js';
import { groupScreenMarkers } from '../lib/mapMarkers.js';

/**
 * Basemap: OpenFreeMap vector tiles (OpenStreetMap data, no API key).
 * Swap these URLs for any MapLibre style.
 */
const STYLE = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};
maplibregl.setWorkerUrl(workerUrl);

const CEBU = /** @type {[number, number]} */ ([123.9, 10.32]);
const OSM_CREDIT = 'Transit data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> (ODbL)';
const EMPTY = { type: 'FeatureCollection', features: [] };
const NO_ROUTES = [];
/** Used when the basemap style can't load (offline, blocked): routes still draw. */
const FALLBACK_STYLE = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#e9ebee' } }] };

/**
 * @typedef {Object} MapData
 * @property {import('../data/schema.js').Route[]} routes        background routes
 * @property {{route: import('../data/schema.js').Route, stops: {coord:[number, number], name:string|null, derived:boolean}[]}|null} highlight
 * @property {{kind:'walk'|'local'|'ride'|'gap', mode?:string, coords:[number, number][], label?:string, selected?:boolean}[]} plan
 * @property {{coord:[number, number], role:'board'|'alight', selected?:boolean}[]} planPoints
 * @property {{from?:[number, number]|null, to?:[number, number]|null}} endpoints
 * @property {import('../data/schema.js').Place[]} places
 * @property {import('../lib/live/adapter.js').VehiclePosition[]} vehicles
 */

/**
 * The map. Holds MapLibre imperatively; React only pushes data in.
 * @param {MapData & {
 *   scheme: 'light'|'dark',
 *   picking: 'from'|'to'|null,
 *   fit: {bounds:[number, number, number, number], key:string}|null,
 *   focus: {coord:[number, number], key:string}|null,
 *   padding: {top:number, bottom:number, left:number, right:number},
 *   onRouteClick: (id:string) => void,
 *   onPlaceClick: (id:string) => void,
 *   onMapClick: (coord:[number, number]) => void,
 *   onFailure?: (error:unknown) => void,
 * }} props
 */
export default function MapView(props) {
  const el = useRef(/** @type {HTMLDivElement|null} */ (null));
  const mapRef = useRef(/** @type {maplibregl.Map|null} */ (null));
  const userMoved = useRef(false);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [ready, setReady] = useState(0); // bumps on every style load
  const placeMarkers = useRef(/** @type {maplibregl.Marker[]} */ ([]));
  const allPlaceMarkers = useRef(/** @type {maplibregl.Marker[]} */ ([]));
  const placeClusters = useRef(new Map());
  const placeByMarker = useRef(/** @type {WeakMap<maplibregl.Marker, import('../data/schema.js').Place>} */ (new WeakMap()));
  const endpointMarkers = useRef(/** @type {Record<string, maplibregl.Marker>} */ ({}));
  const routeSourceCache = useRef({ ready: -1, routes: null, updates: 0 });
  const retryStyleRef = useRef(/** @type {null|(()=>void)} */ (null));
  const [failed, setFailed] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const fallbackStyleLoaded = useRef(false);

  /* ---- create map once ---- */
  useEffect(() => {
    /** @type {maplibregl.Map|null} */ let map = null;
    /** @type {ReturnType<typeof setTimeout>|null} */ let fallbackTimer = null;
    /** @type {ReturnType<typeof setTimeout>|null} */ let contextTimer = null;
    let fatalReported = false;
    let styleLoaded = false;
    let markerFrame = 0;
    let resizeObserver = null;
    const reportFailure = (error) => {
      if (fatalReported) return;
      fatalReported = true;
      propsRef.current.onFailure?.(error);
    };
    const onWindowError = (event) => {
      if (isWebGLInitializationError(event.error || event.message)) {
        event.preventDefault();
        reportFailure(event.error || new Error(event.message));
      }
    };
    const onUnhandledRejection = (event) => {
      if (isWebGLInitializationError(event.reason)) {
        event.preventDefault();
        reportFailure(event.reason);
      }
    };
    window.addEventListener('error', onWindowError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    try {
    map = new maplibregl.Map({
      container: /** @type {HTMLDivElement} */ (el.current),
      style: STYLE[propsRef.current.scheme],
      center: CEBU,
      zoom: 11.3,
      minZoom: 6,
      maxZoom: 19,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    mapRef.current = map;
    if (import.meta.env.MODE === 'e2e') {
      Object.assign(window, { __waypointrE2EMap: map });
    }
    if (typeof ResizeObserver !== 'undefined' && el.current) {
      resizeObserver = new ResizeObserver(() => {
        try { map?.resize(); } catch (error) { reportFailure(error); }
      });
      resizeObserver.observe(el.current);
    }
    const syncZoomAttribute = () => {
      el.current?.setAttribute('data-map-zoom', map?.getZoom().toFixed(2) || '');
      const center = map?.getCenter();
      if (center) el.current?.setAttribute('data-map-center', `${center.lng.toFixed(5)},${center.lat.toFixed(5)}`);
    };
    syncZoomAttribute();
    map.on('zoom', syncZoomAttribute);
    map.on('moveend', syncZoomAttribute);
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: OSM_CREDIT }), 'bottom-right');
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false }), 'top-right');
    const canvas = map.getCanvas();
    canvas.setAttribute('aria-label', 'Transit map of Cebu. Use arrow keys to pan and plus or minus to zoom.');
    const onContextLost = (event) => {
      event.preventDefault();
      setContextLost(true);
      if (contextTimer) clearTimeout(contextTimer);
      contextTimer = setTimeout(() => reportFailure(new Error('The map graphics context could not be restored.')), 8000);
    };
    const onContextRestored = () => {
      if (contextTimer) clearTimeout(contextTimer);
      contextTimer = null;
      try {
        map?.resize();
        map?.triggerRepaint();
        setContextLost(false);
      } catch (error) {
        reportFailure(error);
      }
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    map.on('style.load', () => {
      try {
      if (!map) return;
      styleLoaded = true;
      setFailed(fallbackStyleLoaded.current);
      if (fallbackTimer) clearTimeout(fallbackTimer);
      el.current?.setAttribute('data-rendered-route-features', '0');
      addLayers(map);
      el.current?.setAttribute('data-stop-layer-type', String(map.getLayer('hl-stops')?.type || 'missing'));
      setReady((n) => n + 1);
      } catch (error) {
        el.current?.setAttribute('data-map-layer-error', error instanceof Error ? error.message : String(error));
        reportFailure(error);
      }
    });
    const syncRenderedRouteCount = () => {
      const visible = ['hl-line', 'hl-ferry'].filter((id) => map?.getLayer(id));
      try {
        const count = map && visible.length ? map.queryRenderedFeatures({ layers: visible }).length : 0;
        el.current?.setAttribute('data-rendered-route-features', String(count));
      } catch (error) {
        el.current?.setAttribute('data-route-query-error', String(error));
      }
      try {
        const stopLayers = ['hl-stops', 'hl-stops-derived', 'hl-stops-detailed', 'hl-stops-derived-detailed'].filter((id) => map?.getLayer(id));
        const stopsVisible = map && stopLayers.length ? map.queryRenderedFeatures({ layers: stopLayers }).length : 0;
        el.current?.setAttribute('data-rendered-stop-symbols', String(stopsVisible));
      } catch (error) {
        el.current?.setAttribute('data-stop-query-error', String(error));
      }
    };
    map.on('idle', () => {
      const count = Number(el.current?.dataset.mapIdleCount || 0) + 1;
      el.current?.setAttribute('data-map-idle-count', String(count));
      syncRenderedRouteCount();
    });
    // If the basemap style can't load, switch to a blank style so our layers still render.
    const fallback = () => {
      if (styleLoaded) return;
      styleLoaded = true;
      fallbackStyleLoaded.current = true;
      setFailed(true);
      try { map?.setStyle(/** @type {any} */ (FALLBACK_STYLE)); }
      catch (error) { reportFailure(error); }
    };
    retryStyleRef.current = () => {
      if (!map) return;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      styleLoaded = false;
      fallbackStyleLoaded.current = false;
      setFailed(false);
      fallbackTimer = setTimeout(fallback, 2500);
      try { map.setStyle(STYLE[propsRef.current.scheme], { diff: false }); }
      catch (error) { reportFailure(error); }
    };
    // Keep basemap outages bounded without making route search wait on the map.
    // The blank fallback still supports selected-route geometry and controls.
    fallbackTimer = setTimeout(fallback, 2500);
    map.on('error', (e) => {
      const msg = String(e?.error?.message || '');
      if (isWebGLInitializationError(e?.error || msg)) { reportFailure(e.error); return; }
      if (!styleLoaded && (/style|fetch|Failed/i.test(msg) || e?.error?.status)) fallback();
      else if (styleLoaded && (e?.error?.status || /tile|fetch|network/i.test(msg))) setFailed(true);
    });
    const hitLayers = ['routes-hit', 'hl-line'];
    /** Unique route records under a screen point, keyed by stable route ID. */
    const routesAt = (pt, r) => {
      const box = [[pt.x - r, pt.y - r], [pt.x + r, pt.y + r]];
      const features = map.queryRenderedFeatures(/** @type {any} */ (box), { layers: hitLayers.filter((l) => map.getLayer(l)) });
      return uniqueMapRouteHits(features.map((feature) => feature.properties || {}));
    };
    const popup = new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: '260px', className: 'wp-popup' });
    let popupReturnFocus = null;
    popup.on('close', () => {
      const target = popupReturnFocus;
      popupReturnFocus = null;
      if (target?.isConnected) target.focus();
    });
    const hover = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'wp-popup wp-hover', offset: 12 });

    map.on('click', (e) => {
      const p = propsRef.current;
      if (p.picking) {
        p.onMapClick([e.lngLat.lng, e.lngLat.lat]);
        return;
      }
      const hits = routesAt(e.point, 10);
      hover.remove();
      if (hits.length === 1) p.onRouteClick(hits[0].id);
      else if (hits.length > 1) {
        // several lines share this street: let the user choose
        const root = document.createElement('div');
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-label', 'Transit routes at this location');
        const title = document.createElement('p');
        title.className = 'wp-popup-title';
        title.textContent = `${hits.length} matching route${hits.length === 1 ? '' : 's'}`;
        root.appendChild(title);
        const list = document.createElement('div');
        list.className = 'wp-popup-list';
        list.setAttribute('aria-label', 'Routes at this location');
        list.style.maxHeight = 'min(52vh, 320px)';
        list.style.overflowY = 'auto';
        list.style.overscrollBehavior = 'contain';
        for (const h of hits) {
          // a real link, so Cmd/Ctrl/middle-click open the route in a new tab
          const b = document.createElement('a');
          b.href = propsRef.current.routeHref(h.id);
          b.className = 'mode-chip wp-popup-chip';
          b.style.setProperty('--chip-bg', `var(--m-${h.mode}-bg)`);
          b.style.setProperty('--chip-fg', `var(--m-${h.mode}-fg)`);
          const titleText = document.createElement('strong');
          titleText.textContent = h.label || shortName(h.name || 'Transit route');
          const detail = document.createElement('span');
          detail.className = 'wp-popup-route-detail';
          detail.textContent = [h.from && h.to ? `${h.from} → ${h.to}` : h.name, h.direction, h.operator].filter(Boolean).join(' · ');
          b.replaceChildren(titleText, detail);
          b.setAttribute('aria-label', `Show ${h.label || h.name}, ${MODE_META[h.mode]?.label || h.mode}${h.from && h.to ? `, ${h.from} to ${h.to}` : ''}${h.direction ? `, ${h.direction}` : ''}${h.operator ? `, operated by ${h.operator}` : ''}`);
          b.addEventListener('click', () => { popupReturnFocus = null; popup.remove(); });
          list.appendChild(b);
        }
        root.appendChild(list);
        popupReturnFocus = map.getCanvas();
        popup.setLngLat(e.lngLat).setDOMContent(root).addTo(map);
        root.addEventListener('keydown', (event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            popup.remove();
          }
        });
        /** @type {HTMLElement|null} */ (list.querySelector('a'))?.focus();
      }
    });
    map.on('mousemove', (e) => {
      if (propsRef.current.picking) { map.getCanvas().style.cursor = 'crosshair'; hover.remove(); return; }
      const hits = routesAt(e.point, 6);
      map.getCanvas().style.cursor = hits.length ? 'pointer' : '';
      if (!hits.length || popup.isOpen()) { hover.remove(); return; }
      const text = hits.slice(0, 8).map((h) => h.label).join(', ') + (hits.length > 8 ? ` +${hits.length - 8}` : '');
      hover.setLngLat(e.lngLat).setText(text).addTo(map);
    });
    map.getCanvas().addEventListener('mouseleave', () => hover.remove());
    const scheduleMarkerVisibility = () => {
      if (markerFrame) return;
      markerFrame = requestAnimationFrame(() => {
        markerFrame = 0;
        placeMarkers.current = syncViewportMarkers(map, allPlaceMarkers.current, placeMarkers.current);
        updateMarkerVisibility(map, placeMarkers.current, placeClusters.current);
      });
    };
    map.on('move', scheduleMarkerVisibility);
    map.on('moveend', () => {
      scheduleMarkerVisibility();
      syncRenderedRouteCount();
    });
    map.on('resize', scheduleMarkerVisibility);
    map.on('movestart', (e) => { if (e.originalEvent) userMoved.current = true; });
    return () => {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (contextTimer) clearTimeout(contextTimer);
      if (markerFrame) cancelAnimationFrame(markerFrame);
      resizeObserver?.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('error', onWindowError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      if (mapRef.current === map) mapRef.current = null;
      retryStyleRef.current = null;
      if (import.meta.env.MODE === 'e2e' && window.__waypointrE2EMap === map) delete window.__waypointrE2EMap;
      map?.remove();
    };
    } catch (error) {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (contextTimer) clearTimeout(contextTimer);
      resizeObserver?.disconnect();
      window.removeEventListener('error', onWindowError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      try { map?.remove(); } catch { /* partially initialized map */ }
      mapRef.current = null;
      retryStyleRef.current = null;
      reportFailure(error);
      return undefined;
    }
  }, []);

  /* ---- theme ---- */
  const firstScheme = useRef(true);
  useEffect(() => {
    if (firstScheme.current) { firstScheme.current = false; return; }
    // diff:false forces a full reload so 'style.load' fires and our layers are re-added
    retryStyleRef.current?.();
  }, [props.scheme]);

  /* ---- data → sources ---- */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !map.getSource('routes')) return;
    el.current?.setAttribute('data-stop-layer-type', String(map.getLayer('hl-stops')?.type || 'missing'));
    const colors = modeColors();
    map.setPaintProperty('routes-line', 'line-color', colorExpr(colors));
    map.setPaintProperty('routes-ferry', 'line-color', colorExpr(colors));
    const dim = !!(props.highlight || props.plan.length);
    // Overview zoom: fade the network so it reads as texture; full strength on streets.
    // A detail route also exists in `hl`; keeping it in the directory source
    // would paint the same geometry twice and produce a heavier halo/line.
    const fade = dim ? 0 : ['interpolate', ['linear'], ['zoom'], 9, 0.28, 12, 0.5, 14, 0.8];
    map.setPaintProperty('routes-line', 'line-opacity', fade);
    map.setPaintProperty('routes-ferry', 'line-opacity', fade);
    // The selected route has its own `hl` source and layers. Keeping it in the
    // transparent base hit-test source duplicates its geometry on every route
    // selection and can stall WebKit on large route data. Repopulate the base
    // source only when its actual data changes or MapLibre reloads the style.
    const backgroundRoutes = props.highlight ? NO_ROUTES : props.routes;
    const routeCache = routeSourceCache.current;
    if (routeCache.ready !== ready || routeCache.routes !== backgroundRoutes) {
      /** @type {any} */ (map.getSource('routes')).setData(routesFC(backgroundRoutes));
      routeCache.ready = ready;
      routeCache.routes = backgroundRoutes;
      routeCache.updates += 1;
      el.current?.setAttribute('data-route-source-update-count', String(routeCache.updates));
    }

    const hl = props.highlight;
    el.current?.setAttribute('data-selected-route', hl?.route.id || '');
    el.current?.setAttribute('data-selected-route-components', String(hl?.route.geometry.length || 0));
    el.current?.setAttribute('data-selected-route-directional', String(!!hl && hl.route.direction !== 'both'));
    el.current?.setAttribute('data-selected-stop-count', String(hl?.stops.length || 0));
    const stopFeatures = uniqueStopFeatures(hl?.stops);
    el.current?.setAttribute('data-selected-stop-marker-count', String(stopFeatures.length));
    const hlColor = hl ? colors[hl.route.mode] : '#000';
    for (const id of ['hl-line', 'hl-ferry']) map.setPaintProperty(id, 'line-color', hlColor);
    if (map.getLayer('hl-stops')?.type === 'symbol') {
      for (const id of ['hl-stops', 'hl-stops-derived', 'hl-stops-detailed', 'hl-stops-derived-detailed']) {
        if (map.getLayer(id)) map.setPaintProperty(id, 'text-color', hlColor);
      }
    } else if (map.getLayer('hl-stops')) map.setPaintProperty('hl-stops', 'circle-stroke-color', hlColor);
    if (map.getLayer('hl-arrows')) map.setPaintProperty('hl-arrows', 'text-color', hlColor);
    /** @type {any} */ (map.getSource('hl')).setData(hl ? routesFC([hl.route]) : EMPTY);
    /** @type {any} */ (map.getSource('hl-stops')).setData(hl ? {
      type: 'FeatureCollection',
      features: stopFeatures,
    } : EMPTY);

    /** @type {any} */ (map.getSource('plan')).setData({
      type: 'FeatureCollection',
      features: props.plan.map((l) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: l.coords }, properties: { kind: l.kind, mode: l.mode || '', color: l.mode ? colors[l.mode] : '#888', label: l.label || '', selected: !!l.selected, stepFocus: props.plan.some((p) => p.selected) } })),
    });
    /** @type {any} */ (map.getSource('plan-points')).setData({
      type: 'FeatureCollection',
      features: props.planPoints.map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: p.coord }, properties: { role: p.role, selected: !!p.selected } })),
    });
    /** @type {any} */ (map.getSource('vehicles')).setData({
      type: 'FeatureCollection',
      features: props.vehicles.map((v) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: v.coord }, properties: { id: v.vehicleId } })),
    });
  }, [ready, props.routes, props.highlight, props.plan, props.planPoints, props.vehicles, props.scheme]);

  /* ---- terminals & ports as accessible HTML markers ---- */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const clusterFor = (btn) => {
      const ids = (btn.dataset.clusterPlaceIds || '').split('|').filter(Boolean);
      return placeClusters.current.get(btn)
        || placeMarkers.current.filter((candidate) => ids.includes(candidate.getElement().dataset.placeId));
    };
    const showPlaceChooser = (btn, marker) => {
      const group = clusterFor(btn);
      if (!group || group.length < 2) return false;
      const root = document.createElement('div');
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-label', 'Nearby terminals and ports');
      const title = document.createElement('p');
      title.className = 'wp-popup-title';
      title.textContent = `${group.length} nearby locations`;
      root.appendChild(title);
      const list = document.createElement('div');
      list.className = 'wp-popup-list';
      list.setAttribute('aria-label', 'Choose a nearby terminal or port');
      for (const item of group) {
        const place = placeByMarker.current.get(item);
        if (!place) continue;
        const link = document.createElement('a');
        link.href = href('place', place.id);
        link.className = 'mode-chip wp-popup-chip';
        const name = document.createElement('strong');
        name.textContent = place.name;
        const detail = document.createElement('span');
        detail.className = 'wp-popup-route-detail';
        detail.textContent = kindLabel(place.kind);
        link.append(name, detail);
        list.appendChild(link);
      }
      root.appendChild(list);
      let navigating = false;
      list.addEventListener('click', (event) => {
        if (event.target instanceof Element && event.target.closest('a')) navigating = true;
      });
      const chooser = new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: 'min(320px, calc(100vw - 24px))', className: 'wp-popup' })
        .setLngLat(marker.getLngLat()).setDOMContent(root).addTo(map);
      btn.setAttribute('aria-expanded', 'true');
      chooser.on('close', () => {
        btn.setAttribute('aria-expanded', 'false');
        if (!navigating && btn.isConnected) btn.focus();
      });
      root.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          chooser.remove();
        }
      });
      list.querySelector('a')?.focus();
      return true;
    };
    allPlaceMarkers.current.forEach((m) => m.remove());
    placeMarkers.current = [];
    allPlaceMarkers.current = props.places.map((p) => {
      // links (not buttons): they navigate, and support Cmd/Ctrl/middle-click
      const btn = document.createElement('a');
      const ferry = p.kind === 'ferry_terminal' || p.kind === 'port';
      btn.href = href('place', p.id);
      btn.className = 'wp-marker';
      btn.dataset.featured = String(!!p.featured);
      btn.dataset.placeId = p.id;
      btn.dataset.priority = String(p.featured ? 3 : (p.kind === 'port' || p.kind === 'ferry_terminal' ? 2 : 1));
      btn.setAttribute('aria-label', `${p.name}, ${kindLabel(p.kind)}`);
      btn.dataset.originalLabel = `${p.name}, ${kindLabel(p.kind)}`;
      btn.title = p.name;
      btn.innerHTML = `<span style="display:grid;place-items:center;width:${p.featured ? 30 : 24}px;height:${p.featured ? 30 : 24}px;border-radius:${ferry ? '50%' : '7px'};background:var(--bg);color:${ferry ? 'var(--m-ferry)' : 'var(--fg)'};border:2px solid currentColor;box-shadow:0 1px 3px rgb(0 0 0/.25)">${ferry ? modeIconMarkup.ferry : modeIconMarkup.bus}</span>`;
      // Keep marker DOM unattached until it is near the visible map. The
      // directory can include terminals hundreds of kilometres away; mounting
      // every one at startup causes avoidable style/layout work.
      // Transit icons are geographic pins: keep their anchor and visual size
      // fixed as zoom changes. MapLibre moves the marker only as its coordinate
      // is reprojected by the camera; collision handling may hide nearby pins,
      // but never offsets one to a different location.
      const marker = new maplibregl.Marker({ element: btn, anchor: 'center' }).setLngLat(p.coord);
      placeByMarker.current.set(marker, p);
      btn.addEventListener('click', (event) => {
        event.stopPropagation(); // do not also trigger a route hit test
        // Keyboard-activated links can report a non-zero synthetic button in
        // Firefox; only modified activations should bypass the chooser.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (clusterFor(btn).length > 1) {
          event.preventDefault();
          showPlaceChooser(btn, marker);
        }
      });
      btn.addEventListener('keydown', (event) => {
        if ((event.key === 'Enter' || event.key === ' ') && clusterFor(btn).length > 1) {
          event.preventDefault();
          showPlaceChooser(btn, marker);
        }
      });
      btn.addEventListener('focus', () => { btn.style.zIndex = '20'; });
      btn.addEventListener('blur', () => { btn.style.zIndex = '1'; });
      return marker;
    });
    el.current?.setAttribute('data-place-marker-total', String(allPlaceMarkers.current.length));
    placeMarkers.current = syncViewportMarkers(map, allPlaceMarkers.current, placeMarkers.current);
    updateMarkerVisibility(map, placeMarkers.current, placeClusters.current);
  }, [props.places]);

  /* ---- origin / destination ---- */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const role of /** @type {const} */ (['from', 'to'])) {
      const c = props.endpoints[role];
      const existing = endpointMarkers.current[role];
      if (!c) { existing?.remove(); delete endpointMarkers.current[role]; continue; }
      if (existing) { existing.setLngLat(c); continue; }
      const div = document.createElement('div');
      div.setAttribute('aria-hidden', 'true');
      div.innerHTML = `<span style="display:grid;place-items:center;width:28px;height:28px;border-radius:50%;font:700 13px/1 var(--font-sans);color:#fff;background:${role === 'from' ? '#16213e' : '#c8102e'};border:3px solid #fff;box-shadow:0 1px 4px rgb(0 0 0/.35)">${role === 'from' ? 'A' : 'B'}</span>`;
      endpointMarkers.current[role] = new maplibregl.Marker({ element: div, anchor: 'center' }).setLngLat(c).addTo(map);
    }
  }, [props.endpoints.from, props.endpoints.to]);

  /* ---- camera ---- */
  // Refit when the fit target changes, and again when the bottom sheet's height
  // settles (on first load it measures after the fit), unless the user has
  // panned or zoomed since.
  useEffect(() => { userMoved.current = false; }, [props.fit?.key]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !props.fit || userMoved.current) return;
    const [a, b, c, d] = props.fit.bounds;
    map.fitBounds([[a, b], [c, d]], { padding: pad(props.padding), maxZoom: 15.5, duration: reduceMotion() ? 0 : 700 });
  }, [props.fit?.key, props.padding.bottom]);

  const fitSelection = () => {
    const map = mapRef.current;
    const bounds = propsRef.current.fit?.bounds;
    if (!map || !bounds) return;
    userMoved.current = false;
    const [a, b, c, d] = bounds;
    map.fitBounds([[a, b], [c, d]], { padding: pad(propsRef.current.padding), maxZoom: 15.5, duration: reduceMotion() ? 0 : 500 });
  };

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !props.focus) return;
    map.easeTo({ center: props.focus.coord, zoom: Math.max(map.getZoom(), 15.5), padding: pad(props.padding), duration: reduceMotion() ? 0 : 500 });
  }, [props.focus?.key]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const source = map.getSource('focus-stop');
    source?.setData(props.focus ? {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: props.focus.coord }, properties: {} }],
    } : EMPTY);
  }, [ready, props.focus?.key]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={el}
        className="h-full w-full"
        data-map-ready={String(ready > 0)}
        data-highlight-route={props.highlight?.route.id || ''}
        data-highlight-component-count={String(props.highlight?.route.geometry.length || 0)}
        data-highlight-directional={String(!!props.highlight && props.highlight.route.direction !== 'both')}
        data-route-source-update-count="0"
      />
      <Legend />
      {(props.highlight || props.plan.length > 0) && (
        <button type="button" aria-label="Fit route" onClick={fitSelection}
          style={{ bottom: `${Math.max(80, props.padding.bottom + 16)}px` }}
          className="absolute right-4 z-[1] grid min-h-11 min-w-11 place-items-center rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm font-medium text-[var(--fg)] shadow-md hover:bg-[var(--bg-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]">
          Fit route
        </button>
      )}
      {failed && (
        <div role="status" aria-live="polite" className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs shadow">
          <span>Map tiles unavailable</span>
          <button type="button" className="min-h-9 rounded-md border border-[var(--border)] px-2 font-semibold" onClick={() => retryStyleRef.current?.()}>Retry map</button>
          <span className="sr-only">Route browsing and trip planning remain available.</span>
        </div>
      )}
      {contextLost && (
        <p role="status" className="absolute top-14 left-1/2 -translate-x-1/2 rounded-lg bg-[var(--bg)] px-3 py-2 text-sm shadow">
          Map paused while graphics recover…
        </p>
      )}
    </div>
  );
}

/** Mode legend: icon + label + line sample (ferry dashed), so colour is never the only cue. */
function Legend() {
  const [open, setOpen] = useState(false);
  return (
    <div className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-[max(0.75rem,env(safe-area-inset-left))] z-[1] max-w-[13rem] rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex min-h-10 w-full items-center justify-between gap-3 px-3 font-medium">
        Legend <span aria-hidden className="text-[var(--fg-muted)]">{open ? '–' : '+'}</span>
      </button>
      {open && (
        <ul className="space-y-1.5 px-3 pb-3">
          {MODES.map((m) => (
            <li key={m} className="flex items-center gap-2">
              <svg width="26" height="8" aria-hidden="true"><line x1="1" y1="4" x2="25" y2="4" stroke={`var(--m-${m})`} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={m === 'ferry' ? '5 4' : undefined} /></svg>
              <ModeIcon mode={m} size={15} className="text-[var(--fg-muted)]" />
              <span>{MODE_META[m].label}</span>
            </li>
          ))}
          <li className="flex items-center gap-2 pt-1 text-[var(--fg-muted)]"><span className="grid size-[18px] place-items-center rounded-[5px] border-2 border-[var(--fg)]" aria-hidden /> Bus terminal</li>
          <li className="flex items-center gap-2 text-[var(--fg-muted)]"><span className="grid size-[18px] place-items-center rounded-full border-2 border-[var(--m-ferry)]" aria-hidden /> Port / ferry terminal</li>
        </ul>
      )}
    </div>
  );
}

MapView.propTypes = {
  scheme: PropTypes.oneOf(['light', 'dark']).isRequired,
  routes: PropTypes.array.isRequired,
  highlight: PropTypes.object,
  plan: PropTypes.array.isRequired,
  planPoints: PropTypes.array.isRequired,
  endpoints: PropTypes.object.isRequired,
  places: PropTypes.array.isRequired,
  vehicles: PropTypes.array.isRequired,
  picking: PropTypes.oneOf(['from', 'to', null]),
  fit: PropTypes.object,
  focus: PropTypes.object,
  padding: PropTypes.object.isRequired,
  onRouteClick: PropTypes.func.isRequired,
  onPlaceClick: PropTypes.func.isRequired,
  routeHref: PropTypes.func.isRequired,
  onMapClick: PropTypes.func.isRequired,
  onFailure: PropTypes.func,
};

/* ------------------------------------------------------------------ */

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad = (p) => ({ top: p.top + 40, bottom: p.bottom + 40, left: p.left + 40, right: p.right + 60 });

function colorExpr(colors) {
  return ['match', ['get', 'mode'], ...Object.entries(colors).flat(), '#888'];
}

/** @param {import('../data/schema.js').Route[]} routes */
function routesFC(routes) {
  return {
    type: 'FeatureCollection',
    features: routes.map((r) => ({
      type: 'Feature',
      geometry: { type: 'MultiLineString', coordinates: r.geometry },
      properties: mapRouteProperties(r),
    })),
  };
}

/** Mount only markers inside a generously padded screen-space viewport. */
function syncViewportMarkers(map, allMarkers, mountedMarkers) {
  const canvas = map.getCanvas();
  const margin = 320;
  const mounted = new Set(mountedMarkers);
  const next = [];
  for (const marker of allMarkers) {
    const point = map.project(marker.getLngLat());
    const visible = point.x >= -margin && point.y >= -margin
      && point.x <= canvas.clientWidth + margin && point.y <= canvas.clientHeight + margin;
    if (visible) {
      if (!mounted.has(marker)) marker.addTo(map);
      next.push(marker);
    } else if (mounted.has(marker)) marker.remove();
  }
  return next;
}

function updateMarkerVisibility(map, markers, clusterMap) {
  const z = map.getZoom();
  const markerCollisionRadius = 33;
  const candidates = [];
  const canvas = map.getCanvas();
  clusterMap.clear();
  for (const m of markers) {
    const el = m.getElement();
    const threshold = el.dataset.featured === 'true' ? 9 : 11;
    const show = z >= threshold;
    const fadeStart = threshold + 0.35;
    const fadeEnd = threshold + 1.5;
    const opacity = Math.max(0, Math.min(1, (z - fadeStart) / (fadeEnd - fadeStart)));
    el.style.opacity = String(opacity);
    el.style.pointerEvents = 'none';
    el.setAttribute('aria-hidden', 'true');
    el.style.transition = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'none' : 'opacity 120ms ease-out';
    el.style.visibility = show ? 'visible' : 'hidden';
    el.tabIndex = -1;
    if (show && opacity >= 0.5) {
      const pt = map.project(m.getLngLat());
      if (pt.x >= -markerCollisionRadius && pt.y >= -markerCollisionRadius && pt.x <= canvas.clientWidth + markerCollisionRadius && pt.y <= canvas.clientHeight + markerCollisionRadius) {
        candidates.push({ id: el.dataset.placeId, marker: m, point: pt, priority: Number(el.dataset.priority) || 0 });
      }
    }
  }

  const groups = groupScreenMarkers(candidates, markerCollisionRadius);
  let collisionGroups = 0;
  let hiddenCollisions = 0;
  for (const group of groups) {
    const [primary, ...overlapping] = group;
    const primaryElement = primary.marker.getElement();
    if (group.length > 1) {
      collisionGroups += 1;
      clusterMap.set(primaryElement, group.map((item) => item.marker));
    }
    for (const item of group) {
      const el = item.marker.getElement();
      const isPrimary = item === primary;
      const badge = el.querySelector('.wp-marker-count');
      if (isPrimary) {
        el.dataset.colliding = String(group.length > 1);
        el.dataset.clusterSize = String(group.length);
        el.style.visibility = 'visible';
        el.style.pointerEvents = 'auto';
        el.setAttribute('aria-hidden', 'false');
        el.tabIndex = 0;
        if (group.length > 1) {
          el.dataset.clusterPlaceIds = group.map((item) => item.marker.getElement().dataset.placeId).join('|');
          const label = `${group.length} nearby transit locations. Activate to choose a terminal or port.`;
          el.setAttribute('aria-label', label);
          el.title = label;
          el.setAttribute('aria-haspopup', 'dialog');
          if (badge) badge.textContent = String(group.length);
          else {
            const count = document.createElement('span');
            count.className = 'wp-marker-count';
            count.setAttribute('aria-hidden', 'true');
            count.textContent = String(group.length);
            el.appendChild(count);
          }
        } else {
          delete el.dataset.clusterPlaceIds;
          el.setAttribute('aria-label', el.dataset.originalLabel);
          el.title = el.dataset.originalLabel.split(',')[0];
          el.removeAttribute('aria-haspopup');
          badge?.remove();
        }
      } else {
        hiddenCollisions += 1;
        el.dataset.colliding = 'true';
        el.dataset.clusterSize = String(group.length);
        delete el.dataset.clusterPlaceIds;
        el.style.visibility = 'hidden';
        el.style.pointerEvents = 'none';
        el.setAttribute('aria-hidden', 'true');
        el.removeAttribute('aria-haspopup');
        el.tabIndex = -1;
        badge?.remove();
      }
    }
    if (overlapping.length && primaryElement.matches(':focus')) primaryElement.style.zIndex = '20';
    else primaryElement.style.zIndex = '1';
  }

  const container = map.getContainer();
  container.dataset.placeMarkerMountedCount = String(markers.length);
  container.dataset.placeMarkerVisibleCount = String(candidates.length - hiddenCollisions);
  container.dataset.placeMarkerClusterCount = String(collisionGroups);
  container.dataset.placeMarkerHiddenCollisionCount = String(hiddenCollisions);
}

/** Our layers, re-added after every style change. @param {maplibregl.Map} map */
function addLayers(map) {
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#fff';
  const casing = resolve(bg);
  const font = ['Noto Sans Regular'];
  const hasGlyphs = !!map.getStyle().glyphs; // the offline fallback style has none
  for (const id of ['routes', 'hl', 'hl-stops', 'focus-stop', 'plan', 'plan-points', 'vehicles']) map.addSource(id, { type: 'geojson', data: EMPTY, tolerance: 0.2, maxzoom: 19, buffer: 128 });
  const w = (stops) => ['interpolate', ['linear'], ['zoom'], ...stops.flat()];
  const selectedWidth = w([[6, 2.6], [8, 3], [11, 4], [14, 5], [16, 6], [19, 7.6]]);
  const casingWidth = w([[6, 5.5], [8, 6], [11, 7], [14, 8], [16, 9], [19, 10.5]]);
  const ferryWidth = w([[6, 1.8], [8, 2], [11, 2.7], [14, 3.4], [16, 4.1], [19, 5.2]]);
  const selectedFerryWidth = w([[6, 2], [8, 2.3], [11, 3], [14, 3.8], [16, 4.5], [19, 5.8]]);

  map.addLayer({ id: 'routes-line', type: 'line', source: 'routes', filter: ['!=', ['get', 'mode'], 'ferry'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-width': w([[6, 0.8], [9, 1.2], [12, 1.8], [16, 3], [19, 4]]), 'line-opacity': 0.75 } });
  map.addLayer({ id: 'routes-ferry', type: 'line', source: 'routes', filter: ['==', ['get', 'mode'], 'ferry'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-width': ferryWidth, 'line-dasharray': [2, 1.5], 'line-opacity': 0.85 } });
  if (hasGlyphs) map.addLayer({ id: 'routes-codes', type: 'symbol', source: 'routes', minzoom: 12.5, layout: { 'symbol-placement': 'line', 'symbol-spacing': ['interpolate', ['linear'], ['zoom'], 12.5, 420, 16, 320, 19, 260], 'text-field': ['get', 'code'], 'text-font': font, 'text-size': w([[12.5, 10], [16, 11], [19, 12]]), 'text-padding': 4, 'text-allow-overlap': false, 'text-ignore-placement': false }, paint: { 'text-opacity': w([[12.5, 0], [13.5, 0.72], [15, 1]]), 'text-color': resolve('var(--fg)'), 'text-halo-color': casing, 'text-halo-width': 2 } });
  map.addLayer({ id: 'routes-hit', type: 'line', source: 'routes', paint: { 'line-width': 14, 'line-opacity': 0 } });

  map.addLayer({ id: 'hl-casing', type: 'line', source: 'hl', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': casing, 'line-width': casingWidth } });
  map.addLayer({ id: 'hl-line', type: 'line', source: 'hl', filter: ['!=', ['get', 'mode'], 'ferry'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-width': selectedWidth } });
  map.addLayer({ id: 'hl-ferry', type: 'line', source: 'hl', filter: ['==', ['get', 'mode'], 'ferry'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-width': selectedFerryWidth, 'line-dasharray': [2, 1.5] } });
  if (hasGlyphs) map.addLayer({ id: 'hl-arrows', type: 'symbol', source: 'hl', filter: ['==', ['get', 'directional'], true], layout: { 'symbol-placement': 'line', 'symbol-spacing': ['interpolate', ['linear'], ['zoom'], 6, 190, 12, 145, 16, 105, 19, 82], 'text-field': '›', 'text-font': font, 'text-size': w([[6, 13], [12, 17], [16, 21], [19, 24]]), 'text-keep-upright': false, 'text-allow-overlap': true }, paint: { 'text-halo-color': casing, 'text-halo-width': 1.5 } });
  // Render boarding points as collision-aware symbols. Circle layers draw every
  // point even when many derived pickups share a few screen pixels (notably 12L).
  // Symbol placement keeps their source coordinates exact while decluttering.
  if (hasGlyphs) {
    map.addLayer({ id: 'hl-stops', type: 'symbol', source: 'hl-stops', maxzoom: 16, filter: ['!', ['get', 'derived']], layout: {
      'text-field': '●',
      'text-font': font,
      'text-size': w([[6, 9], [10, 10], [14, 12], [19, 16]]),
      'text-padding': 3,
      'text-allow-overlap': false,
      'text-ignore-placement': false,
    }, paint: {
      'text-color': resolve('var(--fg)'),
      'text-halo-color': casing,
      'text-halo-width': 1.8,
    } });
    map.addLayer({ id: 'hl-stops-derived', type: 'symbol', source: 'hl-stops', maxzoom: 16, filter: ['==', ['get', 'derived'], true], layout: {
      'text-field': '·',
      'text-font': font,
      'text-size': w([[6, 9], [10, 10], [14, 12], [19, 16]]),
      'text-padding': 3,
      'text-allow-overlap': false,
      'text-ignore-placement': false,
    }, paint: {
      'text-opacity': w([[6, 0.42], [11, 0.58], [16, 0.82], [19, 1]]),
      'text-color': resolve('var(--fg)'),
      'text-halo-color': casing,
      'text-halo-width': 1.8,
    } });
    // At street zoom, prioritize selected route stops over basemap text. The
    // source deduplicates exact coordinates first, so allowing overlap here
    // cannot multiply repeated pickup records (12L has 53 records/43 points).
    map.addLayer({ id: 'hl-stops-detailed', type: 'symbol', source: 'hl-stops', minzoom: 16, filter: ['!', ['get', 'derived']], layout: {
      'text-field': '●', 'text-font': font, 'text-size': w([[16, 13], [19, 16]]),
      'text-padding': 3, 'text-allow-overlap': false, 'text-ignore-placement': false,
      'symbol-sort-key': ['case', ['get', 'derived'], 1, 0],
    }, paint: { 'text-color': resolve('var(--fg)'), 'text-halo-color': casing, 'text-halo-width': 1.8 } });
    map.addLayer({ id: 'hl-stops-derived-detailed', type: 'symbol', source: 'hl-stops', minzoom: 16, filter: ['==', ['get', 'derived'], true], layout: {
      'text-field': '·', 'text-font': font, 'text-size': w([[16, 13], [19, 16]]),
      'text-padding': 3, 'text-allow-overlap': false, 'text-ignore-placement': false,
      'symbol-sort-key': ['case', ['get', 'derived'], 1, 0],
    }, paint: { 'text-opacity': w([[16, 0.82], [19, 1]]), 'text-color': resolve('var(--fg)'), 'text-halo-color': casing, 'text-halo-width': 1.8 } });
  }
  else map.addLayer({ id: 'hl-stops', type: 'circle', source: 'hl-stops', paint: {
    'circle-radius': ['case', ['get', 'derived'], 2.6, 4.5],
    'circle-color': casing,
    'circle-stroke-width': ['case', ['get', 'derived'], 1.5, 2.5],
    'circle-stroke-color': resolve('var(--fg)'),
  } });
  if (hasGlyphs) map.addLayer({ id: 'hl-stop-labels', type: 'symbol', source: 'hl-stops', minzoom: 13, filter: ['all', ['!', ['get', 'derived']], ['!=', ['get', 'name'], '']], layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': w([[13, 10], [16, 12], [19, 14]]), 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-opacity': w([[13, 0.35], [14, 0.8], [15, 1]]), 'text-color': resolve('var(--fg)'), 'text-halo-color': casing, 'text-halo-width': 1.5 } });

  map.addLayer({ id: 'focus-stop-marker', type: 'circle', source: 'focus-stop', paint: {
    'circle-radius': w([[6, 6], [12, 8], [16, 10], [19, 12]]),
    'circle-color': '#f2b705',
    'circle-stroke-color': '#172033',
    'circle-stroke-width': 3,
  } });

  const stepOpacity = ['case', ['get', 'stepFocus'], ['case', ['get', 'selected'], 1, 0.32], 1];
  map.addLayer({ id: 'plan-casing', type: 'line', source: 'plan', filter: ['==', ['get', 'kind'], 'ride'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': casing, 'line-width': casingWidth, 'line-opacity': stepOpacity } });
  map.addLayer({ id: 'plan-ride', type: 'line', source: 'plan', filter: ['all', ['==', ['get', 'kind'], 'ride'], ['!=', ['get', 'mode'], 'ferry']], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': ['case', ['get', 'selected'], ['+', selectedWidth, 2], selectedWidth], 'line-opacity': stepOpacity } });
  map.addLayer({ id: 'plan-ferry', type: 'line', source: 'plan', filter: ['==', ['get', 'mode'], 'ferry'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': ['case', ['get', 'selected'], ['+', selectedFerryWidth, 2], selectedFerryWidth], 'line-opacity': stepOpacity, 'line-dasharray': [2, 1.5] } });
  // sections where OSM has no route line: thin dotted, clearly not a road path
  map.addLayer({ id: 'plan-gap', type: 'line', source: 'plan', filter: ['==', ['get', 'kind'], 'gap'], layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 2.5, 'line-opacity': ['*', stepOpacity, 0.8], 'line-dasharray': [0.1, 2.2] } });
  map.addLayer({ id: 'plan-walk', type: 'line', source: 'plan', filter: ['==', ['get', 'kind'], 'walk'], layout: { 'line-cap': 'round' }, paint: { 'line-color': resolve('var(--fg-muted)'), 'line-width': ['case', ['get', 'selected'], 5, 3.5], 'line-opacity': stepOpacity, 'line-dasharray': [0.1, 1.8] } });
  // local transport (not mapped): straight connector, longer dashes than walking
  map.addLayer({ id: 'plan-local', type: 'line', source: 'plan', filter: ['==', ['get', 'kind'], 'local'], layout: { 'line-cap': 'butt' }, paint: { 'line-color': resolve('var(--fg)'), 'line-width': ['case', ['get', 'selected'], 5, 3], 'line-opacity': ['*', stepOpacity, 0.75], 'line-dasharray': [3, 2] } });
  if (hasGlyphs) map.addLayer({ id: 'plan-labels', type: 'symbol', source: 'plan', filter: ['==', ['get', 'kind'], 'ride'], layout: { 'symbol-placement': 'line-center', 'text-field': ['get', 'label'], 'text-font': font, 'text-size': 13 }, paint: { 'text-color': resolve('var(--fg)'), 'text-halo-color': casing, 'text-halo-width': 2 } });
  map.addLayer({ id: 'plan-points', type: 'circle', source: 'plan-points', paint: { 'circle-radius': ['case', ['get', 'selected'], 9, 6], 'circle-color': casing, 'circle-stroke-width': ['case', ['get', 'selected'], 4, 3], 'circle-stroke-color': resolve('var(--fg)') } });
  map.addLayer({ id: 'vehicles', type: 'circle', source: 'vehicles', paint: { 'circle-radius': 7, 'circle-color': '#c8102e', 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' } });
}

function resolve(value) {
  const s = document.createElement('span');
  s.style.color = value;
  document.body.appendChild(s);
  const c = getComputedStyle(s).color;
  s.remove();
  return c;
}

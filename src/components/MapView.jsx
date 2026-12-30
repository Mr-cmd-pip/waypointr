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
/** Used when the basemap style can't load (offline, blocked): routes still draw. */
const FALLBACK_STYLE = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#e9ebee' } }] };

/**
 * @typedef {Object} MapData
 * @property {import('../data/schema.js').Route[]} routes        background routes
 * @property {{route: import('../data/schema.js').Route, stops: {coord:[number, number], name:string|null, derived:boolean}[]}|null} highlight
 * @property {{kind:'walk'|'local'|'ride'|'gap', mode?:string, coords:[number, number][], label?:string}[]} plan
 * @property {{coord:[number, number], role:'board'|'alight'}[]} planPoints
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
  const endpointMarkers = useRef(/** @type {Record<string, maplibregl.Marker>} */ ({}));
  const [failed, setFailed] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  /* ---- create map once ---- */
  useEffect(() => {
    /** @type {maplibregl.Map|null} */ let map = null;
    /** @type {ReturnType<typeof setTimeout>|null} */ let fallbackTimer = null;
    /** @type {ReturnType<typeof setTimeout>|null} */ let contextTimer = null;
    let fatalReported = false;
    let styleLoaded = false;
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
      if (fallbackTimer) clearTimeout(fallbackTimer);
      el.current?.setAttribute('data-rendered-route-features', '0');
      addLayers(map);
      setReady((n) => n + 1);
      } catch (error) { reportFailure(error); }
    });
    const syncRenderedRouteCount = () => {
      try {
        const visible = ['hl-line', 'hl-ferry'].filter((id) => map?.getLayer(id));
        const count = map && visible.length ? map.queryRenderedFeatures({ layers: visible }).length : 0;
        el.current?.setAttribute('data-rendered-route-features', String(count));
      } catch { /* render telemetry is advisory and must never affect the map */ }
    };
    map.on('idle', syncRenderedRouteCount);
    map.on('moveend', syncRenderedRouteCount);
    // If the basemap style can't load, switch to a blank style so our layers still render.
    const fallback = () => {
      if (styleLoaded) return;
      styleLoaded = true;
      setFailed(true);
      try { map?.setStyle(/** @type {any} */ (FALLBACK_STYLE)); }
      catch (error) { reportFailure(error); }
    };
    fallbackTimer = setTimeout(fallback, 8000);
    map.on('error', (e) => {
      const msg = String(e?.error?.message || '');
      if (isWebGLInitializationError(e?.error || msg)) { reportFailure(e.error); return; }
      if (!styleLoaded && (/style|fetch|Failed/i.test(msg) || e?.error?.status)) fallback();
      else if (styleLoaded && (e?.error?.status || /tile|fetch|network/i.test(msg))) setFailed(true);
    });
    map.once('remove', () => clearTimeout(timer));

    const hitLayers = ['routes-hit', 'hl-line'];
    /** Unique routes under a screen point, as {id, label, mode}. */
    const routesAt = (pt, r) => {
      const box = [[pt.x - r, pt.y - r], [pt.x + r, pt.y + r]];
      const seen = new Map();
      for (const f of map.queryRenderedFeatures(/** @type {any} */ (box), { layers: hitLayers.filter((l) => map.getLayer(l)) })) {
        const id = String(f.properties.id);
        if (!seen.has(id)) seen.set(id, { id, label: f.properties.label, mode: f.properties.mode });
      }
      // one entry per line (both directions share a label)
      const byLabel = new Map();
      for (const v of seen.values()) if (!byLabel.has(v.label)) byLabel.set(v.label, v);
      return [...byLabel.values()];
    };
    const popup = new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: '260px', className: 'wp-popup' });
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
        root.innerHTML = `<p class="wp-popup-title">${hits.length} routes here</p>`;
        const list = document.createElement('div');
        list.className = 'wp-popup-list';
        for (const h of hits.slice(0, 12)) {
          // a real link, so Cmd/Ctrl/middle-click open the route in a new tab
          const b = document.createElement('a');
          b.href = propsRef.current.routeHref(h.id);
          b.className = 'mode-chip wp-popup-chip';
          b.style.setProperty('--chip-bg', `var(--m-${h.mode}-bg)`);
          b.style.setProperty('--chip-fg', `var(--m-${h.mode}-fg)`);
          b.textContent = h.label;
          b.setAttribute('aria-label', `Show route ${h.label} (${MODE_META[h.mode].label})`);
          b.addEventListener('click', () => popup.remove());
          list.appendChild(b);
        }
        root.appendChild(list);
        if (hits.length > 12) {
          const more = document.createElement('p');
          more.className = 'wp-popup-title';
          more.style.margin = '8px 0 0';
          more.textContent = `+${hits.length - 12} more. Zoom in to narrow down.`;
          root.appendChild(more);
        }
        popup.setLngLat(e.lngLat).setDOMContent(root).addTo(map);
        /** @type {HTMLElement|null} */ (list.querySelector('button'))?.focus();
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
    map.on('zoomend', () => updateMarkerVisibility(map, placeMarkers.current));
    map.on('movestart', (e) => { if (e.originalEvent) userMoved.current = true; });
    return () => {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (contextTimer) clearTimeout(contextTimer);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('error', onWindowError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      if (mapRef.current === map) mapRef.current = null;
      map?.remove();
    };
    } catch (error) {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (contextTimer) clearTimeout(contextTimer);
      window.removeEventListener('error', onWindowError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      try { map?.remove(); } catch { /* partially initialized map */ }
      mapRef.current = null;
      reportFailure(error);
      return undefined;
    }
  }, []);

  /* ---- theme ---- */
  const firstScheme = useRef(true);
  useEffect(() => {
    if (firstScheme.current) { firstScheme.current = false; return; }
    // diff:false forces a full reload so 'style.load' fires and our layers are re-added
    mapRef.current?.setStyle(STYLE[props.scheme], { diff: false });
  }, [props.scheme]);

  /* ---- data → sources ---- */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !map.getSource('routes')) return;
    const colors = modeColors();
    map.setPaintProperty('routes-line', 'line-color', colorExpr(colors));
    map.setPaintProperty('routes-ferry', 'line-color', colorExpr(colors));
    const dim = !!(props.highlight || props.plan.length);
    // Overview zoom: fade the network so it reads as texture; full strength on streets.
    const fade = dim ? 0.18 : ['interpolate', ['linear'], ['zoom'], 9, 0.28, 12, 0.5, 14, 0.8];
    map.setPaintProperty('routes-line', 'line-opacity', fade);
    map.setPaintProperty('routes-ferry', 'line-opacity', fade);
    /** @type {any} */ (map.getSource('routes')).setData(routesFC(props.routes));

    const hl = props.highlight;
    el.current?.setAttribute('data-selected-route', hl?.route.id || '');
    el.current?.setAttribute('data-selected-route-components', String(hl?.route.geometry.length || 0));
    const hlColor = hl ? colors[hl.route.mode] : '#000';
    for (const id of ['hl-line', 'hl-ferry']) map.setPaintProperty(id, 'line-color', hlColor);
    map.setPaintProperty('hl-stops', 'circle-stroke-color', hlColor);
    if (map.getLayer('hl-arrows')) map.setPaintProperty('hl-arrows', 'text-color', hlColor);
    /** @type {any} */ (map.getSource('hl')).setData(hl ? routesFC([hl.route]) : EMPTY);
    /** @type {any} */ (map.getSource('hl-stops')).setData(hl ? {
      type: 'FeatureCollection',
      features: hl.stops.map((s) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: s.coord }, properties: { name: s.name || '', derived: s.derived } })),
    } : EMPTY);

    /** @type {any} */ (map.getSource('plan')).setData({
      type: 'FeatureCollection',
      features: props.plan.map((l) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: l.coords }, properties: { kind: l.kind, mode: l.mode || '', color: l.mode ? colors[l.mode] : '#888', label: l.label || '' } })),
    });
    /** @type {any} */ (map.getSource('plan-points')).setData({
      type: 'FeatureCollection',
      features: props.planPoints.map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: p.coord }, properties: { role: p.role } })),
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
    placeMarkers.current.forEach((m) => m.remove());
    placeMarkers.current = props.places.map((p) => {
      // links (not buttons): they navigate, and support Cmd/Ctrl/middle-click
      const btn = document.createElement('a');
      const ferry = p.kind === 'ferry_terminal' || p.kind === 'port';
      btn.href = href('place', p.id);
      btn.className = 'wp-marker';
      btn.dataset.featured = String(!!p.featured);
      btn.setAttribute('aria-label', `${p.name}, ${kindLabel(p.kind)}`);
      btn.title = p.name;
      btn.innerHTML = `<span style="display:grid;place-items:center;width:${p.featured ? 30 : 24}px;height:${p.featured ? 30 : 24}px;border-radius:${ferry ? '50%' : '7px'};background:var(--bg);color:${ferry ? 'var(--m-ferry)' : 'var(--fg)'};border:2px solid currentColor;box-shadow:0 1px 3px rgb(0 0 0/.25)">${ferry ? modeIconMarkup.ferry : modeIconMarkup.bus}</span>`;
      btn.addEventListener('click', (e) => e.stopPropagation()); // don't also trigger a map click
      return new maplibregl.Marker({ element: btn }).setLngLat(p.coord).addTo(map);
    });
    updateMarkerVisibility(map, placeMarkers.current);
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
      endpointMarkers.current[role] = new maplibregl.Marker({ element: div }).setLngLat(c).addTo(map);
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

  return (
    <div className="relative h-full w-full">
      <div ref={el} className="h-full w-full" />
      <Legend />
      {(props.highlight || props.plan.length > 0) && (
        <button type="button" aria-label="Fit route" onClick={fitSelection}
          style={{ bottom: `${Math.max(80, props.padding.bottom + 16)}px` }}
          className="absolute right-4 z-[1] grid min-h-11 min-w-11 place-items-center rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm font-medium text-[var(--fg)] shadow-md hover:bg-[var(--bg-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]">
          Fit route
        </button>
      )}
      {failed && (
        <p role="status" className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 rounded-lg bg-[var(--bg)] px-3 py-2 text-sm shadow">
          Map tiles are unavailable. Route information remains available.
        </p>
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
  const [open, setOpen] = useState(() => matchMedia('(min-width: 900px)').matches);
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
      properties: { id: r.id, mode: r.mode, code: r.code || '', label: r.code || shortName(r.name) },
    })),
  };
}

/** "Ceres Liner: Cebu City → Maya via Bagay" → "Ceres Liner" */
const shortName = (n) => (n.split(/[:(]/)[0].trim() || n).slice(0, 24);

function updateMarkerVisibility(map, markers) {
  const z = map.getZoom();
  const SIZE = 30; // marker size in px; a marker that would overlap a kept one is hidden so every target is fully clickable
  const kept = [];
  // featured places first, so they win a collision
  const order = [...markers].sort((a, b) => (b.getElement().dataset.featured === 'true') - (a.getElement().dataset.featured === 'true'));
  for (const m of order) {
    const el = m.getElement();
    let show = el.dataset.featured === 'true' ? z >= 10 : z >= 12.5;
    if (show) {
      const pt = map.project(m.getLngLat());
      show = !kept.some((k) => Math.abs(k.x - pt.x) < SIZE && Math.abs(k.y - pt.y) < SIZE);
      if (show) kept.push(pt);
    }
    el.style.visibility = show ? 'visible' : 'hidden';
    el.tabIndex = show ? 0 : -1;
  }
}

/** Our layers, re-added after every style change. @param {maplibregl.Map} map */
function addLayers(map) {
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#fff';
  const casing = resolve(bg);
  const font = ['Noto Sans Regular'];
  const hasGlyphs = !!map.getStyle().glyphs; // the offline fallback style has none
  for (const id of ['routes', 'hl', 'hl-stops', 'plan', 'plan-points', 'vehicles']) map.addSource(id, { type: 'geojson', data: EMPTY, tolerance: 0.2, maxzoom: 19, buffer: 128 });
  const w = (stops) => ['interpolate', ['linear'], ['zoom'], ...stops.flat()];
  const selectedWidth = w([[6, 2.6], [8, 3], [11, 4], [14, 5], [16, 6], [19, 7.6]]);
  const casingWidth = w([[6, 5.5], [8, 6], [11, 7], [14, 8], [16, 9], [19, 10.5]]);
  const ferryWidth = w([[6, 1.8], [8, 2], [11, 2.7], [14, 3.4], [16, 4.1], [19, 5.2]]);
  const selectedFerryWidth = w([[6, 2], [8, 2.3], [11, 3], [14, 3.8], [16, 4.5], [19, 5.8]]);

  map.addLayer({ id: 'routes-line', type: 'line', source: 'routes', filter: ['!=', ['get', 'mode'], 'ferry'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-width': w([[6, 0.8], [9, 1.2], [12, 1.8], [16, 3], [19, 4]]), 'line-opacity': 0.75 } });
  map.addLayer({ id: 'routes-ferry', type: 'line', source: 'routes', filter: ['==', ['get', 'mode'], 'ferry'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-width': ferryWidth, 'line-dasharray': [2, 1.5], 'line-opacity': 0.85 } });
  if (hasGlyphs) map.addLayer({ id: 'routes-codes', type: 'symbol', source: 'routes', minzoom: 13.5, layout: { 'symbol-placement': 'line', 'symbol-spacing': 320, 'text-field': ['get', 'code'], 'text-font': font, 'text-size': 11, 'text-padding': 4 }, paint: { 'text-color': resolve('var(--fg)'), 'text-halo-color': casing, 'text-halo-width': 2 } });
  map.addLayer({ id: 'routes-hit', type: 'line', source: 'routes', paint: { 'line-width': 14, 'line-opacity': 0 } });

  map.addLayer({ id: 'hl-casing', type: 'line', source: 'hl', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': casing, 'line-width': casingWidth } });
  map.addLayer({ id: 'hl-line', type: 'line', source: 'hl', filter: ['!=', ['get', 'mode'], 'ferry'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-width': selectedWidth } });
  map.addLayer({ id: 'hl-ferry', type: 'line', source: 'hl', filter: ['==', ['get', 'mode'], 'ferry'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-width': selectedFerryWidth, 'line-dasharray': [2, 1.5] } });
  if (hasGlyphs) map.addLayer({ id: 'hl-arrows', type: 'symbol', source: 'hl', layout: { 'symbol-placement': 'line', 'symbol-spacing': 90, 'text-field': '›', 'text-font': font, 'text-size': 22, 'text-keep-upright': false, 'text-allow-overlap': true }, paint: { 'text-halo-color': casing, 'text-halo-width': 1.5 } });
  map.addLayer({ id: 'hl-stops', type: 'circle', source: 'hl-stops', paint: {
    'circle-radius': ['case', ['get', 'derived'], 2.6, 4.5],
    'circle-color': casing,
    'circle-stroke-width': ['case', ['get', 'derived'], 1.5, 2.5],
  } });
  if (hasGlyphs) map.addLayer({ id: 'hl-stop-labels', type: 'symbol', source: 'hl-stops', minzoom: 14, filter: ['!', ['get', 'derived']], layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 12, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': resolve('var(--fg)'), 'text-halo-color': casing, 'text-halo-width': 1.5 } });

  map.addLayer({ id: 'plan-casing', type: 'line', source: 'plan', filter: ['==', ['get', 'kind'], 'ride'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': casing, 'line-width': casingWidth } });
  map.addLayer({ id: 'plan-ride', type: 'line', source: 'plan', filter: ['all', ['==', ['get', 'kind'], 'ride'], ['!=', ['get', 'mode'], 'ferry']], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': selectedWidth } });
  map.addLayer({ id: 'plan-ferry', type: 'line', source: 'plan', filter: ['==', ['get', 'mode'], 'ferry'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': selectedFerryWidth, 'line-dasharray': [2, 1.5] } });
  // sections where OSM has no route line: thin dotted, clearly not a road path
  map.addLayer({ id: 'plan-gap', type: 'line', source: 'plan', filter: ['==', ['get', 'kind'], 'gap'], layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 2.5, 'line-opacity': 0.8, 'line-dasharray': [0.1, 2.2] } });
  map.addLayer({ id: 'plan-walk', type: 'line', source: 'plan', filter: ['==', ['get', 'kind'], 'walk'], layout: { 'line-cap': 'round' }, paint: { 'line-color': resolve('var(--fg-muted)'), 'line-width': 3.5, 'line-dasharray': [0.1, 1.8] } });
  // local transport (not mapped): straight connector, longer dashes than walking
  map.addLayer({ id: 'plan-local', type: 'line', source: 'plan', filter: ['==', ['get', 'kind'], 'local'], layout: { 'line-cap': 'butt' }, paint: { 'line-color': resolve('var(--fg)'), 'line-width': 3, 'line-opacity': 0.75, 'line-dasharray': [3, 2] } });
  if (hasGlyphs) map.addLayer({ id: 'plan-labels', type: 'symbol', source: 'plan', filter: ['==', ['get', 'kind'], 'ride'], layout: { 'symbol-placement': 'line-center', 'text-field': ['get', 'label'], 'text-font': font, 'text-size': 13 }, paint: { 'text-color': resolve('var(--fg)'), 'text-halo-color': casing, 'text-halo-width': 2 } });
  map.addLayer({ id: 'plan-points', type: 'circle', source: 'plan-points', paint: { 'circle-radius': 6, 'circle-color': casing, 'circle-stroke-width': 3, 'circle-stroke-color': resolve('var(--fg)') } });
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

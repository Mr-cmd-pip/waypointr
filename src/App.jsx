import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import MapErrorBoundary from './components/MapErrorBoundary.jsx';
import { hasWebGL2, isWebGLInitializationError } from './lib/webgl.js';
// MapLibre (~300 kB gzip) loads after the panel renders, so lists and search appear first.
const MapView = lazy(() => import('./components/MapView.jsx'));
import BottomSheet from './components/BottomSheet.jsx';
import RouteBrowser from './components/RouteBrowser.jsx';
const RouteDetail = lazy(() => import('./components/RouteDetail.jsx'));
const TripPlanner = lazy(() => import('./components/TripPlanner.jsx'));
const PlacesList = lazy(() => import('./components/Places.jsx').then((module) => ({ default: module.PlacesList })));
const PlaceDetail = lazy(() => import('./components/Places.jsx').then((module) => ({ default: module.PlaceDetail })));
const SavedView = lazy(() => import('./components/Places.jsx').then((module) => ({ default: module.SavedView })));
import { Brand, Footer, SectionNav, ThemeToggle } from './components/Chrome.jsx';
import { Icon } from './components/icons.jsx';
import { SkeletonList } from './components/ui.jsx';
import { useTransitData } from './hooks/useTransitData.js';
import { useHashLocation, navigate } from './hooks/useHashLocation.js';
import { useColorScheme } from './hooks/useColorScheme.js';
import { useMediaQuery } from './hooks/useMediaQuery.js';
import { useFavorites } from './hooks/useFavorites.js';
import { useLiveVehicles } from './hooks/useLiveVehicles.js';
import { useServiceWorkerUpdate } from './hooks/useServiceWorkerUpdate.js';
import { href, encodePoint, decodePoint } from './lib/router.js';
import { directionVariants, resolveVariant, orderedStops, legPieces, boundsOf } from './lib/routeView.js';

/** Metro Cebu (Talisay – Liloan – Mactan), the default view. */
const METRO_CEBU = /** @type {[number, number, number, number]} */ ([123.84, 10.24, 124.0, 10.40]);

const TAB_OF = { routes: 'routes', route: 'routes', plan: 'plan', places: 'places', place: 'places', saved: 'saved' };

export default function App() {
  const { data, error } = useTransitData();
  const loc = useHashLocation();
  const { scheme, toggle } = useColorScheme();
  const desktop = useMediaQuery('(min-width: 900px)');
  const favs = useFavorites();
  const appUpdate = useServiceWorkerUpdate();

  // Route search and filters: local state for responsive typing, mirrored into the URL
  const [query, setQuery] = useState(() => (loc.view === 'routes' ? loc.params.get('q') || '' : ''));
  const [modes, setModes] = useState(/** @type {() => Set<string>} */ (() => new Set(loc.view === 'routes' ? (loc.params.get('modes') || '').split(',').filter(Boolean) : [])));
  const [snap, setSnap] = useState(/** @type {'peek'|'half'|'full'} */ ('half'));
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sheetH, setSheetH] = useState(0);
  const [picking, setPicking] = useState(/** @type {'from'|'to'|null} */ (null));
  const [focus, setFocus] = useState(/** @type {{coord:[number, number], key:string}|null} */ (null));
  const [locateError, setLocateError] = useState(/** @type {string|null} */ (null));
  const [result, setResult] = useState(/** @type {{status:'idle'|'loading'|'done'|'error',options:import('./lib/routing/planner.js').TripOption[],error?:string}} */ ({ status: 'idle', options: [] }));
  const [selectedStep, setSelectedStep] = useState(null);
  const [mapState, setMapState] = useState(() => hasWebGL2()
    ? { status: 'loading', message: '' }
    : { status: 'unavailable', message: 'This browser or device does not provide WebGL2.' });
  const [mapAttempt, setMapAttempt] = useState(0);

  const view = TAB_OF[loc.view] ? loc.view : 'routes';
  const tab = TAB_OF[view];
  const selectedRouteParam = loc.params.get('r') || '';
  const reverseRouteParam = loc.params.get('rev') || '';

  // Keep the route list's search and filters in the URL (replace, not push, so typing
  // doesn't flood history) so reloads and shared links restore them.
  useEffect(() => {
    if (view !== 'routes') return;
    const h = href('routes', null, { q: query.trim() || null, modes: modes.size ? [...modes].join(',') : null });
    if (location.hash !== h && !(h === '#/' && !location.hash)) history.replaceState(history.state, '', h);
  }, [view, query, modes]);

  /* ---------- route detail ---------- */
  const group = view === 'route' && data ? data.groupById.get(loc.id) : null;
  const variants = useMemo(() => (group && data ? directionVariants(group.routes, data.stopById) : []), [group, data]);
  const variant = useMemo(() => {
    const key = `${loc.params.get('r') || ''}${loc.params.get('rev') ? '~rev' : ''}`;
    return resolveVariant(variants, key);
  }, [variants, loc.params]);
  const live = useLiveVehicles(variant?.route.id || null);

  /* ---------- place detail ---------- */
  const place = view === 'place' && data ? data.placeById.get(loc.id) : null;

  /* ---------- trip plan (state lives in the URL) ---------- */
  const planFrom = useMemo(() => decodePoint(loc.params.get('from')), [loc.params]);
  const planTo = useMemo(() => decodePoint(loc.params.get('to')), [loc.params]);
  const planModes = useMemo(() => (loc.params.get('modes') || '').split(',').filter(Boolean), [loc.params]);
  const rawWalk = loc.params.get('walk');
  const planWalking = ['minimum', 'balanced', 'extended'].includes(rawWalk) ? rawWalk : 'balanced';
  const planAt = loc.params.get('at'); // local "YYYY-MM-DDTHH:MM", absent = leave now
  const setPlan = useCallback((patch) => {
    const cur = { from: planFrom, to: planTo, modes: planModes, at: planAt, walk: planWalking, ...patch };
    navigate(href('plan', null, {
      from: cur.from ? encodePoint(cur.from.coord, cur.from.name) : null,
      to: cur.to ? encodePoint(cur.to.coord, cur.to.name) : null,
      modes: cur.modes.length ? cur.modes.join(',') : null,
      at: cur.at || null,
      walk: cur.walk === 'balanced' ? null : cur.walk,
    }));
  }, [planFrom, planTo, planModes, planAt, planWalking]);

  const selected = Math.max(0, Number(loc.params.get('opt')) || 0);
  const setSelected = useCallback((i) => {
    const p = new URLSearchParams(loc.params);
    if (i) p.set('opt', String(i)); else p.delete('opt');
    const qs = p.toString();
    location.replace(`#/plan${qs ? `?${qs}` : ''}`);
  }, [loc.params]);

  const planKey = view === 'plan' && planFrom && planTo ? `${loc.params.get('from')}|${loc.params.get('to')}|${planModes.join(',')}|${planAt || 'now'}|${planWalking}` : '';
  useEffect(() => {
    if (!planKey || !data) { setResult({ status: 'idle', options: [] }); return undefined; }
    setResult({ status: 'loading', options: [] });
    setSelectedStep(null);
    // Let the planner chunk and route panel load before graph construction/search.
    let cancelled = false;
    const t = setTimeout(() => {
      Promise.all([import('./lib/routing/planner.js'), import('./lib/timezone.js'), data.getGraph()])
        .then(([{ planTrip }, { parseManilaInput }, graph]) => {
          if (cancelled) return;
          const departAt = planAt ? parseManilaInput(planAt) || new Date() : new Date();
          const options = planTrip(graph, planFrom, planTo, { modes: planModes, departAt, walkingPreference: planWalking });
          setResult({ status: 'done', options });
          if (!desktop && options.length) setSnap('half');
        })
        .catch((failure) => {
          if (!cancelled) setResult({ status: 'error', options: [], error: failure instanceof Error ? failure.message : 'Journey tools could not be loaded.' });
        });
    }, 30);
    return () => { cancelled = true; clearTimeout(t); };
  }, [planKey, data]);

  const option = result.options[selected] || null;

  const onPlanStepSelect = useCallback((stepIndex) => {
    const leg = result.options[selected]?.legs[stepIndex];
    setSelectedStep(stepIndex);
    if (!leg) return;
    const coord = [
      (leg.from.coord[0] + leg.to.coord[0]) / 2,
      (leg.from.coord[1] + leg.to.coord[1]) / 2,
    ];
    setFocus({ coord, key: `step:${selected}:${stepIndex}:${Date.now()}` });
  }, [result.options, selected]);

  /* ---------- map inputs ---------- */
  const mapRoutes = useMemo(() => {
    if (!data) return [];
    // Route browsing should keep the base map unobstructed. Geometry appears only
    // for an explicitly opened route or a selected trip option (below).
    if (view === 'route' && variant && variant.status !== 'unmapped') return [variant.route];
    return [];
  }, [data, view, variant]);

  const highlight = useMemo(() => {
    if (!variant || !data || variant.status === 'unmapped') return null;
    const r = variant.route;
    const route = variant.reversed ? { ...r, geometry: r.geometry.map((l) => l.slice().reverse()).reverse() } : r;
    return { route, stops: orderedStops(r, variant.reversed, data.stopById).map((s) => s.stop) };
  }, [variant, data]);

  const planLines = useMemo(() => {
    if (!option || !data) return { lines: [], points: [] };
    const lines = [];
    const points = [];
    for (const [stepIndex, l] of option.legs.entries()) {
      const selected = stepIndex === selectedStep;
      if (l.type === 'walk') lines.push({ kind: 'walk', coords: [l.from.coord, l.to.coord], selected });
      else if (l.type === 'local') {
        lines.push({ kind: 'local', coords: [l.from.coord, l.to.coord], selected });
        points.push({ coord: l.from.coord, role: 'board', selected }, { coord: l.to.coord, role: 'alight', selected });
      } else {
        const r = data.routeById.get(l.routeId);
        if (!l.assumed) for (const p of legPieces(r, l, data.stopById)) lines.push({ kind: p.kind, mode: r.mode, coords: p.coords, label: p.kind === 'ride' ? r.code || '' : '', selected });
        points.push({ coord: l.from.coord, role: 'board', selected }, { coord: l.to.coord, role: 'alight', selected });
      }
    }
    return { lines, points };
  }, [option, data, selectedStep]);

  const fit = useMemo(() => {
    if (highlight) return { bounds: highlight.route.bbox, key: `r:${variant.key}` };
    if (place) return { bounds: [place.coord[0] - 0.012, place.coord[1] - 0.012, place.coord[0] + 0.012, place.coord[1] + 0.012], key: `p:${place.id}` };
    if (view === 'plan' && (planLines.lines.length || planLines.points.length)) return { bounds: boundsOf([...planLines.lines.map((l) => l.coords), planLines.points.map((p) => p.coord)]), key: `o:${planKey}:${selected}` };
    if (view === 'plan' && (planFrom || planTo)) {
      const pts = [planFrom?.coord, planTo?.coord].filter(Boolean);
      const b = boundsOf([pts]);
      return b && { bounds: [b[0] - 0.005, b[1] - 0.005, b[2] + 0.005, b[3] + 0.005], key: `e:${pts.flat().join(',')}` };
    }
    if (view === 'routes') return { bounds: METRO_CEBU, key: 'home' };
    return null;
  }, [highlight, variant, place, view, planLines, planKey, selected, planFrom, planTo]);

  /* ---------- mobile sheet behaviour ---------- */
  useEffect(() => {
    if (desktop) return;
    if (view === 'route' || view === 'place') setSnap('half');
  }, [view, loc.id, desktop]);
  useEffect(() => { if (picking && !desktop) setSnap('peek'); }, [picking, desktop]);
  useEffect(() => {
    if (!picking) return undefined;
    const esc = (e) => e.key === 'Escape' && setPicking(null);
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [picking]);

  // New panel pages should start at their heading, even if the previous route
  // or itinerary had been scrolled near its end.
  useEffect(() => {
    const panel = document.getElementById('panel');
    const scroller = panel && panel.scrollHeight > panel.clientHeight ? panel : panel?.parentElement;
    if (scroller) scroller.scrollTop = 0;
  }, [view, loc.id, selectedRouteParam, reverseRouteParam]);

  /* ---------- handlers ---------- */
  const onRouteClick = useCallback((id) => {
    const r = data?.routeById.get(id);
    if (r) navigate(href('route', r.groupId, { r: r.id }));
  }, [data]);
  const onPlaceClick = useCallback((id) => navigate(href('place', id)), []);
  const clearMapSelection = useCallback(() => {
    setPicking(null);
    setFocus(null);
    setResult({ status: 'idle', options: [] });
    navigate(href('routes'));
  }, []);
  /** Link target for a route id (map chooser links support Cmd/middle-click). */
  const routeHref = useCallback((id) => {
    const r = data?.routeById.get(id);
    return r ? href('route', r.groupId, { r: r.id }) : href('routes');
  }, [data]);
  const onMapClick = useCallback((coord) => {
    if (!picking) return;
    setPlan({ [picking]: { coord, name: 'Dropped pin' } });
    setPicking(null);
    if (!desktop) setSnap('half');
  }, [picking, setPlan, desktop]);
  const onLocate = useCallback((which) => {
    setLocateError(null);
    if (!navigator.geolocation) { setLocateError('Location is not available in this browser.'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => setPlan({ [which]: { coord: [pos.coords.longitude, pos.coords.latitude], name: 'My location' } }),
      () => setLocateError('Couldn’t get your location. Check location permissions, or pick a point on the map.'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, [setPlan]);
  const failMap = useCallback((error) => {
    setPicking(null);
    setMapState({
      status: 'unavailable',
      message: isWebGLInitializationError(error)
        ? 'The map could not start because WebGL2 is unavailable.'
        : 'The map could not initialize. Your route and trip planning tools are still available.',
    });
  }, []);
  const retryMap = useCallback(() => {
    if (!hasWebGL2()) {
      setMapState({ status: 'unavailable', message: 'WebGL2 is still unavailable in this browser.' });
      return;
    }
    setMapState({ status: 'loading', message: '' });
    setMapAttempt((n) => n + 1);
  }, []);
  const continueWithoutMap = useCallback(() => {
    setPicking(null);
    setMapState({ status: 'disabled', message: '' });
  }, []);
  const onFocus = useCallback((coord) => {
    setFocus({ coord, key: `${coord.join(',')}:${Date.now()}` });
    if (!desktop) setSnap('half');
  }, [desktop]);

  /* ---------- panel content ---------- */
  let content;
  if (error) {
    content = (
      <div role="alert" className="rounded-xl border border-[var(--border)] p-4">
        <p className="font-semibold">Couldn’t load route data.</p>
        <p className="mt-1 text-sm text-[var(--fg-muted)]">{error.message}</p>
        <button type="button" onClick={() => location.reload()} className="mt-3 min-h-11 rounded-lg bg-[var(--fg)] px-4 font-medium text-[var(--bg)]">Try again</button>
      </div>
    );
  } else if (view === 'route') {
    content = !data ? <SkeletonList /> : group && variant ? (
      <RouteDetail data={data} group={group} variants={variants} variant={variant} onFocus={onFocus} favs={favs} />
    ) : <NotFound what="route" back={href('routes')} />;
  } else if (view === 'place') {
    content = !data ? <SkeletonList /> : place ? <PlaceDetail data={data} place={place} favs={favs} /> : <NotFound what="place" back={href('places')} />;
  } else if (view === 'plan') {
    content = (
      <TripPlanner data={data} from={planFrom} to={planTo} modes={planModes}
        onFrom={(v) => setPlan({ from: v })} onTo={(v) => setPlan({ to: v })}
        onSwap={() => setPlan({ from: planTo, to: planFrom })} onModes={(m) => setPlan({ modes: m })}
        departAt={planAt} onDepart={(v) => setPlan({ at: v })}
        walkingPreference={planWalking} onWalkingPreference={(v) => setPlan({ walk: v })}
        selectedStep={selectedStep} onStepSelect={onPlanStepSelect}
        picking={picking} onPick={setPicking} onLocate={onLocate}
        canPickOnMap={mapState.status !== 'unavailable' && mapState.status !== 'disabled'}
        result={result} selected={selected} onSelect={(i) => { setSelected(i); setSelectedStep(null); setFocus(null); }} favs={favs} locateError={locateError} />
    );
  } else if (view === 'places') content = <PlacesList data={data} />;
  else if (view === 'saved') content = <SavedView data={data} favs={favs} />;
  else content = <RouteBrowser data={data} query={query} modes={modes} onQuery={setQuery} onModes={setModes} favs={favs} />;

  const mapFallback = <MapUnavailable message={mapState.message} disabled={mapState.status === 'disabled'} onRetry={retryMap} onContinue={continueWithoutMap} />;
  const map = mapState.status === 'unavailable' || mapState.status === 'disabled' ? mapFallback : (
    <MapErrorBoundary key={mapAttempt} fallback={mapFallback} onFailure={failMap}>
    <Suspense fallback={<div role="status" className="skeleton h-full w-full rounded-none"><span className="sr-only">Loading map…</span></div>}>
    <MapView
      scheme={scheme}
      routes={mapRoutes}
      highlight={highlight}
      plan={planLines.lines}
      planPoints={planLines.points}
      endpoints={{ from: view === 'plan' ? planFrom?.coord : null, to: view === 'plan' ? planTo?.coord : null }}
      places={data?.places || []}
      vehicles={live.vehicles}
      picking={picking}
      fit={fit}
      focus={focus}
      padding={desktop ? { top: 0, bottom: 0, left: 0, right: 0 } : { top: 0, bottom: sheetH, left: 0, right: 0 }}
      onRouteClick={onRouteClick}
      routeHref={routeHref}
      onPlaceClick={onPlaceClick}
      onMapClick={onMapClick}
      onFailure={failMap}
    />
    </Suspense>
    </MapErrorBoundary>
  );

  const pickBanner = picking && (
    <div role="status" className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 z-10 flex -translate-x-1/2 items-center gap-3 rounded-full bg-[var(--fg)] py-2 pr-2 pl-4 text-sm font-medium text-[var(--bg)] shadow-lg">
      Tap the map to set the {picking === 'from' ? 'starting point' : 'destination'}
      <button type="button" onClick={() => setPicking(null)} className="min-h-9 rounded-full bg-[var(--bg)] px-3 text-[var(--fg)]">Cancel</button>
    </div>
  );

  if (desktop) {
    return (
      <div className="flex h-full">
        <UpdateNotice update={appUpdate} />
        <a href="#panel" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded focus:bg-[var(--bg)] focus:p-2">Skip to panel</a>
        {sidebarOpen && <aside id="route-panel" className="app-sidebar flex h-full w-[448px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg)]">
          <header className="app-header flex items-center justify-between px-5 pt-4 pb-3">
            <h1 className="m-0"><Brand /></h1>
            <div className="flex items-center gap-1">
              <ThemeToggle scheme={scheme} onToggle={toggle} />
              <button type="button" onClick={() => setSidebarOpen(false)} aria-label="Hide route panel" aria-controls="route-panel" className="panel-toggle" title="Expand the map">
                <Icon.Panel size={18} />
              </button>
            </div>
          </header>
          <div className="px-5 pb-3"><SectionNav current={tab} /></div>
          <main id="panel" tabIndex={-1} className="app-main scrollbar-thin min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-6">
            <Suspense fallback={<SkeletonList rows={3} />}>{content}</Suspense>
            <Footer meta={data?.meta} />
          </main>
        </aside>}
        <div className="relative min-w-0 flex-1">
          {map}{pickBanner}
          {!sidebarOpen && <button type="button" className="panel-reopen" onClick={() => setSidebarOpen(true)} aria-label="Show route panel" title="Show routes and trip planner"><Icon.Panel size={18} /><span>WayPointr</span></button>}
          {(view === 'route' || view === 'plan') && <button type="button" onClick={clearMapSelection} className="absolute right-4 bottom-4 z-10 min-h-11 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 text-sm font-semibold shadow-lg hover:bg-[var(--bg-subtle)]">Clear route / reset map</button>}
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full overflow-hidden">
      <UpdateNotice update={appUpdate} />
      <a href="#panel" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded focus:bg-[var(--bg)] focus:p-2">Skip to panel</a>
      <div className="absolute inset-0">{map}</div>
      {(view === 'route' || view === 'plan') && <button type="button" onClick={clearMapSelection} className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 min-h-11 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-sm font-semibold shadow-lg">Clear route / reset map</button>}
      {pickBanner}
      <BottomSheet
        snap={snap}
        onSnap={setSnap}
        onHeight={setSheetH}
        header={
          <div className="px-4 pb-3">
            <div className="mb-2 flex items-center justify-between">
              <h1 className="m-0"><Brand compact /></h1>
              <ThemeToggle scheme={scheme} onToggle={toggle} />
            </div>
            <SectionNav current={tab} />
          </div>
        }
      >
        <main id="panel" tabIndex={-1} onFocus={() => snap === 'peek' && setSnap('half')}>
          <Suspense fallback={<SkeletonList rows={3} />}>{content}</Suspense>
          <Footer meta={data?.meta} />
        </main>
      </BottomSheet>
    </div>
  );
}

function UpdateNotice({ update }) {
  if (!update.visible) return null;
  return (
    <div role="status" aria-live="polite" className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 z-[100] flex w-[min(34rem,calc(100vw-1.5rem))] -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 shadow-lg sm:px-4">
      <span className="text-sm font-medium">A WayPointr update is ready. Your saved places and current trip stay on this device.</span>
      <div className="flex shrink-0 gap-2">
        <button type="button" className="min-h-11 rounded-lg bg-[var(--brand)] px-3 text-sm font-semibold text-white disabled:opacity-70" onClick={update.updateNow} disabled={update.updating}>{update.updating ? 'Updating…' : 'Update now'}</button>
        <button type="button" className="min-h-11 rounded-lg border border-[var(--border)] px-3 text-sm font-medium" onClick={update.later} disabled={update.updating}>Later</button>
      </div>
    </div>
  );
}

function MapUnavailable({ message, disabled, onRetry, onContinue }) {
  return (
    <section className="flex h-full min-h-48 w-full items-start justify-center bg-[var(--bg-subtle)] px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5 sm:pt-[max(1.25rem,env(safe-area-inset-top))] min-[900px]:items-center min-[900px]:pt-5" aria-label="Map unavailable">
      <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 shadow-sm sm:rounded-2xl sm:p-5">
        <p role="status" aria-live="polite" className="font-semibold leading-tight">{disabled ? 'Continuing without the map' : 'Map unavailable'}</p>
        <p className="mt-1 text-sm leading-snug text-[var(--fg-muted)]">{disabled ? 'Route browsing, search, trip planning, and saved places remain available in this panel.' : (message || 'The map did not start. Route browsing and trip planning are still available.')}</p>
        <div className="mt-3 flex flex-wrap gap-2 sm:mt-4">
          <button type="button" onClick={onRetry} className="min-h-11 rounded-xl bg-[var(--fg)] px-4 font-medium text-[var(--bg)]">{disabled ? 'Try map again' : 'Retry map'}</button>
          {!disabled && <button type="button" onClick={onContinue} className="min-h-11 rounded-xl border border-[var(--border)] px-4 font-medium hover:bg-[var(--bg-muted)]">Continue without map</button>}
        </div>
      </div>
    </section>
  );
}

function NotFound({ what, back }) {
  return (
    <div className="py-8 text-center">
      <p className="font-medium">This {what} isn’t in the current dataset.</p>
      <a href={back} className="mt-2 inline-block underline">Back to the list</a>
    </div>
  );
}

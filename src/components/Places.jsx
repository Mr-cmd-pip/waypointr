import { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { href, encodePoint } from '../lib/router.js';
import { correctionUrl } from '../lib/corrections.js';
import { norm } from '../lib/search.js';
import { kindLabel } from '../hooks/useTransitData.js';
import { Icon, ModeIcon } from './icons.jsx';
import { ExternalLink, PanelHeader, Section, SkeletonList, StarButton, Unverified } from './ui.jsx';
import { RouteRow } from './RouteBrowser.jsx';
import { ScheduleText } from './RouteDetail.jsx';
import { formatDate } from '../lib/format.js';

const isFerry = (k) => k === 'ferry_terminal' || k === 'port';

export function PlaceIcon({ kind }) {
  return (
    <span className={`grid size-9 shrink-0 place-items-center border-2 ${isFerry(kind) ? 'rounded-full text-[var(--m-ferry)]' : 'rounded-md text-[var(--fg)]'}`}>
      <ModeIcon mode={isFerry(kind) ? 'ferry' : 'city_bus'} size={18} />
    </span>
  );
}
PlaceIcon.propTypes = { kind: PropTypes.string.isRequired };

function PlaceRow({ p }) {
  const n = p.routeIds.length;
  return (
    <li className="place-result">
      <a href={href('place', p.id)} className="place-result-link">
        <PlaceIcon kind={p.kind} />
        <span className="place-result-copy">
          <span className="place-result-title">{p.name}</span>
          <span className="place-result-meta">{kindLabel(p.kind)}</span>
          {n > 0 && <span className="place-result-count">{n} mapped route{n === 1 ? '' : 's'} start or end here</span>}
        </span>
        <Icon.Chevron size={18} className="text-[var(--fg-muted)]" />
      </a>
    </li>
  );
}
PlaceRow.propTypes = { p: PropTypes.object.isRequired };

/** Terminals and ports index. */
export function PlacesList({ data }) {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('all');
  const list = useMemo(() => {
    if (!data) return [];
    const nq = norm(q);
    return data.places
      .filter((p) => (kind === 'all' ? true : kind === 'ferry' ? isFerry(p.kind) : !isFerry(p.kind)))
      .filter((p) => !nq || norm(p.name).includes(nq))
      .sort((a, b) => Number(b.featured) - Number(a.featured) || b.routeIds.length - a.routeIds.length || a.name.localeCompare(b.name));
  }, [data, q, kind]);
  if (!data) return <SkeletonList />;
  const featured = list.filter((p) => p.featured);
  const rest = list.filter((p) => !p.featured);
  return (
    <section aria-labelledby="places-title">
      <div className="page-intro">
        <p className="eyebrow"><span className="eyebrow-dot" />Travel hubs</p>
        <h2 id="places-title" className="page-title">Terminals &amp; ports</h2>
        <p className="page-description">Find transport hubs and the mapped routes connected to them.</p>
      </div>
      <label htmlFor="place-search" className="sr-only">Search terminals and ports</label>
      <div className="search-field">
        <Icon.Search className="search-field-icon" size={19} aria-hidden="true" />
        <input id="place-search" name="place-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pier 1, South Bus Terminal…"
          autoComplete="off" spellCheck={false} />
        {q && <button type="button" className="search-clear" onClick={() => setQ('')} aria-label="Clear terminal search"><Icon.Close size={17} /></button>}
      </div>
      <div role="group" aria-label="Filter terminals and ports" className="place-filters">
        {[['all', 'All'], ['bus', 'Bus & jeep'], ['ferry', 'Ports']].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
            className={`min-h-10 rounded-lg ${kind === k ? 'bg-[var(--bg)] font-semibold shadow-sm' : 'text-[var(--fg-muted)]'}`}>{l}</button>
        ))}
      </div>
      <p className="places-count" aria-live="polite">{list.length} {list.length === 1 ? 'place' : 'places'}</p>
      {!list.length ? <div className="empty-state" role="status"><span className="empty-state-icon"><Icon.Search size={20} /></span><h3>No hubs found</h3><p>Try a terminal, pier, or broader search.</p></div> : null}
      {featured.length > 0 && <Section title="Major terminals & ports"><ul className="place-results-list">{featured.map((p) => <PlaceRow key={p.id} p={p} />)}</ul></Section>}
      <Section title={featured.length ? 'Other places' : `${list.length} places`}>
        <ul className="place-results-list">{rest.map((p) => <PlaceRow key={p.id} p={p} />)}</ul>
      </Section>
    </section>
  );
}
PlacesList.propTypes = { data: PropTypes.object };

/** A terminal / port page. */
export function PlaceDetail({ data, place, favs }) {
  const groupsOf = (ids) => {
    const seen = new Map();
    for (const id of ids) {
      const r = data.routeById.get(id);
      if (r && !seen.has(r.groupId)) seen.set(r.groupId, data.groupById.get(r.groupId));
    }
    return [...seen.values()];
  };
  const starting = groupsOf(place.routeIds);
  const nearby = groupsOf(place.nearbyRouteIds || []).filter((g) => !starting.includes(g));
  const ferryRoutes = place.routeIds.map((id) => data.routeById.get(id)).filter((r) => r?.mode === 'ferry');
  const saved = favs.isPlaceFav(place.id);
  const pt = encodePoint(place.coord, place.name);

  return (
    <article aria-labelledby="place-title">
      <PanelHeader backHref={href('places')} backLabel="All terminals & ports">
        <div className="flex items-start gap-3">
          <PlaceIcon kind={place.kind} />
          <div className="min-w-0 flex-1">
            <h2 id="place-title" className="font-display text-[26px] leading-tight font-bold text-balance">{place.name}</h2>
            <p className="text-sm text-[var(--fg-muted)]">{kindLabel(place.kind)}{place.operator ? `, run by ${place.operator}` : ''}</p>
          </div>
          <StarButton active={saved} onClick={() => favs.togglePlace({ id: place.id, name: place.name, coord: place.coord, kind: place.kind })} label={saved ? 'Remove from saved places' : 'Save place'} />
        </div>
      </PanelHeader>

      <div className="grid grid-cols-2 gap-2">
        <a href={href('plan', null, { from: pt })} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[var(--border)] font-medium hover:bg-[var(--bg-subtle)]"><Icon.Plan size={18} />Trip from here</a>
        <a href={href('plan', null, { to: pt })} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--fg)] font-medium text-[var(--bg)] hover:opacity-90"><Icon.Pin size={18} />Trip to here</a>
      </div>

      {place.notes.length > 0 && <ul className="mt-4 list-disc pl-5 text-sm">{place.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      {place.schedule && <p className="mt-3 text-sm"><ScheduleText schedule={place.schedule} /></p>}

      <Section title={`Routes starting or ending here (${starting.length})`}>
        {starting.length ? <ul className="-mx-2">{starting.map((g) => <RouteRow key={g.id} group={g} fav={favs.isRouteFav(g.id)} onToggleFav={favs.toggleRoute} />)}</ul>
          : <p className="text-sm text-[var(--fg-muted)]">No mapped routes start or end here in OpenStreetMap.</p>}
      </Section>

      {ferryRoutes.length > 0 && (
        <Section title="Sailings">
          <ul className="space-y-3 text-sm">
            {ferryRoutes.map((r) => (
              <li key={r.id} className="rounded-xl border border-[var(--border)] p-3">
                <p className="font-medium">{r.from && r.to ? `${r.from} ${r.direction === 'both' ? '/' : '→'} ${r.to}` : r.name}</p>
                <p className="text-[var(--fg-muted)]">{r.operator || 'Operator unverified'}</p>
                <p className="mt-1"><ScheduleText schedule={r.schedule} /></p>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-[var(--fg-muted)]">Schedules are shown only when tagged in OSM. Always confirm with the shipping line.</p>
        </Section>
      )}

      {nearby.length > 0 && (
        <Section title={`Also stopping nearby (${nearby.length})`}>
          <ul className="-mx-2">{nearby.map((g) => <RouteRow key={g.id} group={g} fav={favs.isRouteFav(g.id)} onToggleFav={favs.toggleRoute} />)}</ul>
        </Section>
      )}

      <Section title="Source">
        <p className="text-sm text-[var(--fg-muted)]">
          <ExternalLink href={place.source.url}>OpenStreetMap {place.source.osmType} {place.source.osmId}</ExternalLink>
          {place.lastVerified ? <>, last verified or edited <time dateTime={place.lastVerified}>{formatDate(place.lastVerified)}</time></> : <>{' '}<Unverified>date unknown</Unverified></>}
        </p>
        <p className="mt-2 text-sm"><ExternalLink href={correctionUrl({ id: place.id, title: place.name, osmUrl: place.source.url, coord: place.coord })}>Report a correction</ExternalLink></p>
      </Section>
    </article>
  );
}
PlaceDetail.propTypes = { data: PropTypes.object.isRequired, place: PropTypes.object.isRequired, favs: PropTypes.object.isRequired };

/** Saved routes and places. */
export function SavedView({ data, favs }) {
  // Removing is instant; an Undo stays available for a few seconds.
  const [removed, setRemoved] = useState(/** @type {{kind:'route'|'place', item:any, name:string}|null} */ (null));
  useEffect(() => {
    if (!removed) return undefined;
    const t = setTimeout(() => setRemoved(null), 8000);
    return () => clearTimeout(t);
  }, [removed]);
  if (!data) return <SkeletonList rows={3} />;
  const groups = favs.routes.map((id) => data.groupById.get(id)).filter(Boolean);
  const removeRoute = (id) => {
    const g = data.groupById.get(id);
    favs.toggleRoute(id);
    setRemoved({ kind: 'route', item: id, name: g?.primary.code || g?.primary.name || 'route' });
  };
  const removePlace = (p) => {
    favs.togglePlace(p);
    setRemoved({ kind: 'place', item: p, name: p.name });
  };
  const undo = () => {
    if (!removed) return;
    if (removed.kind === 'route') favs.toggleRoute(removed.item);
    else favs.togglePlace(removed.item);
    setRemoved(null);
  };
  return (
    <section className="saved-view" aria-labelledby="saved-title">
      <div className="page-intro">
        <p className="eyebrow"><span className="eyebrow-dot" />Your shortcuts</p>
        <h2 id="saved-title" className="page-title">Saved</h2>
        <p className="page-description">Keep everyday routes and places close at hand.</p>
      </div>
      <Section title="Saved routes">
        {groups.length ? <ul className="-mx-2">{groups.map((g) => <RouteRow key={g.id} group={g} fav onToggleFav={removeRoute} />)}</ul>
          : <SavedEmpty icon={Icon.Route} title="No routes saved yet" description="Save a route when you find one you use often." href={href('routes')} action="Browse routes" />}
      </Section>
      <Section title="Saved places">
        {favs.places.length ? (
          <ul className="saved-place-list">
            {favs.places.map((p) => (
              <li key={p.id} className="flex items-center gap-1">
                <a href={data.placeById.has(p.id) ? href('place', p.id) : href('plan', null, { to: encodePoint(p.coord, p.name) })}
                  className="saved-place-link">
                  <Icon.Pin className="text-[var(--fg-muted)]" />
                  <span className="truncate font-medium">{p.name}</span>
                </a>
                <a href={href('plan', null, { to: encodePoint(p.coord, p.name) })} className="min-h-11 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-[var(--bg-subtle)]">Go</a>
                <StarButton active onClick={() => removePlace(p)} label={`Remove ${p.name}`} />
              </li>
            ))}
          </ul>
        ) : <SavedEmpty icon={Icon.Building} title="No places saved yet" description="Keep a terminal, port, or trip destination here for your next ride." href={href('places')} action="Browse terminals" />}
      </Section>
      <div role="status" aria-live="polite">
        {removed && (
          <p className="mt-4 flex items-center justify-between gap-3 rounded-md bg-[var(--fg)] py-2 pr-2 pl-4 text-sm text-[var(--bg)]">
            Removed {removed.name}.
            <button type="button" onClick={undo} className="min-h-10 rounded bg-[var(--bg)] px-3 font-semibold text-[var(--fg)]">Undo</button>
          </p>
        )}
      </div>
      <p className="mt-6 text-xs text-[var(--fg-muted)]">Saved items stay on this device only.</p>
    </section>
  );
}
SavedView.propTypes = { data: PropTypes.object, favs: PropTypes.object.isRequired };

function SavedEmpty({ icon: EmptyIcon, title, description, href: target, action }) {
  return (
    <div className="saved-empty">
      <span className="saved-empty-icon"><EmptyIcon size={18} /></span>
      <div className="saved-empty-copy"><h4>{title}</h4><p>{description}</p></div>
      <a href={target} className="saved-empty-action">{action}<Icon.Chevron size={15} /></a>
    </div>
  );
}
SavedEmpty.propTypes = { icon: PropTypes.elementType.isRequired, title: PropTypes.string.isRequired, description: PropTypes.string.isRequired, href: PropTypes.string.isRequired, action: PropTypes.string.isRequired };

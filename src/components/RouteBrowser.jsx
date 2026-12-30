import { useMemo } from 'react';
import PropTypes from 'prop-types';
import { MODES, MODE_META, chipStyle } from '../lib/modes.js';
import { filterGroups } from '../lib/search.js';
import { href } from '../lib/router.js';
import { Icon, ModeIcon } from './icons.jsx';
import { FilterChip, ModeBadge, SkeletonList, StarButton } from './ui.jsx';
import { peso } from '../lib/format.js';

/** One signboard-inspired, scannable route result. */
export function RouteRow({ group, fav, onToggleFav, showVariant = false }) {
  const route = group.primary;
  const from = route.from || route.name;
  const to = route.to || '';
  return (
    <li className="route-result group">
      <a href={href('route', group.id)} className="route-result-link">
        <span className="route-result-plate"><ModeBadge mode={route.mode} code={route.code} size="lg" /></span>
        <span className="route-result-copy">
          <span className="route-result-title"><span className="route-result-place">{from}</span>{to && <><span aria-hidden="true" className="route-result-arrow">{route.direction === 'both' ? '/' : '→'}</span><span className="route-result-place">{to}</span></>}</span>
          <span className="route-result-meta">
            <span>{MODE_META[route.mode].label}</span>
            {route.operator && <><span aria-hidden="true">·</span><span className="truncate">{route.operator}</span></>}
          </span>
          {showVariant && <span className="route-result-variant" title={route.name}>{route.name}</span>}
          <span className="route-result-data">
            {route.fare?.amount != null
              ? <span>{peso(route.fare.amount)} <span className="text-[var(--fg-muted)]">estimated</span></span>
              : <span className="text-[var(--fg-muted)]">Fare unavailable</span>}
            {group.area && <><span aria-hidden="true">·</span><span>{group.area}</span></>}
          </span>
        </span>
        <Icon.Chevron className="route-result-chevron" size={18} aria-hidden="true" />
      </a>
      {onToggleFav && <StarButton active={fav} onClick={() => onToggleFav(group.id)} label={fav ? `Remove ${route.code || route.name} from saved` : `Save ${route.code || route.name}`} />}
    </li>
  );
}
RouteRow.propTypes = { group: PropTypes.object.isRequired, fav: PropTypes.bool, onToggleFav: PropTypes.func, showVariant: PropTypes.bool };

/** Searchable and filterable Cebu route directory. */
export default function RouteBrowser({ data, query, modes, onQuery, onModes, favs }) {
  const results = useMemo(() => (data ? filterGroups(data.groups, query, modes) : []), [data, query, modes]);
  const duplicateCodes = useMemo(() => {
    const counts = new Map();
    for (const group of data?.groups || []) {
      const code = group.primary?.code?.toLocaleLowerCase();
      if (code) counts.set(code, (counts.get(code) || 0) + 1);
    }
    return new Set([...counts].filter(([, count]) => count > 1).map(([code]) => code));
  }, [data]);
  const toggle = (mode) => {
    const next = new Set(modes);
    next.has(mode) ? next.delete(mode) : next.add(mode);
    onModes(next);
  };

  return (
    <section className="route-browser" aria-labelledby="route-browser-title">
      <div className="page-intro">
        <p className="eyebrow"><span className="eyebrow-dot" />Cebu route directory</p>
        <h2 id="route-browser-title" className="page-title">Find your line</h2>
        <p className="page-description">Search by route code, landmark, or destination.</p>
      </div>

      <label htmlFor="route-search" className="sr-only">Search routes</label>
      <div className="search-field">
        <Icon.Search className="search-field-icon" size={19} aria-hidden="true" />
        <input
          id="route-search" type="search" value={query} onChange={(event) => onQuery(event.target.value)}
          name="route-search" spellCheck={false} placeholder="Try 13C, Colon, or Ayala…"
          autoComplete="off" enterKeyHint="search" />
        {query && <button type="button" className="search-clear" onClick={() => onQuery('')} aria-label="Clear route search"><Icon.Close size={17} /></button>}
      </div>

      <div className="route-filter-area">
        <div role="group" aria-label="Filter routes by transportation mode" className="route-filters">
          {MODES.map((mode) => {
            const available = data?.routes?.some((route) => route.mode === mode) ?? true;
            return <FilterChip key={mode} pressed={modes.has(mode)} onClick={() => toggle(mode)} style={chipStyle(mode)} disabled={!available}
              title={!available ? `No routes are classified as ${MODE_META[mode].label} in the current dataset` : undefined}>
              <ModeIcon mode={mode} size={16} />{MODE_META[mode].label}
            </FilterChip>;
          })}
        </div>
        {modes.size > 0 && <button type="button" className="clear-filters" onClick={() => onModes(new Set())}>Clear filters</button>}
      </div>

      <div className="route-results-heading">
        <h3>Routes</h3>
        <span aria-live="polite">{data ? `${results.length} ${results.length === 1 ? 'line' : 'lines'}` : 'Loading routes…'}</span>
      </div>
      <p className="route-data-note"><Icon.Info size={14} aria-hidden="true" /> Mapped route information; current service operation is unconfirmed.</p>
      {!data ? <SkeletonList /> : results.length ? (
        <ul className="route-results-list">
          {results.map((group) => <RouteRow key={group.id} group={group} fav={favs.isRouteFav(group.id)} onToggleFav={favs.toggleRoute} showVariant={duplicateCodes.has(group.primary?.code?.toLocaleLowerCase())} />)}
        </ul>
      ) : (
        <div className="empty-state" role="status">
          <span className="empty-state-icon"><Icon.Search size={20} /></span>
          <h3>No routes found</h3>
          <p>Try a route code, nearby landmark, or a broader search.</p>
          {(query || modes.size > 0) && <button type="button" onClick={() => { onQuery(''); onModes(new Set()); }}>Clear search and filters</button>}
        </div>
      )}
    </section>
  );
}
RouteBrowser.propTypes = {
  data: PropTypes.object,
  query: PropTypes.string.isRequired,
  modes: PropTypes.instanceOf(Set).isRequired,
  onQuery: PropTypes.func.isRequired,
  onModes: PropTypes.func.isRequired,
  favs: PropTypes.object.isRequired,
};

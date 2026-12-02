import { useMemo } from 'react';
import PropTypes from 'prop-types';
import { MODES, MODE_META, chipStyle } from '../lib/modes.js';
import { filterGroups } from '../lib/search.js';
import { href } from '../lib/router.js';
import { Icon, ModeIcon } from './icons.jsx';
import { FilterChip, ModeBadge, SkeletonList, StarButton } from './ui.jsx';

/** One row in a list of route groups. */
export function RouteRow({ group, fav, onToggleFav }) {
  const r = group.primary;
  const title = r.from && r.to ? `${r.from} ↔ ${r.to}` : r.name;
  return (
    <li className="flex items-center gap-1 [contain-intrinsic-size:auto_56px] [content-visibility:auto]">
      <a href={href('route', group.id)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2 hover:bg-[var(--bg-subtle)]">
        <span className="w-[5.5rem] shrink-0"><ModeBadge mode={r.mode} code={r.code} fill /></span>
        <span className="min-w-0">
          <span className="block truncate font-medium">{title}</span>
          <span className="block truncate text-sm text-[var(--fg-muted)]">
            {r.operator || MODE_META[r.mode].label}{group.area ? `, ${group.area}` : ''}
          </span>
        </span>
      </a>
      {onToggleFav && <StarButton active={fav} onClick={() => onToggleFav(group.id)} label={fav ? `Remove ${r.code || r.name} from saved` : `Save ${r.code || r.name}`} />}
    </li>
  );
}
RouteRow.propTypes = { group: PropTypes.object.isRequired, fav: PropTypes.bool, onToggleFav: PropTypes.func };

/**
 * Searchable, filterable list of lines.
 * @param {{data: import('../hooks/useTransitData.js').TransitData|null, query:string, modes:Set<string>, onQuery:(q:string)=>void, onModes:(m:Set<string>)=>void, favs: ReturnType<typeof import('../hooks/useFavorites.js').useFavorites>}} props
 */
export default function RouteBrowser({ data, query, modes, onQuery, onModes, favs }) {
  const results = useMemo(() => (data ? filterGroups(data.groups, query, modes) : []), [data, query, modes]);
  const toggle = (m) => {
    const next = new Set(modes);
    next.has(m) ? next.delete(m) : next.add(m);
    onModes(next);
  };

  return (
    <div>
      <label htmlFor="route-search" className="sr-only">Search routes</label>
      <div className="relative">
        <Icon.Search className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--fg-muted)]" />
        <input
          id="route-search"
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          name="route-search"
          spellCheck={false}
          placeholder="13C, Talamban, SM City…"
          autoComplete="off"
          enterKeyHint="search"
          className="h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] pr-3 pl-10 text-base placeholder:text-[var(--fg-muted)]"
        />
      </div>

      <div role="group" aria-label="Filter by mode" className="mt-3 flex flex-wrap gap-2">
        {MODES.map((m) => (
          <FilterChip key={m} pressed={modes.has(m)} onClick={() => toggle(m)} style={chipStyle(m)}>
            <ModeIcon mode={m} size={16} />
            {MODE_META[m].label}
          </FilterChip>
        ))}
      </div>

      <p className="mt-4 mb-1 text-sm text-[var(--fg-muted)]" aria-live="polite">
        {data ? `${results.length} ${results.length === 1 ? 'line' : 'lines'}` : 'Loading routes…'}
      </p>
      {!data ? (
        <SkeletonList />
      ) : results.length ? (
        <ul className="-mx-2">
          {results.map((g) => (
            <RouteRow key={g.id} group={g} fav={favs.isRouteFav(g.id)} onToggleFav={favs.toggleRoute} />
          ))}
        </ul>
      ) : (
        <p className="py-8 text-center text-[var(--fg-muted)]">
          No routes match. Try a route code, a barangay or a landmark.
        </p>
      )}
    </div>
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

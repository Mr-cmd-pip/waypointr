import PropTypes from 'prop-types';
import { MODES, MODE_META, chipStyle } from '../lib/modes.js';
import { formatDistance, formatDuration } from '../lib/geo.js';
import { href } from '../lib/router.js';
import { Icon, ModeIcon } from './icons.jsx';
import { FilterChip, ModeBadge, SkeletonList } from './ui.jsx';
import LocationInput from './LocationInput.jsx';
import { peso } from '../lib/format.js';
import { legPieces } from '../lib/routeView.js';

const hasGap = (r, l, data) => legPieces(r, l, data.stopById).some((p) => p.kind === 'gap');

const clock = (d) => (d ? d.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit', hour12: false }) : '');
const LABELS = { fastest: 'Fastest', 'fewest-transfers': 'Fewest transfers', 'least-walking': 'Least walking', cheapest: 'Cheapest' };
/** Local "YYYY-MM-DDTHH:MM" for <input type="datetime-local">. */
const localIso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

/** @param {{option: import('../lib/routing/planner.js').TripOption}} props */
function FareLine({ option }) {
  const { amount, complete } = option.fare;
  const rides = option.legs.filter((l) => l.type === 'ride').length;
  const local = option.legs.some((l) => l.type === 'local');
  if (!rides) return <span>Free</span>;
  if (complete) return <span>{peso(amount)} est.</span>;
  const ridesKnown = option.legs.every((l) => l.type !== 'ride' || l.fare != null);
  if (local && amount != null) return <span>{peso(amount)} + {ridesKnown ? 'local fares' : 'unverified'}</span>;
  if (amount != null) return <span>{peso(amount)} + unverified</span>;
  return <span className="text-[var(--fg-muted)]">Fare unverified</span>;
}
FareLine.propTypes = { option: PropTypes.object.isRequired };

function stopName(s, ferry = false) {
  if (!s) return 'the start';
  if (s.derived && ferry) return s.name && !/unmapped/i.test(s.name) ? `the landing at ${s.name}` : 'the ferry landing';
  if (s.derived) return s.name ? `the pick-up point ${s.name}` : 'an unmarked pick-up point';
  return s.name || 'an unnamed stop';
}

/** Step-by-step instructions for one option. */
function Steps({ option, data }) {
  return (
    <ol className="mt-3 space-y-3 border-t border-[var(--border)] pt-3">
      {option.legs.map((l, i) => {
        if (l.type === 'walk') {
          return (
            <li key={i} className="flex gap-3">
              <Icon.Walk className="mt-0.5 text-[var(--fg-muted)]" />
              <p className="text-sm">
                Walk {formatDistance(l.distM)} (~{formatDuration(l.min)}) to <strong>{l.to.stopId ? stopName(l.to) : l.to.name || 'your destination'}</strong>
              </p>
            </li>
          );
        }
        if (l.type === 'local') {
          return (
            <li key={i} className="flex gap-3">
              <Icon.Local className="mt-0.5 shrink-0 text-[var(--fg-muted)]" />
              <div className="text-sm">
                <p>
                  Take a tricycle, taxi or local bus to <strong>{l.to.stopId ? stopName(l.to) : l.to.name || 'your destination'}</strong>
                </p>
                <p className="text-[var(--fg-muted)]">About {formatDistance(l.distM)}, ~{formatDuration(l.min)} + ~{l.waitMin} min wait. Not mapped in OSM, so the time is an estimate and the fare is unknown.</p>
              </div>
            </li>
          );
        }
        const r = data.routeById.get(l.routeId);
        return (
          <li key={i} className="flex gap-3">
            <span className="mt-0.5"><ModeBadge mode={r.mode} code={r.code} /></span>
            <div className="min-w-0 text-sm">
              <p>
                Ride <a className="font-semibold underline underline-offset-2" href={href('route', r.groupId, { r: r.id, rev: l.reversed ? 1 : null })}>{r.code ? `${MODE_META[r.mode].label} ${r.code}` : r.name}</a>
                {r.to || r.from ? ` towards ${l.reversed ? r.from || '…' : r.to || '…'}` : ''}
              </p>
              <p className="text-[var(--fg-muted)]">Board at {stopName(l.from, r.mode === 'ferry')}, get off at {stopName(l.to, r.mode === 'ferry')}</p>
              <p className="text-[var(--fg-muted)]">
                {[
                  `${l.stopIds.length - 1} stop${l.stopIds.length === 2 ? '' : 's'}`,
                  formatDistance(l.distM),
                  `~${formatDuration(l.min)} + ~${l.waitMin} min wait`,
                  l.fare != null ? `${peso(l.fare)} est.${r.mode === 'provincial_bus' ? ' (ordinary class)' : ''}` : 'fare unverified',
                ].join(', ')}
              </p>
              {l.departure && <p className="mt-1 font-medium"><Icon.Clock size={14} className="mr-1 inline" />{l.departure} <span className="font-normal text-[var(--fg-muted)]">(schedule from OSM)</span></p>}
              {l.traffic && <p className="mt-1 text-[var(--fg-muted)]">Slower than usual: {l.traffic} (estimate)</p>}
              {l.assumed && <p className="mt-1 text-amber-700 dark:text-amber-400">This direction isn’t mapped in OSM; the return trip is assumed.</p>}
              {hasGap(r, l, data) && <p className="mt-1 text-[var(--fg-muted)]">Part of this route isn’t mapped in OSM; the dotted section on the map is approximate.</p>}
              {r.operator && <p className="text-[var(--fg-muted)]">Operator: {r.operator}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
Steps.propTypes = { option: PropTypes.object.isRequired, data: PropTypes.object.isRequired };

/**
 * @param {{
 *  data: import('../hooks/useTransitData.js').TransitData|null,
 *  from: any, to: any, modes: string[],
 *  onFrom:(v:any)=>void, onTo:(v:any)=>void, onSwap:()=>void, onModes:(m:string[])=>void,
 *  picking: 'from'|'to'|null, onPick:(w:'from'|'to'|null)=>void, onLocate:(w:'from'|'to')=>void,
 *  result: {status:'idle'|'loading'|'done', options: import('../lib/routing/planner.js').TripOption[]},
 *  selected:number, onSelect:(i:number)=>void, favs:any, locateError:string|null,
 * }} props
 */
export default function TripPlanner({ data, from, to, modes, onFrom, onTo, onSwap, onModes, departAt, onDepart, picking, onPick, onLocate, canPickOnMap = true, result, selected, onSelect, favs, locateError }) {
  const index = data?.locationIndex || [];
  const toggleMode = (m) => onModes(modes.includes(m) ? modes.filter((x) => x !== m) : [...modes, m]);
  const saveEndpoint = (p) => p && favs.togglePlace({ id: `pt-${p.coord.join(',')}`, name: p.name || 'Saved pin', coord: p.coord, kind: 'saved' });
  const isSaved = (p) => !!p && favs.isPlaceFav(`pt-${p.coord.join(',')}`);

  return (
    <div>
      <h2 className="sr-only">Plan a trip</h2>
      <div className="relative space-y-2">
        <LocationInput label="Starting point" letter="A" value={from} index={index} saved={favs.places} pickAvailable={canPickOnMap} onChange={onFrom}
          onPickOnMap={() => onPick(picking === 'from' ? null : 'from')} picking={picking === 'from'} onLocate={() => onLocate('from')} />
        <button type="button" aria-label="Swap starting point and destination" onClick={onSwap}
          className="absolute right-1 top-[2.05rem] z-[1] grid size-11 place-items-center rounded-full border border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] shadow-sm hover:bg-[var(--bg-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">
          <Icon.Swap size={17} />
        </button>
        <LocationInput label="Destination" letter="B" value={to} index={index} saved={favs.places} pickAvailable={canPickOnMap} nearbyCoord={from?.name === 'My location' ? from.coord : undefined} onChange={onTo}
          onPickOnMap={() => onPick(picking === 'to' ? null : 'to')} picking={picking === 'to'} onLocate={() => onLocate('to')} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {to && <button type="button" onClick={() => saveEndpoint(to)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-[var(--fg-muted)] hover:bg-[var(--bg-muted)]">
          <Icon.Star size={16} filled={isSaved(to)} /> {isSaved(to) ? 'Destination saved' : 'Save destination'}
        </button>}
      </div>
      {locateError && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">{locateError}</p>}

      <div role="group" aria-label="Allowed modes (none selected = all)" className="mt-3 flex flex-wrap gap-2">
        {MODES.map((m) => (
          <FilterChip key={m} pressed={modes.includes(m)} onClick={() => toggleMode(m)} style={chipStyle(m)}>
            <ModeIcon mode={m} size={16} />{MODE_META[m].short}
          </FilterChip>
        ))}
      </div>

      <fieldset className="mt-3 flex flex-wrap items-center gap-2">
        <legend className="sr-only">Departure time</legend>
        <div role="group" aria-label="When" className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-muted)] p-1 text-sm">
          <button type="button" aria-pressed={!departAt} onClick={() => onDepart(null)}
            className={`min-h-10 rounded-lg px-3 ${!departAt ? 'bg-[var(--bg)] font-semibold shadow-sm' : 'text-[var(--fg-muted)]'}`}>Leave now</button>
          <button type="button" aria-pressed={!!departAt} onClick={() => !departAt && onDepart(localIso(new Date()))}
            className={`min-h-10 rounded-lg px-3 ${departAt ? 'bg-[var(--bg)] font-semibold shadow-sm' : 'text-[var(--fg-muted)]'}`}>Depart at…</button>
        </div>
        {departAt && (
          <label className="flex items-center gap-2 text-sm">
            <span className="sr-only">Departure date and time</span>
            <input type="datetime-local" name="depart-at" value={departAt} onChange={(e) => e.target.value && onDepart(e.target.value)}
              className="h-11 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3" />
          </label>
        )}
      </fieldset>

      <div className="mt-5" aria-live="polite">
        {!data || result.status === 'loading' ? (
          <SkeletonList rows={3} />
        ) : !from || !to ? (
          <p className="rounded-xl bg-[var(--bg-subtle)] p-4 text-sm text-[var(--fg-muted)]">
            Choose a start and a destination: search, tap <Icon.Pin size={14} className="inline" /> to pick on the map, or use your location.
          </p>
        ) : result.options.length === 0 ? (
          <p className="rounded-xl bg-[var(--bg-subtle)] p-4 text-sm">
            No transit option found. WayPointr covers Cebu and Bohol; outside them, or where no route is mapped yet, there is nothing to plan with. Try a nearby town, terminal or port.
          </p>
        ) : (
          <>
            <h3 className="font-display mb-2 text-[17px] font-semibold text-[var(--fg-muted)]">{result.options.length} option{result.options.length === 1 ? '' : 's'}</h3>
            <ul className="space-y-2">
              {result.options.map((o, i) => {
                const on = i === selected;
                const rides = o.legs.filter((l) => l.type === 'ride');
                const moving = o.legs.filter((l) => l.type !== 'walk');
                return (
                  <li key={o.signature} className={`rounded-xl border p-3 ${on ? 'border-[var(--fg)]' : 'border-[var(--border)]'}`}>
                    <button type="button" onClick={() => onSelect(i)} aria-expanded={on} className="w-full text-left">
                      {rides.length > 0 && <span className="mb-1 block text-xs font-medium text-[var(--fg-muted)]">Mapped service · current operation unconfirmed</span>}
                      {o.labels?.length > 0 && (
                        <span className="mb-1.5 flex flex-wrap gap-1.5">
                          {o.labels.map((lb) => <span key={lb} className="rounded-full bg-[var(--fg)] px-2 py-0.5 text-xs font-semibold text-[var(--bg)]">{LABELS[lb]}</span>)}
                        </span>
                      )}
                      <span className="flex items-baseline justify-between gap-2">
                        <span>
                          <span className="text-lg font-semibold">~{formatDuration(o.totalMin)}</span>
                          {o.departAt && <span className="ml-2 text-sm text-[var(--fg-muted)] tabular-nums">{clock(o.departAt)} → {clock(o.arriveAt)}</span>}
                        </span>
                        <span className="text-sm font-medium"><FareLine option={o} /></span>
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {rides.length === 0 && <span className="inline-flex items-center gap-1 text-sm"><Icon.Walk size={16} /> Walk</span>}
                        {moving.map((l, j) => (
                          <span key={j} className="inline-flex items-center gap-1.5">
                            {j > 0 && <Icon.Chevron size={14} className="text-[var(--fg-muted)]" />}
                            {l.type === 'local' ? (
                              <span className="inline-flex items-center gap-1 rounded border border-dashed border-[var(--fg-muted)] px-1.5 py-0.5 text-sm text-[var(--fg-muted)]">
                                <Icon.Local size={15} />Local
                              </span>
                            ) : (
                              <ModeBadge mode={data.routeById.get(l.routeId).mode} code={data.routeById.get(l.routeId).code} />
                            )}
                          </span>
                        ))}
                      </span>
                      <span className="mt-1.5 block text-sm text-[var(--fg-muted)]">
                        {o.transfers ? `${o.transfers} transfer${o.transfers > 1 ? 's' : ''}, ` : rides.length ? 'Direct, ' : ''}
                        {formatDistance(o.walkM)} walking
                      </span>
                    </button>
                    {on && <Steps option={o} data={data} />}
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-xs text-[var(--fg-muted)]">
              Times are estimates from distance, typical speeds and assumed rush-hour traffic. Waits use OSM schedules where mapped (some ferries, CEBRT, 11A), otherwise typical waits. Fares are estimated from the LTFRB fare matrix effective 2026-09-28 (jeepneys and ordinary provincial buses; air-con buses charge more), or from OSM tags where no matrix applies. City buses and ferries stay unverified. To and from ports that OSM doesn’t connect to a mapped route, plans include local transport (tricycle, taxi or an unmapped bus) with estimated times and no fare.
              {data.meta.discounts && ` ${data.meta.discounts.eligible.join(', ').replace(/^./, (c) => c.toUpperCase())} get ${data.meta.discounts.percent}% off.`}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
TripPlanner.propTypes = {
  data: PropTypes.object, from: PropTypes.object, to: PropTypes.object, modes: PropTypes.array.isRequired,
  onFrom: PropTypes.func.isRequired, onTo: PropTypes.func.isRequired, onSwap: PropTypes.func.isRequired, onModes: PropTypes.func.isRequired,
  picking: PropTypes.oneOf(['from', 'to', null]), onPick: PropTypes.func.isRequired, onLocate: PropTypes.func.isRequired,
  result: PropTypes.object.isRequired, selected: PropTypes.number.isRequired, onSelect: PropTypes.func.isRequired,
  favs: PropTypes.object.isRequired, locateError: PropTypes.string, canPickOnMap: PropTypes.bool,
  departAt: PropTypes.string, onDepart: PropTypes.func.isRequired,
};

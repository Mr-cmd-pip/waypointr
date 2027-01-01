import PropTypes from 'prop-types';
import { MODES, MODE_META, chipStyle } from '../lib/modes.js';
import { formatDistance, formatDuration } from '../lib/geo.js';
import { href } from '../lib/router.js';
import { Icon, ModeIcon } from './icons.jsx';
import { FilterChip, ModeBadge, SkeletonList } from './ui.jsx';
import LocationInput from './LocationInput.jsx';
import { peso } from '../lib/format.js';
import { legPieces } from '../lib/routeView.js';
import { formatManilaClock, formatManilaInput } from '../lib/timezone.js';

const hasGap = (r, l, data) => legPieces(r, l, data.stopById).some((p) => p.kind === 'gap');

const clock = (d) => (d ? formatManilaClock(d) : '');
const LABELS = { fastest: 'Fastest est.', 'fewest-transfers': 'Fewest transfers', 'least-walking': 'Least walking', cheapest: 'Lowest est. fare' };

/** @param {{option: import('../lib/routing/planner.js').TripOption}} props */
function FareLine({ option }) {
  const { amount, complete, comparable } = option.fare;
  const rides = option.legs.filter((l) => l.type === 'ride').length;
  const local = option.legs.some((l) => l.type === 'local');
  if (!rides && local) return <span>Local fare unavailable</span>;
  if (!rides) return <span>No transit fare</span>;
  if (complete && comparable !== false) return <span>{peso(amount)} est.</span>;
  const ridesKnown = option.legs.every((l) => l.type !== 'ride' || l.fare != null);
  if (local && amount != null) return <span>{peso(amount)} + {ridesKnown ? 'local fares' : 'unverified'}</span>;
  if (amount != null && comparable === false) return <span>Reported {peso(amount)}; total unverified</span>;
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

function MapStepButton({ index, selectedStep, onSelect }) {
  const active = selectedStep === index;
  return <button type="button" aria-label={`Show step ${index + 1} on map`} aria-pressed={active}
    onClick={() => onSelect(index)} className="mt-2 min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-medium hover:bg-[var(--bg-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]">
    {active ? 'Showing on map' : 'Show on map'}
  </button>;
}
MapStepButton.propTypes = { index: PropTypes.number.isRequired, selectedStep: PropTypes.number, onSelect: PropTypes.func.isRequired };

/** Step-by-step instructions for one option. */
function Steps({ option, data, selectedStep, onStepSelect }) {
  return (
    <ol className="journey-timeline" aria-label="Step-by-step journey">
      {option.legs.map((l, i) => {
        const focused = selectedStep === i;
        if (l.type === 'walk') {
          return (
            <li key={i} className={`journey-step${focused ? ' is-focused' : ''}`} aria-current={focused ? 'step' : undefined} data-kind="walk">
              <span className="journey-step-marker" aria-hidden="true"><Icon.Walk size={16} /></span>
              <div className="journey-step-content">
                <span className="journey-step-label">Walk · {formatDistance(l.distM)} · ~{formatDuration(l.min)}</span>
                <p>Walk to <strong>{l.to.stopId ? stopName(l.to) : l.to.name || 'your destination'}</strong></p>
                <p className="journey-step-caution">Estimated distance only; no pedestrian street or sidewalk route is mapped.</p>
                <MapStepButton index={i} selectedStep={selectedStep} onSelect={onStepSelect} />
              </div>
            </li>
          );
        }
        if (l.type === 'local') {
          return (
            <li key={i} className={`journey-step${focused ? ' is-focused' : ''}`} aria-current={focused ? 'step' : undefined} data-kind="local">
              <span className="journey-step-marker" aria-hidden="true"><Icon.Local size={16} /></span>
              <div className="journey-step-content">
                <span className="journey-step-label">Local connection · inferred</span>
                <p>Continue to <strong>{l.to.stopId ? stopName(l.to) : l.to.name || 'your destination'}</strong></p>
                <p className="journey-step-detail">About {formatDistance(l.distM)}, ~{formatDuration(l.min)} plus ~{l.waitMin} min wait. Not mapped in OSM; fare unavailable.</p>
                <MapStepButton index={i} selectedStep={selectedStep} onSelect={onStepSelect} />
              </div>
            </li>
          );
        }
        const r = data.routeById.get(l.routeId);
        return (
          <li key={i} className={`journey-step${focused ? ' is-focused' : ''}`} aria-current={focused ? 'step' : undefined} data-kind="ride">
            <span className="journey-step-marker" aria-hidden="true"><ModeIcon mode={r.mode} size={16} /></span>
            <div className="journey-step-content min-w-0">
              <span className="journey-step-label">Ride · {MODE_META[r.mode].label}{l.reversed ? ' · reverse direction' : ''}</span>
              <p>
                <a className="journey-route-link" href={href('route', r.groupId, { r: r.id, rev: l.reversed ? 1 : null })}><ModeBadge mode={r.mode} code={r.code} size="lg" /></a>
                {r.to || r.from ? <span className="ml-2 text-[var(--fg-muted)]">towards {l.reversed ? r.from || '…' : r.to || '…'}</span> : null}
              </p>
              <p className="journey-step-detail">Board at <strong>{stopName(l.from, r.mode === 'ferry')}</strong>; get off at <strong>{stopName(l.to, r.mode === 'ferry')}</strong></p>
              {l.from?.derived && <p className="journey-step-caution">Inferred boarding point · confirm locally</p>}
              <p className="journey-step-detail">
                {[
                  `${l.stopIds.length - 1} stop${l.stopIds.length === 2 ? '' : 's'}`,
                  formatDistance(l.distM),
                  `~${formatDuration(l.min)} ride + ~${l.waitMin} min estimated wait`,
                  l.fare != null ? `${peso(l.fare)} est.${r.mode === 'provincial_bus' ? ' (ordinary class)' : ''}` : 'fare unverified',
                ].join(', ')}
              </p>
              {l.departure && <p className="mt-1 font-medium"><Icon.Clock size={14} className="mr-1 inline" />{l.departure} <span className="font-normal text-[var(--fg-muted)]">(schedule from OSM)</span></p>}
              {l.traffic && <p className="mt-1 text-[var(--fg-muted)]">Slower than usual: {l.traffic} (estimate)</p>}
              {l.assumed && <p className="mt-1 text-amber-700 dark:text-amber-400">This direction isn’t mapped in OSM; the return trip is assumed.</p>}
              {l.geometryStatus === 'missing' && <p className="mt-1 text-amber-700 dark:text-amber-400">The service endpoints are mapped, but the route path is not.</p>}
              {hasGap(r, l, data) && <p className="mt-1 text-[var(--fg-muted)]">Part of this route isn’t mapped in OSM; the dotted section on the map is approximate.</p>}
              {r.operator && <p className="text-[var(--fg-muted)]">Operator: {r.operator}</p>}
              <MapStepButton index={i} selectedStep={selectedStep} onSelect={onStepSelect} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
Steps.propTypes = { option: PropTypes.object.isRequired, data: PropTypes.object.isRequired, selectedStep: PropTypes.number, onStepSelect: PropTypes.func.isRequired };

/**
 * @param {{
 *  data: import('../hooks/useTransitData.js').TransitData|null,
 *  from: any, to: any, modes: string[],
 *  onFrom:(v:any)=>void, onTo:(v:any)=>void, onSwap:()=>void, onModes:(m:string[])=>void,
 *  picking: 'from'|'to'|null, onPick:(w:'from'|'to'|null)=>void, onLocate:(w:'from'|'to')=>void,
 *  result: {status:'idle'|'loading'|'done'|'error', options: import('../lib/routing/planner.js').TripOption[], error?:string},
 *  selected:number, onSelect:(i:number)=>void, selectedStep:number|null, onStepSelect:(i:number)=>void, favs:any, locateError:string|null,
 * }} props
 */
export default function TripPlanner({ data, from, to, modes, onFrom, onTo, onSwap, onModes, departAt, onDepart, walkingPreference, onWalkingPreference, selectedStep, onStepSelect, picking, onPick, onLocate, canPickOnMap = true, result, selected, onSelect, favs, locateError }) {
  const index = data?.locationIndex || [];
  const toggleMode = (m) => onModes(modes.includes(m) ? modes.filter((x) => x !== m) : [...modes, m]);
  const saveEndpoint = (p) => p && favs.togglePlace({ id: `pt-${p.coord.join(',')}`, name: p.name || 'Saved pin', coord: p.coord, kind: 'saved' });
  const isSaved = (p) => !!p && favs.isPlaceFav(`pt-${p.coord.join(',')}`);

  return (
    <section className="trip-planner" aria-labelledby="trip-planner-title">
      <div className="page-intro planner-intro">
        <p className="eyebrow"><span className="eyebrow-dot" />Journey planner</p>
        <h2 id="trip-planner-title" className="page-title">Where are you going?</h2>
        <p className="page-description">Compare mapped services and see each step before you go.</p>
        {data?.landmarksStatus === 'unavailable' && <p role="status" className="mt-2 text-sm text-[var(--fg-muted)]">Some landmark suggestions are unavailable. You can still search mapped terminals and stops.</p>}
      </div>
      <div className="planner-endpoints">
        <div className="space-y-0">
          <LocationInput label="Starting point" letter="A" value={from} index={index} saved={favs.places} pickAvailable={canPickOnMap} onChange={onFrom}
            onPickOnMap={() => onPick(picking === 'from' ? null : 'from')} picking={picking === 'from'} onLocate={() => onLocate('from')} />
          <div className="planner-swap-row">
            <button type="button" aria-label="Swap starting point and destination" onClick={onSwap} className="planner-swap">
              <Icon.Swap size={16} /><span>Swap</span>
            </button>
          </div>
          <LocationInput label="Destination" letter="B" value={to} index={index} saved={favs.places} pickAvailable={canPickOnMap} nearbyCoord={from?.name === 'My location' ? from.coord : undefined} onChange={onTo}
            onPickOnMap={() => onPick(picking === 'to' ? null : 'to')} picking={picking === 'to'} onLocate={() => onLocate('to')} />
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {to && <button type="button" onClick={() => saveEndpoint(to)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-[var(--fg-muted)] hover:bg-[var(--bg-muted)]">
          <Icon.Star size={16} filled={isSaved(to)} /> {isSaved(to) ? 'Destination saved' : 'Save destination'}
        </button>}
      </div>
      {locateError && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">{locateError}</p>}

      <div className="planner-section-label">Travel by</div>
      <div role="group" aria-label="Allowed modes (none selected = all)" className="planner-mode-strip">
        {MODES.map((m) => (
          <FilterChip key={m} pressed={modes.includes(m)} onClick={() => toggleMode(m)} style={chipStyle(m)}>
            <ModeIcon mode={m} size={16} />{MODE_META[m].short}
          </FilterChip>
        ))}
      </div>

      <fieldset className="planner-departure">
        <legend className="sr-only">Departure time</legend>
        <div role="group" aria-label="When" className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-muted)] p-1 text-sm">
          <button type="button" aria-pressed={!departAt} onClick={() => onDepart(null)}
            className={`min-h-10 rounded-lg px-3 ${!departAt ? 'bg-[var(--bg)] font-semibold shadow-sm' : 'text-[var(--fg-muted)]'}`}>Leave now</button>
          <button type="button" aria-pressed={!!departAt} onClick={() => !departAt && onDepart(formatManilaInput(new Date()))}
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

      <fieldset className="planner-walking">
        <legend className="text-sm font-semibold">Walking preference</legend>
        <div role="group" aria-label="Walking preference" className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-muted)] p-1 text-sm">
          {[
            ['minimum', 'Minimum'], ['balanced', 'Balanced'], ['extended', 'Extended'],
          ].map(([value, label]) => (
            <button key={value} type="button" aria-pressed={walkingPreference === value} onClick={() => onWalkingPreference(value)}
              className={`min-h-10 rounded-lg px-2 ${walkingPreference === value ? 'bg-[var(--bg)] font-semibold shadow-sm' : 'text-[var(--fg-muted)]'}`}>
              {label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-[var(--fg-muted)]">Walking distances are straight-line based estimates, not sidewalk directions.</p>
      </fieldset>

      <div className="planner-results" aria-live="polite">
        {!data || result.status === 'loading' ? (
          <SkeletonList rows={3} />
        ) : result.status === 'error' ? (
          <div className="planner-prompt planner-prompt-empty" role="alert">
            <span className="planner-prompt-mark"><Icon.Info size={18} /></span>
            <div><h3>Journey planner couldn’t start</h3><p>{result.error || 'Reconnect and try loading WayPointr again.'}</p><button type="button" className="mt-2 text-sm font-semibold underline underline-offset-2" onClick={() => location.reload()}>Retry planner</button></div>
          </div>
        ) : !from || !to ? (
          <div className="planner-prompt">
            <span className="planner-prompt-mark"><Icon.Route size={18} /></span>
            <div><h3>Add both places to compare routes</h3><p>Search a landmark, use your location, or pick a point on the map.</p></div>
          </div>
        ) : result.options.length === 0 ? (
          <div className="planner-prompt planner-prompt-empty" role="status">
            <span className="planner-prompt-mark"><Icon.Info size={18} /></span>
            <div>
              <h3>No mapped option found</h3>
              <p>No supported journey was found in WayPointr’s current data. This can mean stops or directions are missing; it doesn’t confirm that no service exists.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {walkingPreference !== 'extended' && <button type="button" className="text-sm font-semibold underline underline-offset-2" onClick={() => onWalkingPreference('extended')}>Allow a longer walk</button>}
                {modes.length > 0 && <button type="button" className="text-sm font-semibold underline underline-offset-2" onClick={() => onModes([])}>Clear mode filters</button>}
                <p className="w-full text-xs text-[var(--fg-muted)]">Try a nearby named landmark, terminal, or port if the location may be outside mapped coverage.</p>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="planner-results-heading"><div><p className="eyebrow">Your journey</p><h3>{result.options.length} route option{result.options.length === 1 ? '' : 's'}</h3></div><span className="planner-results-hint">Compare options · steps below</span></div>
            <ul className="itinerary-list">
              {result.options.map((o, i) => {
                const on = i === selected;
                const rides = o.legs.filter((l) => l.type === 'ride');
                const moving = o.legs.filter((l) => l.type !== 'walk');
                const labels = o.labels || [];
                const stepsId = `journey-steps-${i}`;
                return (
                  <li key={o.signature} className={`itinerary-card ${on ? 'is-selected' : ''}`}>
                    <button type="button" onClick={() => onSelect(i)} aria-expanded={on} aria-controls={on ? stepsId : undefined} className="itinerary-select">
                      {(i === 0 || on || labels.length > 0) && (
                        <span className="itinerary-labels">
                          {i === 0 && <span className="itinerary-label itinerary-label-recommended">Recommended</span>}
                          {on && <span className="itinerary-label itinerary-label-selected">Selected</span>}
                          {labels.map((lb) => <span key={lb} className="itinerary-label">{LABELS[lb]}</span>)}
                        </span>
                      )}
                      <span className="itinerary-summary">
                        <span className="itinerary-duration">~{formatDuration(o.totalMin)}</span>
                        {o.departAt && <span className="itinerary-clock">{clock(o.departAt)} → {clock(o.arriveAt)}</span>}
                        <span className="itinerary-fare"><FareLine option={o} /></span>
                      </span>
                      <span className="itinerary-services">
                        {rides.length === 0 && <span className="itinerary-service-walk"><Icon.Walk size={16} /> Walk</span>}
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
                      <span className="itinerary-facts">
                        {o.transfers ? `${o.transfers} transfer${o.transfers > 1 ? 's' : ''}, ` : rides.length ? 'Direct, ' : ''}
                        {formatDistance(o.walkM)} walk · service status unconfirmed
                      </span>
                    </button>
                    {on && <div id={stepsId} className="itinerary-details"><Steps option={o} data={data} selectedStep={selectedStep} onStepSelect={onStepSelect} /></div>}
                  </li>
                );
              })}
            </ul>
            <details className="planner-data-note"><summary>About these estimates</summary><p>
              Times are estimates from distance, typical speeds and assumed rush-hour traffic. Waits use OSM schedules where mapped (some ferries, CEBRT, 11A), otherwise typical waits. Fares are estimated from the LTFRB fare matrix effective 2026-09-28 (jeepneys and ordinary provincial buses; air-con buses charge more), or from OSM tags where no matrix applies. City buses and ferries stay unverified. To and from ports that OSM doesn’t connect to a mapped route, plans include local transport (tricycle, taxi or an unmapped bus) with estimated times and no fare.
              {data.meta.discounts && ` ${data.meta.discounts.eligible.join(', ').replace(/^./, (c) => c.toUpperCase())} get ${data.meta.discounts.percent}% off.`}
            </p></details>
          </>
        )}
      </div>
    </section>
  );
}
TripPlanner.propTypes = {
  data: PropTypes.object, from: PropTypes.object, to: PropTypes.object, modes: PropTypes.array.isRequired,
  onFrom: PropTypes.func.isRequired, onTo: PropTypes.func.isRequired, onSwap: PropTypes.func.isRequired, onModes: PropTypes.func.isRequired,
  picking: PropTypes.oneOf(['from', 'to', null]), onPick: PropTypes.func.isRequired, onLocate: PropTypes.func.isRequired,
  result: PropTypes.object.isRequired, selected: PropTypes.number.isRequired, onSelect: PropTypes.func.isRequired,
  favs: PropTypes.object.isRequired, locateError: PropTypes.string, canPickOnMap: PropTypes.bool,
  departAt: PropTypes.string, onDepart: PropTypes.func.isRequired,
  walkingPreference: PropTypes.oneOf(['minimum', 'balanced', 'extended']).isRequired, onWalkingPreference: PropTypes.func.isRequired,
  selectedStep: PropTypes.number, onStepSelect: PropTypes.func.isRequired,
};

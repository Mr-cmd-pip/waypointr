import { useState } from 'react';
import PropTypes from 'prop-types';
import { MODE_META, chipStyle } from '../lib/modes.js';
import { href } from '../lib/router.js';
import { correctionUrl, hasCorrectionsTracker } from '../lib/corrections.js';
import { orderedStops } from '../lib/routeView.js';
import { peso, pesoRateFmt, formatDate } from '../lib/format.js';
import { Icon, ModeIcon } from './icons.jsx';
import { ExternalLink, PanelHeader, Section, StarButton, Unverified } from './ui.jsx';
import LiveStatus from './LiveStatus.jsx';

/**
 * Fare with its basis (LTFRB matrix rule, OSM tag, or verified override) and discount info.
 * @param {{fare: import('../data/schema.js').Fare|null, discounts?: any}} props
 */
export function FareText({ fare, discounts }) {
  if (!fare) return <Unverified>Fare unverified</Unverified>;
  const f = fare.formula;
  const basis = fare.basis === 'mode-rule'
    ? <>{fare.label}, effective {fare.effective}</>
    : fare.basis === 'osm-tag' ? 'as tagged in OSM' : fare.label || 'manual correction';
  return (
    <span className="block space-y-1">
      <span className="block">
        {f ? <>{peso(f.base)} for the first {f.baseKm} km, then {pesoRateFmt(f.perKm)}/km</> : fare.text}
      </span>
      <span className="block text-sm text-[var(--fg-muted)]">
        {fare.source?.url ? <ExternalLink href={fare.source.url}>{basis}</ExternalLink> : basis}
      </span>
      {fare.source?.note && <span className="block text-xs text-[var(--fg-muted)]">Based on {fare.source.note}.</span>}
      {fare.note && <span className="block text-sm text-[var(--fg-muted)]">{fare.note}</span>}
      {discounts && (
        <span className="block text-sm text-[var(--fg-muted)]">
          {discounts.percent}% off for {discounts.eligible.join(', ')}.
        </span>
      )}
    </span>
  );
}
FareText.propTypes = { fare: PropTypes.object, discounts: PropTypes.object };

/** @param {import('../data/schema.js').Schedule|null} schedule */
export function ScheduleText({ schedule, manual = false }) {
  if (!schedule) return <Unverified>{manual ? 'Not verified; see data notes' : 'No schedule in OSM'}</Unverified>;
  return (
    <span className="space-y-0.5">
      {schedule.openingHours && <span className="block">Hours/departures: {schedule.openingHours}</span>}
      {schedule.interval && <span className="block">Every {schedule.interval}</span>}
      {schedule.duration && <span className="block">Trip time: {schedule.duration}</span>}
    </span>
  );
}
ScheduleText.propTypes = { schedule: PropTypes.object, manual: PropTypes.bool };

const STOPS_PREVIEW = 24;

/**
 * @param {{
 *  data: import('../hooks/useTransitData.js').TransitData,
 *  group: import('../lib/search.js').RouteGroup,
 *  variants: import('../lib/routeView.js').Variant[],
 *  variant: import('../lib/routeView.js').Variant,
 *  onFocus: (c:[number, number]) => void,
 *  favs: any,
 * }} props
 */
export default function RouteDetail({ data, group, variants, variant, onFocus, favs }) {
  const [showAll, setShowAll] = useState(false);
  const [focusedStop, setFocusedStop] = useState(null);
  const r = variant.route;
  const sequencedStops = orderedStops(r, variant.reversed, data.stopById);
  const stops = variant.status === 'combined'
    ? [...new Map(sequencedStops.map((item) => [`${item.stop.coord[0]},${item.stop.coord[1]}`, item])).values()]
    : sequencedStops;
  const visible = showAll ? stops : stops.slice(0, STOPS_PREVIEW);
  const title = variant.status === 'combined'
    ? [r.from, r.to].filter(Boolean).join(' / ') || r.name
    : variant.from && variant.to ? `${variant.from} → ${variant.to}` : r.name;
  const fav = favs.isRouteFav(group.id);
  const tabText = (v) => (v.from && v.to ? `${v.from} → ${v.to}` : v.reversed ? 'Reverse direction' : 'As mapped');
  const texts = variants.map(tabText);
  const dupes = new Set(texts.filter((t, i) => texts.indexOf(t) !== i));
  const mid = r.geometry[0]?.[Math.floor(r.geometry[0].length / 2)] || stops[0]?.stop.coord;

  return (
    <article aria-labelledby="route-title" data-route-id={r.id}>
      <PanelHeader backHref={href('routes')} backLabel="All routes">
        {/* The signboard: route code and endpoints painted on one enamel plate */}
        <div className="mode-chip flex items-stretch" style={chipStyle(r.mode)}>
          <span className="flex items-center px-4 py-3 text-[44px] leading-none font-extrabold tracking-tight">
            {r.code || MODE_META[r.mode].short}
          </span>
          <span className="my-3 w-0.5 shrink-0 rounded bg-current opacity-40" aria-hidden />
          <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-4 py-3">
            <h2 id="route-title" className="text-[24px] leading-[1.05] font-bold text-balance">{title}</h2>
            <span className="flex items-center gap-1.5 font-sans text-sm font-medium opacity-90">
              <ModeIcon mode={r.mode} size={16} />{MODE_META[r.mode].label}
              {r.modeSource === 'inferred' && <span className="opacity-80">(type inferred, unverified)</span>}
            </span>
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="min-w-0 text-sm text-[var(--fg-muted)]">{r.name}</p>
          <StarButton active={fav} onClick={() => favs.toggleRoute(group.id)} label={fav ? 'Remove from saved' : 'Save route'} />
        </div>
      </PanelHeader>

      {/* Direction toggle only appears when data actually contains distinct variants. */}
      {variants.length > 1 && <nav aria-label="Direction" className="grid gap-1 rounded-xl bg-[var(--bg-muted)] p-1" style={{ gridTemplateColumns: `repeat(${Math.min(variants.length, 2)}, minmax(0,1fr))` }}>
        {variants.map((v) => {
          const on = v.key === variant.key;
          return (
            <a
              key={v.key}
              aria-current={on ? 'page' : undefined}
              href={href('route', group.id, { r: v.route.id, rev: v.reversed ? 1 : null })}
              className={`flex min-h-12 flex-col justify-center rounded-lg px-3 py-1.5 text-sm ${on ? 'bg-[var(--bg)] font-semibold shadow-sm' : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'}`}
            >
              <span className="font-display text-[15px] font-semibold">{v.label === 'outbound' ? 'Outbound' : 'Inbound'}{v.status === 'unmapped' ? ', not mapped' : ''}</span>
              <span className="truncate">{tabText(v)}</span>
              {dupes.has(tabText(v)) && <span className="truncate text-xs text-[var(--fg-muted)]">{v.route.name.replace(/^.*?:\s*/, '')}</span>}
            </a>
          );
        })}
      </nav>}
      {variant.status === 'unmapped' && (
        <p role="note" className="mt-2 flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <Icon.Alert size={18} className="text-amber-600 dark:text-amber-400" />
          This direction has no mapped service path. The listed stops are only reversed reference stops; service, street path, and boarding availability are unverified.
        </p>
      )}
      {variant.status === 'combined' && (
        <p role="note" className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-[var(--fg-muted)]">
          Combined OSM route overview. The relation has no mapped passenger stops or independent outbound and return sequences. Pickup locations are approximate samples; direction-specific boarding points and distance are unverified.
        </p>
      )}
      {variant.status === 'same-relation' && (
        <p className="mt-2 text-sm text-[var(--fg-muted)]">
          {r.source.type === 'manual'
            ? 'The return trip is assumed to follow the same way in reverse.'
            : 'Both directions share one OSM relation, so the stop order is approximate.'}
        </p>
      )}

      <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-[15px]">
        {group.area && <><dt className="text-[var(--fg-muted)]">Area</dt><dd>{group.area}</dd></>}
        <dt className="text-[var(--fg-muted)]">Operator</dt>
        <dd>{r.operator || <Unverified />}</dd>
        <dt className="text-[var(--fg-muted)]">Fare</dt>
        <dd>
          {r.fare ? <>
            <span>{r.fare.formula
              ? r.fare.complete === false
                ? `Reported base: ${peso(r.fare.formula.base)}; distance charges apply; complete total unverified`
                : variant.status === 'combined'
                ? `Estimated rule: ${peso(r.fare.formula.base)} base; distance fare applies`
                : `${peso(r.fare.formula.base)} base fare; distance fare applies (estimate)`
              : r.fare.complete === false
                ? `Reported fare: ${r.fare.text || 'partial listing'}; complete total unverified`
                : r.fare.text || <Unverified>Fare details unverified</Unverified>}</span>
            {r.fare.complete === false && <p className="mt-1 text-xs text-[var(--fg-muted)]">This fare is incomplete or unverified. Confirm the full amount and fees with the operator.</p>}
            <details className="route-data-disclosure mt-1 text-sm text-[var(--fg-muted)]">
              <summary className="min-h-9 cursor-pointer font-medium text-[var(--focus)]">Fare rule and sources</summary>
              <FareText fare={r.fare} discounts={data.meta.discounts} />
            </details>
          </> : <Unverified>Fare unverified</Unverified>}
        </dd>
        <dt className="text-[var(--fg-muted)]">Schedule</dt>
        <dd><ScheduleText schedule={r.schedule} manual={r.source.type === 'manual'} /></dd>
        <dt className="text-[var(--fg-muted)]">{variant.status === 'combined' ? 'Mapped geometry' : 'Length'}</dt>
        <dd>{r.lengthKm ? `${r.lengthKm} km${variant.status === 'combined' ? ' across the relation; per-direction distance unavailable' : ''}` : <Unverified />}</dd>
      </dl>

      <div className="mt-5"><LiveStatus routeId={r.id} /></div>

      <Section title={variant.status === 'combined' ? `Approximate pickup locations (${stops.length} unique)` : `Stops (${stops.length})`} aside={r.stopsSource !== 'osm' && <Unverified>{r.stopsSource === 'mixed' ? 'Partly derived' : 'Derived'}</Unverified>}>
        {variant.status === 'combined' && <p className="mb-2 text-sm text-[var(--fg-muted)]">{sequencedStops.length} sampled entries at {stops.length} unique coordinates. These are not confirmed stops and are not shown in travel order.</p>}
        <ol className="relative ml-2 border-l-2 border-[var(--border)]">
          {visible.map((s, i) => {
            const derived = s.stop.derived;
            const stopKey = `${s.stop.coord[0]},${s.stop.coord[1]}`;
            const selected = focusedStop === stopKey;
            const label = s.stop.name ? (derived ? `Pick-up point ${s.stop.name}` : s.stop.name) : derived ? 'Pick-up point' : 'Unnamed stop';
            return (
              <li key={`${s.stopId}-${i}`} className="relative">
                <span aria-hidden className={`absolute top-1/2 -left-[7px] size-3 -translate-y-1/2 rounded-full border-2 bg-[var(--bg)] ${selected ? 'border-[var(--accent)] bg-[var(--accent)]' : derived ? 'border-dashed border-[var(--fg-muted)]' : 'border-[var(--fg)]'}`} />
                <button type="button" aria-pressed={selected} onClick={() => { setFocusedStop(stopKey); onFocus(s.stop.coord); }} className={`flex min-h-11 w-full items-center gap-2 rounded-lg py-1.5 pr-2 pl-5 text-left hover:bg-[var(--bg-subtle)] ${selected ? 'bg-[var(--bg-subtle)] font-semibold' : ''}`}>
                  <span className={derived ? 'text-[var(--fg-muted)]' : ''}>{label}</span>
                  {derived && <span className="ml-auto shrink-0 text-xs text-[var(--fg-muted)]">unofficial</span>}
                </button>
              </li>
            );
          })}
        </ol>
        {stops.length > STOPS_PREVIEW && (
          <button type="button" onClick={() => setShowAll((x) => !x)} className="mt-2 min-h-11 rounded-lg px-3 text-sm font-medium text-[var(--focus)] hover:bg-[var(--bg-subtle)]">
            {showAll ? 'Show fewer stops' : `Show all ${stops.length} stops`}
          </button>
        )}
      </Section>

      {r.notes.length > 0 && (
        <Section title="Data notes">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-[var(--fg-muted)]">
            {r.notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </Section>
      )}

      <Section title="Source">
        {r.source.type === 'manual' ? (
          <>
            <p className="text-sm text-[var(--fg-muted)]">
              OpenStreetMap doesn’t map this route, so it was added by hand from these sources{r.lastVerified ? <>, last checked <time dateTime={r.lastVerified}>{formatDate(r.lastVerified)}</time></> : ''}. Stop locations come from OpenStreetMap.
            </p>
            <ul className="mt-1.5 space-y-1 text-sm">
              {(r.source.urls || [r.source.url]).map((u) => <li key={u}><ExternalLink href={u}>{new URL(u).hostname.replace(/^www\./, '')}</ExternalLink></li>)}
            </ul>
            {r.source.note && <p className="mt-1.5 text-xs text-[var(--fg-muted)]">Based on {r.source.note}.</p>}
          </>
        ) : (
          <p className="text-sm text-[var(--fg-muted)]">
            <ExternalLink href={r.source.url}>OpenStreetMap relation {r.source.osmId}</ExternalLink>
            {r.lastVerified ? <>, last verified or edited <time dateTime={r.lastVerified}>{formatDate(r.lastVerified)}</time></> : ', verification date unknown'}
          </p>
        )}
        {(r.source.type !== 'manual' || hasCorrectionsTracker) && (
          <p className="mt-2 text-sm">
            <ExternalLink href={correctionUrl({ id: r.id, title: r.name, osmUrl: r.source.type === 'manual' ? null : r.source.url, coord: mid })}>Report a correction</ExternalLink>
          </p>
        )}
      </Section>
    </article>
  );
}
RouteDetail.propTypes = {
  data: PropTypes.object.isRequired,
  group: PropTypes.object.isRequired,
  variants: PropTypes.array.isRequired,
  variant: PropTypes.object.isRequired,
  onFocus: PropTypes.func.isRequired,
  favs: PropTypes.object.isRequired,
};

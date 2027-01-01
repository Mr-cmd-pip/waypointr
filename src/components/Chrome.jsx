/** App chrome: brand, section nav, theme toggle, attribution footer. */
import PropTypes from 'prop-types';
import { href } from '../lib/router.js';
import { RELEASE_LABEL, RELEASE_VERSION } from '../lib/release.js';
import { Icon } from './icons.jsx';

export function Brand({ compact = false }) {
  return (
    <a href={href('routes')} className="inline-flex items-center gap-2 rounded-lg">
      <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" width={compact ? 26 : 30} height={compact ? 26 : 30} />
      <span className="leading-none">
        <span className="flex items-center gap-2">
          <span translate="no" className={`font-display block font-extrabold tracking-tight ${compact ? 'text-[22px]' : 'text-[26px]'}`}>WayPointr</span>
          <span aria-label={`${RELEASE_LABEL}, version ${RELEASE_VERSION}`} className="rounded-full border border-[var(--border)] px-1.5 py-1 font-sans text-[9px] font-bold tracking-[0.08em] text-[var(--fg-muted)]">BETA</span>
        </span>
        {!compact && <span className="mt-0.5 block text-xs text-[var(--fg-muted)]">Every route to and from Cebu.</span>}
      </span>
    </a>
  );
}
Brand.propTypes = { compact: PropTypes.bool };

export function ThemeToggle({ scheme, onToggle }) {
  const next = scheme === 'dark' ? 'light' : 'dark';
  return (
    <button type="button" onClick={onToggle} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}
      className="grid size-11 place-items-center rounded-full text-[var(--fg-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--fg)]">
      {scheme === 'dark' ? <Icon.Sun /> : <Icon.Moon />}
    </button>
  );
}
ThemeToggle.propTypes = { scheme: PropTypes.string.isRequired, onToggle: PropTypes.func.isRequired };

const TABS = [
  { id: 'routes', label: 'Routes', icon: Icon.Route },
  { id: 'plan', label: 'Plan', icon: Icon.Plan },
  { id: 'places', label: 'Terminals', icon: Icon.Building },
  { id: 'saved', label: 'Saved', icon: Icon.Bookmark },
];

export function SectionNav({ current }) {
  return (
    <nav aria-label="Sections">
      <ul className="grid grid-cols-4 gap-1 rounded-xl bg-[var(--bg-muted)] p-1">
        {TABS.map(({ id, label, icon: I }) => (
          <li key={id}>
            <a href={href(id)} aria-current={current === id ? 'page' : undefined}
              className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-medium sm:flex-row sm:gap-1.5 sm:text-sm ${current === id ? 'bg-[var(--bg)] text-[var(--fg)] shadow-sm' : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'}`}>
              <I size={17} />{label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
SectionNav.propTypes = { current: PropTypes.string.isRequired };

export function Footer({ meta }) {
  const date = meta?.osmBaseTimestamp?.slice(0, 10);
  const repo = 'https://github.com/Mr-cmd-pip/waypointr/issues/new';
  return (
    <footer className="mt-8 border-t border-[var(--border)] pt-4 text-xs leading-relaxed text-[var(--fg-muted)]">
      <p>
        Route, stop and terminal data ©{' '}
        <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>, available under the ODbL.
        {' '}Map tiles: <a className="underline" href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> / © OpenMapTiles.
      </p>
      <p className="mt-1">
        {date ? `Data snapshot ${date}. ` : ''}Routes, fares, pickup points and schedules can be incomplete or approximate. Confirm uncertain details with operators before travelling.
      </p>
      <details className="mt-2 rounded-lg border border-[var(--border)] px-3 py-2">
        <summary className="min-h-9 cursor-pointer content-center font-semibold text-[var(--fg)]">About the WayPointr beta and data</summary>
        <p className="mt-1">WayPointr {RELEASE_VERSION} is a public beta. Route details are based on available mapped data; fares and travel times may be estimates, pickup locations may be approximate, and service information can change. No live vehicle tracking or confirmed arrivals are provided.</p>
        <p className="mt-1">Route and stop data comes primarily from OpenStreetMap. Some route variants, directions, fares and schedules have not been independently confirmed. Check operator information when a detail is marked estimated, inferred or unverified.</p>
        <nav aria-label="WayPointr feedback" className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-medium">
          <a className="underline" href={`${repo}?template=correction.yml&title=Correction%3A%20`}>Report incorrect data</a>
          <a className="underline" href={`${repo}?template=missing_route.yml&title=Missing%20route%3A%20`}>Request a missing route</a>
          <a className="underline" href={`${repo}?template=bug_report.yml&title=Bug%3A%20`}>Report a bug</a>
          <a className="underline" href={`${repo}?template=feature_suggestion.yml&title=Suggestion%3A%20`}>Suggest an improvement</a>
        </nav>
        <p className="mt-2">Feedback opens a public GitHub issue. Do not include private home addresses, credentials, phone numbers or sensitive personal information. The app does not send your location with a report.</p>
      </details>
    </footer>
  );
}
Footer.propTypes = { meta: PropTypes.object };

/** Small shared UI pieces. */
import PropTypes from 'prop-types';
import { MODE_META, chipStyle } from '../lib/modes.js';
import { Icon, ModeIcon } from './icons.jsx';

/**
 * Route badge: icon + code (or short mode label). Never colour-only.
 * `fill` stretches the plate to its column so a list reads as a rack of equal signboards.
 * @param {{mode:string, code?:string|null, size?:'sm'|'lg', fill?:boolean}} props
 */
export function ModeBadge({ mode, code, size = 'sm', fill = false }) {
  const meta = MODE_META[mode];
  const big = size === 'lg';
  return (
    <span
      className={`mode-chip items-center gap-1 tabular-nums ${fill ? 'flex w-full justify-between px-2 py-1.5 text-lg leading-none' : big ? 'inline-flex px-3 py-1.5 text-lg' : 'inline-flex px-2 py-1 text-[15px] leading-none'}`}
      style={chipStyle(mode)}
    >
      <ModeIcon mode={mode} size={big ? 20 : 15} />
      <span translate="no">{code || meta.short}</span>
      <span className="sr-only">{` (${meta.label})`}</span>
    </span>
  );
}
ModeBadge.propTypes = { mode: PropTypes.string.isRequired, code: PropTypes.string, size: PropTypes.oneOf(['sm', 'lg']), fill: PropTypes.bool };

/** "Unverified" pill used wherever data is missing. */
export function Unverified({ children = 'Unverified' }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-[var(--border)] px-2 py-0.5 text-xs font-medium text-[var(--fg-muted)]">
      <Icon.Info size={13} />
      {children}
    </span>
  );
}
Unverified.propTypes = { children: PropTypes.node };

/** Heading row with optional back link. */
export function PanelHeader({ backHref, backLabel = 'Back', children }) {
  return (
    <div className="mb-3">
      {backHref && (
        <a href={backHref} className="mb-2 inline-flex min-h-11 items-center gap-1 rounded-lg pr-3 text-sm font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]">
          <Icon.Back size={18} /> {backLabel}
        </a>
      )}
      {children}
    </div>
  );
}
PanelHeader.propTypes = { backHref: PropTypes.string, backLabel: PropTypes.string, children: PropTypes.node };

export function Section({ title, children, aside }) {
  return (
    <section className="content-section mt-6">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="font-display text-[17px] font-semibold text-[var(--fg-muted)]">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}
Section.propTypes = { title: PropTypes.node.isRequired, children: PropTypes.node, aside: PropTypes.node };

export function StarButton({ active, onClick, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      title={label}
      className={`grid size-11 shrink-0 place-items-center rounded-full hover:bg-[var(--bg-muted)] ${active ? 'text-amber-500' : 'text-[var(--fg-muted)]'}`}
    >
      <Icon.Star filled={active} size={20} />
    </button>
  );
}
StarButton.propTypes = { active: PropTypes.bool, onClick: PropTypes.func.isRequired, label: PropTypes.string.isRequired };

export function SkeletonList({ rows = 6 }) {
  return (
    <div role="status" aria-busy="true" className="space-y-3">
      <span className="sr-only">Loading…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-1">
          <div className="skeleton h-7 w-14" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3.5 w-3/4" />
            <div className="skeleton h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
SkeletonList.propTypes = { rows: PropTypes.number };

/** Toggle chip for filters. */
export function FilterChip({ pressed, onClick, children, style, disabled = false, title }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={style}
      className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors ${
        pressed ? 'mode-chip border-transparent' : 'border-[var(--border)] text-[var(--fg-muted)] hover:bg-[var(--bg-muted)]'
      } ${disabled ? 'cursor-not-allowed opacity-45' : ''}`}
    >
      {children}
    </button>
  );
}
FilterChip.propTypes = { pressed: PropTypes.bool, onClick: PropTypes.func.isRequired, children: PropTypes.node, style: PropTypes.object, disabled: PropTypes.bool, title: PropTypes.string };

export function ExternalLink({ href, children, className = '' }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1 underline decoration-[var(--border)] underline-offset-2 hover:decoration-current ${className}`}>
      {children}
      <Icon.External size={13} />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
ExternalLink.propTypes = { href: PropTypes.string.isRequired, children: PropTypes.node, className: PropTypes.string };

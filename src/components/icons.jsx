import PropTypes from 'prop-types';

/** Base SVG icon (decorative by default; pass `title` to expose a label). */
function Svg({ children, size = 20, title, className = '', ...rest }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      {...rest}
    >
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}
Svg.propTypes = { children: PropTypes.node, size: PropTypes.number, title: PropTypes.string, className: PropTypes.string };

export const Icon = {
  Search: (p) => <Svg {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Svg>,
  Star: ({ filled, ...p }) => <Svg {...p}><path fill={filled ? 'currentColor' : 'none'} d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /></Svg>,
  Sun: (p) => <Svg {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Svg>,
  Moon: (p) => <Svg {...p}><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></Svg>,
  Swap: (p) => <Svg {...p}><path d="M7 4v16M3 8l4-4 4 4M17 20V4M21 16l-4 4-4-4" /></Svg>,
  Locate: (p) => <Svg {...p}><circle cx="12" cy="12" r="3.5" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /><circle cx="12" cy="12" r="7.5" /></Svg>,
  Pin: (p) => <Svg {...p}><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></Svg>,
  Local: (p) => <Svg {...p}><path d="M5 16V9.5L7 5h10l2 4.5V16zM5 16v2.5M19 16v2.5M5 11h14" /><circle cx="8.5" cy="13.5" r="1" /><circle cx="15.5" cy="13.5" r="1" /></Svg>,
  Walk: (p) => <Svg {...p}><circle cx="13" cy="4" r="1.8" /><path d="m9 21 2.5-6.5L14 17v4M7 12l2.5-4.5L13 7l2.5 4 3 1M11.5 14.5 12 9" /></Svg>,
  Close: (p) => <Svg {...p}><path d="M6 6l12 12M18 6 6 18" /></Svg>,
  Back: (p) => <Svg {...p}><path d="M15 5 8 12l7 7" /></Svg>,
  Chevron: (p) => <Svg {...p}><path d="m9 5 7 7-7 7" /></Svg>,
  Clock: (p) => <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Svg>,
  Info: (p) => <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></Svg>,
  External: (p) => <Svg {...p}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></Svg>,
  Route: (p) => <Svg {...p}><circle cx="6" cy="19" r="2.5" /><circle cx="18" cy="5" r="2.5" /><path d="M8.5 19H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.5" /></Svg>,
  Plan: (p) => <Svg {...p}><path d="M4 19 9 5l6 14 5-14" /></Svg>,
  Building: (p) => <Svg {...p}><path d="M4 21V8l8-5 8 5v13M9 21v-6h6v6M3 21h18" /></Svg>,
  Bookmark: (p) => <Svg {...p}><path d="M6 3h12v18l-6-4-6 4z" /></Svg>,
  Panel: (p) => <Svg {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M14 9l3 3-3 3" /></Svg>,
  Signal: (p) => <Svg {...p}><path d="M5 12a7 7 0 0 1 14 0M8.5 12a3.5 3.5 0 0 1 7 0" /><circle cx="12" cy="12" r="1" fill="currentColor" /><path d="M3 3l18 18" /></Svg>,
  Alert: (p) => <Svg {...p}><path d="M12 3 2 20h20zM12 10v4M12 17h.01" /></Svg>,
};

/** Mode pictograms. */
const MODE_PATHS = {
  jeep_traditional: (
    <>
      <path d="M3 15V9.5L5 6h14l2 3.5V15" /><path d="M2 15h20v2H2z" /><path d="M6 9.5h12" />
      <circle cx="7" cy="18" r="1.6" /><circle cx="17" cy="18" r="1.6" /><path d="M12 3v3" />
    </>
  ),
  jeep_modern: (
    <>
      <rect x="3" y="5" width="18" height="11" rx="2.5" /><path d="M3 10h18M8 5v5M16 5v5" />
      <circle cx="7" cy="18.5" r="1.6" /><circle cx="17" cy="18.5" r="1.6" />
    </>
  ),
  city_bus: (
    <>
      <rect x="5" y="3" width="14" height="15" rx="2.5" /><path d="M5 11h14M9 15h.01M15 15h.01" />
      <path d="M8 18v2.5M16 18v2.5" />
    </>
  ),
  provincial_bus: (
    <>
      <path d="M2 16V8a2 2 0 0 1 2-2h13l5 5v5z" /><path d="M2 11h20M7 6v5M12 6v5" />
      <circle cx="6.5" cy="17.5" r="1.6" /><circle cx="17.5" cy="17.5" r="1.6" />
    </>
  ),
  ferry: (
    <>
      <path d="M4 15 3 11h18l-2 4" /><path d="M7 11V7h8l2 4M11 4v3" />
      <path d="M2 19c1.5 1 3.5 1 5 0s3.5-1 5 0 3.5 1 5 0 3.5-1 5 0" />
    </>
  ),
};

/**
 * @param {{mode: import('../data/schema.js').Mode, size?: number, title?: string, className?: string}} props
 */
export function ModeIcon({ mode, size = 18, title, className }) {
  return <Svg size={size} title={title} className={className}>{MODE_PATHS[mode]}</Svg>;
}
ModeIcon.propTypes = { mode: PropTypes.string.isRequired, size: PropTypes.number, title: PropTypes.string, className: PropTypes.string };

/** Raw SVG markup (for MapLibre HTML markers). @param {string} mode */
export const modeIconMarkup = {
  bus: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="15" rx="2.5"/><path d="M5 11h14M8 18v2.5M16 18v2.5"/></svg>',
  ferry: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15 3 11h18l-2 4"/><path d="M7 11V7h8l2 4"/><path d="M2 19c1.5 1 3.5 1 5 0s3.5-1 5 0 3.5 1 5 0 3.5-1 5 0"/></svg>',
};

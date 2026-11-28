import PropTypes from 'prop-types';
import { useLiveVehicles } from '../hooks/useLiveVehicles.js';
import { Icon } from './icons.jsx';

/** Live-tracking state for a route. Shows positions only from a real feed. */
export default function LiveStatus({ routeId }) {
  const { status, vehicles } = useLiveVehicles(routeId);
  const text = {
    unavailable: 'Live data not available for this route',
    connecting: 'Connecting to live feed…',
    live: `${vehicles.length} vehicle${vehicles.length === 1 ? '' : 's'} live on the map`,
    error: 'Live feed unavailable right now',
  }[status];
  return (
    <p role="status" className="flex items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2.5 text-sm text-[var(--fg-muted)]">
      <Icon.Signal size={18} />
      {text}
    </p>
  );
}
LiveStatus.propTypes = { routeId: PropTypes.string.isRequired };

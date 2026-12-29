import { useEffect, useId, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { searchLocations } from '../lib/search.js';
import { geocode, geocoderEnabled } from '../lib/geocode.js';
import { Icon } from './icons.jsx';

/**
 * Accessible combobox for picking a trip endpoint from local data
 * (terminals, ports, landmarks, named stops, saved places).
 * @param {{
 *  label:string, letter:'A'|'B', value:{coord:[number, number], name:string|null}|null,
 *  index: import('../lib/search.js').LocationHit[], saved: {id:string,name:string,coord:[number, number]}[],
 *  nearbyCoord?:[number, number], pickAvailable?:boolean,
 *  onChange:(v:{coord:[number, number], name:string|null}|null)=>void,
 *  onPickOnMap:()=>void, picking:boolean, onLocate:()=>void,
 * }} props
 */
export default function LocationInput({ label, letter, value, index, saved, nearbyCoord, pickAvailable = true, onChange, onPickOnMap, picking, onLocate }) {
  const id = useId();
  const [text, setText] = useState(value?.name || '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [addr, setAddr] = useState({ q: '', status: 'idle', hits: /** @type {any[]} */ ([]), error: '' });

  // Sync the field from outside changes (map pick, swap, URL). Clearing caused by
  // the user's own typing must not wipe what they're typing.
  const typing = useRef(false);
  useEffect(() => {
    if (typing.current && !value) { typing.current = false; return; }
    typing.current = false;
    setText(value ? value.name || 'Dropped pin' : '');
  }, [value?.coord?.[0], value?.coord?.[1], value?.name]);

  const options = useMemo(() => {
    if (text.trim().length < 2 || (value && text === (value.name || 'Dropped pin')))
      return saved.map((s) => ({ id: s.id, name: s.name, kind: 'saved', coord: s.coord, detail: 'Saved' }));
    const savedHits = searchLocations(saved.map((s) => ({ ...s, kind: 'saved', detail: 'Saved' })), text, 3);
    const local = [...savedHits, ...searchLocations(index, text, 8 - savedHits.length, { near: nearbyCoord })];
    const hits = addr.q === text.trim() ? addr.hits : [];
    const action = geocoderEnabled() && text.trim().length >= 3 && addr.q !== text.trim()
      ? [{ id: 'geocode', name: `Search addresses for “${text.trim()}”`, kind: 'action', coord: null, detail: 'OpenStreetMap' }]
      : [];
    return [...local, ...hits, ...action];
  }, [text, index, saved, value, addr, nearbyCoord]);

  const searchAddresses = async () => {
    const q = text.trim();
    setAddr({ q, status: 'loading', hits: [], error: '' });
    try {
      const hits = await geocode(q);
      setAddr({ q, status: 'done', hits, error: hits.length ? '' : 'No matching address in Cebu.' });
    } catch (e) {
      setAddr({ q, status: 'error', hits: [], error: 'Address search is unavailable right now (offline or rate-limited).' });
    }
    setOpen(true);
  };

  const choose = (o) => {
    if (o.kind === 'action') { searchAddresses(); return; }
    onChange({ coord: o.coord, name: o.name });
    setText(o.name);
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(options.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(-1, i - 1)); }
    else if (e.key === 'Enter' && open && active >= 0 && options[active]) { e.preventDefault(); choose(options[active]); }
    else if (e.key === 'Escape') { setOpen(false); setActive(-1); }
  };

  const listId = `${id}-list`;
  const showList = open && (options.length > 0 || addr.status === 'loading' || !!addr.error);

  return (
    <div className="relative">
      <label htmlFor={`${id}-input`} className="sr-only">{label}</label>
      <div className="flex items-center gap-2">
        <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full font-display text-sm font-bold ${letter === 'A' ? 'bg-[var(--fg)] text-[var(--bg)]' : 'bg-[var(--color-brand)] text-white'}`}>{letter}</span>
        <input
          id={`${id}-input`}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${id}-opt-${active}` : undefined}
          value={text}
          name={letter === 'A' ? 'from' : 'to'}
          spellCheck={false}
          placeholder={`${label}, e.g. ${letter === 'A' ? 'Ayala Center' : 'Pier 1'}…`}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); if (value) { typing.current = true; onChange(null); } }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          className="h-12 min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-base placeholder:text-[var(--fg-muted)]"
        />
        <button type="button" onClick={onPickOnMap} aria-pressed={picking} aria-label={`Pick ${label.toLowerCase()} on the map${pickAvailable ? '' : ' (unavailable)'}`} title={pickAvailable ? 'Pick on map' : 'Map unavailable'} disabled={!pickAvailable}
          className={`grid size-12 shrink-0 place-items-center rounded-xl border disabled:cursor-not-allowed disabled:opacity-50 ${picking ? 'border-transparent bg-[var(--fg)] text-[var(--bg)]' : 'border-[var(--border)] hover:bg-[var(--bg-muted)]'}`}>
          <Icon.Pin />
        </button>
        <button type="button" onClick={onLocate} aria-label={`Use my location as ${label.toLowerCase()}`} title="Use my location"
          className="grid size-12 shrink-0 place-items-center rounded-xl border border-[var(--border)] hover:bg-[var(--bg-muted)]">
          <Icon.Locate />
        </button>
      </div>
      {showList && (
        <ul id={listId} role="listbox" aria-label={`${label} suggestions`}
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] py-1 shadow-lg">
          {options.map((o, i) => (
            <li key={`${o.kind}-${o.id}`} id={`${id}-opt-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); choose(o); }}
              className={`flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2 ${i === active ? 'bg-[var(--bg-muted)]' : ''}`}>
              {o.kind === 'saved' ? <Icon.Star size={16} filled className="text-amber-500" /> : o.kind === 'action' ? <Icon.Search size={16} className="text-[var(--fg-muted)]" /> : <Icon.Pin size={16} className="text-[var(--fg-muted)]" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate">{o.name}</span>
                {o.detail && <span className="block break-words text-xs leading-4 text-[var(--fg-muted)]">{o.detail}</span>}
              </span>
            </li>
          ))}
          {addr.q === text.trim() && addr.status === 'loading' && <li role="presentation" className="px-3 py-2 text-sm text-[var(--fg-muted)]">Searching addresses…</li>}
          {addr.q === text.trim() && addr.error && <li role="presentation" className="px-3 py-2 text-sm text-[var(--fg-muted)]">{addr.error}</li>}
          {(options.some((o) => o.kind === 'address' || o.kind === 'action')) && (
            <li role="presentation" className="border-t border-[var(--border)] px-3 pt-1.5 pb-1 text-[11px] text-[var(--fg-muted)]">
              Address search by Nominatim, © OpenStreetMap contributors
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
LocationInput.propTypes = {
  label: PropTypes.string.isRequired,
  letter: PropTypes.oneOf(['A', 'B']).isRequired,
  value: PropTypes.object,
  index: PropTypes.array.isRequired,
  saved: PropTypes.array.isRequired,
  nearbyCoord: PropTypes.array,
  pickAvailable: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
  onPickOnMap: PropTypes.func.isRequired,
  picking: PropTypes.bool,
  onLocate: PropTypes.func.isRequired,
};

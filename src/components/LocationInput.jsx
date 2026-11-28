import { useEffect, useId, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { searchLocations } from '../lib/search.js';
import { Icon } from './icons.jsx';

/**
 * Accessible combobox for picking a trip endpoint from local data
 * (terminals, ports, landmarks, named stops, saved places).
 * @param {{
 *  label:string, letter:'A'|'B', value:{coord:[number, number], name:string|null}|null,
 *  index: import('../lib/search.js').LocationHit[], saved: {id:string,name:string,coord:[number, number]}[],
 *  onChange:(v:{coord:[number, number], name:string|null}|null)=>void,
 *  onPickOnMap:()=>void, picking:boolean, onLocate:()=>void,
 * }} props
 */
export default function LocationInput({ label, letter, value, index, saved, onChange, onPickOnMap, picking, onLocate }) {
  const id = useId();
  const [text, setText] = useState(value?.name || '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  // Sync the field from outside changes (map pick, swap, URL). Clearing caused by
  // the user's own typing must not wipe what they're typing.
  const typing = useRef(false);
  useEffect(() => {
    if (typing.current && !value) { typing.current = false; return; }
    typing.current = false;
    setText(value ? value.name || 'Dropped pin' : '');
  }, [value?.coord?.[0], value?.coord?.[1], value?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const options = useMemo(() => {
    if (text.trim().length < 2 || (value && text === (value.name || 'Dropped pin')))
      return saved.map((s) => ({ id: s.id, name: s.name, kind: 'saved', coord: s.coord, detail: 'Saved' }));
    const savedHits = searchLocations(saved.map((s) => ({ ...s, kind: 'saved', detail: 'Saved' })), text, 3);
    return [...savedHits, ...searchLocations(index, text, 8 - savedHits.length)];
  }, [text, index, saved, value]);

  const choose = (o) => {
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
  const showList = open && options.length > 0;

  return (
    <div className="relative">
      <label htmlFor={`${id}-input`} className="sr-only">{label}</label>
      <div className="flex items-center gap-2">
        <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold text-white ${letter === 'A' ? 'bg-gray-900 dark:bg-gray-200 dark:text-gray-900' : 'bg-[var(--color-brand)]'}`}>{letter}</span>
        <input
          id={`${id}-input`}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${id}-opt-${active}` : undefined}
          value={text}
          placeholder={label}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); if (value) { typing.current = true; onChange(null); } }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          className="h-12 min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-base placeholder:text-[var(--fg-muted)]"
        />
        <button type="button" onClick={onPickOnMap} aria-pressed={picking} aria-label={`Pick ${label.toLowerCase()} on the map`} title="Pick on map"
          className={`grid size-12 shrink-0 place-items-center rounded-xl border ${picking ? 'border-transparent bg-[var(--fg)] text-[var(--bg)]' : 'border-[var(--border)] hover:bg-[var(--bg-muted)]'}`}>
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
              {o.kind === 'saved' ? <Icon.Star size={16} filled className="text-amber-500" /> : <Icon.Pin size={16} className="text-[var(--fg-muted)]" />}
              <span className="min-w-0 flex-1 truncate">{o.name}</span>
              <span className="shrink-0 text-xs text-[var(--fg-muted)] capitalize">{o.detail}</span>
            </li>
          ))}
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
  onChange: PropTypes.func.isRequired,
  onPickOnMap: PropTypes.func.isRequired,
  picking: PropTypes.bool,
  onLocate: PropTypes.func.isRequired,
};

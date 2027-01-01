// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import LocationInput from './LocationInput.jsx';
import TripPlanner from './TripPlanner.jsx';
import RouteBrowser from './RouteBrowser.jsx';
import RouteDetail from './RouteDetail.jsx';
import { norm } from '../lib/search.js';

afterEach(cleanup);

const index = [
  { id: 'a', name: 'Ayala Center Cebu', kind: 'landmark', coord: [123.905, 10.318], detail: 'mall' },
  { id: 'b', name: 'Cebu South Bus Terminal', kind: 'bus_terminal', coord: [123.8935, 10.2979], detail: 'Bus terminal' },
];

/** LocationInput wired like the app does: value lives in the parent. */
function Harness({ initial = null, onChange = () => {} }) {
  const [v, setV] = useState(initial);
  return (
    <LocationInput label="Starting point" letter="A" value={v} index={index} saved={[]}
      onChange={(x) => { setV(x); onChange(x); }} onPickOnMap={() => {}} picking={false} onLocate={() => {}} />
  );
}

describe('LocationInput (combobox)', () => {
  it('suggests matches and selects with the keyboard', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const box = screen.getByRole('combobox', { name: 'Starting point' });
    await userEvent.type(box, 'south bus');
    const list = screen.getByRole('listbox');
    expect(within(list).getAllByRole('option')[0].textContent).toMatch(/Cebu South Bus Terminal/);
    expect(box.getAttribute('aria-expanded')).toBe('true');
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenLastCalledWith({ coord: [123.8935, 10.2979], name: 'Cebu South Bus Terminal' });
    expect(box.value).toBe('Cebu South Bus Terminal');
  });

  it('keeps what you type when editing a chosen place', async () => {
    render(<Harness initial={{ coord: [123.905, 10.318], name: 'Ayala Center Cebu' }} />);
    const box = screen.getByRole('combobox', { name: 'Starting point' });
    await userEvent.type(box, 'x');
    expect(box.value).toBe('Ayala Center Cebux');
  });

  it('closes suggestions on Escape', async () => {
    render(<Harness />);
    const box = screen.getByRole('combobox', { name: 'Starting point' });
    await userEvent.type(box, 'ayala');
    expect(screen.queryByRole('listbox')).not.toBeNull();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});

const route = (id, code, mode, extra = {}) => ({
  id, groupId: `g-${id}`, code, name: `${code} line`, from: 'Colon', to: 'Talamban', mode, modeSource: 'tag',
  operator: null, direction: 'outbound', reverseMapped: true, geometry: [], stops: [], fare: null, schedule: null, notes: [], ...extra,
});

describe('TripPlanner', () => {
  const r13 = route('r13', '13C', 'jeep_traditional', { fare: { formula: { base: 14, baseKm: 4, perKm: 2 } } });
  const stopById = new Map([['s1', { coord: [123.90, 10.29] }], ['x', { coord: [123.905, 10.30] }], ['s2', { coord: [123.91, 10.31] }]]);
  const data = { locationIndex: index, routeById: new Map([['r13', r13]]), stopById, meta: { discounts: { percent: 20, eligible: ['students', 'senior citizens', 'persons with disabilities'] } } };
  const leg = { type: 'ride', routeId: 'r13', reversed: false, assumed: false, from: { name: 'Colon', stopId: 's1' }, to: { name: 'Talamban', stopId: 's2' },
    stopIds: ['s1', 'x', 's2'], distM: 6000, waitMin: 5, min: 30, departure: null, traffic: 'evening rush hour', fare: 18 };
  const option = { legs: [leg], totalMin: 35, walkM: 0, transfers: 0, fare: { amount: 18, complete: true }, signature: 'r13', labels: ['fastest'],
    departAt: new Date('2026-11-30T09:00:00.000Z'), arriveAt: new Date('2026-11-30T09:35:00.000Z') };
  const props = {
    data, from: { coord: [0, 0], name: 'A' }, to: { coord: [1, 1], name: 'B' }, modes: [], departAt: null, walkingPreference: 'balanced', onWalkingPreference: vi.fn(), selectedStep: null, onStepSelect: vi.fn(),
    onFrom() {}, onTo() {}, onSwap() {}, onModes() {}, onDepart: vi.fn(), picking: null, onPick() {}, onLocate() {},
    result: { status: 'done', options: [option] }, selected: 0, onSelect() {},
    favs: { places: [], togglePlace() {}, isPlaceFav: () => false }, locateError: null,
  };

  it('shows label, clock times, estimated fare and traffic note', () => {
    render(<TripPlanner {...props} />);
    expect(screen.getByText('Fastest est.')).toBeTruthy();
    expect(screen.getByText(/17:00 → 17:35/)).toBeTruthy();
    expect(screen.getAllByText(/₱18 est\./).length).toBeGreaterThan(0);
    expect(screen.getByText(/evening rush hour/)).toBeTruthy();
    expect(screen.getByText(/get 20% off/)).toBeTruthy();
    expect(screen.getByText('Recommended')).toBeTruthy();
    expect(screen.getByText('Selected')).toBeTruthy();
    const selected = screen.getByRole('button', { expanded: true });
    expect(selected.getAttribute('aria-controls')).toBe('journey-steps-0');
    expect(document.getElementById('journey-steps-0')).toBeTruthy();
  });

  it('says "Fare unverified" when a ride has no fare', () => {
    const unpriced = { ...option, legs: [{ ...leg, fare: null }], fare: { amount: null, complete: false } };
    render(<TripPlanner {...props} result={{ status: 'done', options: [unpriced] }} />);
    expect(screen.getAllByText(/Fare unverified|fare unverified/).length).toBeGreaterThan(0);
  });

  it('labels a partial unverified listing without presenting it as the complete payable fare', () => {
    const partial = { ...option, legs: [{ ...leg, fare: 960, fareComplete: false, fareComparable: false }], fare: { amount: 960, complete: false, comparable: false } };
    render(<TripPlanner {...props} result={{ status: 'done', options: [partial] }} />);
    expect(screen.getAllByText('Reported ₱960; total unverified').length).toBeGreaterThan(0);
  });

  it('switches to a chosen departure time', () => {
    render(<TripPlanner {...props} />);
    const later = screen.getByRole('button', { name: 'Depart at…' });
    expect(later.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'Leave now' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(later);
    expect(props.onDepart).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/));
  });

  it('exposes the walking preference as a keyboard-operable choice', () => {
    render(<TripPlanner {...props} />);
    expect(screen.getByRole('button', { name: 'Balanced' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Extended' }));
    expect(props.onWalkingPreference).toHaveBeenCalledWith('extended');
  });

  it('lets commuters focus an itinerary step on the map', () => {
    render(<TripPlanner {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show step 1 on map' }));
    expect(props.onStepSelect).toHaveBeenCalledWith(0);
  });

  it('explains when no option is found', () => {
    const onModes = vi.fn();
    render(<TripPlanner {...props} modes={['ferry']} onModes={onModes} result={{ status: 'done', options: [] }} />);
    expect(screen.getByText(/No mapped option found/)).toBeTruthy();
    expect(screen.getByText(/doesn’t confirm that no service exists/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Allow a longer walk' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear mode filters' }));
    expect(props.onWalkingPreference).toHaveBeenCalledWith('extended');
    expect(onModes).toHaveBeenCalledWith([]);
  });
});

describe('RouteBrowser', () => {
  const groups = [route('a', '13C', 'jeep_traditional'), route('b', 'MY01', 'city_bus', { from: 'SRP', to: 'SM Cebu' })]
    .map((r) => ({ id: r.groupId, routes: [r], primary: r, searchText: norm(`${r.code} ${r.from} ${r.to}`) }));
  const favs = { isRouteFav: () => false, toggleRoute: vi.fn() };

  function Browser() {
    const [q, setQ] = useState('');
    const [modes, setModes] = useState(new Set());
    return <RouteBrowser data={{ groups }} query={q} modes={modes} onQuery={setQ} onModes={setModes} favs={favs} />;
  }

  it('filters by search and by mode chip', async () => {
    render(<Browser />);
    expect(screen.getByText('2 lines')).toBeTruthy();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search routes' }), 'srp');
    expect(screen.getByText('1 line')).toBeTruthy();
    expect(screen.getByRole('link', { name: /MY01.*SRP.*SM Cebu/ })).toBeTruthy();
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Search routes' }));
    await userEvent.click(screen.getByRole('button', { name: /^Jeepney$/ }));
    expect(screen.getByRole('button', { name: /^Jeepney$/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('1 line')).toBeTruthy();
  });

  it('shows a skeleton while loading', () => {
    render(<RouteBrowser data={null} query="" modes={new Set()} onQuery={() => {}} onModes={() => {}} favs={favs} />);
    const status = screen.getByRole('status');
    expect(status.getAttribute('aria-busy')).toBe('true');
    expect(status.textContent).toMatch(/Loading…/);
  });

  it('disables the modern jeepney filter when the dataset has no classified records', () => {
    render(<RouteBrowser data={{ groups: [], routes: [] }} query="" modes={new Set()} onQuery={() => {}} onModes={() => {}} favs={favs} />);
    expect(screen.getByRole('button', { name: 'Modern jeepney' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: 'Modern jeepney' }).getAttribute('title')).toMatch(/current dataset/);
  });

  it('shows distinguishing source names for separate route groups with the same code', () => {
    const first = route('04D-a', '04D', 'jeep_traditional', { name: '04D via Escario and Jones' });
    const second = route('04D-b', '04D', 'jeep_traditional', { name: '04D via Ramos' });
    const duplicateGroups = [first, second].map((item) => ({ id: item.groupId, routes: [item], primary: item, searchText: norm(item.name) }));
    render(<RouteBrowser data={{ groups: duplicateGroups, routes: [first, second] }} query="" modes={new Set()} onQuery={() => {}} onModes={() => {}} favs={favs} />);
    expect(screen.getByText('04D via Escario and Jones')).toBeTruthy();
    expect(screen.getByText('04D via Ramos')).toBeTruthy();
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });
});

describe('RouteDetail fare confidence', () => {
  it('labels incomplete numeric fares as reported and not a complete total', () => {
    const item = route('oceanjet-test', null, 'ferry', {
      name: 'OceanJet Cebu–Tagbilaran',
      source: { type: 'manual', url: 'https://example.com/fare' },
      fare: { amount: 960, complete: false, comparisonEligible: false, text: '₱960 tourist / open air; ₱1,450 business', label: 'Unverified listing' },
    });
    const variant = { key: item.id, route: item, status: 'same-relation', from: 'Cebu', to: 'Tagbilaran', reversed: false };
    render(<RouteDetail
      data={{ stopById: new Map(), meta: {} }}
      group={{ id: item.groupId, routes: [item] }}
      variants={[variant]}
      variant={variant}
      onFocus={() => {}}
      favs={{ isRouteFav: () => false, toggleRoute: () => {} }}
    />);
    expect(screen.getByText(/Reported fare: ₱960 tourist \/ open air; ₱1,450 business; complete total unverified/)).toBeTruthy();
    expect(screen.getByText(/Confirm the full amount and fees with the operator/)).toBeTruthy();
  });
});

// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useServiceWorkerUpdate } from './useServiceWorkerUpdate.js';

afterEach(() => {
  cleanup();
  delete navigator.serviceWorker;
});

function eventTarget() {
  const listeners = new Map();
  return {
    addEventListener: vi.fn((type, callback) => listeners.set(type, callback)),
    removeEventListener: vi.fn((type) => listeners.delete(type)),
    fire: (type) => listeners.get(type)?.(),
  };
}

describe('useServiceWorkerUpdate', () => {
  it('offers a waiting update only after a controlled app receives a new worker', async () => {
    const worker = { state: 'installing', ...eventTarget() };
    const waitingWorker = { postMessage: vi.fn() };
    const registrationEvents = eventTarget();
    const registration = { installing: worker, waiting: waitingWorker, ...registrationEvents };
    const serviceWorker = {
      controller: {},
      ...eventTarget(),
      register: vi.fn().mockResolvedValue(registration),
      getRegistration: vi.fn().mockResolvedValue(registration),
    };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker });

    const { result } = renderHook(() => useServiceWorkerUpdate(true));
    await waitFor(() => expect(registration.addEventListener).toHaveBeenCalledWith('updatefound', expect.any(Function)));
    act(() => registrationEvents.fire('updatefound'));
    act(() => { worker.state = 'installed'; worker.fire('statechange'); });
    await waitFor(() => expect(result.current.visible).toBe(true));

    await act(async () => result.current.updateNow());
    expect(waitingWorker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(result.current.updating).toBe(true);
    act(() => result.current.later());
    expect(result.current.visible).toBe(false);
  });

  it('does not interrupt a first installation that has no active controller', async () => {
    const worker = { state: 'installing', ...eventTarget() };
    const registrationEvents = eventTarget();
    const registration = { installing: worker, waiting: null, ...registrationEvents };
    const serviceWorker = { controller: null, ...eventTarget(), register: vi.fn().mockResolvedValue(registration) };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker });
    const { result } = renderHook(() => useServiceWorkerUpdate(true));
    await waitFor(() => expect(registration.addEventListener).toHaveBeenCalled());
    act(() => registrationEvents.fire('updatefound'));
    act(() => { worker.state = 'installed'; worker.fire('statechange'); });
    expect(result.current.visible).toBe(false);
  });
});

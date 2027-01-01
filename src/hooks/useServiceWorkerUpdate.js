import { useCallback, useEffect, useRef, useState } from 'react';

/** Register the app worker and expose an explicit, user-controlled update. */
export function useServiceWorkerUpdate(enabled = import.meta.env.PROD) {
  const [waiting, setWaiting] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const updatingRef = useRef(false);

  useEffect(() => {
    if (!enabled || !('serviceWorker' in navigator)) return undefined;
    let registration;
    let disposed = false;
    let workerListener;
    const onUpdateFound = () => {
      const worker = registration?.installing;
      if (!worker) return;
      workerListener = () => {
        if (!disposed && worker.state === 'installed' && navigator.serviceWorker.controller) {
          setWaiting(true);
          setDismissed(false);
        }
      };
      worker.addEventListener('statechange', workerListener);
      workerListener();
    };
    const register = () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).then((value) => {
        if (disposed) return;
        registration = value;
        if (registration.waiting && navigator.serviceWorker.controller) setWaiting(true);
        registration.addEventListener('updatefound', onUpdateFound);
      }).catch(() => { /* Core app remains usable if persistent workers are unavailable. */ });
    };
    if (document.readyState === 'complete') register();
    else addEventListener('load', register, { once: true });

    let reloading = false;
    const onControllerChange = () => {
      if (!updatingRef.current) return;
      if (reloading) return;
      reloading = true;
      location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    return () => {
      disposed = true;
      removeEventListener('load', register);
      registration?.removeEventListener('updatefound', onUpdateFound);
      registration?.installing?.removeEventListener('statechange', workerListener);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, [enabled]);

  const updateNow = useCallback(async () => {
    if (!('serviceWorker' in navigator)) return;
    const registration = await navigator.serviceWorker.getRegistration('./');
    if (!registration?.waiting) return;
    updatingRef.current = true;
    setUpdating(true);
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  }, []);
  const later = useCallback(() => setDismissed(true), []);
  return { visible: waiting && !dismissed, updating, updateNow, later };
}

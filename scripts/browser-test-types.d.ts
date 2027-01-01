import type { Map as MapLibreMap } from 'maplibre-gl';

declare global {
  interface Window {
    /** Exposed only by the E2E build for deterministic camera assertions. */
    __waypointrE2EMap?: MapLibreMap;
  }

  interface Performance {
    /** Chromium-specific heap sample; unavailable in other browser engines. */
    memory?: {
      usedJSHeapSize: number;
      totalJSHeapSize: number;
    };
  }
}

export {};

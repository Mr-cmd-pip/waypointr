# Map startup performance

## Startup ordering

The production app keeps MapLibre split into its own vendor chunk and MapView chunk. The app route shell, route search and local transportation data remain usable while the style initializes. The default map is still functional; no production-only fixture or hidden-map performance path was added.

The place directory may include ports and terminals far outside the current Cebu viewport. Marker objects are created with canonical coordinates, but DOM marker elements are attached only within 320 CSS pixels of the viewport. Marker sets resynchronize on camera movement and map resize. Route geometry sources/layers remain persistent and selected route identity is unchanged.

## Measurements

On the local production-shaped fixture with WebGL enabled (Chromium, 1366×768), search ready was 200 ms, route directory 322 ms and MapLibre-ready 540 ms. At 390×844, the corresponding observations were 87, 176 and 307 ms. These include browser timing/fixture startup and are not live-tile latency measurements.

Initial Lighthouse traces showed cold available-tile long tasks of 586 ms in app entry, 170 ms in MapView and 296 ms in MapLibre. Because these are one run's chunk-attributed tasks, not additive per-function profiles, they are listed as the largest observations rather than an exact breakdown of total TBT. Live and blocked condition medians are in `FINAL_LIGHTHOUSE_REPORT.md`.

## Runtime stability

The 100-route / 100-variant / 100-zoom browser stress completed with 9 sources, 76 style layers, and no page errors. Five comparable memory cycles held at 7 sources and 15 layers (fixture style), with no source/layer accumulation. Live tile availability remains external to the app.

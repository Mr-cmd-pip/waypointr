import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { writeFile } from 'node:fs/promises';

const base = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173';
const app = (path) => new URL(String(path).replace(/^\/+/, ''), `${base.replace(/\/+$/, '')}/`).toString();
const fixtureStyle = { version: 8, sources: {}, layers: [{ id: 'geometry-test-background', type: 'background', paint: { 'background-color': '#eceff1' } }] };
const capture = async (page, info, name) => {
  const outputRoot = process.env.WAYPOINTR_SCREENSHOT_DIR || `artifacts/screenshots/phase3/after/${info.project.name}`;
  const path = `${outputRoot}/${name}.jpg`;
  await mkdir(dirname(path), { recursive: true });
  // Keep the WebGL canvas at its real viewport size. Chromium's full-page
  // capture expands the document without asking MapLibre to resize, which can
  // produce a blank canvas while DOM markers still appear in the screenshot.
  await page.screenshot({ path, fullPage: false, type: 'jpeg', quality: 88 });
};
const setMapZoomForAudit = async (page, map, target, center) => {
  const hasTestMap = await page.evaluate(() => Boolean(window.__waypointrE2EMap));
  if (hasTestMap) {
    const camera = await page.evaluate(({ zoom, center: nextCenter }) => new Promise((resolve) => {
      const instance = window.__waypointrE2EMap;
      instance.once('render', () => resolve({ zoom: instance.getZoom(), center: instance.getCenter().toArray() }));
      instance.jumpTo({ zoom, center: nextCenter });
    }), { zoom: target, center });
    await expect.poll(async () => Number(await map.getAttribute('data-map-zoom'))).toBeCloseTo(target, 2);
    expect(camera.center[0]).toBeCloseTo(center[0], 4);
    expect(camera.center[1]).toBeCloseTo(center[1], 4);
    return camera.zoom;
  }

  // The production bundle deliberately omits the E2E camera hook. Exercise
  // real MapLibre controls there and assert the achieved zoom from the map.
  const zoomIn = page.locator('.maplibregl-ctrl-zoom-in');
  const zoomOut = page.locator('.maplibregl-ctrl-zoom-out');
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const current = Number(await map.getAttribute('data-map-zoom'));
    if (Math.abs(current - target) <= 0.55) return current;
    const control = current < target ? zoomIn : zoomOut;
    await control.click();
    await page.waitForTimeout(600);
  }
  const actual = Number(await map.getAttribute('data-map-zoom'));
  expect(Math.abs(actual - target), `production controls should reach zoom ${target}, achieved ${actual.toFixed(3)}`).toBeLessThanOrEqual(0.55);
  return actual;
};

test('unsequenced route overviews select matching geometry with a deterministic MapLibre style', async ({ page }) => {
  const webgl2 = await page.evaluate(() => { try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; } });
  test.skip(!webgl2, 'This browser runtime cannot render a MapLibre WebGL2 canvas.');
  await page.route('https://tiles.openfreemap.org/styles/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixtureStyle) }));
  const routes = await (await page.request.get(app('data/routes.json'))).json();
  for (const code of ['17B', '12G', '17C', '17D']) {
    const route = routes.find((item) => item.code === code);
    await page.goto(app(`#/route/${encodeURIComponent(route.groupId)}?r=${encodeURIComponent(route.id)}`));
    const map = page.locator('[data-map-ready]');
    await expect(map).toHaveAttribute('data-map-ready', 'true');
    await expect(map).toHaveAttribute('data-highlight-route', route.id);
    await expect(map).toHaveAttribute('data-highlight-component-count', String(route.geometry.length));
    await expect(map).toHaveAttribute('data-highlight-directional', 'false');
    await expect.poll(async () => Number(await map.getAttribute('data-rendered-route-features'))).toBeGreaterThan(0);
  }
});

test('selected route remains rendered at a fractional MapLibre zoom', async ({ page }) => {
  const webgl2 = await page.evaluate(() => { try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; } });
  test.skip(!webgl2, 'This browser runtime cannot render a MapLibre WebGL2 canvas.');
  await page.route('https://tiles.openfreemap.org/styles/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixtureStyle) }));
  const routes = await (await page.request.get(app('data/routes.json'))).json();
  const route = routes.find((item) => item.code === '17B');
  await page.goto(app(`#/route/${encodeURIComponent(route.groupId)}?r=${encodeURIComponent(route.id)}`));
  const map = page.locator('[data-map-ready]');
  const canvas = page.locator('.maplibregl-canvas');
  await expect(canvas).toBeVisible();
  await expect(map).toHaveAttribute('data-map-ready', 'true');
  await expect(map).toHaveAttribute('data-highlight-route', route.id);
  const before = Number(await map.getAttribute('data-map-zoom'));
  const fractional = before + 0.37;
  await page.evaluate((zoom) => window.__waypointrE2EMap?.jumpTo({ zoom }), fractional);
  await expect.poll(async () => Number(await map.getAttribute('data-map-zoom'))).toBeCloseTo(fractional, 2);
  const after = await page.evaluate(() => window.__waypointrE2EMap?.getZoom());
  expect(Math.abs(after - Math.round(after))).toBeGreaterThan(0.005);
  await expect.poll(async () => Number(await map.getAttribute('data-rendered-route-features'))).toBeGreaterThan(0);
});

test('place and terminal icons stay anchored to their coordinates across zoom levels', async ({ page }) => {
  const webgl2 = await page.evaluate(() => { try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; } });
  test.skip(!webgl2, 'This browser runtime cannot render a MapLibre WebGL2 canvas.');
  await page.route('https://tiles.openfreemap.org/styles/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixtureStyle) }));
  const places = await (await page.request.get(app('data/places.json'))).json();
  const place = places.find((item) => item.name === 'Cebu IT Park Transport Terminal');
  expect(place, 'the stable terminal fixture exists').toBeTruthy();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(app('/'));
  const mapElement = page.locator('[data-map-ready]');
  await expect(mapElement).toHaveAttribute('data-map-ready', 'true');
  const marker = page.locator(`.wp-marker[data-place-id="${place.id}"]`);
  await expect(marker).toBeAttached();
  const measurements = [];
  for (const zoom of [12.6, 14, 17, 19, 13]) {
    await page.evaluate(({ targetZoom, center }) => new Promise((resolve) => {
      const instance = window.__waypointrE2EMap;
      instance.once('idle', resolve);
      instance.jumpTo({ zoom: targetZoom, center });
    }), { targetZoom: zoom, center: place.coord });
    await expect.poll(async () => Number(await mapElement.getAttribute('data-map-zoom'))).toBeCloseTo(zoom, 1);
    await expect(marker).toHaveAttribute('aria-hidden', 'false');
    const measure = await page.evaluate(({ placeId, coord }) => {
      const instance = window.__waypointrE2EMap;
      const icon = document.querySelector(`.wp-marker[data-place-id="${placeId}"]`);
      const pin = icon?.closest('.maplibregl-marker');
      const bounds = pin.getBoundingClientRect();
      const projected = instance.project(coord);
      const translate = [...pin.style.transform.matchAll(/translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/g)].at(-1);
      return {
        errorX: Number(translate?.[1]) - projected.x,
        errorY: Number(translate?.[2]) - projected.y,
        width: bounds.width,
        height: bounds.height,
      };
    }, { placeId: place.id, coord: place.coord });
    expect(Math.abs(measure.errorX), `icon horizontal anchor error at zoom ${zoom}`).toBeLessThan(1.1);
    expect(Math.abs(measure.errorY), `icon vertical anchor error at zoom ${zoom}`).toBeLessThan(1.1);
    measurements.push(measure);
  }
  for (const measure of measurements.slice(1)) {
    expect(measure.width).toBeCloseTo(measurements[0].width, 1);
    expect(measure.height).toBeCloseTo(measurements[0].height, 1);
  }
});

test('overlapping terminal markers collapse into an accessible chooser and restore focus', async ({ page }, info) => {
  test.setTimeout(60_000);
  const webgl2 = await page.evaluate(() => { try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; } });
  test.skip(!webgl2, 'This browser runtime cannot render a MapLibre WebGL2 canvas.');
  await page.route('https://tiles.openfreemap.org/styles/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixtureStyle) }));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(app('/'));
  // On this unselected initial view, data-selected-route is added by the
  // post-style effect. Select the stable readiness attribute first so a slow
  // mobile WebGL startup is awaited instead of treating its late attribute as
  // a missing map.
  const map = page.locator('[data-map-ready]');
  await expect(map).toHaveAttribute('data-map-ready', 'true');
  await expect.poll(async () => Number(await map.getAttribute('data-place-marker-total'))).toBeGreaterThan(0);
  expect(Number(await map.getAttribute('data-place-marker-mounted-count'))).toBeLessThan(Number(await map.getAttribute('data-place-marker-total')));
  await expect(map).toHaveAttribute('data-selected-route', '');
  for (let i = 0; i < 3; i += 1) {
    await page.locator('.maplibregl-ctrl-zoom-in').click();
    await page.waitForTimeout(280);
  }
  await expect.poll(async () => Number(await map.getAttribute('data-place-marker-cluster-count'))).toBeGreaterThan(0);
  const overlappingVisiblePairs = await page.locator('.wp-marker[aria-hidden="false"]').evaluateAll((nodes) => {
    const boxes = nodes.map((node) => node.getBoundingClientRect());
    const collisions = [];
    for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i]; const b = boxes[j];
      if (!(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)) collisions.push({ first: nodes[i].getAttribute('aria-label'), second: nodes[j].getAttribute('aria-label'), firstBox: { x: a.x, y: a.y, w: a.width, h: a.height }, secondBox: { x: b.x, y: b.y, w: b.width, h: b.height } });
    }
    return collisions;
  });
  expect(overlappingVisiblePairs, 'visible terminal marker elements do not overlap').toEqual([]);
  await mkdir('test-results', { recursive: true });
  await writeFile(`test-results/map-marker-collisions-${info.project.name}.json`, JSON.stringify({
    viewport: page.viewportSize(),
    zoom: Number(await map.getAttribute('data-map-zoom')),
    visibleMarkers: Number(await map.getAttribute('data-place-marker-visible-count')),
    overlappingGroups: Number(await map.getAttribute('data-place-marker-cluster-count')),
    hiddenCollidingMarkers: Number(await map.getAttribute('data-place-marker-hidden-collision-count')),
    measuredOverlappingVisiblePairs: overlappingVisiblePairs.length,
  }, null, 2));
  await capture(page, info, `terminal-markers-zoom-${Number(await map.getAttribute('data-map-zoom')).toFixed(2)}`);
  const cluster = page.locator('.wp-marker[aria-haspopup="dialog"]').first();
  await cluster.focus();
  await expect(cluster).toBeFocused();
  await page.keyboard.press('Enter');
  const chooser = page.getByRole('dialog', { name: 'Nearby terminals and ports' });
  await expect(chooser).toBeVisible();
  await expect.poll(async () => chooser.getByRole('link').count()).toBeGreaterThan(1);
  const accessibility = await new AxeBuilder({ page }).include('.wp-popup').analyze();
  expect(accessibility.violations.filter((violation) => ['critical', 'serious'].includes(violation.impact))).toEqual([]);
  await capture(page, info, 'terminal-marker-chooser-open');
  await page.keyboard.press('Escape');
  await expect(chooser).toBeHidden();
  await expect(cluster).toBeFocused();
});

test('MapLibre backing canvas resizes when the desktop panel collapses and reopens', async ({ page }) => {
  const webgl2 = await page.evaluate(() => { try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; } });
  test.skip(!webgl2, 'This browser runtime cannot render a MapLibre WebGL2 canvas.');
  await page.route('https://tiles.openfreemap.org/styles/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixtureStyle) }));
  await page.setViewportSize({ width: 1440, height: 900 });
  const routes = await (await page.request.get(app('data/routes.json'))).json();
  const route = routes.find((item) => item.code === '12L');
  await page.goto(app(`#/route/${encodeURIComponent(route.groupId)}?r=${encodeURIComponent(route.id)}`));
  const map = page.locator('[data-selected-route]');
  const canvas = page.locator('.maplibregl-canvas');
  await expect(map).toHaveAttribute('data-map-ready', 'true');
  const before = await canvas.evaluate((node) => ({ backing: node.width, css: node.clientWidth, dpr: window.devicePixelRatio }));
  await page.getByRole('button', { name: 'Hide route panel' }).click();
  await expect(page.getByRole('button', { name: 'Show route panel' })).toBeVisible();
  await expect.poll(async () => canvas.evaluate((node) => node.width)).toBeGreaterThan(before.backing);
  const expanded = await canvas.evaluate((node) => ({ backing: node.width, css: node.clientWidth, dpr: window.devicePixelRatio }));
  // WebKit can cap an emulated high-DPR canvas at the device's maximum
  // renderbuffer size. Require backing pixels to grow and stay nonzero; exact
  // DPR equality is not a valid invariant on that hardware emulation.
  expect(expanded.backing).toBeGreaterThan(0);
  expect(expanded.css).toBeGreaterThan(0);
  const expandedContainerWidth = await map.evaluate((node) => node.clientWidth);
  expect(Math.abs(expanded.css - expandedContainerWidth)).toBeLessThanOrEqual(1);
  await expect(map).toHaveAttribute('data-selected-route', route.id);
  await page.getByRole('button', { name: 'Show route panel' }).click();
  await expect(page.getByRole('button', { name: 'Hide route panel' })).toBeVisible();
  await expect.poll(async () => canvas.evaluate((node) => node.width)).toBeLessThan(expanded.backing);
  const collapsed = await canvas.evaluate((node) => ({ backing: node.width, css: node.clientWidth, dpr: window.devicePixelRatio }));
  expect(collapsed.backing).toBeGreaterThan(0);
  expect(collapsed.css).toBeGreaterThan(0);
  const collapsedContainerWidth = await map.evaluate((node) => node.clientWidth);
  expect(Math.abs(collapsed.css - collapsedContainerWidth)).toBeLessThanOrEqual(1);
});

test('related combined PTv1 route overviews remain visible across representative zooms @live', async ({ page }, info) => {
  test.skip(!process.env.WAYPOINTR_LIVE_MAP, 'Requires a live WebGL2 map and public vector tiles.');
  test.setTimeout(120_000);
  const routes = await (await page.request.get(app('data/routes.json'))).json();
  const networkFailures = [];
  const tileResponses = [];
  page.on('requestfailed', (request) => networkFailures.push(`${request.url()} — ${request.failure()?.errorText || 'failed'}`));
  page.on('response', (response) => {
    if (/tiles\.openfreemap\.org\/(styles|planet)\//.test(response.url())) tileResponses.push({ status: response.status(), url: response.url() });
  });
  const codes = process.env.WAYPOINTR_ROUTE_CODES?.split(',').filter(Boolean) || ['17B', '12G', '17C', '17D'];
  await page.goto(app('/'));
  const webgl2 = await page.evaluate(() => {
    try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; }
  });
  test.skip(!webgl2, 'This runtime cannot verify live MapLibre WebGL rendering.');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  for (const code of codes) {
    const route = routes.find((item) => item.code === code);
    expect(route, `${code} route is present`).toBeTruthy();
    expect(route.direction).toBe('both');
    expect(route.stopsSource).toBe('derived');
    if (code !== codes[0]) await page.getByRole('link', { name: /^Routes$/ }).click();
    const search = page.getByRole('searchbox', { name: 'Search routes' });
    await search.fill(code);
    const result = page.locator('.route-result-link').filter({ hasText: code }).first();
    await expect(result).toBeVisible();
    await result.click();
    const map = page.locator('[data-selected-route]');
    await expect(page.getByText(route.name, { exact: true })).toBeVisible();
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();
    await expect(map).toHaveAttribute('data-highlight-route', route.id);
    try {
      await expect(map).toHaveAttribute('data-selected-route', route.id, { timeout: 15_000 });
      await expect.poll(async () => Number(await map.getAttribute('data-rendered-route-features'))).toBeGreaterThan(0);
    } catch (error) {
      await mkdir('test-results', { recursive: true });
      await writeFile('test-results/live-route-map-diagnostic.json', JSON.stringify({ code, routeId: route.id, url: page.url(), attributes: await map.evaluate((node) => Object.fromEntries([...node.attributes].map((item) => [item.name, item.value]))), networkFailures, tileResponses }, null, 2));
      throw error;
    }
    await page.getByRole('button', { name: 'Fit route' }).click();
    const zooms = code === '17B'
      ? Array.from({ length: 14 }, (_, index) => index + 6)
      : [9, 11, 13, 15, 17, 19];
    for (const target of zooms) {
      const priorIdle = Number(await map.getAttribute('data-map-idle-count') || 0);
      for (let attempts = 0; attempts < 16; attempts += 1) {
        const zoom = Number(await map.getAttribute('data-map-zoom'));
        if (Math.abs(zoom - target) < 0.4) break;
        await page.locator(zoom > target ? '.maplibregl-ctrl-zoom-out' : '.maplibregl-ctrl-zoom-in').click();
        // MapLibre animates each button step. Waiting for it avoids clicking
        // into an in-flight ease and mistaking an interrupted zoom for a render issue.
        await page.waitForTimeout(600);
      }
      await expect.poll(async () => Math.abs(Number(await map.getAttribute('data-map-zoom')) - target)).toBeLessThan(0.4);
      await expect(page.getByText(route.name, { exact: true })).toBeVisible();
      await expect.poll(async () => Number(await map.getAttribute('data-map-idle-count') || 0)).toBeGreaterThan(priorIdle);
      if ([9, 11, 13, 15, 17, 19].includes(target)) await capture(page, info, `${code}-zoom-${target}`);
    }
    // Exercise the interpolation breakpoints with real wheel input. The exact
    // zoom is intentionally observed from MapLibre rather than assumed from a
    // wheel delta, since trackpad and wheel normalization differs by engine.
    if (code === '17B') {
      const mapBox = await page.locator('.maplibregl-canvas').boundingBox();
      await page.mouse.move(mapBox.x + mapBox.width / 2, mapBox.y + mapBox.height / 2);
      for (const target of [11.3, 12.5, 13.5, 15.5]) {
        for (let attempts = 0; attempts < 80; attempts += 1) {
          const zoom = Number(await map.getAttribute('data-map-zoom'));
          if (Math.abs(zoom - target) <= 0.12) break;
          await page.mouse.wheel(0, zoom > target ? 60 : -60);
          await page.waitForTimeout(55);
        }
        await expect.poll(async () => Math.abs(Number(await map.getAttribute('data-map-zoom')) - target)).toBeLessThanOrEqual(0.4);
        await expect.poll(async () => Number(await map.getAttribute('data-rendered-route-features'))).toBeGreaterThan(0);
      }
    }
  }
  await mkdir('test-results', { recursive: true });
  await writeFile('test-results/live-route-map-network.json', JSON.stringify({ tileResponses, networkFailures }, null, 2));
});

test('live representative transportation routes stay selected across regional and street zooms @live', async ({ page }, info) => {
  test.skip(!process.env.WAYPOINTR_LIVE_MAP, 'Requires public vector tiles.');
  test.setTimeout(120_000);
  const webgl2 = await page.evaluate(() => { try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; } });
  test.skip(!webgl2, 'This browser runtime cannot verify live WebGL2 map rendering.');
  await page.setViewportSize({ width: 1280, height: 720 });
  const routes = await (await page.request.get(app('data/routes.json'))).json();
  const allRepresentatives = [
    { label: '12L', route: routes.find((route) => route.code === '12L' && route.mode === 'jeep_traditional') },
    { label: 'CEBRT', route: routes.find((route) => route.code === 'CEBRT' && route.mode === 'city_bus' && route.geometry?.length) },
    { label: 'provincial', route: routes.find((route) => route.mode === 'provincial_bus' && route.geometry?.length && /Ceres Tours/.test(route.name)) },
    { label: 'ferry', route: routes.find((route) => route.mode === 'ferry' && route.geometry?.length) },
  ];
  const requested = process.env.WAYPOINTR_ROUTE_CODES?.split(',').map((value) => value.trim()).filter(Boolean);
  const representatives = requested
    ? allRepresentatives.filter((item) => requested.includes(item.label) || requested.includes(item.route?.code))
    : allRepresentatives;
  expect(representatives.every((item) => item.route), 'each representative transportation mode has mapped geometry').toBe(true);
  const tileEvidence = [];
  const consoleErrors = [];
  const requestFailures = [];
  page.on('response', (response) => {
    if (/tiles\.openfreemap\.org\/(styles|planet)\//.test(response.url())) tileEvidence.push({ status: response.status(), url: response.url() });
  });
  page.on('requestfailed', (request) => requestFailures.push(`${request.url()} — ${request.failure()?.errorText || 'failed'}`));
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  const zoomTargets = Array.from({ length: 14 }, (_, index) => index + 6);
  const screenshotZooms = new Set([6, 9, 11, 13, 15, 17, 19]);
  const actualZooms = [];
  for (const item of representatives) {
    const route = item.route;
    const longestComponent = route.geometry.reduce((longest, component) => component.length > longest.length ? component : longest, []);
    const focus = longestComponent[Math.floor(longestComponent.length / 2)];
    await page.goto(app(`#/route/${encodeURIComponent(route.groupId)}?r=${encodeURIComponent(route.id)}`));
    // The map host is present before the style finishes loading; selected-route
    // instrumentation is attached only once MapLibre's style is ready.
    const map = page.locator('[data-map-ready]');
    try {
      // MapView has a 2.5 s bounded blank-style fallback, so allow that recovery
      // to finish before reporting a provider or application failure.
      await expect(map).toHaveAttribute('data-map-ready', 'true', { timeout: 12_000 });
    } catch (error) {
      throw new Error(`MapLibre never reached style-ready state for ${item.label}; style/tile responses=${JSON.stringify(tileEvidence)}; request failures=${JSON.stringify(requestFailures)}; console=${JSON.stringify(consoleErrors)}; ${error.message}`);
    }
    await expect(map).toHaveAttribute('data-selected-route', route.id);
    await expect.poll(async () => Number(await map.getAttribute('data-rendered-route-features'))).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Fit route' }).click();
    await page.waitForTimeout(700);
    const visibleFeatureCounts = [];
    for (const target of zoomTargets) {
      const actual = await setMapZoomForAudit(page, map, target, focus);
      const tolerance = await page.evaluate(() => window.__waypointrE2EMap ? 0.005 : 0.55);
      expect(Math.abs(actual - target), `${item.label} achieved zoom ${actual.toFixed(3)} at ${target}`).toBeLessThanOrEqual(tolerance);
      await expect(map).toHaveAttribute('data-selected-route', route.id);
      const renderedFeatures = Number(await map.getAttribute('data-rendered-route-features'));
      // A long route can be outside the current viewport at street zoom after
      // the user zooms around its fitted bounds. Keep asserting that its exact
      // selected identity and source geometry survive all zooms; actual line
      // rendering is asserted immediately after Fit route above.
      visibleFeatureCounts.push(renderedFeatures);
      actualZooms.push({
        routeId: route.id,
        label: item.label,
        target,
        actual,
        renderedFeatures,
        markerClusters: Number(await map.getAttribute('data-place-marker-cluster-count')),
        hiddenCollidingMarkers: Number(await map.getAttribute('data-place-marker-hidden-collision-count')),
      });
      if (screenshotZooms.has(target)) await capture(page, info, `${item.label}-zoom-${target}-actual-${actual.toFixed(2)}`);
    }
    expect(visibleFeatureCounts.some((count) => count > 0), `${item.label} rendered its selected geometry during the zoom sweep`).toBe(true);
    if (item.label === '12L') {
      const fractionalTargets = [9.9, 10, 10.1, 11.3, 12.4, 12.5, 12.6, 13.4, 13.5, 13.6, 13.9, 14, 14.1, 15.5];
      const hasTestMap = await page.evaluate(() => Boolean(window.__waypointrE2EMap));
      for (const target of hasTestMap ? [...fractionalTargets, ...fractionalTargets.slice(0, -1).reverse()] : []) {
        const actual = await setMapZoomForAudit(page, map, target, focus);
        expect(Math.abs(actual - target), `12L achieved zoom ${actual.toFixed(3)} at fractional threshold ${target}`).toBeLessThanOrEqual(0.005);
        let renderedFeatures = 0;
        await expect.poll(async () => {
          renderedFeatures = await page.evaluate(() => {
          const instance = window.__waypointrE2EMap;
          const visibleLayers = ['hl-line', 'hl-ferry'].filter((layer) => instance?.getLayer(layer));
          return visibleLayers.length ? instance.queryRenderedFeatures({ layers: visibleLayers }).length : 0;
          });
          return renderedFeatures;
        }, { message: `12L selected route intersects the viewport at z${target}` }).toBeGreaterThan(0);
        actualZooms.push({
          routeId: route.id,
          label: item.label,
          target,
          actual,
          renderedFeatures,
          markerClusters: Number(await map.getAttribute('data-place-marker-cluster-count')),
          hiddenCollidingMarkers: Number(await map.getAttribute('data-place-marker-hidden-collision-count')),
        });
        if ([11.3, 12.5, 13.5, 15.5].includes(target)) await capture(page, info, `12L-zoom-${target}-actual-${actual.toFixed(2)}`);
      }
    }
  }
  const styleResponses = tileEvidence.filter((item) => /\/styles\//.test(item.url));
  const tileResponses = tileEvidence.filter((item) => /\/planet\//.test(item.url));
  if (!styleResponses.some((response) => response.status === 200) || !tileResponses.some((response) => response.status === 200)) {
    throw new Error(`External OpenFreeMap integration did not return successful style and tile responses. styles=${styleResponses.length}, tiles=${tileResponses.length}, failed=${requestFailures.join(' | ')}`);
  }
  expect(consoleErrors, 'live map has no browser console errors').toEqual([]);
  const evidencePath = `artifacts/screenshots/phase3/after/${info.project.name}/live-zoom-evidence.json`;
  await mkdir(dirname(evidencePath), { recursive: true });
  await writeFile(evidencePath, JSON.stringify({ tileEvidence, requestFailures, actualZooms }, null, 2));
});

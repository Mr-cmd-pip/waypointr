import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const noWebGL = () => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    if (type === 'webgl2') return null;
    return original.call(this, type, ...args);
  };
};

const mapStyle = { version: 8, sources: {}, layers: [{ id: 'fixture-background', type: 'background', paint: { 'background-color': '#e9ebee' } }] };
const APP_BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173/';
const appUrl = (path) => new URL(path.replace(/^\/+/, ''), APP_BASE_URL).toString();

async function stubMapStyle(page) {
  await page.route('https://tiles.openfreemap.org/styles/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mapStyle) }));
}

async function capture(page, info, name) {
  const path = `artifacts/screenshots/${info.project.name}/${name}.png`;
  await mkdir(dirname(path), { recursive: true });
  await page.screenshot({ path, fullPage: false });
}

async function visit(page, path = '/') {
  await page.goto(appUrl(path));
  if (!path.includes('#/plan')) await expect(page.getByText(/\d+ lines?/)).toBeVisible();
  else await expect(page.getByRole('combobox', { name: 'Starting point' })).toBeVisible();
}

async function mapCanvasAvailable(page) {
  const canvas = page.locator('.maplibregl-canvas');
  await canvas.waitFor({ state: 'attached', timeout: 8_000 }).catch(() => {});
  if (!(await canvas.count())) return false;
  return page.evaluate(() => {
    try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; }
  });
}

test('WebGL2 unavailable keeps commuter tools usable without initializing a map', async ({ page }, info) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.addInitScript(noWebGL);
  await visit(page);
  await capture(page, info, 'map-unavailable-default');
  await expect(page.getByRole('region', { name: 'Map unavailable' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Map unavailable' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue without map' }).click();
  await expect(page.getByText('Continuing without the map')).toBeVisible();
  await page.getByRole('link', { name: 'Plan' }).click();
  expect(await page.getByRole('button', { name: /Pick starting point on the map/ }).isDisabled()).toBe(true);
  const from = page.getByRole('combobox', { name: 'Starting point' });
  const to = page.getByRole('combobox', { name: 'Destination' });
  await from.fill('CIT-U');
  await expect(page.getByRole('option', { name: /Cebu Institute of Technology/i })).toBeVisible();
  await page.getByRole('option', { name: /Cebu Institute of Technology/i }).click();
  await to.fill('Ayala');
  await expect(page.getByRole('option', { name: /Ayala Center Cebu/i })).toBeVisible();
  await capture(page, info, 'trip-planner-mapless');
  expect(pageErrors).toEqual([]);
});

test('map-unavailable fallback stays compact on a 320px mobile viewport', async ({ page }, info) => {
  await page.addInitScript(noWebGL);
  await page.setViewportSize({ width: 320, height: 568 });
  await visit(page);
  const fallback = page.getByRole('region', { name: 'Map unavailable' });
  const card = fallback.locator(':scope > div');
  const bounds = await card.boundingBox();
  expect(bounds?.height).toBeLessThan(200);
  await expect(page.getByRole('button', { name: 'Retry map' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue without map' })).toBeVisible();
  await capture(page, info, 'map-unavailable-mobile');
});

test('constructor WebGL failure is contained and can be manually retried', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    let probeCount = 0;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === 'webgl2') {
        probeCount += 1;
        if (probeCount === 1) return { getExtension: () => ({ loseContext() {} }) };
        const error = new Error('WebGL2 is required to display this map.');
        error.name = 'GPUInitializationError';
        throw error;
      }
      return original.call(this, type, ...args);
    };
  });
  await visit(page);
  await expect(page.getByRole('region', { name: 'Map unavailable' })).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Search routes' })).toBeVisible();
  await page.getByRole('button', { name: 'Retry map' }).click();
  await expect(page.getByRole('region', { name: 'Map unavailable' })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('normal WebGL2 initialization stays contained to the map surface', async ({ page }) => {
  await stubMapStyle(page);
  await visit(page);
  const webgl = await page.evaluate(() => {
    const canvas = document.querySelector('.maplibregl-canvas');
    if (!canvas) return false;
    try { return Boolean(canvas.getContext('webgl2')); } catch { return false; }
  });
  test.skip(!webgl, 'This browser runtime does not expose WebGL2.');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Map unavailable' })).toHaveCount(0);
});

test('WebGL context loss and restoration announce recovery', async ({ page }) => {
  await stubMapStyle(page);
  await visit(page);
  const canvas = page.locator('.maplibregl-canvas');
  const webgl = await canvas.count();
  test.skip(!webgl, 'This browser runtime does not expose a map canvas.');
  await canvas.evaluate((node) => node.dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
  await expect(page.getByRole('status').filter({ hasText: 'Map paused while graphics recover' })).toBeVisible();
  await canvas.evaluate((node) => node.dispatchEvent(new Event('webglcontextrestored')));
  await expect(page.getByRole('status').filter({ hasText: 'Map paused while graphics recover' })).toHaveCount(0);
});

test('failed map style or tile requests do not block the app', async ({ page }) => {
  const webgl2 = await page.evaluate(() => { try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; } });
  test.skip(!webgl2, 'This browser runtime cannot initialize MapLibre WebGL2.');
  await page.route('https://tiles.openfreemap.org/**', (route) => route.abort('failed'));
  await visit(page);
  await expect(page.getByRole('searchbox', { name: 'Search routes' })).toBeVisible();
  await expect(page.locator('[data-map-ready]')).toHaveAttribute('data-map-ready', 'true', { timeout: 5_000 });
  const tileWarning = page.getByRole('status').filter({ hasText: 'Map tiles unavailable' });
  await expect(tileWarning).toBeVisible();
  await page.getByRole('button', { name: 'Retry map' }).click();
  await expect(tileWarning).toBeVisible({ timeout: 5_000 });
  await page.getByRole('link', { name: 'Terminals' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search terminals and ports' })).toBeVisible();
});

test('MY01 defaults to its mapped direction and keeps the selected geometry visible through zoom levels', async ({ page }, info) => {
  test.setTimeout(60_000);
  await stubMapStyle(page);
  const response = await page.request.get(appUrl('data/routes.json'));
  const routes = await response.json();
  const route = routes.find((item) => item.code === 'MY01');
  expect(route).toBeTruthy();
  const routeLoadStarted = Date.now();
  await page.goto(`${APP_BASE_URL}#/route/${encodeURIComponent(route.groupId)}?r=${encodeURIComponent(route.id)}`);
  // The page loads the bundled transit dataset before mounting route details;
  // mobile emulation can take longer under the full serial browser matrix.
  await expect(page.locator('#route-title')).toBeVisible({ timeout: 15_000 });
  console.log(`MY01 detail ready: ${info.project.name} ${Date.now() - routeLoadStarted}ms`);
  await expect(page.getByRole('navigation', { name: 'Direction' }).getByRole('link', { name: /Inbound/ })).toHaveAttribute('aria-current', 'page');
  const map = page.locator('[data-selected-route]');
  const hasCanvas = await page.locator('.maplibregl-canvas').count();
  test.skip(!hasCanvas, 'This browser runtime does not expose WebGL2.');
  await expect(map).toHaveAttribute('data-selected-route', route.id);
  await expect(map).toHaveAttribute('data-stop-layer-type', /^(symbol|circle)$/);
  expect(Number(await map.getAttribute('data-selected-route-components'))).toBeGreaterThan(0);
  await page.waitForFunction(() => Number(document.querySelector('[data-selected-route]')?.getAttribute('data-rendered-route-features')) > 0, undefined, { timeout: 5000 });
  await capture(page, info, 'geometry-my01-fit-route');
  // Route selection animates to fitBounds. Cancel that camera transition before
  // checking exact zoom thresholds so a slow browser cannot finish the old fit
  // after a direct test jump and overwrite the value under assertion.
  await page.evaluate(() => window.__waypointrE2EMap?.stop());
  for (const target of [6, 7, 8, 9, 10, 11, 11.3, 12, 12.5, 13, 13.5, 14, 15, 15.5, 16, 17, 18, 19]) {
    // Drive the exact camera state across all device projects. Browser gesture
    // emulation differs on mobile WebKit and is covered by input-specific tests.
    const actual = await page.evaluate((zoom) => {
      const camera = window.__waypointrE2EMap;
      if (!camera) throw new Error('E2E MapLibre camera was not initialized.');
      camera.stop();
      camera.jumpTo({ zoom });
      return camera.getZoom();
    }, target);
    expect(actual).toBeCloseTo(target, 2);
    await expect(map).toHaveAttribute('data-map-zoom', target.toFixed(2));
    // At high zoom the map center can leave a long route's geometry. The
    // selected source identity must persist; Fit route below verifies the
    // complete route can be brought back into view.
    await expect(map).toHaveAttribute('data-selected-route', route.id);
    expect(Number(await map.getAttribute('data-selected-route-components'))).toBeGreaterThan(0);
    if ([6, 11.3, 12.5, 13.5, 15.5, 19].includes(target)) await capture(page, info, `geometry-my01-zoom-${String(target).replace('.', '-')}`);
    if (target === 19) {
      await page.getByRole('button', { name: 'Fit route' }).click();
      await page.waitForFunction(() => Number(document.querySelector('[data-selected-route]')?.getAttribute('data-rendered-route-features')) > 0, undefined, { timeout: 3000 });
      await capture(page, info, 'geometry-my01-fit-after-zoom');
    }
  }
});

test('route switches replace selected identity and 12L stop symbols declutter at street zoom @live', async ({ page }, info) => {
  test.skip(!process.env.WAYPOINTR_LIVE_MAP, 'Requires the live style glyph endpoint to verify symbol collision placement.');
  test.setTimeout(90_000);
  const consoleErrors = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  const routes = await (await page.request.get(appUrl('data/routes.json'))).json();
  const route = routes.find((item) => item.code === '12L');
  expect(route).toBeTruthy();
  await page.goto(`${APP_BASE_URL}#/route/${encodeURIComponent(route.groupId)}?r=${encodeURIComponent(route.id)}`);
  const map = page.locator('[data-selected-route]');
  test.skip(!(await mapCanvasAvailable(page)), 'This browser runtime does not expose WebGL2 for symbol-layout verification.');
  await expect(map).toHaveAttribute('data-selected-route', route.id);
  await expect(map).toHaveAttribute('data-selected-stop-count', '43');
  await expect(map).toHaveAttribute('data-selected-stop-marker-count', '39');
  try {
    await page.waitForFunction(() => Number(document.querySelector('[data-selected-route]')?.getAttribute('data-rendered-stop-symbols')) > 0, undefined, { timeout: 8_000 });
  } catch {
    const detail = await map.evaluate((node) => Object.fromEntries([...node.attributes].map((attr) => [attr.name, attr.value])));
    throw new Error(`12L stop symbols did not render in view: ${JSON.stringify(detail)}; console: ${consoleErrors.join(' | ')}`);
  }
  await capture(page, info, 'geometry-12L-route-fit');
  for (let i = 0; i < 6; i += 1) {
    if (Number(await map.getAttribute('data-map-zoom')) >= 18.95) break;
    await page.locator('.maplibregl-ctrl-zoom-in').click();
    await page.waitForTimeout(360);
  }
  const streetZoom = Number(await map.getAttribute('data-map-zoom'));
  expect(streetZoom).toBeGreaterThanOrEqual(18.95);
  const rendered = Number(await map.getAttribute('data-rendered-stop-symbols'));
  expect(rendered, 'collision-aware rendered symbols should not exceed the 39 unique pickup coordinates').toBeLessThanOrEqual(39);
  // At z19 the fit camera is centered between route components, so symbols can
  // all be outside the viewport. Source/selection persistence is the invariant.
  await expect(map).toHaveAttribute('data-selected-stop-marker-count', '39');
  await expect(map).toHaveAttribute('data-selected-route', route.id);
  console.log(`12L stop rendering: records=43 unique-coordinate-markers=39 rendered-at-z${streetZoom.toFixed(2)}=${rendered}`);
  await capture(page, info, 'geometry-12L-zoom-19');
  const alternative = routes.find((item) => item.code === '04D' && /Ramos/i.test(item.name));
  expect(alternative).toBeTruthy();
  await page.goto(`${APP_BASE_URL}#/route/${encodeURIComponent(alternative.groupId)}?r=${encodeURIComponent(alternative.id)}`);
  await expect(map).toHaveAttribute('data-selected-route', alternative.id);
  await expect(map).toHaveAttribute('data-selected-route-components', String(alternative.geometry.length));
  await capture(page, info, 'geometry-04D-ramos-selected');
});

test('an unmapped MY01 return direction does not render reversed geometry', async ({ page }) => {
  await stubMapStyle(page);
  const response = await page.request.get(appUrl('data/routes.json'));
  const routes = await response.json();
  const route = routes.find((item) => item.code === 'MY01');
  await page.goto(`${APP_BASE_URL}#/route/${encodeURIComponent(route.groupId)}?r=${encodeURIComponent(route.id)}&rev=1`);
  await expect(page.getByText(/no mapped service path/i)).toBeVisible();
  test.skip(!(await mapCanvasAvailable(page)), 'This browser runtime does not expose WebGL2 for route rendering.');
  await expect(page.locator('[data-selected-route]')).toHaveAttribute('data-selected-route', '');
});

test('MY01 line survives a dark-theme style reload', async ({ page }, info) => {
  await stubMapStyle(page);
  const routes = await (await page.request.get(appUrl('data/routes.json'))).json();
  const route = routes.find((item) => item.code === 'MY01');
  await page.goto(`${APP_BASE_URL}#/route/${encodeURIComponent(route.groupId)}?r=${encodeURIComponent(route.id)}`);
  await expect(page.getByRole('heading', { name: /SRP → SM Cebu/ })).toBeVisible();
  test.skip(!(await mapCanvasAvailable(page)), 'This browser runtime does not expose WebGL2 for route rendering.');
  const map = page.locator('[data-selected-route]');
  await expect(map).toHaveAttribute('data-selected-route', route.id, { timeout: 15_000 });
  await page.waitForFunction(() => Number(document.querySelector('[data-selected-route]')?.getAttribute('data-rendered-route-features')) > 0, undefined, { timeout: 5000 });
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await page.waitForFunction(() => Number(document.querySelector('[data-selected-route]')?.getAttribute('data-rendered-route-features')) > 0, undefined, { timeout: 5000 });
  await capture(page, info, 'geometry-my01-dark-theme');
});

test('Fit route is reachable with the mobile sheet open', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubMapStyle(page);
  const routes = await (await page.request.get(appUrl('data/routes.json'))).json();
  const route = routes.find((item) => item.code === 'MY01');
  await page.goto(`${APP_BASE_URL}#/route/${encodeURIComponent(route.groupId)}?r=${encodeURIComponent(route.id)}`);
  await expect(page.getByRole('heading', { name: /SRP → SM Cebu/ })).toBeVisible();
  test.skip(!(await mapCanvasAvailable(page)), 'This browser runtime does not expose WebGL2 for route rendering.');
  const map = page.locator('[data-selected-route]');
  await expect(map).toHaveAttribute('data-selected-route', route.id, { timeout: 15_000 });
  await page.waitForFunction(() => Number(document.querySelector('[data-selected-route]')?.getAttribute('data-rendered-route-features')) > 0, undefined, { timeout: 5000 });
  const fit = page.getByRole('button', { name: 'Fit route' });
  await expect(fit).toBeVisible();
  await fit.click();
  await page.waitForFunction(() => Number(document.querySelector('[data-selected-route]')?.getAttribute('data-rendered-route-features')) > 0, undefined, { timeout: 5000 });
  await capture(page, info, 'geometry-my01-mobile-fit');
});

test('panning a selected route keeps the selection and Fit route restores its view', async ({ page }, info) => {
  await stubMapStyle(page);
  const routes = await (await page.request.get(appUrl('data/routes.json'))).json();
  const route = routes.find((item) => item.code === 'MY01');
  await page.goto(`${APP_BASE_URL}#/route/${encodeURIComponent(route.groupId)}?r=${encodeURIComponent(route.id)}`);
  test.skip(!(await mapCanvasAvailable(page)), 'This browser runtime does not expose WebGL2 for route rendering.');
  const map = page.locator('[data-selected-route]');
  await expect(page.getByRole('heading', { name: /SRP → SM Cebu/ })).toBeVisible();
  await expect(map).toHaveAttribute('data-selected-route', route.id);
  const beforePan = await map.getAttribute('data-map-center');
  const canvas = page.locator('.maplibregl-canvas');
  const bounds = await canvas.boundingBox();
  if (!bounds) throw new Error('Map canvas has no layout bounds to pan.');
  // MapLibre exposes touch panning on mobile emulation but Playwright's
  // touchscreen API has no drag primitive. panBy gives a deterministic camera
  // state for verifying selection preservation and Fit route recovery.
  await page.evaluate(() => window.__waypointrE2EMap?.panBy([-160, 80], { duration: 0 }));
  await expect.poll(() => map.getAttribute('data-map-center')).not.toBe(beforePan);
  await expect(map).toHaveAttribute('data-selected-route', route.id);
  const afterPan = await map.getAttribute('data-map-center');
  await capture(page, info, 'geometry-my01-panned');
  await page.getByRole('button', { name: 'Fit route' }).click();
  await expect.poll(() => map.getAttribute('data-map-center')).not.toBe(afterPan);
  await expect(map).toHaveAttribute('data-selected-route', route.id);
  await capture(page, info, 'geometry-my01-fit-after-pan');
});

for (const chunkIndex of [0, 1, 2, 3]) {
  test(`route geometry selection chunk ${chunkIndex + 1}/4 keeps the base source stable`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await stubMapStyle(page);
    const response = await page.request.get(appUrl('data/routes.json'));
    const routes = (await response.json()).filter((item) => item.geometry?.length).slice(chunkIndex * 40, (chunkIndex + 1) * 40);
    await page.goto(appUrl('/'));
    await expect(page.getByRole('searchbox', { name: 'Search routes' })).toBeVisible();
    await page.locator('.maplibregl-canvas').waitFor({ state: 'attached', timeout: 8000 }).catch(() => {});
    const webgl2 = await page.evaluate(() => { try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; } });
    test.skip(!webgl2, 'This browser runtime does not expose WebGL2.');
    const map = page.locator('[data-selected-route]');
    let backgroundSourceUpdates;
    const renderedModes = new Set();
    for (const route of routes) {
      await page.evaluate((hash) => { window.location.hash = hash; }, `#/route/${encodeURIComponent(route.groupId)}?r=${encodeURIComponent(route.id)}`);
      await expect(map, `selected route ${route.id} (${route.code || route.name})`).toHaveAttribute('data-selected-route', route.id, { timeout: 5000 });
      expect(Number(await map.getAttribute('data-selected-route-components'))).toBe(route.geometry.length);
      const sourceUpdates = Number(await map.getAttribute('data-route-source-update-count'));
      if (backgroundSourceUpdates === undefined) backgroundSourceUpdates = sourceUpdates;
      else expect(sourceUpdates, 'selected routes should update only the dedicated highlight source').toBe(backgroundSourceUpdates);
      if (!renderedModes.has(route.mode)) {
        await expect.poll(async () => Number(await map.getAttribute('data-rendered-route-features'))).toBeGreaterThan(0);
        renderedModes.add(route.mode);
      }
    }
    await capture(page, info, `geometry-route-selection-chunk-${chunkIndex + 1}`);
  });
}

test('offline mode still loads bundled data and supports route search', async ({ page }) => {
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === new URL(APP_BASE_URL).hostname ? route.continue() : route.abort('internetdisconnected');
  });
  await page.addInitScript(noWebGL);
  await visit(page);
  const search = page.getByRole('searchbox', { name: 'Search routes' });
  await search.fill('13C');
  await expect(page.getByText(/1\s+line/i)).toBeVisible();
  await expect(page.getByRole('link', { name: /13C/ }).first()).toBeVisible();
});

test('production SEO metadata, robots and sitemap are valid for the GitHub Pages URL', async ({ page, request }) => {
  await page.addInitScript(noWebGL);
  await visit(page, '/#/');
  await expect(page).toHaveTitle(/WayPointr/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /jeepney, bus and ferry routes/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://mr-cmd-pip.github.io/waypointr/');
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', 'https://mr-cmd-pip.github.io/waypointr/');
  const robots = await request.get(appUrl('/robots.txt'));
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).toContain('User-agent: *');
  const sitemap = await request.get(appUrl('/sitemap.xml'));
  expect(sitemap.ok()).toBe(true);
  expect(await sitemap.text()).toContain('https://mr-cmd-pip.github.io/waypointr/');
});

test('public beta and data information link to accessible route-specific feedback forms', async ({ page }) => {
  await page.addInitScript(noWebGL);
  await page.goto(appUrl('/#/route/g-3169782'));
  await expect(page.getByRole('heading', { name: 'Ayala / Escario- Labangon' })).toBeVisible();
  const badge = page.getByText('BETA', { exact: true });
  await expect(badge).toBeVisible();
  await expect(badge).toHaveAttribute('aria-label', /Public beta.*0\.9\.0-beta\.1/);
  await expect(page.getByRole('link', { name: 'Report a correction' })).toHaveAttribute('href', /issues\/new\?template=correction\.yml.*record=.*osm-r3169782/);

  await page.getByText('About the WayPointr beta and data', { exact: true }).click();
  await expect(page.getByText(/fares and travel times may be estimates/i)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Report incorrect data' })).toHaveAttribute('href', /template=correction\.yml/);
  await expect(page.getByRole('link', { name: 'Request a missing route' })).toHaveAttribute('href', /template=missing_route\.yml/);
  await expect(page.getByRole('link', { name: 'Report a bug' })).toHaveAttribute('href', /template=bug_report\.yml/);
  await expect(page.getByRole('link', { name: 'Suggest an improvement' })).toHaveAttribute('href', /template=feature_suggestion\.yml/);
  await expect(page.getByText(/Do not include private home addresses/i)).toBeVisible();
});

test('location permission denial and unsupported destinations get useful feedback', async ({ page, context }) => {
  await context.grantPermissions([], { origin: new URL(APP_BASE_URL).origin });
  await page.addInitScript(noWebGL);
  await visit(page, '/#/plan');
  await page.getByRole('button', { name: 'Use my location as starting point' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /couldn’t get your location/i })).toBeVisible();
  await page.goto(appUrl('/#/plan?from=123.88046,10.29578,CIT-U&to=120.2,7.2,Unknown'));
  await expect(page.getByText(/No mapped option found/)).toBeVisible();
});

test('route details, browser history, clear route and theme switch remain available', async ({ page }, info) => {
  await page.addInitScript(noWebGL);
  await visit(page);
  const search = page.getByRole('searchbox', { name: 'Search routes' });
  await search.fill('13C');
  await page.getByRole('link', { name: /13C/ }).first().click();
  await expect(page.getByRole('button', { name: /Clear route \/ reset map/ })).toBeVisible();
  await capture(page, info, 'route-details');
  await page.goBack();
  await expect(page.getByRole('searchbox', { name: 'Search routes' })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('button', { name: /Clear route \/ reset map/ })).toBeVisible();
  await page.getByRole('button', { name: /Clear route \/ reset map/ }).click();
  await expect(page.getByRole('heading', { name: 'Find your line' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Clear route \/ reset map/ })).toHaveCount(0);
  const theme = page.getByRole('button', { name: /Switch to (dark|light) theme/ });
  const currentTheme = await theme.getAttribute('aria-label');
  await theme.click();
  await expect(page.getByRole('button', { name: currentTheme.includes('dark') ? 'Switch to light theme' : 'Switch to dark theme' })).toBeVisible();
});

test('ambiguous Colon search presents choices without selecting one', async ({ page }, info) => {
  await page.addInitScript(noWebGL);
  await visit(page, '/#/plan');
  const destination = page.getByRole('combobox', { name: 'Destination' });
  await destination.fill('Colon');
  await expect(page.getByRole('listbox', { name: 'Destination suggestions' })).toBeVisible();
  await expect(page.getByRole('option', { name: /Colon Obelisk/ })).toBeVisible();
  await expect(page.getByRole('option', { name: /^Colon suburb.*near Colon Barangay Hall/ })).toBeVisible();
  await expect(page.getByRole('option', { name: /Colon Obelisk.*near Pari-an Barangay Hall/ })).toBeVisible();
  await expect(destination).toHaveValue('Colon');
  await capture(page, info, 'colon-search-suggestions');
});

test('keyboard users can choose an explicit Colon suggestion without auto-selecting it', async ({ page }) => {
  await page.addInitScript(noWebGL);
  await visit(page, '/#/plan');
  const destination = page.getByRole('combobox', { name: 'Destination' });
  await destination.fill('Colon');
  const choice = page.getByRole('option', { name: /Colon Obelisk/ });
  await expect(choice).toBeVisible();
  const choiceId = await choice.getAttribute('id');
  for (let i = 0; i < 8 && await destination.getAttribute('aria-activedescendant') !== choiceId; i++) await destination.press('ArrowDown');
  await expect(destination).toHaveAttribute('aria-activedescendant', choiceId);
  await destination.press('Enter');
  await expect(destination).toHaveValue('Colon Obelisk');
  await expect(page.getByRole('listbox', { name: 'Destination suggestions' })).toHaveCount(0);
});

test('desktop route panel can collapse to reveal the map and reopen', async ({ page }) => {
  await page.addInitScript(noWebGL);
  await page.setViewportSize({ width: 1440, height: 900 });
  await visit(page);
  await page.getByRole('button', { name: 'Hide route panel' }).click();
  await expect(page.getByRole('button', { name: 'Show route panel' })).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Search routes' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show route panel' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search routes' })).toBeVisible();
});

test('production URL keeps route search, planner, saved places, terminals, and theme working @production', async ({ page }) => {
  test.skip(!process.env.PLAYWRIGHT_BASE_URL, 'Runs only against an explicitly configured deployed URL.');
  await page.addInitScript(noWebGL);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(appUrl('/'), { waitUntil: 'domcontentloaded' });
  const routeSearch = page.getByRole('searchbox', { name: 'Search routes' });
  await expect(routeSearch).toBeVisible({ timeout: 30_000 });
  await routeSearch.fill('13C');
  const route = page.getByRole('link', { name: /13C/ }).first();
  await expect(route).toBeVisible({ timeout: 30_000 });
  await route.click();
  await expect(page.getByRole('button', { name: /Clear route \/ reset map/ })).toBeVisible();
  await page.getByRole('button', { name: /Clear route \/ reset map/ }).click();
  await expect(page.getByRole('searchbox', { name: 'Search routes' })).toBeVisible();

  await page.getByRole('link', { name: 'Plan' }).click();
  const from = page.getByRole('combobox', { name: 'Starting point' });
  const to = page.getByRole('combobox', { name: 'Destination' });
  await from.fill('CIT-U');
  await page.getByRole('option', { name: /Cebu Institute of Technology/i }).click();
  await to.fill('Ayala');
  await page.getByRole('option', { name: /Ayala Center Cebu/i }).click();
  await page.getByRole('button', { name: 'Swap starting point and destination' }).click();
  await expect(from).toHaveValue(/Ayala Center Cebu/);
  await expect(to).toHaveValue(/Cebu Institute of Technology/);
  await page.getByRole('button', { name: 'Save destination' }).click();

  await page.getByRole('link', { name: 'Saved' }).click();
  await expect(page.getByText('Cebu Institute of Technology')).toBeVisible();
  await page.getByRole('link', { name: 'Terminals' }).click();
  const terminals = page.getByRole('searchbox', { name: 'Search terminals and ports' });
  await terminals.fill('South Bus Terminal');
  await expect(page.getByText('Cebu South Bus Terminal')).toBeVisible();
  await page.getByRole('button', { name: /Switch to (dark|light) theme/ }).click();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('searchbox', { name: 'Search terminals and ports' })).toBeVisible({ timeout: 30_000 });
});

test('captures routes, terminals, saved, trip planner and theme screens', async ({ page }, info) => {
  await page.addInitScript(noWebGL);
  await visit(page);
  await capture(page, info, 'routes-default');
  await page.getByRole('link', { name: 'Terminals' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search terminals and ports' })).toBeVisible();
  await capture(page, info, 'terminals');
  await page.getByRole('link', { name: 'Saved' }).click();
  await expect(page.getByText('Saved routes')).toBeVisible();
  await capture(page, info, 'saved');
  await page.getByRole('link', { name: 'Plan' }).click();
  await expect(page.getByRole('combobox', { name: 'Starting point' })).toBeVisible();
  await capture(page, info, 'trip-planner');
  const from = page.getByRole('combobox', { name: 'Starting point' });
  const to = page.getByRole('combobox', { name: 'Destination' });
  await from.fill('CIT-U');
  await page.getByRole('option', { name: /Cebu Institute of Technology/i }).click();
  await to.fill('Ayala');
  await page.getByRole('option', { name: /Ayala Center Cebu/i }).click();
  await expect(page.getByRole('heading', { name: /route options?/i })).toBeVisible();
  await page.getByRole('button', { name: /\d+ min/ }).first().click();
  const timeline = page.getByRole('list', { name: 'Step-by-step journey' });
  await expect(timeline).toBeVisible();
  const selectedItinerary = page.locator('.itinerary-card.is-selected .itinerary-select');
  await expect(selectedItinerary).toHaveAttribute('aria-expanded', 'true');
  await expect(selectedItinerary).toHaveAttribute('aria-controls', /journey-steps-\d+/);
  await expect(page.locator('.itinerary-card.is-selected').getByText('Recommended')).toBeVisible();
  await expect(page.locator('.itinerary-card.is-selected').getByText('Selected', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Show step 1 on map' }).click();
  await expect(page.locator('.journey-step[aria-current="step"]')).toHaveCount(1);
  await page.locator('.itinerary-card.is-selected').evaluate((card) => {
    const panel = document.getElementById('panel');
    const scroller = panel.scrollHeight > panel.clientHeight ? panel : panel.parentElement;
    scroller.scrollTop += card.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  });
  await capture(page, info, 'trip-plan-steps');
  const theme = page.getByRole('button', { name: /Switch to (dark|light) theme/ });
  await theme.click();
  await capture(page, info, 'theme-toggled');
});

test('mobile sheet exposes three labeled snap states by keyboard and drag', async ({ page }) => {
  await page.addInitScript(noWebGL);
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page, '/#/plan');
  const sheet = page.getByRole('region', { name: 'WayPointr panel' });
  const handle = page.locator('[data-handle]');
  await expect(sheet).toHaveAttribute('data-sheet-snap', 'half');
  await expect(handle).toHaveAccessibleName('Expand panel, currently half open');
  await expect(handle).toHaveAttribute('aria-controls', 'waypointr-panel-content');
  await expect(handle).toHaveAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown');
  expect(await handle.evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);

  await handle.press('ArrowDown');
  await expect(sheet).toHaveAttribute('data-sheet-snap', 'peek');
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
  await expect(handle).toHaveAccessibleName('Expand panel, currently collapsed');
  await handle.press('ArrowUp');
  await expect(sheet).toHaveAttribute('data-sheet-snap', 'half');

  const box = await handle.boundingBox();
  if (!box) throw new Error('Bottom sheet handle has no visible bounds.');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y - 190, { steps: 6 });
  await page.mouse.up();
  await expect(sheet).toHaveAttribute('data-sheet-snap', 'full');
  await expect(handle).toHaveAccessibleName('Collapse panel, currently fully expanded');

  await page.setViewportSize({ width: 390, height: 600 });
  await expect.poll(() => sheet.evaluate((node) => Math.round(node.getBoundingClientRect().height))).toBe(544);
});

test('panel navigation resets the previous page scroll position', async ({ page }) => {
  await page.addInitScript(noWebGL);
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page);
  const getScroller = () => page.evaluate(() => {
    const panel = document.getElementById('panel');
    return panel && panel.scrollHeight > panel.clientHeight ? panel : panel?.parentElement;
  });
  await page.evaluate(() => {
    const panel = document.getElementById('panel');
    const scroller = panel && panel.scrollHeight > panel.clientHeight ? panel : panel?.parentElement;
    if (scroller) scroller.scrollTop = Math.min(500, scroller.scrollHeight - scroller.clientHeight);
  });
  expect(await getScroller()).toBeTruthy();
  await expect.poll(() => page.evaluate(() => {
    const panel = document.getElementById('panel');
    return (panel && panel.scrollHeight > panel.clientHeight ? panel : panel?.parentElement)?.scrollTop || 0;
  })).toBeGreaterThan(0);
  await page.evaluate(() => document.querySelector('a[href="#/plan"]')?.click());
  await expect(page.getByRole('heading', { name: 'Where are you going?' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const panel = document.getElementById('panel');
    return (panel && panel.scrollHeight > panel.clientHeight ? panel : panel?.parentElement)?.scrollTop || 0;
  })).toBe(0);
});

test('mobile, tablet and wide desktop layouts do not overflow horizontally', async ({ page }) => {
  await page.addInitScript(noWebGL);
  await page.setViewportSize({ width: 320, height: 568 });
  await visit(page);
  for (const viewport of [
    { width: 320, height: 568 }, { width: 360, height: 800 }, { width: 375, height: 667 },
    { width: 390, height: 844 }, { width: 412, height: 915 }, { width: 430, height: 932 },
    { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 844, height: 390 },
    { width: 932, height: 430 }, { width: 1366, height: 768 }, { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(viewport);
    const theme = page.getByRole('button', { name: /Switch to (dark|light) theme/ });
    for (const target of ['light', 'dark']) {
      if ((await theme.getAttribute('aria-label')) === `Switch to ${target} theme`) await theme.click();
      await expect(theme).toHaveAttribute('aria-label', target === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      const widths = await page.evaluate(() => ({ body: document.documentElement.scrollWidth, viewport: window.innerWidth }));
      expect(widths.body).toBeLessThanOrEqual(widths.viewport);
      if (viewport.width === 320 || viewport.width === 1920) await capture(page, { project: { name: test.info().project.name } }, `routes-${viewport.width}px-${target}`);
    }
  }
  // 200% root text sizing approximates the narrower CSS viewport produced by
  // browser zoom and checks that content remains reachable without clipping.
  await page.setViewportSize({ width: 320, height: 568 });
  // Mobile Safari may dispatch the resize/matchMedia change on a later task.
  // Wait for React to leave its desktop sidebar branch before measuring the
  // settled mobile layout; otherwise this samples a transient 448px sidebar.
  await expect(page.locator('.app-sidebar')).toHaveCount(0);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const zoomWidths = await page.evaluate(() => {
    const viewport = window.innerWidth;
    const overflow = [...document.body.querySelectorAll('*')].map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        tag: element.tagName.toLowerCase(),
        id: element.id || null,
        className: typeof element.className === 'string' ? element.className.slice(0, 160) : null,
        left: Math.round(rect.left),
        right: Math.round(rect.right),
        width: Math.round(rect.width),
        text: element.children.length === 0 ? element.textContent?.trim().slice(0, 80) : null,
      };
    }).filter((element) => element.right > viewport + 1 || element.left < -1).sort((a, b) => b.right - a.right).slice(0, 20);
    return { body: document.documentElement.scrollWidth, viewport, overflow };
  });
  expect(zoomWidths.body, `200% text scaling overflow candidates: ${JSON.stringify(zoomWidths.overflow)}`).toBeLessThanOrEqual(zoomWidths.viewport);
});

for (const [view, navigation] of [['routes', null], ['plan', 'Plan'], ['places', 'Terminals'], ['saved', 'Saved']]) {
  test(`axe reports no serious or critical issues on ${view} in both themes`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.addInitScript(noWebGL);
    await visit(page);
    if (navigation) await page.getByRole('link', { name: navigation }).click();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(results.violations.filter((v) => ['critical', 'serious'].includes(v.impact)), `${view} has serious axe violations`).toEqual([]);
    await page.getByRole('button', { name: /Switch to (dark|light) theme/ }).click();
    await page.waitForTimeout(180); // let the short theme transition settle before measuring contrast
    const darkResults = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(darkResults.violations.filter((v) => ['critical', 'serious'].includes(v.impact)), `${view} dark theme has serious axe violations`).toEqual([]);
  });
}

test('axe route details and map fallback are clean in both themes', async ({ page }) => {
  await page.addInitScript(noWebGL);
  await page.goto(appUrl('/#/route/g-3169782'));
  await expect(page.getByText('12L', { exact: false }).first()).toBeVisible();
  for (const scheme of ['light', 'dark']) {
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.filter((v) => ['critical', 'serious'].includes(v.impact)), `12L route details ${scheme}`).toEqual([]);
    if (scheme === 'light') await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  }
});

test('live map integration @live', async ({ page }, info) => {
  test.skip(!process.env.WAYPOINTR_LIVE_MAP, 'Only run when explicitly requested; uses the public tile provider.');
  const webgl2 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    try {
      const context = canvas.getContext('webgl2');
      context?.getExtension('WEBGL_lose_context')?.loseContext();
      return Boolean(context);
    } catch { return false; }
  });
  test.skip(!webgl2, 'This browser runtime does not expose WebGL2 for live map integration.');
  const pageErrors = [];
  const failedRequests = [];
  const httpErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('requestfailed', (request) => failedRequests.push(`${request.url()}: ${request.failure()?.errorText || 'failed'}`));
  page.on('response', (response) => {
    if (response.url().startsWith('https://tiles.openfreemap.org/') && response.status() >= 400) httpErrors.push(`${response.status()} ${response.url()}`);
  });
  const styleResponse = page.waitForResponse((response) => response.url().startsWith('https://tiles.openfreemap.org/styles/'), { timeout: 30_000 }).catch(() => null);
  const vectorTileResponse = page.waitForResponse((response) => response.url().includes('/planet/') && response.url().endsWith('.pbf'), { timeout: 30_000 }).catch(() => null);
  await visit(page);
  await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 15_000 });
  const style = await styleResponse;
  expect(style?.ok(), 'OpenFreeMap style request should succeed in the live integration test').toBe(true);
  const vectorTile = await vectorTileResponse;
  expect(vectorTile?.ok(), 'OpenFreeMap vector tile request should succeed in the live integration test').toBe(true);
  expect(await page.getByRole('region', { name: 'Map unavailable' }).count()).toBe(0);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  await page.waitForTimeout(1200);
  if (failedRequests.length || httpErrors.length) console.warn(`Live map requests: ${[...failedRequests, ...httpErrors].join(' | ')}`);
  await capture(page, info, 'live-map-default');
  const search = page.getByRole('searchbox', { name: 'Search routes' });
  await search.fill('13C');
  await page.getByRole('link', { name: /13C/ }).first().click();
  const clear = page.getByRole('button', { name: /Clear route \/ reset map/ });
  await expect(clear).toBeVisible();
  await page.waitForTimeout(1200);
  await capture(page, info, 'live-map-selected-route');
  await clear.click();
  await expect(page.getByRole('searchbox', { name: 'Search routes' })).toBeVisible();
  await page.waitForTimeout(1200);
  await capture(page, info, 'live-map-cleared');
});

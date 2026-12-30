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
  await page.route('https://tiles.openfreemap.org/**', (route) => route.abort('failed'));
  await visit(page);
  await expect(page.getByRole('searchbox', { name: 'Search routes' })).toBeVisible();
  await page.getByRole('link', { name: 'Terminals' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search terminals and ports' })).toBeVisible();
});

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

test('mobile, tablet and wide desktop layouts do not overflow horizontally', async ({ page }) => {
  await page.addInitScript(noWebGL);
  await page.setViewportSize({ width: 320, height: 568 });
  await visit(page);
  for (const viewport of [
    { width: 320, height: 568 }, { width: 375, height: 667 }, { width: 390, height: 844 },
    { width: 430, height: 932 }, { width: 768, height: 1024 }, { width: 1024, height: 768 },
    { width: 1280, height: 720 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 },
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
});

test('axe reports no serious or critical issues on the map fallback and route list', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(noWebGL);
  await visit(page);
  for (const view of ['routes', 'plan', 'places', 'saved']) {
    if (view !== 'routes') await page.getByRole('link', { name: view === 'places' ? 'Terminals' : view === 'saved' ? 'Saved' : 'Plan' }).click();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(results.violations.filter((v) => ['critical', 'serious'].includes(v.impact)), `${view} has serious axe violations`).toEqual([]);
    await page.getByRole('button', { name: /Switch to (dark|light) theme/ }).click();
    await page.waitForTimeout(180); // let the short theme transition settle before measuring contrast
    const darkResults = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(darkResults.violations.filter((v) => ['critical', 'serious'].includes(v.impact)), `${view} dark theme has serious axe violations`).toEqual([]);
    await page.getByRole('button', { name: /Switch to (dark|light) theme/ }).click();
    await page.waitForTimeout(180);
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

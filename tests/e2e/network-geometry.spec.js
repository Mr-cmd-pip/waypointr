import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { writeFile } from 'node:fs/promises';

const base = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173';
const app = (path) => new URL(String(path).replace(/^\/+/, ''), `${base.replace(/\/+$/, '')}/`).toString();
const fixtureStyle = { version: 8, sources: {}, layers: [{ id: 'geometry-test-background', type: 'background', paint: { 'background-color': '#eceff1' } }] };
const capture = async (page, info, name) => {
  const path = `artifacts/screenshots/network/${info.project.name}/${name}.png`;
  await mkdir(dirname(path), { recursive: true });
  // Keep the WebGL canvas at its real viewport size. Chromium's full-page
  // capture expands the document without asking MapLibre to resize, which can
  // produce a blank canvas while DOM markers still appear in the screenshot.
  await page.screenshot({ path, fullPage: false });
};

test('unsequenced route overviews select matching geometry with a deterministic MapLibre style', async ({ page }) => {
  const webgl2 = await page.evaluate(() => { try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; } });
  test.skip(!webgl2, 'This browser runtime cannot render a MapLibre WebGL2 canvas.');
  await page.route('https://tiles.openfreemap.org/styles/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixtureStyle) }));
  const routes = await (await page.request.get(app('data/routes.json'))).json();
  for (const code of ['17B', '12G', '17C', '17D']) {
    const route = routes.find((item) => item.code === code);
    await page.goto(app(`#/route/${encodeURIComponent(route.groupId)}?r=${encodeURIComponent(route.id)}`));
    const map = page.locator('[data-selected-route]');
    await expect(map).toHaveAttribute('data-map-ready', 'true');
    await expect(map).toHaveAttribute('data-highlight-route', route.id);
    await expect(map).toHaveAttribute('data-selected-route', route.id);
    await expect(map).toHaveAttribute('data-selected-route-components', String(route.geometry.length));
    await expect(map).toHaveAttribute('data-selected-route-directional', 'false');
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
  const map = page.locator('[data-selected-route]');
  const canvas = page.locator('.maplibregl-canvas');
  await expect(canvas).toBeVisible();
  await expect(map).toHaveAttribute('data-map-ready', 'true');
  await expect(map).toHaveAttribute('data-selected-route', route.id);
  const before = Number(await map.getAttribute('data-map-zoom'));
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -60);
  await expect.poll(async () => Number(await map.getAttribute('data-map-zoom'))).not.toBe(before);
  const after = Number(await map.getAttribute('data-map-zoom'));
  expect(Math.abs(after - Math.round(after))).toBeGreaterThan(0.01);
  await expect.poll(async () => Number(await map.getAttribute('data-rendered-route-features'))).toBeGreaterThan(0);
});

test('related combined PTv1 route overviews remain visible across representative zooms @live', async ({ page }, info) => {
  test.skip(!process.env.WAYPOINTR_LIVE_MAP, 'Requires a live WebGL2 map and public vector tiles.');
  test.setTimeout(600_000);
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
      await page.waitForTimeout(260);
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

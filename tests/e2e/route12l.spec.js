import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173/';
const appUrl = (path) => new URL(path.replace(/^\/+/, ''), baseURL).toString();
const zooms = Array.from({ length: 14 }, (_, index) => index + 6);
const screenshotZooms = new Set([9, 11, 13, 15, 17, 19]);

async function zoomTo(page, map, target) {
  const zoomIn = page.locator('.maplibregl-ctrl-zoom-in');
  const zoomOut = page.locator('.maplibregl-ctrl-zoom-out');
  for (let i = 0; i < 24; i += 1) {
    const current = Number(await map.getAttribute('data-map-zoom'));
    // Native MapLibre +/- controls preserve the initial fractional fit zoom,
    // so each click lands at a fixed fractional offset from integer zooms.
    if (Math.abs(current - target) <= 0.55) return current;
    const next = current < target ? zoomIn : zoomOut;
    await next.click();
    await page.waitForTimeout(650); // native MapLibre controls ease for ~500ms
    const changed = Number(await map.getAttribute('data-map-zoom'));
    expect(Math.abs(changed - current), `zoom control should move map from ${current.toFixed(2)}`).toBeGreaterThan(0.005);
  }
  const actual = Number(await map.getAttribute('data-map-zoom'));
  expect(Math.abs(actual - target), `map should reach the zoom ${target} band`).toBeLessThanOrEqual(0.55);
  return actual;
}

test('12L is presented as a combined overview without invented direction details', async ({ page }) => {
  const routes = await (await page.request.get(appUrl('data/routes.json'))).json();
  const route = routes.find((item) => item.id === 'osm-r3169782');
  expect(route).toBeTruthy();
  await page.goto(`${baseURL}#/route/${encodeURIComponent(route.groupId)}?r=${encodeURIComponent(route.id)}&rev=1`);
  await expect(page.getByRole('heading', { name: 'Ayala / Escario- Labangon' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Direction' })).toHaveCount(0);
  await expect(page.getByRole('note').filter({ hasText: /Combined OSM route overview/i })).toBeVisible();
  await expect(page.getByText(/43 sampled entries at 39 unique coordinates/)).toBeVisible();
  await expect(page.getByText(/14\.2 km across the relation; per-direction distance unavailable/)).toBeVisible();
  await expect(page.getByText(/Estimated rule: ₱14 base; distance fare applies/)).toBeVisible();
  const fareDisclosure = page.locator('details.route-data-disclosure');
  await expect(fareDisclosure).not.toHaveAttribute('open', '');
  await page.getByText('Fare rule and sources', { exact: true }).click();
  await expect(fareDisclosure).toHaveAttribute('open', '');
  await expect(page.getByText(/first .* km, then/)).toBeVisible();
  await expect(page.getByText(/Ayala.*→.*Escario|Escario.*→.*Ayala/)).toHaveCount(0);
});

test('12L stays rendered and geographically stable while zooming 9–19 @live', async ({ page }, info) => {
  test.skip(!process.env.WAYPOINTR_LIVE_MAP, 'Uses live MapLibre WebGL2 rendering and OpenFreeMap tiles.');
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const failedRequests = [];
  const consoleErrors = [];
  page.on('requestfailed', (request) => failedRequests.push(`${request.url()}: ${request.failure()?.errorText || 'failed'}`));
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  const routeResponse = await page.request.get(appUrl('data/routes.json'));
  expect(routeResponse.ok()).toBeTruthy();
  const routes = await routeResponse.json();
  const route = routes.find((item) => item.id === 'osm-r3169782');
  expect(route).toBeTruthy();
  await page.goto(`${baseURL}#/route/${encodeURIComponent(route.groupId)}?r=${encodeURIComponent(route.id)}`);

  const map = page.locator('[data-selected-route]');
  const canvas = page.locator('.maplibregl-canvas');
  await canvas.waitFor({ state: 'attached', timeout: 10_000 }).catch(() => {});
  test.skip((await canvas.count()) === 0, 'WebGL2 map renderer is unavailable; no visual pass is recorded.');
  try {
    await page.waitForFunction((id) => {
      const node = document.querySelector('[data-selected-route]');
      return node?.getAttribute('data-selected-route') === id
        && Number(node.getAttribute('data-rendered-route-features')) > 0;
    }, route.id, { timeout: 45_000 });
  } catch {
    const attrs = await map.evaluate((node) => Object.fromEntries([...node.attributes].map((a) => [a.name, a.value]))).catch(() => ({}));
    throw new Error(`12L map did not finish rendering before zoom audit. attrs=${JSON.stringify(attrs)} requests=${failedRequests.join(' | ')} console=${consoleErrors.join(' | ')}`);
  }
  await expect(map).toHaveAttribute('data-selected-route-directional', 'false');
  const firstPickup = page.getByRole('button', { name: /Pick-up point/ }).first();
  await firstPickup.click(); // focus a point on the route before street-scale zooms
  await expect(firstPickup).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(700); // let the focus camera transition finish before zoom measurement

  const side = process.env.ROUTE12L_CAPTURE_BASELINE === '1' ? 'before' : 'after';
  const screenshotRoot = process.env.WAYPOINTR_SCREENSHOT_DIR || `artifacts/screenshots/${side}`;
  for (const target of zooms) {
    const actual = await zoomTo(page, map, target);
    await expect(map).toHaveAttribute('data-selected-route', route.id);
    expect(Number(await map.getAttribute('data-selected-route-components'))).toBe(route.geometry.length);
    const rendered = Number(await map.getAttribute('data-rendered-route-features'));
    expect(rendered, `selected 12L should render some route line at zoom ${target}`).toBeGreaterThan(0);
    if (info.project.name === 'chromium' && screenshotZooms.has(target)) {
      const path = `${screenshotRoot}/12L/zoom-${target}.png`;
      await mkdir(dirname(path), { recursive: true });
      await page.screenshot({ path, fullPage: false });
    }
    console.log(`12L zoom ${target}: actual=${actual.toFixed(2)} components=${route.geometry.length} renderedLineFeatures=${rendered}`);
  }

});

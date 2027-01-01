import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

const base = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173';
const app = (path) => `${base.replace(/\/$/, '')}${path}`;
const noWebGL = () => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    return type === 'webgl2' ? null : original.call(this, type, ...args);
  };
};

test('installed app opens offline with cached routes, saved route and trip planning', async ({ page, context }) => {
  test.setTimeout(90_000);
  await page.addInitScript(noWebGL);
  await page.goto(app('/#/'));
  await expect(page.getByRole('searchbox', { name: 'Search routes' })).toBeVisible();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === 'activated');
  await page.goto(app('/#/route/g-3169782'));
  await expect(page.locator('#route-title')).toBeVisible();
  await page.getByRole('button', { name: 'Save route' }).click();
  await expect(page.getByRole('button', { name: 'Remove from saved' })).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#route-title')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove from saved' })).toBeVisible();
  await page.getByRole('link', { name: 'Plan' }).click();
  await page.getByRole('combobox', { name: 'Starting point' }).fill('CIT-U');
  const origin = page.getByRole('option', { name: /Cebu Institute of Technology/i }).first();
  await expect(origin).toBeVisible();
  await origin.click();
  await page.getByRole('combobox', { name: 'Destination' }).fill('Ayala');
  const destination = page.getByRole('option', { name: /Ayala Center Cebu/i }).first();
  await expect(destination).toBeVisible();
  await destination.click();
  await expect(page.getByRole('heading', { name: /route options?/i })).toBeVisible();
  expect(await page.locator('.itinerary-card').count()).toBeGreaterThan(0);
});

test('corrupted cached route JSON is rejected and the app presents a retry state', async ({ page, context }) => {
  test.setTimeout(60_000);
  await page.addInitScript(noWebGL);
  await page.goto(app('/#/'));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === 'activated');
  await page.waitForFunction(async () => {
    const names = await caches.keys();
    return names.some((name) => name.endsWith('-shell'));
  });
  await page.evaluate(async () => {
    const names = await caches.keys();
    const shellName = names.find((name) => name.endsWith('-shell'));
    if (!shellName) throw new Error(`Service worker shell cache missing: ${JSON.stringify(names)}`);
    const cacheName = names.find((name) => name.endsWith('-data')) || `${shellName.slice(0, -'-shell'.length)}-data`;
    const cache = await caches.open(cacheName);
    const shell = await caches.open(shellName);
    const request = new URL('./data/routes.json', location.href);
    const corrupted = new Response('{ invalid cached JSON', { headers: { 'content-type': 'application/json' } });
    await cache.put(request, corrupted.clone());
    await shell.put(request, corrupted.clone());
  });
  await context.setOffline(true);
  await page.reload();
  const routeSearch = page.getByRole('searchbox', { name: 'Search routes' });
  const retry = page.getByRole('button', { name: 'Try again' });
  const dataError = page.getByRole('alert').getByText('Couldn’t load route data.');
  await expect.poll(async () => (await routeSearch.isVisible()) || (await dataError.isVisible())).toBe(true);
  const recoveredFromBrowserCache = await routeSearch.isVisible();
  if (recoveredFromBrowserCache) {
    await expect(page.locator('#panel').getByText(/\d+ lines?/)).toBeVisible();
  } else {
    await expect(dataError).toBeVisible();
    await expect(retry).toBeVisible();
  }
  const invalidCacheEntries = await page.evaluate(async () => {
    const names = await caches.keys();
    const result = [];
    const request = new URL('./data/routes.json', location.href);
    for (const name of names) {
      const response = await (await caches.open(name)).match(request, { ignoreSearch: true });
      if (!response) continue;
      try { if (!Array.isArray(await response.json())) result.push(name); } catch { result.push(name); }
    }
    return result;
  });
  expect(invalidCacheEntries, 'malformed JSON must not remain in an app cache').toEqual([]);

  await context.setOffline(false);
  if (!recoveredFromBrowserCache) await retry.click();
  await expect(routeSearch).toBeVisible();
  await expect(page.locator('#panel').getByText(/\d+ lines?/)).toBeVisible();
});

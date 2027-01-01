import { mkdir, writeFile } from 'node:fs/promises';
import { performance as nodePerformance } from 'node:perf_hooks';
import { chromium } from '@playwright/test';

const base = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173';
const output = process.env.BROWSER_STRESS_OUTPUT || 'artifacts/performance/browser-stress.json';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
const page = await context.newPage();
const fixtureStyle = { version: 8, sources: {}, layers: [{ id: 'stress-background', type: 'background', paint: { 'background-color': '#e9ebee' } }] };
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));

try {
  await page.route('https://tiles.openfreemap.org/styles/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixtureStyle) }));
  const navigationStarted = nodePerformance.now();
  await page.goto(`${base.replace(/\/$/, '')}/#/`);
  await page.getByRole('searchbox', { name: 'Search routes' }).waitFor();
  const searchReadyMs = nodePerformance.now() - navigationStarted;
  await page.locator('#panel').getByText(/\d+ lines?/).waitFor();
  const dataReadyMs = nodePerformance.now() - navigationStarted;
  const mapReadyHandle = await page.waitForFunction(() => Boolean(document.querySelector('[data-map-ready="true"]')), undefined, { timeout: 15_000 }).catch(() => null);
  const mapReadyMs = mapReadyHandle ? nodePerformance.now() - navigationStarted : null;
  await mapReadyHandle?.dispose();
  const searchStarted = nodePerformance.now();
  const searchBox = page.getByRole('searchbox', { name: 'Search routes' });
  await searchBox.fill('13C');
  await page.getByRole('link', { name: /13C/ }).first().waitFor();
  const searchResponseMs = nodePerformance.now() - searchStarted;
  await searchBox.clear();
  await page.waitForFunction(async () => (await fetch('./data/routes.json')).ok);
  const routes = await page.evaluate(async () => fetch('./data/routes.json').then((response) => response.json()));
  const groups = new Map();
  for (const route of routes) {
    const group = groups.get(route.groupId) || [];
    group.push(route);
    groups.set(route.groupId, group);
  }
  const routeGroups = [...groups.entries()];
  const multiVariant = routeGroups.find(([, variants]) => variants.length > 1);
  if (!routeGroups.length || !multiVariant) throw new Error('Route fixture lacks selectable groups or variants.');

  const routeStarted = nodePerformance.now();
  for (let i = 0; i < 100; i++) {
    const [groupId, variants] = routeGroups[i % routeGroups.length];
    const route = variants[i % variants.length];
    const hash = `#/route/${encodeURIComponent(groupId)}?r=${encodeURIComponent(route.id)}`;
    await page.evaluate((value) => { location.hash = value; }, hash);
    await page.waitForFunction((id) => document.querySelector('article[data-route-id]')?.getAttribute('data-route-id') === id, route.id, { timeout: 8_000 });
    if ((i + 1) % 10 === 0) console.log(`route selections ${i + 1}/100`);
  }
  const routeSelectionMs = nodePerformance.now() - routeStarted;

  const directionStarted = nodePerformance.now();
  for (let i = 0; i < 100; i++) {
    const [groupId, variants] = multiVariant;
    const route = variants[i % variants.length];
    await page.evaluate(({ id, routeId }) => { location.hash = `#/route/${encodeURIComponent(id)}?r=${encodeURIComponent(routeId)}`; }, { id: groupId, routeId: route.id });
    await page.waitForFunction((id) => document.querySelector('article[data-route-id]')?.getAttribute('data-route-id') === id, route.id, { timeout: 8_000 });
    if ((i + 1) % 10 === 0) console.log(`variant switches ${i + 1}/100`);
  }
  const directionSwitchMs = nodePerformance.now() - directionStarted;

  const map = await page.evaluate(() => {
    const instance = window.__waypointrE2EMap;
    if (!instance) return null;
    return { zoom: instance.getZoom(), sources: Object.keys(instance.getStyle()?.sources || {}).length, layers: instance.getStyle()?.layers?.length || 0 };
  });
  let zoomDurationMs = null;
  let zoomInteractions = 0;
  if (map) {
    const zoomStarted = nodePerformance.now();
    await page.evaluate(() => {
      const instance = window.__waypointrE2EMap;
      for (let i = 0; i < 100; i++) instance.jumpTo({ zoom: 6 + (i % 14), center: [123.89, 10.31] });
    });
    await page.evaluate(() => new Promise((resolve) => window.__waypointrE2EMap.once('idle', resolve)));
    zoomDurationMs = nodePerformance.now() - zoomStarted;
    zoomInteractions = 100;
  }

  await page.getByRole('link', { name: 'Plan' }).click();
  const from = page.getByRole('combobox', { name: 'Starting point' });
  const to = page.getByRole('combobox', { name: 'Destination' });
  await from.fill('CIT-U');
  await page.getByRole('option', { name: /Cebu Institute of Technology/i }).first().click();
  await to.fill('Ayala');
  await page.getByRole('option', { name: /Ayala Center Cebu/i }).first().click();
  await page.locator('.itinerary-card').first().waitFor({ state: 'visible' });
  const planStarted = nodePerformance.now();
  const preferences = ['Minimum', 'Balanced', 'Extended'];
  for (let i = 0; i < 50; i++) {
    await page.getByRole('button', { name: preferences[i % preferences.length], exact: true }).click();
    await page.getByRole('heading', { name: /route options?/i }).waitFor({ state: 'visible' });
    if ((i + 1) % 10 === 0) console.log(`planner recalculations ${i + 1}/50`);
  }
  const tripPlanningMs = nodePerformance.now() - planStarted;

  const panelStarted = nodePerformance.now();
  for (let i = 0; i < 50; i++) {
    await page.getByRole('button', { name: 'Hide route panel' }).click();
    await page.getByRole('button', { name: 'Show route panel' }).click();
    if ((i + 1) % 10 === 0) console.log(`panel open/close pairs ${i + 1}/50`);
  }
  const panelToggleMs = nodePerformance.now() - panelStarted;

  const themeStarted = nodePerformance.now();
  for (let i = 0; i < 50; i++) {
    await page.getByRole('button', { name: /Switch to (dark|light) theme/ }).click();
    if ((i + 1) % 10 === 0) console.log(`theme switches ${i + 1}/50`);
  }
  const themeSwitchMs = nodePerformance.now() - themeStarted;

  const memory = await page.evaluate(() => ({
    usedHeapBytes: performance.memory?.usedJSHeapSize ?? null,
    totalHeapBytes: performance.memory?.totalJSHeapSize ?? null,
    nodes: document.getElementsByTagName('*').length,
    map: window.__waypointrE2EMap ? {
      sources: Object.keys(window.__waypointrE2EMap.getStyle()?.sources || {}).length,
      layers: window.__waypointrE2EMap.getStyle()?.layers?.length || 0,
    } : null,
  }));
  const report = {
    generatedAt: new Date().toISOString(), base,
    environment: { browser: 'Chromium', viewport: '1366x768', routeRecords: routes.length, routeGroups: routeGroups.length, webglMapAvailable: !!map },
    startup: { searchReadyMs, dataReadyMs, mapReadyMs, searchResponseMs, mapReadyMode: map ? 'deterministic style fixture' : 'not rendered' },
    operations: { routeSelections: 100, routeSelectionMs, directionSwitches: 100, directionSwitchMs, mapZoomInteractions: zoomInteractions, zoomDurationMs, tripPlanningOperations: 50, tripPlanningMs, panelOpenClosePairs: 50, panelToggleMs, themeSwitches: 50, themeSwitchMs },
    memory, pageErrors,
    limitations: ['Heap values are one end-of-run sample; no forced GC was used, so this is not a leak measurement.', 'Map zoom interaction count is zero if the E2E WebGL map hook is unavailable.'],
  };
  await mkdir(new URL('../artifacts/performance/', import.meta.url), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (pageErrors.length) process.exitCode = 1;
} finally {
  await browser.close();
}

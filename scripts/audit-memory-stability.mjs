import { mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { chromium } from '@playwright/test';

const base = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173';
const output = process.env.MEMORY_AUDIT_OUTPUT || 'artifacts/performance/memory-stability.json';
const browser = await chromium.launch({ headless: true, args: ['--js-flags=--expose-gc'] });
const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
const page = await context.newPage();
const fixtureStyle = { version: 8, sources: {}, layers: [{ id: 'memory-audit-background', type: 'background', paint: { 'background-color': '#e9ebee' } }] };
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));

try {
  await page.route('https://tiles.openfreemap.org/styles/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixtureStyle) }));
  const baseUrl = base.replace(/\/$/, '');
  await page.goto(`${baseUrl}/#/`);
  await page.getByRole('searchbox', { name: 'Search routes' }).waitFor();
  const routeRecords = await page.evaluate(() => fetch('./data/routes.json').then((response) => response.json()));
  const groups = new Map();
  for (const route of routeRecords) groups.set(route.groupId, [...(groups.get(route.groupId) || []), route]);
  const variants = [...groups.values()].find((items) => items.length > 1);
  const routeGroups = [...groups.entries()];
  if (!variants) throw new Error('No route group with multiple variants found.');

  await page.waitForFunction(() => Boolean(window.__waypointrE2EMap), undefined, { timeout: 15_000 });
  const snapshot = async () => page.evaluate(async () => {
    window.gc?.();
    await new Promise((resolve) => setTimeout(resolve, 100));
    const map = window.__waypointrE2EMap;
    const perf = window.performance;
    const memoryPerf = /** @type {{memory?:{usedJSHeapSize:number,totalJSHeapSize:number}}} */ (/** @type {unknown} */ (window.performance));
    return {
      heapUsedBytes: memoryPerf.memory?.usedJSHeapSize ?? null,
      heapTotalBytes: memoryPerf.memory?.totalJSHeapSize ?? null,
      domNodes: document.getElementsByTagName('*').length,
      mountedPlaceMarkers: document.querySelectorAll('.wp-marker').length,
      mapSources: map ? Object.keys(map.getStyle()?.sources || {}).length : null,
      mapLayers: map ? map.getStyle()?.layers?.length || 0 : null,
      workerResourceEntries: perf.getEntriesByType('resource').filter((entry) => /worker/i.test(entry.name)).length,
    };
  });
  /** @type {Array<Record<string, any>>} */
  const samples = [{ cycle: 0, label: 'baseline', ...(await snapshot()) }];

  await page.getByRole('link', { name: 'Plan' }).click();
  const from = page.getByRole('combobox', { name: 'Starting point' });
  const to = page.getByRole('combobox', { name: 'Destination' });
  await from.fill('CIT-U');
  await page.getByRole('option', { name: /Cebu Institute of Technology/i }).first().click();
  await to.fill('Ayala');
  await page.getByRole('option', { name: /Ayala Center Cebu/i }).first().click();
  await page.locator('.itinerary-card').first().waitFor({ state: 'visible' });

  const cycleDurations = [];
  for (let cycle = 1; cycle <= 5; cycle++) {
    const start = performance.now();
    for (let i = 0; i < 10; i++) {
      const [groupId, groupRoutes] = routeGroups[(cycle * 10 + i) % routeGroups.length];
      const route = groupRoutes[i % groupRoutes.length];
      await page.evaluate(({ group, id }) => { location.hash = `#/route/${encodeURIComponent(group)}?r=${encodeURIComponent(id)}`; }, { group: groupId, id: route.id });
      await page.waitForFunction((id) => document.querySelector('article[data-route-id]')?.getAttribute('data-route-id') === id, route.id);
    }
    for (let i = 0; i < 10; i++) {
      const route = variants[(cycle + i) % variants.length];
      await page.evaluate(({ group, id }) => { location.hash = `#/route/${encodeURIComponent(group)}?r=${encodeURIComponent(id)}`; }, { group: route.groupId, id: route.id });
      await page.waitForFunction((id) => document.querySelector('article[data-route-id]')?.getAttribute('data-route-id') === id, route.id);
    }
    await page.getByRole('link', { name: 'Plan' }).click();
    await page.getByRole('combobox', { name: 'Starting point' }).fill('CIT-U');
    await page.getByRole('option', { name: /Cebu Institute of Technology/i }).first().click();
    await page.getByRole('combobox', { name: 'Destination' }).fill('Ayala');
    await page.getByRole('option', { name: /Ayala Center Cebu/i }).first().click();
    const walking = ['Minimum', 'Balanced', 'Extended', 'Balanced', 'Minimum'];
    for (let i = 0; i < 5; i++) {
      await page.getByRole('button', { name: walking[i], exact: true }).click();
      await page.waitForFunction(() => document.querySelector('.itinerary-card, .planner-results .planner-prompt') !== null, undefined, { timeout: 10_000 });
    }
    await page.evaluate(() => {
      const map = window.__waypointrE2EMap;
      for (let i = 0; i < 20; i++) map.jumpTo({ zoom: 6 + (i % 14), center: [123.89 + (i % 3) * 0.002, 10.31] });
      return new Promise((resolve) => map.once('idle', resolve));
    });
    for (let i = 0; i < 5; i++) {
      await page.getByRole('button', { name: 'Hide route panel' }).click();
      await page.getByRole('button', { name: 'Show route panel' }).click();
    }
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: /Switch to (dark|light) theme/ }).click();
    await page.getByRole('link', { name: 'Saved' }).click();
    await page.getByRole('link', { name: 'Terminals' }).click();
    await page.getByRole('link', { name: 'Routes', exact: true }).click();
    await page.evaluate(() => { location.hash = '#/'; });
    await page.getByRole('searchbox', { name: 'Search routes' }).waitFor();
    const durationMs = performance.now() - start;
    cycleDurations.push(durationMs);
    samples.push({ cycle, label: 'after repeated interactions and idle GC', durationMs, ...(await snapshot()) });
    console.log(`memory cycle ${cycle}/5 complete: ${durationMs.toFixed(0)} ms`);
  }

  const finiteHeap = samples.map((sample) => sample.heapUsedBytes).filter(Number.isFinite);
  const report = {
    generatedAt: new Date().toISOString(),
    environment: { browser: 'Chromium', viewport: '1366x768', map: 'deterministic fixture', forcedGc: true, cycles: 5 },
    cycleWork: { routeSelections: 50, variantSwitches: 50, plannerRecalculations: 25, mapZoomAndPanStates: 100, panelOpenClosePairs: 25, themeSwitches: 20, sectionNavigations: 15 },
    samples,
    memory: { firstHeapBytes: finiteHeap[0] ?? null, lastHeapBytes: finiteHeap.at(-1) ?? null, postGcHeapRangeBytes: finiteHeap.length ? Math.max(...finiteHeap) - Math.min(...finiteHeap) : null, monotonicIncrease: finiteHeap.length > 1 && finiteHeap.every((value, index) => index === 0 || value >= finiteHeap[index - 1]) },
    cycleDurationMs: cycleDurations,
    pageErrors,
    limitations: ['This is a deterministic Chromium desktop fixture, not physical-device or live-tile memory evidence.', 'Chromium exposes heap size only in some builds; browser-private listener and detached-node counts are not directly available. DOM nodes, mounted markers, MapLibre layers/sources and heap after forced GC are compared at equivalent states.'],
  };
  await mkdir(new URL('../artifacts/performance/', import.meta.url), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.memory, null, 2));
  if (pageErrors.length) process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
}

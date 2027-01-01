import { mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { chromium } from '@playwright/test';

const base = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173';
const output = process.env.STARTUP_PROFILE_OUTPUT || 'artifacts/performance/startup-cpu-profile.json';
const browser = await chromium.launch({ headless: true });
const fixtureStyle = { version: 8, sources: {}, layers: [{ id: 'profile-background', type: 'background', paint: { 'background-color': '#e9ebee' } }] };

try {
  const reports = [];
  for (const profile of [{ name: 'desktop', width: 1366, height: 768 }, { name: 'mobile', width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport: { width: profile.width, height: profile.height }, serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.route('https://tiles.openfreemap.org/styles/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixtureStyle) }));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
    await cdp.send('Profiler.start');
    const started = performance.now();
    await page.goto(`${base.replace(/\/$/, '')}/#/`);
    await page.getByRole('searchbox', { name: 'Search routes' }).waitFor();
    const searchReadyMs = performance.now() - started;
    await page.locator('#panel').getByText(/\d+ lines?/).waitFor();
    const routeDirectoryReadyMs = performance.now() - started;
    const mapReady = await page.waitForFunction(() => document.querySelector('[data-map-ready="true"]') !== null, undefined, { timeout: 15_000 }).catch(() => null);
    const mapReadyMs = mapReady ? performance.now() - started : null;
    await mapReady?.dispose();
    await page.waitForTimeout(2000);
    const { profile: cpu } = await cdp.send('Profiler.stop');
    const frames = new Map();
    for (const node of cpu.nodes || []) {
      const frame = node.callFrame;
      if (!frame || !node.hitCount) continue;
      const key = `${frame.url || '(native)'}:${frame.lineNumber + 1}:${frame.columnNumber + 1}:${frame.functionName || '(anonymous)'}`;
      const value = frames.get(key) || { url: frame.url || '(native)', line: frame.lineNumber + 1, column: frame.columnNumber + 1, functionName: frame.functionName || '(anonymous)', samples: 0 };
      value.samples += node.hitCount;
      frames.set(key, value);
    }
    const ranked = [...frames.values()].sort((a, b) => b.samples - a.samples).slice(0, 40);
    reports.push({ profile: profile.name, viewport: `${profile.width}x${profile.height}`, startup: { searchReadyMs, routeDirectoryReadyMs, mapReadyMs }, cpuProfile: { totalSamples: cpu.samples?.length || 0, sampleIntervalUs: 1000, topFrames: ranked } });
    console.log(`${profile.name}: search ${Math.round(searchReadyMs)} ms, directory ${Math.round(routeDirectoryReadyMs)} ms, map ${mapReadyMs ? Math.round(mapReadyMs) : 'n/a'} ms; sampled ${cpu.samples?.length || 0} JS CPU frames`);
    await context.close();
  }
  await mkdir(new URL('../artifacts/performance/', import.meta.url), { recursive: true });
  await writeFile(output, JSON.stringify({ generatedAt: new Date().toISOString(), build: 'production-shaped, deterministic map style fixture', reports, limitations: ['V8 samples approximate JavaScript CPU attribution and do not include native style/layout or GPU costs.', 'Map style is deterministic and does not measure live tile latency. Lighthouse separately records main-thread tasks and live/blocked tile conditions.'] }, null, 2));
} finally {
  await browser.close();
}

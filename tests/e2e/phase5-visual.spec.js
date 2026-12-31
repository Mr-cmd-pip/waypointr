import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const base = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173';
const side = process.env.WAYPOINTR_UI_CAPTURE || 'before';
const viewports = [
  { width: 320, height: 568 }, { width: 375, height: 667 }, { width: 390, height: 844 },
  { width: 412, height: 915 }, { width: 768, height: 1024 }, { width: 1024, height: 768 },
  { width: 1366, height: 768 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 },
];
const fixtureStyle = { version: 8, sources: {}, layers: [{ id: 'phase5-background', type: 'background', paint: { 'background-color': '#e8e8e4' } }] };
const noWebGL = () => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...args) { return type === 'webgl2' ? null : original.call(this, type, ...args); };
};

async function capture(page, name, width, theme) {
  const path = `artifacts/screenshots/phase5/${side}/${name}-${width}-${theme}.jpg`;
  await mkdir(dirname(path), { recursive: true });
  await page.screenshot({ path, type: 'jpeg', quality: 84, fullPage: false });
}

async function setTheme(page, theme) {
  await page.evaluate((value) => {
    localStorage.setItem('waypointr:color-scheme', value);
    document.querySelector('meta[name="color-scheme"]').content = value;
  }, theme);
  await page.reload({ waitUntil: 'domcontentloaded' });
}

async function stubStyle(page) {
  await page.route('https://tiles.openfreemap.org/styles/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixtureStyle) }));
}

test('captures Phase 5 before/after UI states across themes and viewport sizes', async ({ page, browser }) => {
  test.setTimeout(300_000);
  test.skip(!process.env.WAYPOINTR_UI_CAPTURE, 'Run with WAYPOINTR_UI_CAPTURE=before or after to create the matching visual evidence set.');
  await stubStyle(page);
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    for (const theme of ['light', 'dark']) {
      await page.goto(`${base.replace(/\/$/, '')}/#/`);
      await setTheme(page, theme);
      await expect(page.getByRole('searchbox', { name: 'Search routes' })).toBeVisible();
      await expect(page.locator('#panel').getByText(/^\d+ lines?$/)).toBeVisible();
      if (viewport.width >= 900) await expect(page.locator('[data-map-ready="true"]')).toBeVisible();
      if (viewport.width >= 900) await expect(page.getByRole('button', { name: /Legend/ })).toHaveAttribute('aria-expanded', 'false');
      await capture(page, 'routes', viewport.width, theme);
    }
  }

  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const theme of ['light', 'dark']) {
      await setTheme(page, theme);
      for (const [name, path] of [['planner', '/#/plan'], ['terminals', '/#/places'], ['saved', '/#/saved'], ['route-12L', '/#/route/g-3169782']]) {
        await page.goto(`${base.replace(/\/$/, '')}${path}`);
        await expect(page.locator('#panel')).toBeVisible();
        if (name === 'route-12L') await expect(page.locator('#route-title')).toBeVisible();
        if (name === 'planner') {
          const swapBox = await page.getByRole('button', { name: 'Swap starting point and destination' }).boundingBox();
          for (const label of ['Starting point', 'Destination']) {
            const inputBox = await page.getByRole('combobox', { name: label }).boundingBox();
            expect(swapBox && inputBox).toBeTruthy();
            const overlapX = Math.min(swapBox.x + swapBox.width, inputBox.x + inputBox.width) - Math.max(swapBox.x, inputBox.x);
            const overlapY = Math.min(swapBox.y + swapBox.height, inputBox.y + inputBox.height) - Math.max(swapBox.y, inputBox.y);
            expect(overlapX > 0 && overlapY > 0, `swap control overlaps ${label}`).toBe(false);
          }
        }
        await capture(page, name, width, theme);
      }

      await page.goto(`${base.replace(/\/$/, '')}/#/plan`);
      const from = page.getByRole('combobox', { name: 'Starting point' });
      const to = page.getByRole('combobox', { name: 'Destination' });
      await from.fill('CIT-U');
      const cit = page.getByRole('option', { name: /Cebu Institute of Technology/i });
      await expect(cit).toBeVisible();
      await cit.click();
      await expect(from).toHaveValue(/Cebu Institute of Technology/i);
      await to.fill('Ayala');
      const ayala = page.getByRole('option', { name: /Ayala Center Cebu/i });
      await expect(ayala).toBeVisible();
      await ayala.click();
      await expect(to).toHaveValue(/Ayala Center Cebu/i);
      await expect(page.getByRole('heading', { name: /route options?/i })).toBeVisible();
      await capture(page, 'planner-filled', width, theme);
    }
  }

  for (const width of [390, 1440]) {
    for (const theme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 } });
      const fallback = await context.newPage();
      await fallback.addInitScript((value) => localStorage.setItem('waypointr:color-scheme', value), theme);
      await fallback.addInitScript(noWebGL);
      await fallback.goto(`${base.replace(/\/$/, '')}/#/`);
      await expect(fallback.getByRole('region', { name: 'Map unavailable' })).toBeVisible();
      await capture(fallback, 'map-fallback', width, theme);
      await context.close();
    }
  }
});

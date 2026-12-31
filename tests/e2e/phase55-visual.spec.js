import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const captureSide = process.env.WAYPOINTR_UI_CAPTURE || 'before';
const base = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173';
const app = (path) => `${base.replace(/\/$/, '')}${path}`;
const style = { version: 8, sources: {}, layers: [{ id: 'phase55-background', type: 'background', paint: { 'background-color': '#e8e8e4' } }] };

async function capture(page, name) {
  const path = `artifacts/screenshots/phase5.5/${captureSide}/${name}.jpg`;
  await mkdir(dirname(path), { recursive: true });
  await page.screenshot({ path, type: 'jpeg', quality: 86, fullPage: false });
}

async function setTheme(page, theme) {
  await page.evaluate((value) => {
    localStorage.setItem('waypointr:color-scheme', value);
    document.querySelector('meta[name="color-scheme"]').content = value;
  }, theme);
  await page.reload({ waitUntil: 'domcontentloaded' });
  const toggle = page.getByRole('button', { name: /Switch to (dark|light) theme/ });
  await expect(toggle).toHaveAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`);
}

async function chooseLocation(page, label, query, optionName, matchIndex = 0) {
  const input = page.getByRole('combobox', { name: label });
  await input.fill(query);
  const option = page.getByRole('option', { name: optionName }).nth(matchIndex);
  await expect(option).toBeVisible();
  await option.click();
  const valuePattern = optionName instanceof RegExp
    ? optionName
    : new RegExp(String(optionName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  await expect(input).toHaveValue(valuePattern);
}

test('captures commuter workflows for the Phase 5.5 design baseline', async ({ page }, info) => {
  test.setTimeout(300_000);
  test.skip(!process.env.WAYPOINTR_UI_CAPTURE, 'Run with WAYPOINTR_UI_CAPTURE=before or after to capture workflow evidence.');
  await page.route('https://tiles.openfreemap.org/styles/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(style) }));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(app('/#/'));
  await setTheme(page, 'light');
  await expect(page.locator('#panel').getByText(/^\d+ lines?$/)).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search routes' }).fill('12L');
  await expect(page.getByRole('link', { name: /12L/ })).toBeVisible();
  await capture(page, 'route-search-12L-mobile-light');

  const routes = await (await page.request.get(app('/data/routes.json'))).json();
  const twelveL = routes.find((route) => route.code === '12L');
  await page.goto(app(`/#/route/${encodeURIComponent(twelveL.groupId)}?r=${encodeURIComponent(twelveL.id)}`));
  await expect(page.locator('#route-title')).toBeVisible();
  await capture(page, '12L-combined-mobile-light');

  const ramos = routes.find((route) => route.code === '04D' && /Ramos/i.test(route.name));
  expect(ramos, '04D Ramos variant exists as an independent record').toBeTruthy();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(app(`/#/route/${encodeURIComponent(ramos.groupId)}?r=${encodeURIComponent(ramos.id)}`));
  await expect(page.locator('#route-title')).toBeVisible();
  await expect(page.getByText(/Ramos/i).first()).toBeVisible();
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await capture(page, '04D-ramos-desktop-dark');

  await page.getByRole('link', { name: 'Plan' }).click();
  await chooseLocation(page, 'Starting point', 'CIT-U', /Cebu Institute of Technology/i);
  await chooseLocation(page, 'Destination', 'Ayala', /Ayala Center Cebu/i);
  await expect(page.getByRole('heading', { name: /route options?/i })).toBeVisible();
  await capture(page, 'planner-CITU-Ayala-desktop-dark');
  const directTimeline = page.getByRole('list', { name: 'Step-by-step journey' });
  await expect(directTimeline).toBeVisible();
  await directTimeline.scrollIntoViewIfNeeded();
  await capture(page, 'journey-direct-steps-desktop-dark');

  await page.getByRole('combobox', { name: 'Starting point' }).fill('Fuente');
  await expect(page.getByRole('option').first()).toBeVisible();
  await capture(page, 'search-ambiguous-fuente-suggestions-desktop-dark');
  await chooseLocation(page, 'Starting point', 'Fuente', /^Fuente\b/);
  await chooseLocation(page, 'Destination', 'SM City Cebu', /^SM City Cebu\b/);
  await expect(page.getByRole('heading', { name: /route options?/i })).toBeVisible();
  await capture(page, 'journey-transfer-desktop-dark');

  await chooseLocation(page, 'Starting point', 'Cebu Pier 1', /^Cebu Pier 1\b/);
  await chooseLocation(page, 'Destination', 'Tagbilaran Passenger Ferry Terminal', /^Tagbilaran Passenger Ferry Terminal\b/);
  await expect(page.getByRole('heading', { name: /route options?/i })).toBeVisible();
  await capture(page, 'journey-ferry-desktop-dark');
  await page.getByRole('button', { name: 'Jeep', exact: true }).click();
  await expect(page.getByRole('status').getByText('No mapped option found')).toBeVisible();
  await capture(page, 'journey-no-option-after-mode-filter-desktop-dark');

  const pier = 'pl-n281446272';
  await page.goto(app(`/#/place/${pier}`));
  await expect(page.locator('#panel')).toBeVisible();
  await capture(page, 'terminal-pier1-desktop-dark');
  await page.goto(app(`/#/route/${encodeURIComponent(twelveL.groupId)}?r=${encodeURIComponent(twelveL.id)}`));
  await page.getByRole('button', { name: 'Save route' }).click();
  await expect(page.getByRole('button', { name: 'Remove from saved' })).toBeVisible();
  await capture(page, '12L-saved-desktop-dark');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(app('/#/'));
  const handle = page.getByRole('button', { name: /Expand panel/ });
  await setTheme(page, 'light');
  await handle.press('ArrowDown');
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
  await capture(page, 'mobile-sheet-collapsed-light');
  await handle.click();
  await handle.click();
  await capture(page, 'mobile-sheet-expanded-light');
  await setTheme(page, 'dark');
  const darkHandle = page.getByRole('button', { name: /Expand panel/ });
  await darkHandle.press('ArrowDown');
  await capture(page, 'mobile-sheet-collapsed-dark');
  await darkHandle.click();
  await darkHandle.click();
  await capture(page, 'mobile-sheet-expanded-dark');
  expect(info.project.name).toBe('chromium');
});

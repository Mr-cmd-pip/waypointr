import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

test('a waiting service-worker update can be deferred or explicitly applied without losing saved route state', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'This controlled service-worker lifecycle check runs in desktop Chromium; cross-browser app flows are covered separately.');
  test.setTimeout(60_000);
  const scriptPath = new URL('../../dist/sw.js', import.meta.url);
  const originalScript = await fs.readFile(scriptPath, 'utf8');
  try {
    await page.goto('/#/route/g-3169782');
    await expect(page.locator('#route-title')).toBeVisible();
    await page.getByRole('button', { name: 'Save route' }).click();
    await expect(page.getByRole('button', { name: 'Remove from saved' })).toBeVisible();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === 'activated');

    // Change the installed script only in this local test's generated dist file.
    await fs.writeFile(scriptPath, `${originalScript}\n/* controlled update lifecycle fixture */\n`);
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state === 'installed', undefined, { timeout: 15_000 });
    const notice = page.getByRole('status').filter({ hasText: 'A WayPointr update is ready' });
    await expect(notice).toBeVisible();
    await page.getByRole('button', { name: 'Later' }).click();
    await expect(notice).toHaveCount(0);

    await page.reload();
    await expect(page.locator('#route-title')).toBeVisible();
    await expect(notice).toBeVisible();
    await page.getByRole('button', { name: 'Update now' }).click();
    await expect(page.locator('#route-title')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Remove from saved' })).toBeVisible();
    await expect(page).toHaveURL(/#\/route\/g-3169782/);
  } finally {
    await fs.writeFile(scriptPath, originalScript);
  }
});

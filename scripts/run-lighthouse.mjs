import { mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import lighthouse from 'lighthouse';
import { chromium } from '@playwright/test';

// chrome-launcher is CommonJS and does not provide an ESM default export.
const chromeLauncher = createRequire(import.meta.url)('chrome-launcher');

const url = 'http://127.0.0.1:4174';
const artifacts = 'artifacts/lighthouse';
await mkdir(artifacts, { recursive: true });
// Playwright may leave/reuse the project's preview on 4173. Vite uses a
// project-wide preview lock, so explicitly bypass it for this isolated 4174
// process rather than silently failing readiness when both audits run nearby.
const server = spawn(process.execPath, ['./node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4174', '--strictPort', '--bypass-lock'], { stdio: 'ignore' });
let chrome;
try {
  let ready = false;
  for (let i = 0; i < 40; i++) {
    try { ready = (await fetch(url)).ok; } catch { /* wait for preview */ }
    if (ready) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error('Production preview did not become available. Run npm run build first.');

  process.env.CHROME_PATH = chromium.executablePath();
  chrome = await chromeLauncher.launch({ chromeFlags: ['--headless', '--no-sandbox', '--disable-dev-shm-usage'] });
  for (const preset of ['desktop', 'mobile']) {
    const result = await lighthouse(url, { port: chrome.port, output: 'html', ...(preset === 'desktop' ? { preset: 'desktop' } : {}), onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'] });
    await writeFile(`${artifacts}/${preset}.html`, Array.isArray(result.report) ? result.report.join('\n') : result.report);
    const categories = Object.entries(result.lhr.categories).map(([name, category]) => `${name}=${Math.round(category.score * 100)}`).join(' ');
    console.log(`${preset}: ${categories}`);
  }
} finally {
  if (chrome) await chrome.kill();
  server.kill('SIGTERM');
}

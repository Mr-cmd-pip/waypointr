import { mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import lighthouse from 'lighthouse';
import { chromium } from '@playwright/test';

const require = createRequire(import.meta.url);
const chromeLauncher = require('chrome-launcher');
const url = process.env.LIGHTHOUSE_URL || 'http://127.0.0.1:4174';
const outputRoot = process.env.LIGHTHOUSE_OUTPUT || 'artifacts/lighthouse/phase6/baseline';
const runsPerCondition = Number(process.env.LIGHTHOUSE_RUNS || 3);
const profiles = (process.env.LIGHTHOUSE_PROFILES || 'desktop,mobile').split(',').filter((x) => ['desktop', 'mobile'].includes(x));
const conditions = (process.env.LIGHTHOUSE_CONDITIONS || 'tiles-available,tiles-blocked').split(',').filter((x) => ['tiles-available', 'tiles-blocked'].includes(x));
const server = process.env.LIGHTHOUSE_URL ? null : spawn(process.execPath, [
  './node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4174', '--strictPort', '--bypass-lock',
], { stdio: 'ignore' });
let chrome;

const median = (values) => {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const metric = (lhr, id) => lhr.audits[id]?.numericValue ?? null;

function summarize(lhr) {
  const network = lhr.audits['network-requests']?.details?.items || [];
  const mapRequests = network.filter((request) => /tiles\.openfreemap\.org/.test(request.url));
  const performance = lhr.categories.performance.score;
  const auditDetails = (id) => lhr.audits[id]?.details?.items?.slice(0, 20) || [];
  const networkTransferBytes = network.reduce((total, request) => total + (request.transferSize || 0), 0);
  const networkResourceBytes = network.reduce((total, request) => total + (request.resourceSize || 0), 0);
  return {
    performance: performance === null ? null : Math.round(performance * 100),
    accessibility: Math.round(lhr.categories.accessibility.score * 100),
    bestPractices: Math.round(lhr.categories['best-practices'].score * 100),
    seo: Math.round(lhr.categories.seo.score * 100),
    fcpMs: metric(lhr, 'first-contentful-paint'),
    lcpMs: metric(lhr, 'largest-contentful-paint'),
    tbtMs: metric(lhr, 'total-blocking-time'),
    cls: metric(lhr, 'cumulative-layout-shift'),
    speedIndexMs: metric(lhr, 'speed-index'),
    transferBytes: lhr.audits['total-byte-weight']?.numericValue ?? null,
    networkTransferBytes,
    networkResourceBytes,
    mapRequests: mapRequests.length,
    mapResponses200: mapRequests.filter((request) => request.statusCode === 200).length,
    mapFailed: mapRequests.filter((request) => !request.statusCode || request.statusCode >= 400).length,
    longTasks: (lhr.audits['long-tasks']?.details?.items || []).map((task) => ({ url: task.url, durationMs: task.duration, startTimeMs: task.startTime })),
    mainThreadWorkMs: lhr.audits['mainthread-work-breakdown']?.numericValue ?? null,
    mainThreadWork: (lhr.audits['mainthread-work-breakdown']?.details?.items || []).map((item) => ({ group: item.groupLabel, durationMs: item.duration })),
    scriptBootup: (lhr.audits['bootup-time']?.details?.items || []).slice(0, 8).map((item) => ({ url: item.url, durationMs: item.total, scriptingMs: item.scripting })),
    unusedJavaScriptBytes: lhr.audits['unused-javascript']?.details?.items?.reduce((total, item) => total + (item.wastedBytes || 0), 0) ?? null,
    lcpElement: auditDetails('largest-contentful-paint-element').map((item) => ({ type: item.type, snippet: item.node?.snippet || null, selector: item.node?.selector || null, url: item.url || null })),
    lcpBreakdown: auditDetails('lcp-breakdown').map((item) => ({ phase: item.subpart, durationMs: item.duration, timingMs: item.timing })),
    lcpAuditIds: Object.keys(lhr.audits).filter((id) => /lcp|largest-contentful-paint/i.test(id)),
    lcpInsights: Object.fromEntries(Object.entries(lhr.audits).filter(([id]) => /lcp|largest-contentful-paint/i.test(id)).map(([id, audit]) => [id, { score: audit.score, displayValue: audit.displayValue, description: audit.description, details: audit.details } ])),
    renderBlockingResources: auditDetails('render-blocking-resources').map((item) => ({ url: item.url, wastedMs: item.wastedMs })),
    warnings: lhr.runWarnings || [],
    finalUrl: lhr.finalUrl,
    fetchTime: lhr.fetchTime,
  };
}

try {
  if (server) {
    let ready = false;
    for (let i = 0; i < 60; i++) {
      try { ready = (await fetch(url)).ok; } catch { /* preview is still starting */ }
      if (ready) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (!ready) throw new Error('Production preview did not become available. Run npm run build first.');
  }

  await mkdir(outputRoot, { recursive: true });
  process.env.CHROME_PATH = chromium.executablePath();
  chrome = await chromeLauncher.launch({ chromeFlags: ['--headless', '--no-sandbox', '--disable-dev-shm-usage'] });
  const results = [];

  for (const profile of profiles) {
    for (const condition of conditions) {
      for (let run = 1; run <= runsPerCondition; run++) {
        const settings = {
          port: chrome.port,
          output: 'html',
          onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
          disableStorageReset: run > 1,
          ...(profile === 'desktop' ? { preset: 'desktop' } : {}),
          ...(condition === 'tiles-blocked' ? { blockedUrlPatterns: ['https://tiles.openfreemap.org/**'] } : {}),
        };
        const result = await lighthouse(url, settings);
        const row = { profile, condition, cache: run === 1 ? 'cold' : 'warm', run, ...summarize(result.lhr) };
        const dir = `${outputRoot}/${profile}/${condition}`;
        await mkdir(dir, { recursive: true });
        await writeFile(`${dir}/run-${run}.html`, Array.isArray(result.report) ? result.report.join('\n') : result.report);
        await writeFile(`${dir}/run-${run}.json`, JSON.stringify(row, null, 2));
        results.push(row);
        console.log(`${profile} ${condition} ${row.cache}#${run}: perf=${row.performance} a11y=${row.accessibility} bp=${row.bestPractices} seo=${row.seo} FCP=${Math.round(row.fcpMs)}ms LCP=${Math.round(row.lcpMs)}ms TBT=${Math.round(row.tbtMs)}ms CLS=${row.cls?.toFixed(3)} SI=${Math.round(row.speedIndexMs)}ms bytes=${row.transferBytes} map=${row.mapResponses200}/${row.mapRequests} 200`);
      }
    }
  }

  const summaries = [];
  for (const profile of ['desktop', 'mobile']) for (const condition of ['tiles-available', 'tiles-blocked']) {
    const rows = results.filter((row) => row.profile === profile && row.condition === condition);
    const summary = { profile, condition, runs: rows.length, cacheRuns: rows.map((row) => row.cache), metrics: {} };
    for (const key of ['performance', 'accessibility', 'bestPractices', 'seo', 'fcpMs', 'lcpMs', 'tbtMs', 'cls', 'speedIndexMs', 'transferBytes']) summary.metrics[key] = median(rows.map((row) => row[key]));
    const cold = rows.find((row) => row.cache === 'cold');
    summary.metrics.coldNetworkTransferBytes = cold?.networkTransferBytes ?? null;
    summary.metrics.coldNetworkResourceBytes = cold?.networkResourceBytes ?? null;
    summary.metrics.warmNetworkTransferBytesMedian = median(rows.filter((row) => row.cache === 'warm').map((row) => row.networkTransferBytes));
    summaries.push(summary);
    console.log(`${profile} ${condition} median: ${Object.entries(summary.metrics).map(([key, value]) => `${key}=${value === null ? 'n/a' : (['cls'].includes(key) ? value.toFixed(3) : Math.round(value))}`).join(' ')}`);
  }
  await writeFile(`${outputRoot}/summary.json`, JSON.stringify({ generatedAt: new Date().toISOString(), url, runsPerCondition, results, medians: summaries }, null, 2));
} finally {
  if (chrome) await chrome.kill();
  if (server) server.kill('SIGTERM');
}

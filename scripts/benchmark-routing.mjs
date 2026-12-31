import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { buildGraph, planTrip } from '../src/lib/routing/index.js';
import { searchLocations } from '../src/lib/search.js';

const root = path.resolve(import.meta.dirname, '..');
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, `public/data/${file}.json`), 'utf8'));
const routes = read('routes');
const stops = read('stops');
const places = read('places');
const landmarks = read('landmarks');
const searchIndex = [...places, ...landmarks, ...stops.filter((s) => s.name && !s.derived)];

const memoryBefore = process.memoryUsage().heapUsed;
const graphStart = performance.now();
const graph = buildGraph(routes, stops);
const graphMs = performance.now() - graphStart;
const graphHeapDeltaMb = (process.memoryUsage().heapUsed - memoryBefore) / 1024 ** 2;
const find = (query) => searchLocations(searchIndex, query, 20)[0] || null;
const pairs = [
  ['CIT-U', 'Ayala'],
  ['CIT-U', 'IT Park'],
  ['Cebu Pier 1', 'Tagbilaran'],
  ['Cebu North Bus Terminal', 'Cebu IT Park'],
];
const quantile = (values, p) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.ceil(values.length * p) - 1)];
const measure = (fn, count = 40) => {
  const samples = [];
  let first = null;
  for (let i = 0; i < count; i++) {
    const start = performance.now();
    const result = fn();
    const elapsed = performance.now() - start;
    if (i === 0) first = elapsed;
    else samples.push(elapsed);
    if (result == null) throw new Error('benchmark operation returned no result');
  }
  return { coldMs: first, medianMs: quantile(samples, 0.5), p95Ms: quantile(samples, 0.95), p99Ms: quantile(samples, 0.99), worstMs: Math.max(...samples), samples: samples.length };
};

const journeys = pairs.map(([fromQuery, toQuery]) => {
  const from = find(fromQuery);
  const to = find(toQuery);
  if (!from || !to) return { fromQuery, toQuery, resolved: false };
  return {
    fromQuery,
    toQuery,
    resolved: true,
    metrics: measure(() => planTrip(graph, { name: from.name, coord: from.coord }, { name: to.name, coord: to.coord })),
  };
});
const search = measure(() => searchLocations(searchIndex, 'Cebu IT Park', 12), 100);

const report = {
  generatedAt: new Date().toISOString(),
  runtime: `Node.js ${process.version}, ${process.platform}/${process.arch}`,
  dataset: { routes: routes.length, stops: stops.length, patterns: graph.patterns.length },
  graphInitializationMs: Number(graphMs.toFixed(3)),
  graphHeapDeltaMb: Number(graphHeapDeltaMb.toFixed(2)),
  journeySamplesExcludeFirst: 39,
  journeys: journeys.map((j) => j.metrics ? { ...j, metrics: Object.fromEntries(Object.entries(j.metrics).map(([k, v]) => [k, typeof v === 'number' ? Number(v.toFixed(3)) : v])) } : j),
  search: Object.fromEntries(Object.entries(search).map(([k, v]) => [k, typeof v === 'number' ? Number(v.toFixed(3)) : v])),
  limitations: 'Process heap delta is a coarse Node heap measurement, not browser GPU or resident memory. Timings are local offline algorithm timings and do not measure map tiles, network latency, or real-world service correctness.',
};
fs.writeFileSync(path.join(root, 'ROUTING_PERFORMANCE.md'), `# Routing performance\n\nGenerated ${report.generatedAt}. Offline Node benchmark; timings are machine-specific.\n\n- Runtime: ${report.runtime}\n- Dataset: ${routes.length} routes, ${stops.length} stops, ${graph.patterns.length} directed graph patterns\n- Graph initialization: ${report.graphInitializationMs} ms\n- Approximate graph heap delta: ${report.graphHeapDeltaMb} MiB\n- Search response (100 calls): first ${report.search.coldMs.toFixed(3)} ms; median ${report.search.medianMs.toFixed(3)} ms; p95 ${report.search.p95Ms.toFixed(3)} ms; p99 ${report.search.p99Ms.toFixed(3)} ms; worst ${report.search.worstMs.toFixed(3)} ms\n\n## Journey calculation\n\nEach row is one origin/destination pair. The first call is shown separately as cold; median, p95 and p99 use the remaining 39 repeated calculations.\n\n| Origin | Destination | Cold (ms) | Median (ms) | p95 (ms) | p99 (ms) | Worst (ms) |\n|---|---|---:|---:|---:|---:|---:|\n${report.journeys.map((j) => j.metrics ? `| ${j.fromQuery} | ${j.toQuery} | ${j.metrics.coldMs.toFixed(3)} | ${j.metrics.medianMs.toFixed(3)} | ${j.metrics.p95Ms.toFixed(3)} | ${j.metrics.p99Ms.toFixed(3)} | ${j.metrics.worstMs.toFixed(3)} |` : `| ${j.fromQuery} | ${j.toQuery} | unresolved | — | — | — | — |`).join('\n')}\n\n## Limits\n\n${report.limitations}\n`);
console.log(JSON.stringify(report, null, 2));

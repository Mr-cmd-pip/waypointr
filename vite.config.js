import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';

/**
 * After the build, inject the hashed JS/CSS/worker files into dist/sw.js's
 * precache list and stamp a build version, so the app works offline after a
 * single online visit and old assets are purged on update.
 */
function swPrecache() {
  let files = [];
  let outDir = 'dist';
  return {
    name: 'waypointr-sw-precache',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    generateBundle(_, bundle) {
      files = Object.keys(bundle).filter((f) => /\.(js|mjs|css)$/.test(f));
    },
    closeBundle() {
      const file = path.resolve(outDir, 'sw.js');
      if (!existsSync(file)) return;
      const hash = createHash('sha1').update(files.sort().join('|')).digest('hex').slice(0, 10);
      const sw = readFileSync(file, 'utf8')
        .replace(/const VERSION = '[^']*';/, `const VERSION = 'waypointr-${hash}';`)
        .replace('const PRECACHE = [', `const PRECACHE = [${files.map((f) => `'./${f}'`).join(', ')},\n  `);
      writeFileSync(file, sw);
    },
  };
}

// `base: './'` keeps asset, data and service-worker paths relative so the
// build works at a domain root (Vercel/Netlify) or a GitHub Pages subpath.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), swPrecache()],
  // maplibre-gl v6 loads its worker as a separate module; pre-bundling breaks that URL
  optimizeDeps: { exclude: ['maplibre-gl'] },
  build: {
    chunkSizeWarningLimit: 1200, // maplibre-gl alone is ~1.1 MB (≈300 kB gzip)
    rollupOptions: {
      output: { manualChunks: (id) => (id.includes('maplibre-gl') ? 'maplibre' : undefined) },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{js,jsx}', 'scripts/**/*.test.js'],
  },
});

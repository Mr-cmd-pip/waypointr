#!/usr/bin/env node
/** Rasterise public/logo.svg into favicon + PWA icons (requires the `sharp` dev dependency). */
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = await readFile(path.join(ROOT, 'public', 'logo.svg'));
const out = (f) => path.join(ROOT, 'public', 'icons', f);

/** Logo centred on a solid background with padding (for maskable / apple icons). */
async function padded(size, padRatio, bg) {
  const inner = Math.round(size * (1 - padRatio * 2));
  const logo = await sharp(svg, { density: 1024 }).resize(inner, inner).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: logo, gravity: 'center' }])
    .png();
}

await (await padded(192, 0.12, '#ffffff')).toFile(out('icon-192.png'));
await (await padded(512, 0.12, '#ffffff')).toFile(out('icon-512.png'));
await (await padded(512, 0.22, '#ffffff')).toFile(out('maskable-512.png'));
await (await padded(180, 0.14, '#ffffff')).toFile(out('apple-touch-icon.png'));
await sharp(svg, { density: 512 }).resize(32, 32).png().toFile(out('favicon-32.png'));
console.log('Icons written to public/icons/');

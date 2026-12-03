import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

/**
 * E3 visual gate. Renders every building at every tier in the neutral tier
 * studio (same camera, same background), then checks:
 *   - a measurable visual difference on at least one axis: silhouette IoU
 *     ≤ 0.88, at least 8 % of the footprint's pixels differ, or mean
 *     luminance drops ≥ 2 %
 *   - mean luminance never rises by more than 0.5 %
 * and writes docs/screenshots/tiers-<type>.png (five tiers side by side).
 */

const PORT = Number(process.env.TIER_PORT ?? 4176);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = 'docs/screenshots';
const TYPES = [
  'archers',
  'barracks',
  'forge',
  'farm',
  'tavern',
  'chapel',
  'market',
  'mine',
  'wall',
  'siege',
  'mage',
  'stable',
];
// Decorations are one-hero props, not buildings: the E3 gate and the contact
// sheets cover the Donjon and the twelve buildings the brief lists.
const SPECIAL = [{ id: 'donjon', tiers: 10 }];

async function waitForServer(url, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return true;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return false;
}

let server = null;
if (!(await waitForServer(BASE, 1200))) {
  server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT)], { stdio: 'ignore' });
  if (!(await waitForServer(BASE, 60000))) {
    console.error('check:tiers — le serveur ne démarre pas');
    process.exit(1);
  }
}

await mkdir(`${OUT}/tiers`, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const failures = [];
const report = [];
const SIZE = 512;
const KEY = [255, 0, 255];

async function shot(type, tier) {
  const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => failures.push(`${type} ${tier}: ${error.message}`));
  await page.goto(`${BASE}/?debug=tiers&type=${type}&tier=${tier}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__drGame, null, { timeout: 180000 });
  await page.waitForTimeout(900);
  const path = `${OUT}/tiers/${type}-${tier}.png`;
  await page.screenshot({ path, timeout: 120000 });
  await page.close();
  return path;
}

function analyse(buffer) {
  const mask = new Uint8Array(SIZE * SIZE);
  let luminance = 0;
  let count = 0;
  for (let i = 0; i < SIZE * SIZE; i++) {
    const r = buffer[i * 3];
    const g = buffer[i * 3 + 1];
    const b = buffer[i * 3 + 2];
    const keyed = r > 150 && b > 150 && g < 100;
    if (!keyed) {
      mask[i] = 1;
      luminance += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      count++;
    }
  }
  return { mask, data: buffer, luminance: count ? luminance / count : 0, pixels: count };
}

/** Replace the magenta key with the neutral board grey. */
async function neutralise(path) {
  const { data, info } = await sharp(path).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < info.width * info.height; i++) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    if (r > 150 && b > 150 && g < 100) {
      data[i * 3] = 0x24;
      data[i * 3 + 1] = 0x26;
      data[i * 3 + 2] = 0x2a;
    }
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer();
}

async function board(type, tiers, gate = true) {
  const paths = [];
  for (let tier = 1; tier <= tiers; tier++) paths.push(await shot(type, tier));
  const images = [];
  let previous = null;
  for (let i = 0; i < paths.length; i++) {
    const { data } = await sharp(paths[i]).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const current = analyse(data);
    if (previous) {
      let union = 0;
      let silhouetteDiff = 0;
      let changedPixels = 0;
      for (let p = 0; p < SIZE * SIZE; p++) {
        if (current.mask[p] || previous.mask[p]) union++;
        const maskDiff = current.mask[p] !== previous.mask[p];
        if (maskDiff) silhouetteDiff++;
        // Count only real differences. Counting `current.mask || previous.mask`
        // made a large building "change" on footprint alone even when the two
        // tiers were identical, so the gate certified nothing.
        const colourDiff =
          Math.abs(current.data[p * 3] - previous.data[p * 3]) +
            Math.abs(current.data[p * 3 + 1] - previous.data[p * 3 + 1]) +
            Math.abs(current.data[p * 3 + 2] - previous.data[p * 3 + 2]) >
          24;
        if (maskDiff || colourDiff) changedPixels++;
      }
      const iou = union ? 1 - silhouetteDiff / union : 1;
      const changed = changedPixels / (SIZE * SIZE);
      const changedObject = changedPixels / Math.max(union, 1);
      const darker = previous.luminance ? (previous.luminance - current.luminance) / previous.luminance : 0;
      const tierLabel = `${type} P${i}→P${i + 1}`;
      // E3 asks for a measurable visual difference: silhouette OR details OR
      // darker palette. Some upgrades add props inside the existing footprint
      // (forge anvil, mine winch, stable stalls), so an unchanged silhouette is
      // not a failure by itself — nothing changing on all three axes is.
      if (gate && iou > 0.88 && changedObject < 0.08 && darker < 0.02) {
        failures.push(
          `${tierLabel}: aucune différence (IoU ${iou.toFixed(2)}, ${(changedObject * 100).toFixed(1)} % de l'empreinte, luminance −${(darker * 100).toFixed(1)} %)`,
        );
      }
      if (gate && current.luminance > previous.luminance * 1.005) {
        failures.push(`${tierLabel}: luminosité ${previous.luminance.toFixed(1)} → ${current.luminance.toFixed(1)}`);
      }
      report.push({
        type,
        from: i,
        to: i + 1,
        iou: Math.round(iou * 1000) / 1000,
        changed: Math.round(changed * 1000) / 1000,
        changedObject: Math.round(changedObject * 1000) / 1000,
        luminance: [Math.round(previous.luminance), Math.round(current.luminance)],
      });
    }
    previous = current;
    images.push(await neutralise(paths[i]));
  }
  await sharp({ create: { width: SIZE * tiers, height: SIZE, channels: 3, background: { r: 0x24, g: 0x26, b: 0x2a } } })
    .composite(images.map((input, index) => ({ input, left: index * SIZE, top: 0 })))
    .png()
    .toFile(`${OUT}/tiers-${type}.png`);
}

const only = process.env.TIER_TYPES ? new Set(process.env.TIER_TYPES.split(',')) : null;
for (const type of [...TYPES, ...SPECIAL.map((entry) => entry.id)]) {
  if (only && !only.has(type)) continue;
  const tiers = SPECIAL.find((entry) => entry.id === type)?.tiers ?? 5;
  // The Donjon has ten continuous levels rather than five discrete tiers; its
  // contact sheet is required, the five-tier P1-P5 gate is not applicable.
  await board(type, tiers, type !== 'donjon');
}

await browser.close();
if (server) server.kill('SIGTERM');
const reportPath = process.env.TIER_REPORT ?? `${OUT}/pass-e-tiers.json`;
await writeFile(reportPath, JSON.stringify(report, null, 2));
console.log(`check:tiers — ${report.length} comparaisons, ${failures.length} écart(s)`);
for (const failure of [...new Set(failures)]) {
  console.error(`  - ${failure}`);
  // Surface the exact tier in the Actions summary/annotation instead of a
  // bare "exit code 1"; the full board is in the uploaded artifact.
  if (process.env.GITHUB_ACTIONS) console.error(`::error title=check:tiers::${failure}`);
}
if (failures.length) process.exit(1);
console.log('check:tiers — silhouettes, changements et luminosité conformes.');

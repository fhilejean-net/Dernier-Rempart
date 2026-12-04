#!/usr/bin/env node
/**
 * F0.3 — visual regression on the real build.
 *
 *   npm run visuals            # compare against docs/visual-baselines
 *   npm run baselines:update   # rewrite the baselines on purpose
 *
 * Six states (start, full Donjon-5 village, 40-enemy wave, pit, training,
 * pause menu) on three viewports (390×844, 1280×720, 2576×973). Screenshots
 * are downsampled to 640 px wide before comparison so anti-aliasing and font
 * hinting differences between machines cannot trigger a false failure, while
 * a real change in layout, colour or content still does. A pixel differs when
 * any RGB channel moves by more than 16; more than 3 % differing pixels fails.
 *
 * The states come from `window.__drVisual`, a deterministic hook in src/main.ts
 * (fixed positions, fixed enemies, paused world), so the game camera is the
 * one that frames them.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const UPDATE = process.argv.includes('--update') || process.env.UPDATE_BASELINES === '1';
const PORT = Number(process.env.VISUAL_PORT ?? 4181);
const URL = process.env.VISUAL_URL ?? `http://127.0.0.1:${PORT}/`;
const BASE = 'docs/visual-baselines';
const STATES = ['start', 'village5', 'wave40', 'pit', 'training', 'pause'];
const ALL_VIEWPORTS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 720 },
  { name: 'ultrawide', width: 2576, height: 973 },
];
// A slow software renderer makes the ultrawide capture long; CI runs all three
// in one go, while a local repair pass can restrict the set explicitly.
const only = (process.env.VISUAL_VIEWPORTS ?? '').split(',').filter(Boolean);
const VIEWPORTS = only.length ? ALL_VIEWPORTS.filter((v) => only.includes(v.name)) : ALL_VIEWPORTS;
const DIFF_CHANNEL = 16;
const MAX_DIFF_RATIO = 0.03;

mkdirSync(BASE, { recursive: true });

let server = null;
async function startServer() {
  if (process.env.VISUAL_URL) return;
  try {
    const probe = await fetch(`${URL}version.json`);
    if (probe.ok) return;
  } catch {
    /* not running */
  }
  server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT)], {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  let log = '';
  server.stdout.on('data', (chunk) => (log += chunk));
  server.stderr.on('data', (chunk) => (log += chunk));
  for (let i = 0; i < 60; i++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    try {
      const response = await fetch(`${URL}version.json`);
      if (response.ok) return;
    } catch {
      /* keep waiting */
    }
  }
  throw new Error(`vite preview indisponible: ${log}`);
}

function stopServer() {
  if (server?.pid) {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {
      try {
        server.kill('SIGTERM');
      } catch {
        /* gone */
      }
    }
  }
}

async function normalized(buffer) {
  return sharp(buffer)
    .resize({ width: 640, withoutEnlargement: true })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
}

async function compare(expectedPath, buffer) {
  const actual = await normalized(buffer);
  const expected = await normalized(readFileSync(expectedPath));
  if (actual.info.width !== expected.info.width || actual.info.height !== expected.info.height) {
    return { ratio: 1, reason: `taille ${actual.info.width}×${actual.info.height} ≠ ${expected.info.width}×${expected.info.height}` };
  }
  const a = actual.data;
  const b = expected.data;
  let different = 0;
  const pixels = actual.info.width * actual.info.height;
  for (let i = 0; i < pixels; i++) {
    const o = i * 3;
    if (Math.abs(a[o] - b[o]) > DIFF_CHANNEL || Math.abs(a[o + 1] - b[o + 1]) > DIFF_CHANNEL || Math.abs(a[o + 2] - b[o + 2]) > DIFF_CHANNEL) {
      different++;
    }
  }
  return { ratio: different / pixels, reason: `${((different / pixels) * 100).toFixed(2)} % de pixels changés` };
}

await startServer();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const failures = [];
let written = 0;
try {
  for (const viewport of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(180_000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(URL, { waitUntil: 'load', timeout: 180_000 });
    await page.waitForFunction(() => window.__drGame, null, { timeout: 180_000 });
    await page.waitForTimeout(800);
    const skip = page.locator('[data-action="tutorial-skip"]');
    if (await skip.count()) await skip.first().click().catch(() => undefined);
    for (const state of STATES) {
      await page.evaluate((name) => window.__drVisual(name), state);
      await page.waitForTimeout(state === 'pit' || state === 'training' ? 900 : 400);
      const buffer = await page.screenshot();
      const file = join(BASE, `${state}-${viewport.width}x${viewport.height}.png`);
      if (UPDATE) {
        await sharp(buffer).resize({ width: 640, withoutEnlargement: true }).png().toFile(file);
        written++;
        continue;
      }
      if (!existsSync(file)) {
        failures.push(`${state} ${viewport.width}×${viewport.height}: baseline absente (${file})`);
        continue;
      }
      const result = await compare(file, buffer);
      if (result.ratio > MAX_DIFF_RATIO) failures.push(`${state} ${viewport.width}×${viewport.height}: ${result.reason} (max ${(MAX_DIFF_RATIO * 100).toFixed(0)} %)`);
    }
    if (errors.length) failures.push(`erreurs page (${viewport.name}): ${errors.slice(0, 2).join(' | ')}`);
    await context.close();
  }
} finally {
  await browser.close();
  stopServer();
}

if (UPDATE) {
  console.log(`baselines: ${written} captures réécrites dans ${BASE}`);
} else if (failures.length) {
  for (const failure of failures) console.error(`::error title=régression visuelle::${failure}`);
  console.error(`régressions visuelles: ${failures.length}`);
  process.exit(1);
} else {
  console.log(`visuel OK — ${STATES.length * VIEWPORTS.length} captures sur ${VIEWPORTS.length} viewports`);
}

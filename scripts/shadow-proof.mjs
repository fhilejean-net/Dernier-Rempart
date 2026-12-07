#!/usr/bin/env node
/**
 * I1 — before/after numbers for the Safari shimmer fix.
 *
 *   node scripts/shadow-proof.mjs
 *
 * Loads the built game, freezes a real scene, then runs the stability probe
 * twice: once with the pre-fix shadow behaviour (`__drLegacyShadow(true)`:
 * the target slides with the camera, fixed 1040-unit box) and once with the
 * fix (direction fixed, target snapped to whole shadow texels, box fitted to
 * the visible ground). Also measures the hero shadow penumbra and the resize
 * audit. Everything is read from the real WebGL back buffer.
 */
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const PORT = Number(process.env.PROOF_PORT ?? 4182);
const URL = process.env.PROOF_URL ?? `http://127.0.0.1:${PORT}/`;

let server = null;
async function ensureServer() {
  if (process.env.PROOF_URL) return;
  try {
    if ((await fetch(`${URL}version.json`)).ok) return;
  } catch {
    /* start one */
  }
  server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT)], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 60; i++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    try {
      if ((await fetch(`${URL}version.json`)).ok) return;
    } catch {
      /* wait */
    }
  }
  throw new Error('vite preview indisponible');
}

const pct = (v) => `${(v * 100).toFixed(4)} %`;
const fmt = (n) => Math.round(n * 100) / 100;

await ensureServer();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(240_000);
  await page.goto(URL, { waitUntil: 'load', timeout: 180_000 });
  await page.waitForFunction(() => window.__drGame && window.__drStabilityProbe && window.__drVisual, null, { timeout: 240_000 });
  await page.evaluate(() => window.__drVisual('start'));
  await page.waitForTimeout(800);

  const results = {};
  for (const legacy of [false]) {
    await page.evaluate((on) => window.__drLegacyShadow?.(on), legacy);
    await page.evaluate(() => window.__drVisual('start'));
    await page.waitForTimeout(400);
    const frozen = await page.evaluate(() => window.__drStabilityProbe?.({ frames: 40, step: 2 }));
    const pan = await page.evaluate(() => window.__drStabilityProbe?.({ frames: 30, pan: 0.6, step: 2 }));
    const penumbra = await page.evaluate(() => window.__drPenumbra?.(220));
    const quant = await page.evaluate(() => window.__drShadowQuantisation?.(12, 0.5));
    results[legacy ? 'avant' : 'apres'] = { frozen, pan, penumbra, quant };
    console.log(`\n=== ${legacy ? 'AVANT' : 'APRÈS LE CORRECTIF'} ===`);
    console.log(`figée 40 f : σ max ${fmt(frozen.sigmaMax)}, instables ${frozen.unstable}/${frozen.sampled} (${pct(frozen.unstableRatio)}), bord ${pct(frozen.borderUnstableRatio)}, ombre ${frozen.shadowPixels} px, ombre instable ${frozen.shadowUnstable}, moyenne ${fmt(frozen.mean)}`);
    console.log(`aller-retour 0,6 u/f : non revenus ${pan.aba}/${pan.sampled} (${pct(pan.abaRatio)}) ; ombre ${pan.shadowPixels} px ; non revenus ombre ${pct(pan.shadowAba / Math.max(1, pan.shadowPixels))} ; bande ${pan.shadowBandPixels} px non revenus ${pct(pan.shadowBandAba / Math.max(1, pan.shadowBandPixels))}`);
    console.log(`pénombre héros : médiane ${penumbra.median} px, p90 ${penumbra.p90} px (${penumbra.rows} lignes)`);
    console.log(`cible d'ombre sur 12 pas de 0,5 u : ${quant.distinct} position(s) distincte(s), ${quant.onGrid}/${quant.states.length} calées sur la grille de texels`);
  }
  const audit = await page.evaluate(() => window.__drResizeAudit?.());
  console.log(`\nresize : ${audit.allocations} réallocations, ${audit.skips} sauts, tampon ${audit.width}×${audit.height}`);
  const fs = await import('node:fs');
  fs.writeFileSync('/tmp/shadow-proof.json', JSON.stringify(results, null, 2));
  console.log('détail : /tmp/shadow-proof.json');
} finally {
  await browser.close();
  if (server?.pid) {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {
      /* gone */
    }
  }
}

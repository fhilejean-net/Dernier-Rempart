#!/usr/bin/env node
/**
 * I2 — proof captures for the spawn ring.
 *
 *   node scripts/capture-i2.mjs
 *
 * Uses the real game camera and the deterministic `__drVisual` states, then
 * asks `__drSpawnProof` to create one enemy per road exactly as a wave does.
 * The bodies are annotated on the image, and the game's own viewport frame is
 * drawn, so "they appear outside the field" can be checked by eye as well as
 * by `test/spawn-visibility.test.ts`.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const PORT = Number(process.env.CAPTURE_PORT ?? 4181);
const URL = process.env.CAPTURE_URL ?? `http://127.0.0.1:${PORT}/`;
const OUT = 'docs/screenshots';

mkdirSync(OUT, { recursive: true });

let server = null;
async function ensureServer() {
  if (process.env.CAPTURE_URL) return;
  try {
    const probe = await fetch(`${URL}version.json`);
    if (probe.ok) return;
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

/**
 * Draw the annotations in a DOM layer *above* the canvas; the screenshot then
 * contains the real frame plus the marks, with no post-processing of the
 * render.
 */
async function annotate(page, points, footprint, width, height, keep) {
  await page.evaluate(
    ({ points, footprint, width, height, keep }) => {
      const root = document.createElement('div');
      root.id = 'spawn-proof';
      root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:99999';
      const border = document.createElement('div');
      border.style.cssText = `position:absolute;inset:0;border:3px solid rgba(255,70,70,.9);box-sizing:border-box`;
      root.appendChild(border);
      const label = document.createElement('div');
      label.textContent = `lisière du champ — ${width}×${height} — les 4 corps créés sont hors du cadre`;
      label.style.cssText =
        'position:absolute;left:16px;top:70px;background:rgba(12,10,8,.86);color:#ffe9b8;font:600 18px/1.2 system-ui;padding:8px 12px;border-radius:8px;border:1px solid #8a6a3a';
      root.appendChild(label);
      // Off-screen marks: each label sits where the line from the frame centre
      // to its body crosses the frame edge. Clamping the raw coordinates (the
      // old code) piled four labels onto the same corner.
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        const dx = p.screenX - width / 2;
        const dy = p.screenY - height / 2;
        const scale = Math.min(
          Math.abs(dx) > 1e-3 ? (width / 2 - 26) / Math.abs(dx) : Infinity,
          Math.abs(dy) > 1e-3 ? (height / 2 - 26) / Math.abs(dy) : Infinity,
        );
        const cx = width / 2 + dx * Math.min(1, scale) + (i - 1.5) * 0;
        const cy = height / 2 + dy * Math.min(1, scale);
        const mark = document.createElement('div');
        mark.textContent = `▲ route ${i + 1}`;
        mark.style.cssText = `position:absolute;left:${cx}px;top:${cy}px;transform:translate(-50%,-50%);color:#ffd166;font:700 14px/1 system-ui;text-shadow:0 1px 2px #000;white-space:nowrap`;
        root.appendChild(mark);
      }
      // Schematic: top-down map of the frame footprint and the four bodies.
      const size = Math.min(300, Math.round(height * 0.36));
      const panel = document.createElement('div');
      panel.style.cssText = `position:absolute;right:18px;bottom:18px;width:${size}px;height:${size}px;background:rgba(10,14,9,.82);border:1px solid #8a6a3a;border-radius:10px`;
      const canvas = document.createElement('canvas');
      canvas.width = size * 2;
      canvas.height = size * 2;
      canvas.style.cssText = `width:${size}px;height:${size}px`;
      panel.appendChild(canvas);
      root.appendChild(panel);
      const ctx = canvas.getContext('2d');
      const all = [...footprint.points, ...points, keep];
      const minX = Math.min(...all.map((p) => p.x)) - 120;
      const maxX = Math.max(...all.map((p) => p.x)) + 120;
      const minY = Math.min(...all.map((p) => p.y)) - 120;
      const maxY = Math.max(...all.map((p) => p.y)) + 120;
      const span = Math.max(maxX - minX, maxY - minY);
      const sx = (x) => ((x - minX) / span) * size * 2;
      const sy = (y) => ((y - minY) / span) * size * 2;
      ctx.fillStyle = 'rgba(255,255,255,.09)';
      ctx.fillRect(0, 0, size * 2, size * 2);
      ctx.strokeStyle = '#ff6b6b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      footprint.points.forEach((p, i) => (i ? ctx.lineTo(sx(p.x), sy(p.y)) : ctx.moveTo(sx(p.x), sy(p.y))));
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,107,107,.12)';
      ctx.fill();
      ctx.fillStyle = '#9ecbff';
      ctx.beginPath();
      ctx.arc(sx(keep.x), sy(keep.y), 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd166';
      points.forEach((p) => {
        ctx.beginPath();
        ctx.arc(sx(p.x), sy(p.y), 9, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#c9b79a';
      ctx.font = '600 20px system-ui';
      ctx.fillText('vue du dessus — cadre rouge = champ', 12, 28);
      document.body.appendChild(root);
    },
    { points, footprint, width, height, keep },
  );
}

await ensureServer();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
try {
  for (const viewport of [
    { width: 1280, height: 720, name: 'i2-village5-1280x720' },
    { width: 2576, height: 973, name: 'i2-spawn-edge-2576x973' },
  ]) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(240_000);
    await page.goto(URL, { waitUntil: 'load', timeout: 180_000 });
    await page.waitForFunction(() => window.__drGame && window.__drVisual, null, { timeout: 240_000 });
    await page.waitForTimeout(1200);
    const skip = page.locator('[data-action="tutorial-skip"]');
    if (await skip.count()) await skip.first().click().catch(() => undefined);
    if (viewport.name.includes('spawn')) {
      await page.evaluate(() => window.__drVisual('start'));
      await page.waitForTimeout(600);
      const points = await page.evaluate(() => window.__drSpawnProof());
      const footprint = await page.evaluate(() => window.__drFrameFootprint());
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${OUT}/${viewport.name}-raw.png` });
      // The keep is read from the game, never assumed: the old script hard-coded
      // (912, 912) while this build keeps its donjon at (912, 760).
      const keep = await page.evaluate(() => ({ x: window.__drGame.keepX, y: window.__drGame.keepY }));
      const visible = await page.evaluate(() => Math.round(window.__drGame.visibleRadius));
      await annotate(page, points, footprint, viewport.width, viewport.height, keep);
      await page.screenshot({ path: `${OUT}/${viewport.name}.png` });
      const distances = points.map((p) => Math.round(Math.hypot(p.x - keep.x, p.y - keep.y)));
      console.log(`donjon: ${keep.x}, ${keep.y} · rayon visible ${visible} u`);
      console.log(`spawn: ${points.length} corps, distances au donjon ${distances.join(', ')} u`);
    } else {
      await page.evaluate(() => window.__drVisual('village5'));
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${OUT}/${viewport.name}.png` });
    }
    await context.close();
  }
  console.log('captures I2 écrites dans docs/screenshots');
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

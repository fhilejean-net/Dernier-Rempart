import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

/**
 * Real-scene scale audit (D2). Drives the built game in Chromium at four
 * viewports and checks every visible category against the D2 table, in hero
 * heights. Writes docs/screenshots/scale-audit-<viewport>.png with boxes and
 * labels, and exits non-zero on any out-of-range category.
 */

const PORT = Number(process.env.SCALE_PORT ?? 4175);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = 'docs/screenshots';
const ALL_VIEWPORTS = [
  { name: '390x844', width: 390, height: 844, mobile: true },
  { name: '1280x720', width: 1280, height: 720 },
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '2576x973', width: 2576, height: 973 },
];
// SCALE_ONLY=1280x720 lets a slow machine audit one viewport without skipping
// the others in CI (the full matrix is the default).
const VIEWPORTS = process.env.SCALE_ONLY
  ? ALL_VIEWPORTS.filter((viewport) => viewport.name === process.env.SCALE_ONLY)
  : ALL_VIEWPORTS;

async function waitForServer(url, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return true;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

let server = null;
if (!(await waitForServer(BASE, 1500))) {
  server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT)], {
    stdio: 'ignore',
    detached: false,
  });
  if (!(await waitForServer(BASE, 60000))) {
    console.error('check:scale — le serveur de prévisualisation ne démarre pas');
    process.exit(1);
  }
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const failures = [];
const summary = [];

for (const viewport of VIEWPORTS) {
  const page = await browser.newPage({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: viewport.mobile ?? false,
    deviceScaleFactor: 1,
  });
  page.on('pageerror', (error) => failures.push(`${viewport.name}: exception ${error.message}`));
  await page.goto(`${BASE}/?debug=village`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__drGame && window.__sceneAudit, null, { timeout: 180000 });

  const labels = ['village', 'donjon1', 'donjon5', 'wave60'];
  for (const label of labels) {
    await page.evaluate((name) => window.__drScenario(name), label === 'village' ? 'donjon10' : label);
    await page.waitForTimeout(label === 'wave60' ? 3500 : 2200);
    const report = await page.evaluate(() => window.__sceneAudit());
    const model = await page.evaluate(() => window.__modelAudit());
    const overlay = label === 'village' ? await page.evaluate(() => window.__scaleOverlay()) : [];
    summary.push({ viewport: viewport.name, state: label, categories: report.categories, issues: report.issues });
    for (const issue of report.issues) failures.push(`${viewport.name} ${label}: ${issue}`);
    for (const model_ of model) {
      for (const issue of model_.issues) failures.push(`${viewport.name}: ${model_.label} ${issue}`);
    }
    if (label === 'village') {
      await page.evaluate((boxes) => {
        document.querySelectorAll('.scale-audit-box').forEach((node) => node.remove());
        for (const box of boxes) {
          const element = document.createElement('div');
          element.className = 'scale-audit-box';
          element.style.cssText = `position:fixed;left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px;border:1px solid #ffdf7e;box-shadow:0 0 0 1px rgba(0,0,0,.45);z-index:9999;pointer-events:none;color:#fff3c4;font:11px/1.2 monospace;`;
          const tag = document.createElement('span');
          tag.textContent = box.label;
          tag.style.cssText = 'position:absolute;left:0;top:-14px;background:rgba(12,10,8,.82);padding:1px 3px;white-space:nowrap;';
          element.appendChild(tag);
          document.body.appendChild(element);
        }
      }, overlay);
      await page.screenshot({ path: `${OUT}/scale-audit-${viewport.name}.png`, timeout: 180000 });
    }
  }
  await page.close();
}

await browser.close();
if (server) server.kill('SIGTERM');
await writeFile(`${OUT}/scale-audit.json`, JSON.stringify(summary, null, 2));

console.log('check:scale — catégories mesurées:');
for (const entry of summary) {
  const cats = Object.entries(entry.categories)
    .map(([name, value]) => `${name} ${value.min.toFixed(2)}–${value.max.toFixed(2)}H (${value.count})`)
    .join(', ');
  console.log(`  ${entry.viewport} ${entry.state}: ${cats}`);
}
if (failures.length) {
  console.error(`\ncheck:scale — ${failures.length} écart(s):`);
  for (const failure of [...new Set(failures)]) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('\ncheck:scale — toutes les catégories sont dans les cibles.');

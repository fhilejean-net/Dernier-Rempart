import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

/**
 * E0/E1/E2 — real-scene framing and scale audit.
 *
 * Drives the built game in Chromium at the six required viewports. For each
 * one it measures the live scene with `window.__sceneAudit()` (heights and
 * footprints in hero heights, projected hero/Donjon boxes) and fails on:
 *   - any category outside its E2 height or footprint budget,
 *   - a building taller than the current Donjon,
 *   - a tower above 0.88× the level-1 Donjon,
 *   - the hero outside its landscape/portrait screen band,
 *   - the Donjon above 25 % of the screen height,
 *   - any `framingIssues` from the renderer.
 *
 * Captures `docs/screenshots/scale-audit-<viewport>.png` (Donjon level 10,
 * full village) and `-donjon1.png` (Donjon level 1), both with the real game
 * camera and the audit boxes drawn on top.
 */

const PORT = Number(process.env.SCALE_PORT ?? 4175);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = 'docs/screenshots';
const ALL_VIEWPORTS = [
  { name: '390x844', width: 390, height: 844, mobile: true },
  { name: '844x390', width: 844, height: 390, mobile: true },
  { name: '1280x720', width: 1280, height: 720 },
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '2576x973', width: 2576, height: 973 },
  { name: '3440x1440', width: 3440, height: 1440 },
];
// SCALE_ONLY=1280x720 lets a slow machine audit one viewport; CI runs all six.
const ONLY = process.env.SCALE_ONLY;
const VIEWPORTS = ONLY ? ALL_VIEWPORTS.filter((viewport) => viewport.name === ONLY) : ALL_VIEWPORTS;
if (ONLY && !VIEWPORTS.length) {
  console.error(`check:scale — viewport inconnu: ${ONLY}`);
  process.exit(1);
}

/** Categories that are towers (G rule: ≤ 0.88 × Donjon level 1, ≤ 3 H). */
const TOWER_CATEGORIES = ['building:archers', 'building:mage', 'building:siege'];
const DONJON1_HEIGHT = 3.4;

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

async function drawOverlay(page) {
  const boxes = await page.evaluate(() => window.__scaleOverlay());
  await page.evaluate((items) => {
    document.querySelectorAll('.scale-audit-box').forEach((node) => node.remove());
    for (const box of items) {
      const element = document.createElement('div');
      element.className = 'scale-audit-box';
      element.style.cssText = `position:fixed;left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px;border:1px solid #ffdf7e;box-shadow:0 0 0 1px rgba(0,0,0,.45);z-index:9999;pointer-events:none;color:#fff3c4;font:11px/1.2 monospace;`;
      const tag = document.createElement('span');
      tag.textContent = box.label;
      tag.style.cssText = 'position:absolute;left:0;top:-14px;background:rgba(12,10,8,.82);padding:1px 3px;white-space:nowrap;';
      element.appendChild(tag);
      document.body.appendChild(element);
    }
  }, boxes);
}

/** Height hierarchy checks that the category budget alone does not express. */
function hierarchyIssues(report) {
  const issues = [];
  const donjon = report.categories?.donjon;
  if (!donjon) return ['donjon: catégorie absente de l’audit'];
  for (const [category, entry] of Object.entries(report.categories)) {
    if (!category.startsWith('building:')) continue;
    if (entry.max > donjon.max + 1e-6) {
      issues.push(`${category}: ${entry.max.toFixed(2)} H > Donjon ${donjon.max.toFixed(2)} H`);
    }
  }
  for (const category of TOWER_CATEGORIES) {
    const entry = report.categories[category];
    if (entry && entry.max > DONJON1_HEIGHT * 0.88 + 1e-6) {
      issues.push(`${category}: tour ${entry.max.toFixed(2)} H > 0,88 × Donjon niv. 1 (${(DONJON1_HEIGHT * 0.88).toFixed(2)} H)`);
    }
  }
  const tree = report.categories.tree;
  if (tree && tree.max > donjon.max + 1e-6) {
    issues.push(`tree: ${tree.max.toFixed(2)} H > Donjon ${donjon.max.toFixed(2)} H`);
  }
  return issues;
}

for (const viewport of VIEWPORTS) {
  const page = await browser.newPage({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: viewport.mobile ?? false,
    deviceScaleFactor: 1,
  });
  page.on('pageerror', (error) => failures.push(`${viewport.name}: exception ${error.message}`));
  await page.goto(`${BASE}/?debug=village`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__drGame && window.__sceneAudit, null, { timeout: 180000 });

  const states = [
    { label: 'donjon1', scenario: 'donjon1', capture: `${OUT}/scale-audit-${viewport.name}-donjon1.png` },
    { label: 'donjon5', scenario: 'donjon5' },
    { label: 'village', scenario: 'donjon10', capture: `${OUT}/scale-audit-${viewport.name}.png` },
    { label: 'wave60', scenario: 'wave60' },
  ];

  for (const state of states) {
    await page.evaluate((name) => window.__drScenario(name), state.scenario);
    // RefreshAll rebuilds the world asynchronously; on a 3440 px canvas it can
    // take longer than the old fixed 2.4 s. Wait until the live Donjon really
    // has the requested level before measuring or capturing it.
    if (state.scenario !== 'wave60') {
      await page
        .waitForFunction(
          (scenario) => {
            const donjon = window.__sceneAudit().categories?.donjon;
            if (!donjon) return false;
            if (scenario === 'donjon1') return donjon.max < 3.6;
            if (scenario === 'donjon5') return donjon.max > 3.8 && donjon.max < 4.2;
            return donjon.max > 4.4;
          },
          state.scenario,
          { timeout: 30000 },
        )
        .catch(() => failures.push(`${viewport.name} ${state.label}: le Donjon demandé n’est jamais apparu`));
    }
    await page.waitForTimeout(state.label === 'wave60' ? 3500 : 1200);
    const report = await page.evaluate(() => window.__sceneAudit());
    const model = await page.evaluate(() => window.__modelAudit());
    const framing = report.framing ?? [];
    const hierarchy = hierarchyIssues(report);
    summary.push({
      viewport: viewport.name,
      state: state.label,
      aspect: report.aspect,
      heroScreen: report.heroScreen ?? null,
      donjonScreen: report.donjonScreen ?? null,
      categories: report.categories,
      issues: report.issues,
      framing,
      hierarchy,
    });
    for (const issue of report.issues) failures.push(`${viewport.name} ${state.label}: ${issue}`);
    for (const issue of framing) failures.push(`${viewport.name} ${state.label}: ${issue}`);
    for (const issue of hierarchy) failures.push(`${viewport.name} ${state.label}: ${issue}`);
    for (const model_ of model) {
      for (const issue of model_.issues) failures.push(`${viewport.name}: ${model_.label} ${issue}`);
    }
    if (state.capture) {
      await drawOverlay(page);
      await page.screenshot({ path: state.capture, timeout: 180000 });
    }
  }
  await page.close();
}

await browser.close();
if (server) server.kill('SIGTERM');

// With SCALE_ONLY each run keeps its own report; a full run merges every
// viewport report it can find so CI sees one file.
const reportFile = ONLY ? `${OUT}/scale-audit-${ONLY}.json` : `${OUT}/scale-audit.json`;
let merged = summary;
if (!ONLY) {
  for (const viewport of ALL_VIEWPORTS) {
    try {
      const previous = JSON.parse(await readFile(`${OUT}/scale-audit-${viewport.name}.json`, 'utf8'));
      if (!summary.some((entry) => entry.viewport === viewport.name)) merged = merged.concat(previous);
    } catch {
      // no per-viewport report for this one
    }
  }
}
await writeFile(reportFile, JSON.stringify(merged, null, 2));

console.log('check:scale — cadrage et catégories mesurés:');
for (const entry of summary) {
  const hero = entry.heroScreen ? `${entry.heroScreen.pctH.toFixed(1)} %H / ${entry.heroScreen.pctW.toFixed(1)} %W` : 'absent';
  const donjon = entry.donjonScreen ? `${entry.donjonScreen.pctH.toFixed(1)} %H` : 'absent';
  const cats = Object.entries(entry.categories)
    .map(([name, value]) => `${name} ${value.min.toFixed(2)}–${value.max.toFixed(2)}H/${value.footMax.toFixed(2)}F`)
    .join(', ');
  console.log(`  ${entry.viewport} ${entry.state}: héros ${hero}, Donjon ${donjon} | ${cats}`);
  if (entry.state === 'village' && entry.categories.donjon && entry.categories.donjon.max < 4.4) {
    failures.push(`${entry.viewport} ${entry.state}: capture avec un Donjon niveau < 10`);
  }
}
if (failures.length) {
  console.error(`\ncheck:scale — ${failures.length} écart(s):`);
  for (const failure of [...new Set(failures)]) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('\ncheck:scale — cadrage, hiérarchie, hauteurs et emprises dans les cibles.');

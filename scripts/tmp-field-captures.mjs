import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:4175';
const OUT = 'docs/screenshots';
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function open(width = 1280, height = 720) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await page.goto(`${BASE}/?debug=village`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__drGame && window.__drRenderer, null, { timeout: 180000 });
  await page.waitForTimeout(1800);
  return page;
}

async function perf() {
  const page = await open(1280, 720);
  await page.waitForTimeout(1200);
  const info = await page.evaluate(() => {
    const r = window.__drRenderer.renderer.info.render;
    return { calls: r.calls, triangles: r.triangles };
  });
  await writeFile('/tmp/perf.json', JSON.stringify(info, null, 2));
  console.log('PERF', info);
  await page.close();
}

async function training() {
  const page = await open(1280, 720);
  await page.evaluate(() => {
    const g = window.__drGame;
    const z = g.zones.training;
    z.asked = true;
    z.domain = 'force';
    z.level = 2;
    g.hero.x = z.x;
    g.hero.y = z.y;
    g.hero.moving = false;
    g.paused = false;
  });
  await page.waitForFunction(() => window.__drGame.zones.training.active, null, { timeout: 20000 });
  const shots = [];
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(1100);
    const p = `/tmp/training-${i}.png`;
    await page.screenshot({ path: p, timeout: 120000 });
    shots.push(p);
    const state = await page.evaluate(() => {
      const z = window.__drGame.zones.training;
      return { exercise: z.exercise, active: z.active, time: Math.round(z.time), points: z.points };
    });
    console.log('TRAIN', i, state);
  }
  const tiles = await Promise.all(shots.map((p) => sharp(p).resize(640, 360).toBuffer()));
  await sharp({ create: { width: 1920, height: 720, channels: 3, background: { r: 20, g: 18, b: 14 } } })
    .composite(tiles.map((input, i) => ({ input, left: (i % 3) * 640, top: Math.floor(i / 3) * 360 })))
    .png()
    .toFile(`${OUT}/training-anim.png`);
  await page.close();
}

async function pit() {
  for (const level of [1, 3, 5]) {
    const page = await open(1280, 720);
    await page.evaluate((lvl) => {
      const g = window.__drGame;
      const z = g.zones.pit;
      z.level = lvl;
      z.cooldown = 0;
      z.dwell = 0;
      g.hero.x = z.x;
      g.hero.y = z.y;
      g.hero.moving = false;
      g.phase = 'prep';
      g.prepLeft = 80;
      window.__drRenderer.syncZones?.(g);
    }, level);
    await page.waitForTimeout(600);
    await page.waitForFunction(() => window.__drGame.zones.pit.active, null, { timeout: 15000 }).catch(() => console.log('pit not active at', level));
    await page.waitForTimeout(1400);
    const state = await page.evaluate(() => ({
      active: window.__drGame.zones.pit.active,
      gate: window.__drGame.zones.pit.gateOpen,
      enemies: window.__drGame.enemies.filter((e) => e.pit && e.alive).length,
    }));
    console.log('PIT', level, state);
    await page.screenshot({ path: `/tmp/pit-${level}.png`, timeout: 120000 });
    await page.close();
  }
  const tiles = await Promise.all([1, 3, 5].map((l) => sharp(`/tmp/pit-${l}.png`).resize(854, 480).toBuffer()));
  await sharp({ create: { width: 2562, height: 480, channels: 3, background: { r: 20, g: 18, b: 14 } } })
    .composite(tiles.map((input, i) => ({ input, left: i * 854, top: 0 })))
    .png()
    .toFile(`${OUT}/fosse-niveaux.png`);
}

async function pause() {
  const page = await open(1280, 720);
  await page.evaluate(() => {
    const g = window.__drGame;
    g.phase = 'wave';
    g.paused = false;
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/pause-menu.png`, timeout: 120000 });
  const state = await page.evaluate(() => ({ paused: window.__drGame.paused, overlay: !!document.querySelector('#modal:not(.hidden), #pause-menu:not(.hidden)') }));
  console.log('PAUSE', state);
  await page.close();
}

await perf();
await training();
await pit();
await pause();
await browser.close();

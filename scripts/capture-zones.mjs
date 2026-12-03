import { chromium } from '@playwright/test';
import sharp from 'sharp';

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(180000);
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto('http://127.0.0.1:4175/?debug=village', { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__drGame && window.__drRenderer, null, { timeout: 180000 });
await page.waitForTimeout(1500);

// Training: unlock, park the hero in the circle and let the auto-dwell start.
await page.evaluate(() => {
  const g = window.__drGame;
  g.wave = 6;
  const z = g.zones.training;
  g.hero.x = z.x;
  g.hero.y = z.y;
  g.hero.hp = g.hero.maxHp;
});
await page.waitForTimeout(2500);
const shots = [];
for (let i = 0; i < 6; i++) {
  await page.screenshot({ path: `/tmp/train-${i}.png` });
  shots.push(await sharp(`/tmp/train-${i}.png`).resize(640, 360).toBuffer());
  await page.waitForTimeout(1400);
}
await sharp({ create: { width: 1920, height: 720, channels: 3, background: '#111' } })
  .composite(shots.map((input, i) => ({ input, left: (i % 3) * 640, top: Math.floor(i / 3) * 360 })))
  .png()
  .toFile('docs/screenshots/training-anim.png');

const state = await page.evaluate(() => {
  const g = window.__drGame;
  return { active: g.zones.training.active, time: g.zones.training.time, points: g.zones.training.points, exercise: g.zones.training.exercise, fatigue: g.zones.training.fatigue };
});
console.log('training', state);

// Pit: enter the arena circle, wait for countdown + enemies.
await page.evaluate(() => {
  const g = window.__drGame;
  const p = g.zones.pit;
  g.hero.x = p.x;
  g.hero.y = p.y;
});
await page.waitForTimeout(6000);
const pitShots = [];
for (let i = 0; i < 3; i++) {
  await page.screenshot({ path: `/tmp/pit-${i}.png` });
  pitShots.push(await sharp(`/tmp/pit-${i}.png`).resize(640, 360).toBuffer());
  await page.waitForTimeout(1500);
}
await sharp({ create: { width: 1920, height: 360, channels: 3, background: '#111' } })
  .composite(pitShots.map((input, i) => ({ input, left: i * 640, top: 0 })))
  .png()
  .toFile('docs/screenshots/fosse-niveaux.png');
const pit = await page.evaluate(() => {
  const g = window.__drGame;
  return { active: g.zones.pit.active, round: g.zones.pit.round, enemies: g.enemies.filter((e) => e.pit).length, time: g.zones.pit.roundTime };
});
console.log('pit', pit);

const perf = await page.evaluate(() => {
  const info = window.__drRenderer.renderer.info.render;
  return { calls: info.calls, triangles: info.triangles };
});
console.log('perf', perf);
await browser.close();

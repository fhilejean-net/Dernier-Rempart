import { chromium } from '@playwright/test';
import sharp from 'sharp';

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(180000);
await page.goto('http://127.0.0.1:4175/?debug=village', { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__drGame, null, { timeout: 180000 });
await page.waitForTimeout(1200);
await page.evaluate(() => {
  const g = window.__drGame;
  g.wave = 6;
  const z = g.zones.training;
  g.hero.x = z.x;
  g.hero.y = z.y;
});
await page.waitForTimeout(2500);
// The domain modal pauses the game; choose Force, then let the session run.
const button = page.getByRole('button', { name: /Force/i }).first();
if (await button.count()) await button.click();
await page.waitForTimeout(9000);
const shots = [];
for (let i = 0; i < 6; i++) {
  await page.screenshot({ path: `/tmp/tr-${i}.png` });
  shots.push(await sharp(`/tmp/tr-${i}.png`).resize(640, 360).toBuffer());
  await page.waitForTimeout(1600);
}
await sharp({ create: { width: 1920, height: 720, channels: 3, background: '#111' } })
  .composite(shots.map((input, i) => ({ input, left: (i % 3) * 640, top: Math.floor(i / 3) * 360 })))
  .png()
  .toFile('docs/screenshots/training-anim.png');
const state = await page.evaluate(() => {
  const g = window.__drGame;
  return { active: g.zones.training.active, time: g.zones.training.time, points: g.zones.training.points, exercise: g.zones.training.exercise, x: Math.round(g.hero.x), y: Math.round(g.hero.y) };
});
console.log('training', state);
await browser.close();

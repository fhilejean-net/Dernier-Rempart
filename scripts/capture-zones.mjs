import { chromium } from '@playwright/test';
import sharp from 'sharp';

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(180000);
page.on('pageerror', (e) => console.log('ERR', e.message));

async function boot() {
  // A fresh game, not `?debug=village`: the debug village maxes the hero, who
  // would one-shot the pit squad in the frame it spawns.
  await page.goto('http://127.0.0.1:4175/', { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__drGame, null, { timeout: 180000 });
  await page.waitForTimeout(1200);
  const skip = page.locator('[data-action="tutorial-skip"]');
  if (await skip.count()) await skip.first().click().catch(() => undefined);
}

// Training: the domain modal pauses the game, so pick Force first.
await boot();
await page.evaluate(() => {
  const g = window.__drGame;
  g.wave = 6;
  g.hero.x = g.zones.training.x;
  g.hero.y = g.zones.training.y;
  g.hero.moving = false;
  g.hero.hp = g.hero.maxHp;
});
await page.waitForTimeout(1200);
const choice = page.locator('[data-action="domain"][data-arg="force"]');
if (await choice.count()) await choice.first().click();
// resumeGame waits 3 s before the world moves again.
await page.waitForTimeout(4200);
console.log('training', await page.evaluate(() => {
  const g = window.__drGame;
  const t = g.zones.training;
  return { active: t.active, time: Math.round(t.time), points: t.points, fatigue: Math.round(t.fatigue), exercise: t.exercise };
}));

const shots = [];
for (let i = 0; i < 6; i++) {
  await page.screenshot({ path: `/tmp/train-${i}.png` });
  shots.push(await sharp(`/tmp/train-${i}.png`).resize(640, 360).toBuffer());
  await page.waitForTimeout(1800);
}
await sharp({ create: { width: 1920, height: 720, channels: 3, background: '#111' } })
  .composite(shots.map((input, i) => ({ input, left: (i % 3) * 640, top: Math.floor(i / 3) * 360 })))
  .png()
  .toFile('docs/screenshots/training-anim.png');

// Pit: one fresh page per level, so no modal/pause state leaks between shots.
const pitShots = [];
for (const level of [1, 3, 5]) {
  await boot();
  await page.evaluate((lv) => {
    const g = window.__drGame;
    g.wave = 6;
    const p = g.zones.pit;
    p.level = lv;
    p.active = false;
    p.cooldown = 0;
    g.phase = 'prep';
    g.prepLeft = 80;
    g.paused = false;
    g.hero.x = p.x;
    g.hero.y = p.y;
    g.hero.moving = false;
    // A capture, not a balance run: the wave-6 pit would otherwise KO a
    // normal hero (or be cleared by him) before the shutter opens.
    g.hero.maxHp = 1e9;
    g.hero.hp = 1e9;
    g.hero.downTimer = 0;
  }, level);
  // As soon as the 0.6 s dwell starts the round, make the pit enemies
  // durable: a wave-6 hero otherwise clears 3–6 of them before the shutter.
  await page.evaluate(() => new Promise((resolve) => {
    const g = window.__drGame;
    const timer = setInterval(() => {
      if (!g.zones.pit.active) return;
      clearInterval(timer);
      for (const e of g.enemies) {
        if (!e.pit) continue;
        e.hp = 1e9;
        e.maxHp = 1e9;
      }
      g.hero.hp = g.hero.maxHp;
      resolve(undefined);
    }, 20);
    setTimeout(() => { clearInterval(timer); resolve(undefined); }, 5000);
  }));
  // The zone panel opens as a dimming modal; close it to see the arena.
  const close = page.locator('.overlay [data-action="close"], .overlay .icon-btn.close').first();
  if (await close.count()) await close.click({ timeout: 2000 }).catch(() => undefined);
  // With 1e9 HP on both sides the round stays active long enough for the
  // enemies to walk into frame and face the hero.
  await page.waitForTimeout(900);
  const state = await page.evaluate(() => {
    const g = window.__drGame;
    return {
      level: g.zones.pit.level,
      active: g.zones.pit.active,
      round: g.zones.pit.round,
      enemies: g.enemies.filter((e) => e.pit).length,
      time: Math.round(g.zones.pit.roundTime),
      phase: g.phase,
      prepLeft: Math.round(g.prepLeft),
      paused: g.paused,
      cooldown: Math.round(g.zones.pit.cooldown),
      heroHp: Math.round(g.hero.hp),
      down: g.downTimer,
    };
  });
  console.log('pit', state);
  await page.screenshot({ path: `/tmp/pit-${level}.png` });
  pitShots.push(await sharp(`/tmp/pit-${level}.png`).resize(640, 360).toBuffer());
}
await sharp({ create: { width: 1920, height: 360, channels: 3, background: '#111' } })
  .composite(pitShots.map((input, i) => ({ input, left: i * 640, top: 0 })))
  .png()
  .toFile('docs/screenshots/fosse-niveaux.png');

await browser.close();

/**
 * F1 — the missing proof captures, all taken with the real game camera.
 *
 *   npm run build
 *   FONTCONFIG_FILE=$PWD/scripts/fonts.conf \
 *     npx vite preview --host 127.0.0.1 --port 4175 &
 *   FONTCONFIG_FILE=$PWD/scripts/fonts.conf node scripts/capture-proofs.mjs
 *
 * Writes docs/screenshots/training-anim.png (six labelled drills),
 * fosse-niveaux.png (levels 1/3/5 + measured enemy screen share),
 * chatelets-ponts.png (each structure intact and damaged),
 * pause-menu.png and pause-countdown.png.
 */
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const URL = process.env.CAPTURE_URL ?? 'http://127.0.0.1:4175/';
const EXERCISE_LABELS = ['Frappes — mannequin', 'Pompes', 'Squats — rondin', 'Tractions', 'Course sur piste', 'Port de pierre'];
const STATE_LABELS = ['Intact', 'Endommagé'];

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(180_000);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(URL, { waitUntil: 'load', timeout: 180_000 });
await page.waitForFunction(() => window.__drGame, null, { timeout: 180_000 });
await page.waitForTimeout(1200);
const skip = page.locator('[data-action="tutorial-skip"]');
if (await skip.count()) await skip.first().click().catch(() => undefined);

async function label(text, width, height = 48) {
  const base64 = await page.evaluate(
    ({ text, width, height }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#14110d';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#f0dfb8';
      ctx.font = '20px "Noto Sans", system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 14, height / 2 + 1);
      return canvas.toDataURL('image/png').split(',')[1];
    },
    { text, width, height },
  );
  return Buffer.from(base64, 'base64');
}

async function pausedState(setup, zoom = 1) {
  await page.evaluate(
    ({ fn, zoom }) => {
      const g = window.__drGame;
      const r = window.__drRenderer;
      g.paused = false;
      g.enemies.length = 0;
      g.particles.length = 0;
      g.save.settings.reducedFx = true;
      g.reducedFx = true;
      g.save.dungeon = 5;
      g.wave = 6;
      g.tutorialStep = 5;
      g.save.tutorial = 5;
      g.initSlots();
      g.refreshAll();
      r.hideGuide = true;
      r.setZoomTarget(zoom);
      // eslint-disable-next-line no-new-func
      new Function('g', 'r', fn)(g, r);
      g.refreshAll();
      r.forceSync(g);
      g.paused = true;
    },
    { fn: setup, zoom },
  );
}

async function frame(wait = 900) {
  await page.waitForTimeout(wait);
  return page.screenshot();
}

/** Aim the game camera at a subject from a clean 3/4 angle (no studio). */
async function aim(position, target) {
  await page.evaluate(
    ({ position, target }) => {
      const r = window.__drRenderer;
      r.freezeCamera = true;
      // The sky dome, sun and fog follow camX/camY. A frozen camera that does
      // not move them ends up outside the dome, staring at its brown wall.
      r.camX = target[0];
      r.camY = target[2];
      r.camera.position.set(position[0], position[1], position[2]);
      r.camera.lookAt(target[0], target[1], target[2]);
      r.camera.updateMatrixWorld();
    },
    { position, target },
  );
}

async function followCamera() {
  await page.evaluate(() => {
    window.__drRenderer.freezeCamera = false;
  });
}

// ——— F1a: six drills, cropped tight on the hero ———
const heroShots = [];
for (let exercise = 0; exercise < 6; exercise++) {
  await pausedState(
    `
    const t = g.zones.training;
    t.level = 3;
    t.active = true;
    t.time = 0.7;
    t.exercise = ${exercise};
    g.hero.x = t.x - 34;
    g.hero.y = t.y + 18;
    g.hero.moving = false;
    r.camX = g.hero.x;
    r.camY = g.hero.y;
  `,
    1.4,
  );
  // The training ground can sit near the island edge; a follow camera then
  // ends up inside the hill ring. Frame the real zone from a clean 3/4 angle.
  const zone = await page.evaluate(() => ({ x: window.__drGame.zones.training.x, y: window.__drGame.zones.training.y }));
  // The zone sits near the southern shore; a camera south of it is over the
  // hill ring. Look from inside the island toward the yard instead.
  await aim([zone.x + 150, 260, zone.y - 270], [zone.x, 24, zone.y]);
  const buffer = await frame(900);
  const clip = await page.evaluate(() => {
    const g = window.__drGame;
    const r = window.__drRenderer;
    const T = window.__THREE;
    if (!T) return null;
    const p = new T.Vector3(g.hero.x, 18, g.hero.y).project(r.camera);
    return { x: (p.x * 0.5 + 0.5) * r.cssW, y: (-p.y * 0.5 + 0.5) * r.cssH };
  });
  const W = 190;
  const H = 220;
  const left = Math.max(0, Math.min(1280 - W, Math.round((clip?.x ?? 640) - W / 2)));
  const top = Math.max(0, Math.min(720 - H, Math.round((clip?.y ?? 360) - H * 0.58)));
  const crop = await sharp(buffer).extract({ left, top, width: W, height: H }).resize(360, 417).toBuffer();
  heroShots.push(crop);
}
const tiles = [];
for (let i = 0; i < heroShots.length; i++) {
  tiles.push(
    await sharp(heroShots[i])
      .extend({ bottom: 60, background: '#14110d' })
      .composite([{ input: await label(`${i + 1}. ${EXERCISE_LABELS[i]}`, 360, 60), top: 417, left: 0 }])
      .png()
      .toBuffer(),
  );
}
await sharp({ create: { width: 1080, height: 954, channels: 3, background: '#0d0b08' } })
  .composite(tiles.map((input, i) => ({ input, left: (i % 3) * 360, top: Math.floor(i / 3) * 477 })))
  .png()
  .toFile('docs/screenshots/training-anim.png');
console.log('training-anim.png — 6 exercices');

await followCamera();
// ——— F1b: pit levels, with the measured enemy screen height ———
const pitShots = [];
const pitMeasures = [];
for (const level of [1, 3, 5]) {
  await pausedState(
    `
    const p = g.zones.pit;
    g.zones.training.active = false;
    p.level = ${level};
    p.active = true;
    p.round = 2;
    p.roundTime = 46;
    p.streak = 2;
    g.phase = 'prep';
    g.prepLeft = 40;
    g.hero.x = p.x;
    g.hero.y = p.y + 20;
    g.hero.maxHp = 1e9;
    g.hero.hp = 1e9;
    r.camX = p.x;
    r.camY = p.y;
    for (let i = 0; i < 6; i++) {
      g.spawnEnemy(i % 3 === 0 ? 'pillard' : 'bandit', 0, false);
      const e = g.enemies[g.enemies.length - 1];
      e.pit = true;
      e.x = p.x + Math.cos((i / 6) * Math.PI * 2) * 58;
      e.y = p.y + Math.sin((i / 6) * Math.PI * 2) * 42;
      e.facing = (i / 6) * Math.PI * 2 + Math.PI;
      e.anim = i * 0.4;
    }
  `,
    1,
  );
  const buffer = await frame(1500);
  const measure = await page.evaluate(() => {
    const g = window.__drGame;
    const r = window.__drRenderer;
    const T = window.__THREE;
    if (!T) return null;
    const list = g.enemies.filter((e) => e.pit).slice(0, 3);
    const sizes = list.map((e) => {
      const feet = new T.Vector3(e.x, 0, e.y).project(r.camera);
      const head = new T.Vector3(e.x, 34 * e.scale, e.y).project(r.camera);
      return Math.abs((head.y - feet.y) * 0.5 * r.cssH);
    });
    return {
      viewport: r.cssH,
      enemies: g.enemies.filter((e) => e.pit).length,
      shares: sizes.map((px) => Number(((px / r.cssH) * 100).toFixed(1))),
      zoom: r.zoom.toFixed(2),
    };
  });
  pitMeasures.push({ level, ...measure });
  console.log('pit', level, JSON.stringify(measure));
  pitShots.push(await sharp(buffer).extract({ left: 330, top: 210, width: 620, height: 340 }).resize(640, 351).toBuffer());
}
const pitTiles = [];
for (let i = 0; i < pitShots.length; i++) {
  const m = pitMeasures[i];
  const text = `Niveau ${[1, 3, 5][i]} — ${m?.enemies ?? 0} ennemis · hauteur ${Math.min(...(m?.shares ?? [0])).toFixed(1)}–${Math.max(...(m?.shares ?? [0])).toFixed(1)} %`;
  pitTiles.push(
    await sharp(pitShots[i])
      .extend({ bottom: 52, background: '#14110d' })
      .composite([{ input: await label(text, 640, 52), top: 351, left: 0 }])
      .png()
      .toBuffer(),
  );
}
await sharp({ create: { width: 1920, height: 403, channels: 3, background: '#0d0b08' } })
  .composite(pitTiles.map((input, i) => ({ input, left: i * 640, top: 0 })))
  .png()
  .toFile('docs/screenshots/fosse-niveaux.png');
console.log('fosse-niveaux.png — 3 niveaux');

// ——— F1c: châtelet and bridge, intact and damaged ———
const places = await page.evaluate(() => window.__drPlaces());
const structureShots = [];
for (const [kind, place] of [
  ['Châtelet', places.gates[0]],
  ['Pont', places.bridge],
]) {
  if (!place) continue;
  const dx = kind === 'Châtelet' ? Math.cos(place.angle ?? 0) : 0;
  const dy = kind === 'Châtelet' ? Math.sin(place.angle ?? 0) : 1;
  for (const intensity of [1, 0.18]) {
    await pausedState(
      `
      g.hero.x = ${place.x + dx * 95};
      g.hero.y = ${place.y + dy * 95};
      g.hero.moving = false;
      g.donjonHp = g.donjonMax * ${intensity};
      r.camX = g.hero.x;
      r.camY = g.hero.y;
    `,
      kind === 'Châtelet' ? 1.25 : 1.15,
    );
    // Frame the structure itself, not the hero: a clean in-scene view of the
    // gatehouse or the bridge, from outside the wall.
    const outward = kind === 'Châtelet' ? { x: Math.cos(place.angle ?? 0), y: Math.sin(place.angle ?? 0) } : { x: 0, y: 1 };
    await aim(
      [place.x + outward.x * 270, 200, place.y + outward.y * 270 + 40],
      [place.x, 30, place.y],
    );
    await page.waitForTimeout(1400);
    const buffer = await page.screenshot();
    structureShots.push(await sharp(buffer).extract({ left: 300, top: 90, width: 680, height: 470 }).resize(620, 428).toBuffer());
  }
}
const structureTiles = [];
for (let i = 0; i < structureShots.length; i++) {
  const text = `${i < 2 ? 'Châtelet' : 'Pont'} — ${STATE_LABELS[i % 2]}`;
  structureTiles.push(
    await sharp(structureShots[i])
      .extend({ bottom: 48, background: '#14110d' })
      .composite([{ input: await label(text, 620, 48), top: 428, left: 0 }])
      .png()
      .toBuffer(),
  );
}
await sharp({ create: { width: 1240, height: 952, channels: 3, background: '#0d0b08' } })
  .composite(structureTiles.map((input, i) => ({ input, left: (i % 2) * 620, top: Math.floor(i / 2) * 476 })))
  .png()
  .toFile('docs/screenshots/chatelets-ponts.png');
console.log('chatelets-ponts.png');

// ——— F1d: pause menu and the 3 s countdown ———
await followCamera();
await pausedState(
  `
  g.hero.x = g.keepX;
  g.hero.y = g.keepY + 150;
  r.camX = g.hero.x;
  r.camY = g.hero.y;
`,
  1,
);
await page.evaluate(() => {
  const g = window.__drGame;
  g.paused = false;
  window.dernierRempart.ui.showPause();
});
await page.waitForTimeout(700);
await page.screenshot({ path: 'docs/screenshots/pause-menu.png' });
await page.evaluate(() => {
  const g = window.__drGame;
  window.dernierRempart.ui.closeModal();
  g.paused = false;
  g.resumeGame();
});
await page.waitForTimeout(400);
await page.screenshot({ path: 'docs/screenshots/pause-countdown.png' });
console.log('pause-menu.png / pause-countdown.png');

if (errors.length) console.log('ERREURS PAGE', errors.slice(0, 3));
await browser.close();

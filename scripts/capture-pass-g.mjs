/**
 * G — visual proofs for the six user-reported problems, with the real game
 * camera (no studio, no debug line-up):
 *
 *   npm run build
 *   FONTCONFIG_FILE=$PWD/scripts/fonts.conf \
 *     npx vite preview --host 127.0.0.1 --port 4175 &
 *   FONTCONFIG_FILE=$PWD/scripts/fonts.conf node scripts/capture-pass-g.mjs
 *
 * Writes docs/screenshots/g-village-scale.png (buildings at the hero's scale),
 * g-river.png (the river leaves the map in a marsh, not in a cut),
 * g-training-rooms.png (the training hall and its arena-won rooms) and
 * g-defense-range.png (the real firing radius of the tower whose circle holds
 * the king).
 */
import { chromium } from '@playwright/test';

const URL = process.env.CAPTURE_URL ?? 'http://127.0.0.1:4175/';
const OUT = 'docs/screenshots';

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(180_000);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(URL, { waitUntil: 'load', timeout: 180_000 });
await page.waitForFunction(() => window.__drGame && window.__drVisual, null, { timeout: 180_000 });
const skip = page.locator('[data-action="tutorial-skip"]');
if (await skip.count()) await skip.first().click().catch(() => undefined);
await page.waitForTimeout(800);

async function shot(name, label) {
  const tag = await page.evaluate((text) => {
    let node = document.querySelector('.pass-g-label');
    if (!node) {
      node = document.createElement('div');
      node.className = 'pass-g-label';
      node.style.cssText =
        'position:fixed;left:18px;top:18px;z-index:10000;padding:8px 14px;border-radius:8px;background:rgba(14,11,8,.82);color:#f2e3c0;font:16px/1.3 system-ui,sans-serif;letter-spacing:.3px;pointer-events:none;';
      document.body.appendChild(node);
    }
    node.textContent = text;
    // Capture-only: the resume toast fired by closing the tutorial modal is
    // not part of the proof.
    document.querySelectorAll('.toast').forEach((toast) => toast.classList.remove('show'));
    return true;
  }, label);
  void tag;
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('wrote', `${OUT}/${name}.png`);
}

// 1 — the village at the hero's scale.
await page.evaluate(() => {
  window.__drVisual('village5');
  const g = window.__drGame;
  g.paused = true;
  g.hero.x = g.keepX - 118;
  g.hero.y = g.keepY + 104;
  g.save.settings.reducedFx = true;
});
await page.waitForTimeout(1600);
await shot('g-village-scale', 'Échelle — le roi devant les maisons');

// 2 — the river leaves the map in fog and reeds.
await page.evaluate(() => {
  const g = window.__drGame;
  g.__drVisualLocal = true;
  const places = window.__drPlaces();
  const bridge = places?.bridge;
  if (bridge) {
    g.hero.x = bridge.x;
    g.hero.y = bridge.y + 120;
    g.hero.moving = false;
  }
  g.paused = true;
});
await page.waitForTimeout(1600);
await shot('g-river', 'Rivière — elle sort de la carte, plus de coupe');

// 3 — training hall + rooms won in the pit.
await page.evaluate(() => {
  const g = window.__drGame;
  window.__drVisual('training');
  g.wave = 3;
  g.save.maxWave = 3;
  g.save.flags.trainRooms = 3;
  g.zones.training.level = 3;
  g.paused = true;
});
await page.waitForTimeout(1400);
await shot('g-training-rooms', 'Terrain — hall bâti de pièces gagnées dans la fosse');

// 4 — defence range while the hero stands in the tower circle.
await page.evaluate(() => {
  const g = window.__drGame;
  window.__drVisual('village5');
  const slot = g.slots.find((s) => s.building?.type === 'archers' && !s.guard) ?? g.slots.find((s) => s.building?.type === 'archers');
  if (slot) {
    // Stand at the edge of the circle, on the camera side: the tower stays
    // visible and the ring is clearly centred on it, not on the king.
    const radius = g.slotRadius(slot);
    g.hero.x = slot.x;
    g.hero.y = slot.y + radius * 0.88;
    g.__rangeSlot = slot.id;
  }
  g.paused = true;
});
await page.waitForTimeout(1400);
// Capture-only marker: the ring must be readable as centred on the tower.
await page.evaluate(() => {
  const g = window.__drGame;
  const r = window.__drRenderer;
  const THREE = window.__THREE;
  const slot = g.slots.find((s) => s.id === g.__rangeSlot);
  if (!slot) return;
  const p = new THREE.Vector3(slot.x, 64, slot.y).project(r.camera);
  const node = document.createElement('div');
  node.className = 'pass-g-spot';
  node.style.cssText = `position:fixed;left:${((p.x + 1) / 2) * innerWidth}px;top:${((1 - p.y) / 2) * innerHeight}px;transform:translate(-50%,-50%);z-index:9999;color:#ffe08a;font:600 12px/1.2 system-ui,sans-serif;text-align:center;pointer-events:none;text-shadow:0 1px 3px #000;`;
  node.innerHTML = '<div style="width:14px;height:14px;margin:0 auto 3px;border:2px solid #ffe08a;border-radius:50%;box-shadow:0 0 0 2px rgba(0,0,0,.5)"></div>tour';
  document.body.appendChild(node);
});
await page.waitForTimeout(300);
await shot('g-defense-range', 'Défense — portée réelle visible dans le cercle');
await page.evaluate(() => document.querySelector('.pass-g-spot')?.remove());

// 5 — one plot up close: the king beside a house, to read the new height.
await page.evaluate(() => {
  const g = window.__drGame;
  window.__drVisual('village5');
  window.__drRenderer.setZoomTarget(1.4);
  const slot = g.slots.find((s) => s.building?.type === 'farm') ?? g.slots.find((s) => s.building);
  if (slot) {
    g.hero.x = slot.x + 8;
    g.hero.y = slot.y + 96;
    g.__closeSlot = slot.id;
  }
  g.paused = true;
});
await page.waitForTimeout(1800);
await shot('g-building-close', 'Échelle — le roi à côté d’une maison');

const info = await page.evaluate(() => {
  const g = window.__drGame;
  return {
    hero: [Math.round(g.hero.x), Math.round(g.hero.y)],
    buildings: g.slots.filter((s) => s.building).length,
    tower: g.__rangeSlot ?? null,
    rooms: Number(g.save.flags.trainRooms ?? 0),
    bridge: window.__drPlaces()?.bridge ?? null,
  };
});
console.log('pass-g', JSON.stringify(info));
if (errors.length) {
  console.error('page errors:', errors);
  process.exitCode = 1;
}
await browser.close();

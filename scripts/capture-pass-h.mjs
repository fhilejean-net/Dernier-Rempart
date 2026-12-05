/**
 * H — visual proofs for the building-scale and camp-exit pass:
 *
 *   npm run build
 *   FONTCONFIG_FILE=$PWD/scripts/fonts.conf \
 *     npx vite preview --host 127.0.0.1 --port 4175 &
 *   FONTCONFIG_FILE=$PWD/scripts/fonts.conf node scripts/capture-pass-h.mjs
 *
 * Writes:
 *   docs/screenshots/h-tower-tiers.png  (archers P1…P5 + a 1 H pole)
 *   docs/screenshots/h-house-tiers.png  (farm P1…P5 + a 1 H pole)
 *   docs/screenshots/h-training-gate.png (continuous fence, gatehouse, path)
 *   docs/screenshots/h-arena-gate.png   (palisade tied into the gatehouse)
 */
import { chromium } from '@playwright/test';

const URL = process.env.CAPTURE_URL ?? 'http://127.0.0.1:4175/';
const OUT = 'docs/screenshots';

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(180_000);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));

async function tag(text) {
  await page.evaluate((label) => {
    let node = document.querySelector('.pass-h-label');
    if (!node) {
      node = document.createElement('div');
      node.className = 'pass-h-label';
      node.style.cssText =
        'position:fixed;left:18px;top:18px;z-index:10000;padding:8px 14px;border-radius:8px;background:rgba(14,11,8,.82);color:#f2e3c0;font:16px/1.3 system-ui,sans-serif;letter-spacing:.3px;pointer-events:none;';
      document.body.appendChild(node);
    }
    node.textContent = label;
    document.querySelectorAll('.toast').forEach((toast) => toast.classList.remove('show'));
  }, text);
}

async function shot(name) {
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('wrote', `${OUT}/${name}.png`);
}

// 1–2 — the five tiers of a tower and a house, side by side.
for (const [type, name] of [
  ['archers', 'h-tower-tiers'],
  ['farm', 'h-house-tiers'],
]) {
  await page.goto(`${URL}?debug=tiers&lineup=1&type=${type}`, { waitUntil: 'load', timeout: 180_000 });
  await page.waitForFunction(() => document.body.classList.contains('tier-studio'), null, { timeout: 180_000 });
  await page.waitForTimeout(1200);
  await tag(type === 'archers' ? 'Tours de guet — P1 à P5, jamais plus petites' : 'Fermes — P1 à P5, même règle');
  await shot(name);
}

// 3–4 — the two camps, from the field, gate toward the keep.
await page.goto(URL, { waitUntil: 'load', timeout: 180_000 });
await page.waitForFunction(() => window.__drGame && window.__drVisual, null, { timeout: 180_000 });
const skip = page.locator('[data-action="tutorial-skip"]');
if (await skip.count()) await skip.first().click().catch(() => undefined);
await page.waitForTimeout(600);

async function campShot(state, name, label) {
  const info = await page.evaluate((kind) => {
    window.__drVisual(kind);
    const g = window.__drGame;
    g.wave = kind === 'pit' ? 5 : 3;
    g.save.maxWave = g.wave;
    if (kind === 'training') {
      // Base camp (no earned rooms): the hardest case for the wall/hall
      // junction, because the cut must match the base hall exactly.
      g.save.flags.trainRooms = 0;
      g.zones.training.level = 1;
    } else {
      g.zones.pit.level = 4;
    }
    const z = kind === 'training' ? g.zones.training : g.zones.pit;
    const gateRadius = kind === 'training' ? 2.82 * 34 : 3.4 * 34;
    const dx = g.keepX - z.x;
    const dy = g.keepY - z.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const gx = z.x + ux * gateRadius;
    const gy = z.y + uy * gateRadius;
    const r = window.__drRenderer;
    r.freezeCamera = true;
    // Three-quarter view: stand on the keep side of the gate, offset to one
    // flank, high enough to see the gate, the connected fence and the yard.
    const back = 190;
    const side = 210;
    r.camera.position.set(gx + ux * back + uy * side, 240, gy + uy * back - ux * side);
    r.camera.lookAt(gx - ux * 55, 12, gy - uy * 55);
    r.camera.updateMatrixWorld();
    g.paused = true;
    return { x: Math.round(z.x), y: Math.round(z.y), gate: [Math.round(gx), Math.round(gy)], keep: [g.keepX, g.keepY] };
  }, state);
  await page.waitForTimeout(1400);
  await tag(label);
  await shot(name);
  return info;
}

const training = await campShot('training', 'h-training-gate', 'Camp d’entraînement — enceinte continue, sortie vers le Donjon');
const arena = await campShot('pit', 'h-arena-gate', 'Arène — palissade continue, porte reliée au châtelet');

console.log('pass-h', JSON.stringify({ training, arena }));
if (errors.length) {
  console.error('page errors:', errors);
  process.exitCode = 1;
}
await browser.close();

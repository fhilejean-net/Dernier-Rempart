/**
 * C2 — capture `docs/screenshots/damage-states.png`.
 *
 * Loads the built preview on the damage gallery (`?debug=gallery&view=damage`),
 * walks the hero into the gallery so the normal game camera frames it, hides
 * the HUD and the floating labels, and saves a portrait mobile screenshot.
 *
 *   npm run build && npm run preview -- --port 4173 &
 *   node scripts/capture-damage.mjs
 *
 * `LD_LIBRARY_PATH` must contain the user-installed browser libraries
 * (see docs/DEV.md).
 */
import { chromium } from '@playwright/test';

const URL = process.env.CAPTURE_URL ?? 'http://127.0.0.1:4173/?debug=gallery&view=damage';

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 120_000 });
await page.waitForTimeout(1500);

await page.addStyleTag({ content: '#ui { display: none !important; }' });
const ok = await page.evaluate(() => {
  const g = window.__drGame;
  const r = window.__drRenderer;
  if (!g || !r) return false;
  g.paused = true;
  // The gallery is a stage floating at y = 820: x -1110…-450, z -90…390.
  r.freezeCamera = true;
  r.camera.position.set(-780, 1850, 1420);
  r.camera.lookAt(-780, 860, 150);
  r.camera.updateProjectionMatrix();
  // Canvas-text billboards are not needed in the board and render as dark
  // quads before their atlas is uploaded.
  r.scene.traverse((object) => {
    if (object.type === 'Sprite') object.visible = false;
  });
  return true;
});
if (!ok) throw new Error('renderer introuvable');

await page.waitForTimeout(3500);
await page.screenshot({ path: 'docs/screenshots/damage-states.png' });
await browser.close();
console.log('docs/screenshots/damage-states.png');

import { test, expect } from '@playwright/test';
import sharp from 'sharp';

/**
 * A7 — garde-fous artistiques et budgets, mesurés sur le rendu réel.
 *
 * Les compteurs viennent de renderer.info après un passage scène seul (sans
 * shadow map ni quad de post-traitement) : c'est la définition « à l'écran »
 * des budgets. La palette est mesurée sur la capture, HUD exclu, avec la même
 * formule HSV que scripts/measure-art.mjs.
 */

type Measure = { calls: number; triangles: number; textures: number; geometries: number; programs: number };

function hsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

test('budgets de rendu et palette adulte', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?debug=1');
  await page.waitForFunction(() => {
    const w = window as unknown as { __drRenderer?: unknown; __drMeasure?: unknown };
    return !!w.__drRenderer && !!w.__drMeasure;
  });
  // Le boot ne disparaît qu'une fois les glTF chargés : mesurer avant donnerait
  // les compteurs d'un écran de chargement, pas la scène.
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 90_000 });
  await page.waitForTimeout(2500);
  // Le navigateur cloud rend en logiciel : on force la qualité maximale pour
  // mesurer le budget demandé, pas le palier dégradé du matériel de test.
  await page.evaluate(() => {
    const g = (window as unknown as { __drGame: object }).__drGame;
    Object.defineProperty(g, 'quality', { get: () => 1, set: () => {}, configurable: true });
  });
  await page.waitForTimeout(2500);

  const m = await page.evaluate(() => (window as unknown as { __drMeasure: () => Measure }).__drMeasure());
  expect(m.calls, 'draw calls').toBeLessThanOrEqual(150);
  expect(m.triangles, 'triangles').toBeLessThanOrEqual(300_000);

  const png = await page.screenshot({ path: 'docs/screenshots/test-art-budget.png' });
  const { data, info } = await sharp(png)
    .extract({ left: 0, top: 100, width: 390, height: 420 })
    .raw()
    .toBuffer({ resolveWithObject: true });

  let l = 0;
  let s = 0;
  let grassH = 0;
  let grassS = 0;
  let grassV = 0;
  let grass = 0;
  const pixels = info.width * info.height;
  for (let i = 0; i < pixels; i++) {
    const r = data[i * info.channels] / 255;
    const g = data[i * info.channels + 1] / 255;
    const b = data[i * info.channels + 2] / 255;
    const c = hsv(r, g, b);
    l += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    s += c.s;
    // Masque herbe : vert naturel, ni ciel, ni pierre, ni bois, ni HUD.
    if (c.h >= 70 && c.h <= 150 && c.s > 0.18 && g > 0.15) {
      grassH += c.h;
      grassS += c.s;
      grassV += c.v;
      grass++;
    }
  }

  expect(grass, 'pixels de pelouse échantillonnés').toBeGreaterThan(1000);
  const meanL = l / pixels;
  const meanS = s / pixels;
  const gh = grassH / grass;
  const gs = grassS / grass;
  const gv = grassV / grass;

  expect(meanL, `luminosité moyenne ${meanL.toFixed(3)}`).toBeGreaterThanOrEqual(0.3);
  expect(meanL, `luminosité moyenne ${meanL.toFixed(3)}`).toBeLessThanOrEqual(0.5);
  expect(meanS, `saturation moyenne ${meanS.toFixed(3)}`).toBeLessThanOrEqual(0.35);
  expect(gh, `teinte herbe ${gh.toFixed(1)}°`).toBeGreaterThanOrEqual(80);
  expect(gh, `teinte herbe ${gh.toFixed(1)}°`).toBeLessThanOrEqual(105);
  expect(gs, `saturation herbe ${gs.toFixed(2)}`).toBeGreaterThanOrEqual(0.35);
  expect(gs, `saturation herbe ${gs.toFixed(2)}`).toBeLessThanOrEqual(0.5);
  expect(gv, `valeur herbe ${gv.toFixed(2)}`).toBeGreaterThanOrEqual(0.38);
  expect(gv, `valeur herbe ${gv.toFixed(2)}`).toBeLessThanOrEqual(0.52);
});

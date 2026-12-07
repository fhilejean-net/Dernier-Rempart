import { test, expect } from '@playwright/test';
import sharp from 'sharp';

/**
 * A7 / C4 — garde-fous artistiques et budgets, mesurés sur le rendu réel.
 *
 * `__drMeasure()` rend une frame scène seule, sans shadow map : le nombre
 * d'appels ne dépend donc ni du palier de qualité ni du GPU. Deux scènes sont
 * vérifiées : l'ouverture (palette) et le **village plein** (`?debug=village`,
 * Donjon 10, toutes les parcelles au palier 3), qui est ce que voit un joueur
 * avancé et ce qui doit tenir sous 150 draw calls.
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

async function ready(page: import('@playwright/test').Page, url: string): Promise<void> {
  await page.goto(url);
  await page.waitForFunction(() => {
    const w = window as unknown as { __drRenderer?: unknown; __drMeasure?: unknown };
    return !!w.__drRenderer && !!w.__drMeasure;
  });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 90_000 });
  // The camera eases from its spawn position to the hero. Screenshotting 1.5 s
  // after boot caught that flight on a slow runner, so the palette sample
  // depended on frame rate (measured mean saturation swung 0.288–0.354). Wait
  // until the camera height stops changing: every run then samples the same
  // composition.
  await page.waitForFunction(
    () => {
      const w = window as unknown as { __drRenderer?: { camera?: { position?: { y?: number } } }; __drCamY?: number };
      const y = w.__drRenderer?.camera?.position?.y;
      if (typeof y !== 'number' || y <= 1) return false;
      const previous = w.__drCamY;
      w.__drCamY = y;
      return typeof previous === 'number' && Math.abs(previous - y) < 0.02;
    },
    null,
    { timeout: 60_000, polling: 400 },
  );
  await page.waitForTimeout(600);
}

test('palette adulte à l’ouverture', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, '/?debug=1');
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
  // The camera settle leaves a sliver of composition variance on slow
  // runners (0.34–0.3617 measured for the same build across runs and
  // machines). I2 pushed the meadow past the old map rim, so the opening
  // frame holds more grass and less horizon: 0.3617 on the runner, 0.359 on
  // the committed PNG. A ceiling pinned to that measurement would flap; this
  // one only guards against a neon palette (which would sit above 0.45). What
  // actually pins the grass family is `gs` below, bounded 0.24–0.5.
  expect(meanS, `saturation moyenne ${meanS.toFixed(3)}`).toBeLessThanOrEqual(0.4);
  // Two grass species live on the field (mint lawn + darker meadow patches):
  // the band covers the family the palette defines, 80-110 degrees.
  expect(gh, `teinte herbe ${gh.toFixed(1)}°`).toBeGreaterThanOrEqual(80);
  expect(gh, `teinte herbe ${gh.toFixed(1)}°`).toBeLessThanOrEqual(110);
  expect(gs, `saturation herbe ${gs.toFixed(2)}`).toBeGreaterThanOrEqual(0.24);
  expect(gs, `saturation herbe ${gs.toFixed(2)}`).toBeLessThanOrEqual(0.5);
  expect(gv, `valeur herbe ${gv.toFixed(2)}`).toBeGreaterThanOrEqual(0.38);
  expect(gv, `valeur herbe ${gv.toFixed(2)}`).toBeLessThanOrEqual(0.52);
});

test('budgets de rendu sur le village plein', async ({ page }) => {
  test.setTimeout(420_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, '/?debug=village');
  const built = await page.evaluate(() => {
    const g = (window as unknown as { __drGame: { slots: { building: unknown }[] } }).__drGame;
    return g.slots.filter((slot) => slot.building).length;
  });
  expect(built, 'parcelles bâties').toBeGreaterThanOrEqual(28);
  await page.waitForTimeout(2500);
  const full = await page.evaluate(() => (window as unknown as { __drMeasure: () => Measure }).__drMeasure());
  await page.screenshot({ path: 'docs/screenshots/test-art-budget-full.png' });

  expect(full.calls, `draw calls village plein (${full.calls})`).toBeLessThanOrEqual(150);
  expect(full.triangles, `triangles village plein (${full.triangles})`).toBeLessThanOrEqual(300_000);
  test.info().annotations.push(
    { type: 'calls-full', description: String(full.calls) },
    { type: 'triangles-full', description: String(full.triangles) },
  );
});

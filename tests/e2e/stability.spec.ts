import { expect, test } from '@playwright/test';

/**
 * I1 — Safari's permanent shimmer, measured instead of argued about.
 *
 * The page exposes probes that freeze the simulation, draw through the real
 * renderer and read the WebGL back buffer between frames. Four families of
 * numbers decide the pass:
 *
 *  - frozen scene: no pixel may move over 40 frames (≤ 1e-4 of the frame,
 *    including the 8 % border band the address bar threatens, and zero moving
 *    pixels inside the sun's shadow);
 *  - slow pan out and back: every pixel must return to its first value
 *    (≤ 0.05 % may not) — a frame that depends on the camera's history is the
 *    shimmer the player sees;
 *  - the shadow target must not move for a camera displacement smaller than a
 *    texel, i.e. it stays on the shadow map's grid (before the fix it followed
 *    the camera at every step and every edge crawled);
 *  - the hero's shadow penumbra stays ≤ 5 drawing pixels (goal 2, unmet).
 *
 * One execution instead of five: each boot costs a software-rendered page
 * load, and the probes already run in sequence. Chromium and WebKit both run
 * this spec in CI; WebKit is the engine the player reported.
 */

declare global {
  interface Window {
    __drGame?: { quality: number };
    __drVisual?: (name: string) => unknown;
    __drStabilityProbe?: (options?: { frames?: number; pan?: number; step?: number; quality?: number }) => {
      frames: number;
      width: number;
      height: number;
      sampled: number;
      mean: number;
      unstable: number;
      unstableRatio: number;
      borderUnstable: number;
      borderUnstableRatio: number;
      aba: number;
      abaRatio: number;
      panSteps: number;
      shadowPixels: number;
      shadowUnstable: number;
      shadowAba: number;
      shadowBandPixels: number;
      shadowBandAba: number;
      sigmaMax: number;
      maskThreshold: number;
    };
    __drPenumbra?: (radiusPx?: number) => { median: number; p90: number; rows: number; ratio: number };
    __drShadowQuantisation?: (
      steps?: number,
      stepUnits?: number,
    ) => { states: { x: number; z: number; lx: number; ly: number; texel: number; onGrid: boolean }[]; distinct: number; onGrid: number };
    __drResizeAudit?: () => { allocations: number; skips: number; width: number; height: number; ratio: number };
    __drPinQuality?: (preset: 'high' | 'medium' | 'low') => void;
  }
}

test('stabilité temporelle du rendu — scène, caméra, ombre, resize', async ({ page }) => {
  test.setTimeout(600_000);
  await page.goto('/');
  await page.waitForFunction(() => window.__drGame && window.__drVisual && window.__drPinQuality, null, { timeout: 180_000 });
  // Pin the preset: the automatic sampler drops quality on a software
  // rasteriser, and each drop resizes the buffer and the shadow map.
  await page.evaluate(() => window.__drPinQuality?.('medium'));
  await page.evaluate(() => window.__drVisual?.('start'));
  await page.waitForTimeout(500);

  // ——— 1. Scène figée ———
  const frozen = await page.evaluate(() => window.__drStabilityProbe?.({ frames: 40, step: 2 }));
  expect(frozen).toBeTruthy();
  const r = frozen!;
  test.info().annotations.push({ type: 'stability', description: JSON.stringify(r) });
  // The probe must have looked at a filled frame and a real shadow.
  expect(r.sampled).toBeGreaterThan(100_000);
  expect(r.mean, 'luminance moyenne (tampon non vide)').toBeGreaterThan(10);
  expect(r.shadowPixels, 'pixels réellement ombrés').toBeGreaterThan(1_000);
  // 99.99 % of pixels frozen, including the 8 % border band.
  expect(r.unstableRatio, 'pixels instables').toBeLessThanOrEqual(1e-4);
  expect(r.borderUnstableRatio, 'pixels instables au bord').toBeLessThanOrEqual(1e-4);
  // No pixel may vary by more than one 8-bit step over the whole run.
  expect(r.sigmaMax).toBeLessThanOrEqual(1);
  expect(r.shadowUnstable, 'pixels instables dans l’ombre').toBe(0);

  // ——— 2. Aller-retour de caméra ———
  await page.evaluate(() => window.__drVisual?.('start'));
  await page.waitForTimeout(200);
  const pan = await page.evaluate(() => window.__drStabilityProbe?.({ frames: 30, pan: 0.6, step: 2 }));
  expect(pan).toBeTruthy();
  const p = pan!;
  test.info().annotations.push({ type: 'stability-pan', description: JSON.stringify(p) });
  expect(p.panSteps).toBeGreaterThanOrEqual(10);
  expect(p.sampled).toBeGreaterThan(100_000);
  expect(p.shadowPixels).toBeGreaterThan(1_000);
  // The camera ends where it started: the frame must be identical again.
  expect(p.abaRatio, 'pixels qui ne reviennent pas').toBeLessThanOrEqual(0.0005);
  expect(p.shadowAba / Math.max(1, p.shadowPixels), 'non-revenus dans l’ombre').toBeLessThanOrEqual(0.0005);
  expect(p.shadowBandAba / Math.max(1, p.shadowBandPixels), 'non-revenus sur la lisière d’ombre').toBeLessThanOrEqual(0.0005);

  // ——— 3. Cible d'ombre calée sur la grille ———
  await page.evaluate(() => window.__drVisual?.('start'));
  await page.waitForTimeout(200);
  const q = await page.evaluate(() => window.__drShadowQuantisation?.(6, 0.2));
  expect(q).toBeTruthy();
  test.info().annotations.push({ type: 'shadow-grid', description: JSON.stringify(q) });
  // Six steps of 0.2 world units = 1.2 u, under two texels: a target that
  // follows the camera moves six times, a snapped one at most three.
  expect(q!.distinct, 'positions distinctes de la cible').toBeLessThanOrEqual(3);
  expect(q!.onGrid, 'positions hors grille').toBe(q!.states.length);

  // ——— 4. Pénombre du héros ———
  // The sharpness promise is for the quality the game actually ships at.
  await page.evaluate(() => window.__drPinQuality?.('high'));
  await page.evaluate(() => window.__drVisual?.('start'));
  await page.waitForTimeout(500);
  const pen = await page.evaluate(() => window.__drPenumbra?.(220));
  expect(pen).toBeTruthy();
  const n = pen!;
  test.info().annotations.push({ type: 'penumbra', description: JSON.stringify(n) });
  expect(n.rows).toBeGreaterThan(8);
  // Measured 4.4 px at 1280×720 with the 2048 map fitted to the visible
  // ground; the 4096 map at the high preset brings it to ~2.4 px. The 2 px
  // goal still needs two cascades; this gate holds the measured line so a
  // regression is caught instead of pretending the goal is met.
  expect(n.median, 'largeur médiane de la pénombre (px dessin)').toBeLessThanOrEqual(5);

  // ——— 5. Rafale de resize (last: it changes the viewport) ———
  const before = await page.evaluate(() => window.__drResizeAudit?.());
  expect(before).toBeTruthy();
  // The address-bar burst: twelve events at the same viewport.
  await page.evaluate(() => {
    for (let i = 0; i < 12; i++) window.dispatchEvent(new Event('resize'));
  });
  await page.waitForTimeout(400);
  const same = await page.evaluate(() => window.__drResizeAudit?.());
  expect(same!.allocations, 'réallocations pour une taille identique').toBe(before!.allocations);
  expect(same!.skips).toBeGreaterThan(before!.skips);
  // A real size change still resizes, once. Playwright resizes the emulated
  // viewport without always emitting the browser event, so emit it here: the
  // handler must react to the event the device would send.
  await page.setViewportSize({ width: 900, height: 600 });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(400);
  const resized = await page.evaluate(() => window.__drResizeAudit?.());
  expect(resized!.allocations, 'réallocations après un vrai changement').toBe(before!.allocations + 1);
  expect(resized!.ratio, 'ratio du tampon').toBeGreaterThan(0.4);
});

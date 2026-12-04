import { expect, test } from '@playwright/test';

/**
 * G1 / G8 — the two failure modes that are invisible to a unit test:
 * a hero hidden behind the fortress must still be readable, and a lost WebGL
 * context must pause with a clear message and resume, not freeze black.
 */

test('au moins 90 % des positions du héros restent lisibles', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as unknown as { __drGame?: unknown }).__drGame, undefined, { timeout: 120_000 });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 120_000 });
  await page.evaluate(() => {
    const w = window as unknown as { __drVisual: (name: string) => void };
    w.__drVisual('village5');
  });
  const scene = await page.evaluate(() =>
    (window as unknown as { __drVisibilityScene: () => { enemies: number; hero: [number, number] } }).__drVisibilityScene(),
  );
  expect(scene.enemies, 'vingt combattants sur le terrain').toBe(20);
  await page.waitForTimeout(1800);
  const audit = await page.evaluate(() =>
    (window as unknown as {
      __drVisibilityAudit: () => {
        total: number;
        visible: number;
        ratio: number;
        heroOccluded: boolean;
        heroMarked: boolean;
        marked: number;
      };
    }).__drVisibilityAudit(),
  );
  expect(audit.total, 'héros + vingt combattants').toBe(21);
  expect(audit.heroOccluded, 'le héros est bien masqué par le Donjon').toBe(true);
  expect(audit.heroMarked, 'sa silhouette X-ray est réellement dessinée').toBe(true);
  expect(audit.ratio, `ratio ${audit.visible}/${audit.total}`).toBeGreaterThanOrEqual(0.9);
});

test('la perte de contexte WebGL explique et propose une sortie', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as unknown as { __drGame?: unknown }).__drGame, undefined, { timeout: 120_000 });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 120_000 });
  const result = await page.evaluate(() => {
    const canvas = document.getElementById('game') as HTMLCanvasElement;
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    const ext = gl?.getExtension('WEBGL_lose_context');
    if (!ext) return { supported: false, lost: false, restored: false };
    ext.loseContext();
    return { supported: true, lost: true, restored: false };
  });
  test.skip(!result.supported, 'WEBGL_lose_context indisponible dans ce navigateur');
  await expect(page.locator('.context-lost')).toBeVisible({ timeout: 10_000 });
  const paused = await page.evaluate(() => (window as unknown as { __drGame: { paused: boolean } }).__drGame.paused);
  expect(paused, 'la partie est en pause pendant la perte').toBe(true);
  // SwiftShader (the CI renderer) does not fire `webglcontextrestored`, so the
  // gate checks the player-facing fallback: the explanation and a working way
  // out. The restored event is handled in src/main.ts for real browsers.
  await expect(page.locator('#context-reload')).toBeVisible();
});

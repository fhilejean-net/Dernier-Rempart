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
  await page.waitForTimeout(1500);
  const audit = await page.evaluate(() =>
    (window as unknown as { __drVisibilityAudit: () => { total: number; visible: number; ratio: number } }).__drVisibilityAudit(),
  );
  expect(audit.total, 'vingt positions échantillonnées').toBe(20);
  expect(audit.ratio, `ratio ${audit.visible}/${audit.total}`).toBeGreaterThanOrEqual(0.9);
});

test('la perte de contexte WebGL explique et reprend', async ({ page }) => {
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
  await page.evaluate(() => {
    const canvas = document.getElementById('game') as HTMLCanvasElement;
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.restoreContext();
  });
  await expect(page.locator('.context-lost')).toBeHidden({ timeout: 15_000 });
  const resumed = await page.evaluate(() => (window as unknown as { __drGame: { paused: boolean } }).__drGame.paused);
  expect(resumed, 'la partie reprend après restauration').toBe(false);
});

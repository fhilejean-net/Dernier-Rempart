import { test, expect } from '@playwright/test';

/**
 * B4 — engrenages, soufflets et balistes existent comme instances, tournent
 * pendant deux secondes et tiennent le budget de draw calls.
 */
test('B4 — les pièces mécaniques tournent et respectent le budget', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/?debug=village');
  await page.waitForFunction(() => !!(window as unknown as { __drGame?: unknown }).__drGame);
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 120_000 });
  await page.waitForTimeout(800);

  const before = await page.evaluate(() => {
    const w = window as unknown as { __drMachines: () => Record<string, number> };
    return w.__drMachines();
  });
  expect(before.gears, 'des engrenages sur les moulins').toBeGreaterThan(0);
  expect(before.bellows, 'des soufflets sur la forge').toBeGreaterThan(0);
  expect(before.ballistae, 'des balistes').toBeGreaterThan(0);

  // The software renderer in CI draws slowly, so two wall seconds are not two
  // animation seconds. Poll until the renderer has advanced far enough: the
  // assertion is on the rotation itself, not on the frame rate.
  const state = () => page.evaluate(() => (window as unknown as { __drMachines: () => Record<string, number> }).__drMachines());
  await expect.poll(async () => Math.abs((await state()).gearAngle - before.gearAngle), { timeout: 45_000 }).toBeGreaterThan(0.5);
  await expect.poll(async () => Math.abs((await state()).bellowsScale - before.bellowsScale), { timeout: 45_000 }).toBeGreaterThan(0.02);
  await expect.poll(async () => Math.abs((await state()).ballistaYaw - before.ballistaYaw), { timeout: 45_000 }).toBeGreaterThan(0.05);

  // Aiming: put one enemy due south of the first ballista, then due east.
  const anchor = await page.evaluate(() => {
    const w = window as unknown as {
      __drGame: { enemies: unknown[]; spawnEnemy: (id: string, lane: number, elite: boolean) => void; paused: boolean };
      __drMachines: () => Record<string, number>;
    };
    const g = w.__drGame;
    const s = w.__drMachines();
    g.paused = true;
    g.enemies.length = 0;
    g.spawnEnemy('bandit', 0, false);
    const e = g.enemies[g.enemies.length - 1] as { x: number; y: number; spawnT: number; lane: number };
    e.x = s.ballistaX;
    e.y = s.ballistaZ + 220;
    e.spawnT = 0;
    e.lane = -1;
    return { ballistaX: s.ballistaX, ballistaZ: s.ballistaZ };
  });
  await expect.poll(async () => Math.abs((await state()).ballistaYaw), { timeout: 45_000 }).toBeLessThan(0.25);
  await page.evaluate(({ ballistaX, ballistaZ }) => {
    const e = (window as unknown as { __drGame: { enemies: { x: number; y: number }[] } }).__drGame.enemies[0];
    e.x = ballistaX + 220;
    e.y = ballistaZ;
  }, anchor);
  await expect.poll(async () => Math.abs((await state()).ballistaYaw - Math.PI / 2), { timeout: 45_000 }).toBeLessThan(0.25);

  const stats = await page.evaluate(() => (window as unknown as { __drMeasure: () => { calls: number; triangles: number } }).__drMeasure());
  expect(stats.calls, `${stats.calls} appels de dessin`).toBeLessThanOrEqual(150);
  expect(stats.triangles, `${stats.triangles} triangles`).toBeLessThanOrEqual(300_000);
});

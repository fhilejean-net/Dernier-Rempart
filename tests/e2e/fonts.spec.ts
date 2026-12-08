import { test, expect } from '@playwright/test';

/** B2 — les trois @font-face du jeu, vérifiées dans un vrai Chromium. */
test('B2 — les 3 polices atteignent l’état « loaded »', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?debug=1');
  await page.waitForFunction(() => {
    const w = window as unknown as { __drGame?: unknown; __drFonts?: unknown };
    return !!w.__drGame && !!w.__drFonts;
  });
  await page.waitForFunction(() => document.fonts.status === 'loaded', null, { timeout: 60_000 });

  const statuses = await page.evaluate(() => {
    const w = window as unknown as { __drFonts: () => { label: string; family: string; status: string; loaded: boolean }[] };
    return w.__drFonts();
  });
  expect(statuses).toHaveLength(3);
  for (const font of statuses) {
    expect(font.status, font.label).toBe('loaded');
    expect(font.loaded, font.label).toBe(true);
  }

  const usable = await page.evaluate(() => [
    document.fonts.check("16px 'Cinzel'"),
    document.fonts.check("16px 'Noto Sans'"),
    document.fonts.check("bold 16px 'Noto Sans'"),
  ]);
  expect(usable).toEqual([true, true, true]);

  // The ?debug=1 overlay shows the same three statuses to a human.
  await page.waitForFunction(() => document.getElementById('debug-fonts')?.dataset.status === 'loaded,loaded,loaded', null, { timeout: 20_000 });
  await expect(page.locator('#debug-fonts')).toContainText('Cinzel');
});

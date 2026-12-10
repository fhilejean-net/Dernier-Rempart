import { test, expect, type Page } from '@playwright/test';

/**
 * A3 — écran titre.
 *
 * `?skiptitle=1` et `navigator.webdriver` doivent garder le démarrage direct
 * des autres e2e ; `?title=1` force l'écran pour ces tests.
 */

async function bootGame(page: Page): Promise<void> {
  await page.goto('/?debug=1');
  await page.waitForFunction(() => !!(window as unknown as { __drGame?: unknown }).__drGame);
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 120_000 });
}

async function waitReady(page: Page): Promise<void> {
  await page.waitForSelector('#title-screen[data-ready="true"]', { timeout: 120_000 });
}

test('A3 — le titre charge, Continuer reprend la sauvegarde, Nouvelle partie demande confirmation', async ({ page }) => {
  test.setTimeout(180_000);
  await bootGame(page);
  // Give the save a recognisable state, then store it exactly like the game.
  const stored = await page.evaluate(() => {
    const g = (window as unknown as { __drGame: { paused: boolean; save: { coins: number; currentWave: number; createdAt: number; lastSeen: number } } }).__drGame;
    // Stop the live game before writing: the ambient coin drip next to the
    // hero would otherwise credit a few coins and autosave them between this
    // write and the reload, so the reloaded save would not be this one.
    g.paused = true;
    g.save.coins = 4321.5;
    g.save.currentWave = 3;
    // No offline production on the next load: we want the exact same save.
    g.save.lastSeen = Date.now() + 3_600_000;
    localStorage.setItem('dernier-rempart-save', JSON.stringify(g.save));
    return { coins: g.save.coins, createdAt: g.save.createdAt, wave: g.save.currentWave };
  });

  await page.goto('/?title=1');
  await waitReady(page);
  // Behind the title the world is paused: this is the exact save Continuer
  // must resume, before one simulated frame can pay loot or the ambient coin
  // drip. Measuring coins only after the click made the bound depend on how
  // many frames the runner drew in between: a slow CI frame legitimately paid
  // 14 drip coins and broke a "+10" bound that was never a rule.
  const loaded = await page.evaluate(() => {
    const g = (window as unknown as { __drGame: { paused: boolean; save: { coins: number } } }).__drGame;
    return { paused: g.paused, coins: g.save.coins };
  });
  expect(loaded.paused).toBe(true);
  expect(loaded.coins).toBe(stored.coins);
  await expect(page.locator('.title-name')).toHaveText('Dernier Rempart');
  const continueButton = page.locator('[data-title="continue"]');
  await expect(continueButton).toBeVisible();
  await continueButton.click();
  await expect(page.locator('#title-screen')).toHaveCount(0);
  const resumed = await page.evaluate(() => {
    const g = (window as unknown as { __drGame: { paused: boolean; save: { coins: number; currentWave: number; createdAt: number } } }).__drGame;
    g.paused = true;
    return { coins: g.save.coins, wave: g.save.currentWave, createdAt: g.save.createdAt };
  });
  // Exact identity, not a fresh save: same creation stamp and same wave. The
  // exact coin balance was checked above, while the world was still paused;
  // after Continue the live economy may only add to it, never reset it.
  expect(resumed.createdAt).toBe(stored.createdAt);
  expect(resumed.wave).toBe(stored.wave);
  expect(resumed.coins).toBeGreaterThanOrEqual(loaded.coins);

  // A new game must never wipe the save without an explicit confirmation.
  await page.goto('/?title=1');
  await waitReady(page);
  await page.locator('[data-title="new"]').click();
  await expect(page.locator('.title-sheet')).toContainText('sera effacé');
  await page.locator('[data-confirm="no"]').click();
  await expect(page.locator('.title-sheet')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('dernier-rempart-save'))).not.toBeNull();

  // Settings and credits are real panels.
  await page.locator('[data-title="settings"]').click();
  await expect(page.locator('.title-sheet')).toContainText('Réglages');
  await page.locator('.title-close').click();
  await page.locator('[data-title="credits"]').click();
  await expect(page.locator('.title-sheet')).toContainText('Crédits');
});

test('A3 — sans sauvegarde, pas de Continuer ; le chargement du titre arrive en ≤ 6 s en 4G', async ({ browser, browserName }) => {
  // Network.emulateNetworkConditions is a Chromium CDP feature: the 4G goal is
  // measured on the real Chromium gate, not approximated on WebKit.
  test.skip(browserName !== 'chromium', '4G émulée via CDP Chromium');
  test.setTimeout(120_000);
  // A brand-new context: no save can leak in from the other tests.
  const context = await browser.newContext();
  const page = await context.newPage();
  const client = await context.newCDPSession(page);
  await client.send('Network.enable');
  // Emulated 4G: 150 ms RTT, 1.6 Mbit/s down.
  await client.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  const started = Date.now();
  await page.goto('/?title=1', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#title-screen', { timeout: 30_000 });
  await expect(page.locator('[data-title="continue"]')).toHaveCount(0);
  const elapsed = Date.now() - started;
  expect(elapsed, `écran titre après ${elapsed} ms en 4G`).toBeLessThan(6000);
  // The progress bar is wired to real asset bytes, not a timer.
  await page.waitForFunction(() => {
    const el = document.getElementById('title-screen');
    return !!el && Number(el.dataset.progress ?? 0) > 0;
  }, null, { timeout: 30_000 });
  await context.close();
});

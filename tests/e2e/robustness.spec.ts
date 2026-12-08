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

/**
 * I4 — la pause est un gel strict, pas une simple disparition du HUD.
 *
 * En pleine vague, Échap ouvre le menu : pendant 5 s de temps réel (la boucle
 * de rendu continue de tourner), aucune position, aucun PV, aucune pièce ne
 * bouge. La reprise affiche le décompte de 3 s, et le monde reste figé pendant
 * ce décompte puis repart.
 */
test('pause : 5 s strictement figées en pleine vague, menu et décompte de 3 s', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  await page.waitForFunction(() => !!window.dernierRempart, undefined, { timeout: 120_000 });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 120_000 });

  const snapshot = () =>
    page.evaluate(() => {
      const g = window.dernierRempart.game;
      return JSON.stringify({
        phase: g.phase,
        wave: g.wave,
        kills: g.save.stats.kills,
        coins: g.save.coins,
        hero: [g.hero.x, g.hero.y],
        enemies: g.enemies.map((e) => [e.x, e.y, e.hp]),
      });
    });

  await page.evaluate(() => {
    const g = window.dernierRempart.game;
    g.save.coins = 500;
    g.startWave();
    for (let i = 0; i < 200 && g.enemies.length === 0; i++) g.update(0.05);
    // Let a few bodies walk in so the freeze is measured on a living field.
    for (let i = 0; i < 40; i++) g.update(0.05);
  });
  // The player's own gesture: the HUD's menu button, not a synthetic key.
  await page.locator('#btn-menu').click();
  await page.waitForFunction(() => window.dernierRempart.game.paused === true, undefined, { timeout: 5000 });
  expect(await page.evaluate(() => window.dernierRempart.ui.modalKind), 'le menu de pause est ouvert').toBe('pause');
  await page.screenshot({ path: 'test-results/pause-menu.png' });
  // Reference taken once the freeze is in force: a keypress takes a few
  // frames to arrive, and comparing against a pre-pause snapshot would measure
  // that latency instead of the pause.
  const frozen = await snapshot();

  await page.waitForTimeout(5000);
  expect(await snapshot(), 'rien ne bouge pendant 5 s réelles').toBe(frozen);

  // Resume: the three-second countdown must keep the world frozen too. The
  // whole countdown is watched inside the page: a headless rAF catch-up can
  // consume several tenths of a second between two round trips, so sampling
  // from the test would miss part of it.
  // A real click on « Reprendre », not a direct call: the menu must close and
  // the countdown must be on screen, which is what the player actually sees.
  // The click and the read happen in the same synchronous step, so no frame
  // can consume the countdown between them.
  const counting = await page.evaluate(() => {
    (document.querySelector('[data-action="resume"]') as HTMLElement).click();
    return window.dernierRempart.game.resumeIn;
  });
  expect(counting, 'décompte de reprise en cours').toBeGreaterThan(1.5);
  const shown = page.locator('.resume-count');
  await shown.waitFor({ state: 'visible', timeout: 5000 });
  expect(await shown.textContent(), 'le décompte affiche un chiffre').toMatch(/^[123]$/);
  await page.screenshot({ path: 'test-results/pause-countdown.png' });

  const resume = await page.evaluate(async () => {
    const g = window.dernierRempart.game;
    const snap = () =>
      JSON.stringify({
        phase: g.phase,
        wave: g.wave,
        kills: g.save.stats.kills,
        coins: g.save.coins,
        hero: [g.hero.x, g.hero.y],
        enemies: g.enemies.map((e) => [e.x, e.y, e.hp]),
      });
    const before = snap();
    let movedWhileCounting = false;
    let movedAfter = false;
    const t0 = performance.now();
    while (performance.now() - t0 < 6000) {
      await new Promise((r) => setTimeout(r, 50));
      const now = snap();
      if (now !== before) {
        if (g.resumeIn > 0) movedWhileCounting = true;
        else movedAfter = true;
      }
      if (movedAfter) break;
    }
    return { movedWhileCounting, movedAfter };
  });
  expect(resume.movedWhileCounting, 'figé pendant le décompte').toBe(false);
  expect(resume.movedAfter, 'le monde repart après le décompte').toBe(true);
});

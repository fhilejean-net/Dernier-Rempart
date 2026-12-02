import { test, expect } from '@playwright/test';

/**
 * B2 — le héros est un adulte droit, armé, à l'échelle.
 *
 * Les mesures viennent du modèle réellement chargé (os + boîte englobante),
 * pas de constantes : un mauvais habillage, un membre tordu ou une arme
 * détachée fait échouer le test.
 */
test('héros adulte : proportions, verticalité, pieds, arme, course', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 900, height: 900 });
  await page.goto('/?debug=1');
  await page.waitForFunction(() => {
    const w = window as unknown as { __drGame?: unknown; __drHero?: unknown };
    return !!w.__drGame && !!w.__drHero;
  });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 90_000 });
  await page.waitForTimeout(1200);

  const metrics = await page.evaluate(async () => {
    const w = window as unknown as {
      __drGame: {
        paused: boolean;
        hero: { x: number; y: number; facing: number; moving: boolean; hp: number; maxHp: number; anim: number; hitFlash: number };
      };
      __drHero: () => Record<string, number | string>;
    };
    const g = w.__drGame;
    g.paused = true;
    const hero = g.hero;
    hero.facing = 0;
    hero.moving = false;
    hero.hp = hero.maxHp;
    hero.anim = 0;
    hero.hitFlash = 0;
    await new Promise((r) => setTimeout(r, 350));
    const idle = w.__drHero();
    return { idle };
  });

  // Une vraie course : le clavier met à jour la vitesse, le clip et le
  // time scale comme en jeu (le forcer à la main ne prouverait rien).
  await page.evaluate(() => {
    (window as unknown as { __drGame: { paused: boolean } }).__drGame.paused = false;
  });
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(700);
  const run = await page.evaluate(() => (window as unknown as { __drHero: () => Record<string, number | string> }).__drHero());
  await page.keyboard.up('KeyD');

  const idle = metrics.idle as Record<string, number>;

  // Au moins 5 têtes : l'ancien chibi KayKit plafonnait à 3,5.
  expect(idle.heads).toBeGreaterThanOrEqual(5);
  expect(idle.heads).toBeLessThanOrEqual(8);
  // Colonne vertébrale à ≤ 3° de la verticale.
  expect(idle.uprightDeg).toBeLessThanOrEqual(3);
  // Pieds au sol : ± 1 cm réel (le héros fait 34 unités pour 1,81 m).
  expect(Math.abs(idle.feetY)).toBeLessThanOrEqual(0.35);
  // L'arme est dans la main, pas posée à côté.
  expect(idle.swordHand).toBeLessThanOrEqual(8);
  // Symétrie gauche/droite des mains.
  expect(idle.symmetry).toBeLessThanOrEqual(3);
  // La course utilise le clip de course, calé sur la vitesse.
  expect(run.clip).toBe('run');
  expect(run.runTimeScale).toBeGreaterThan(1.2);
});

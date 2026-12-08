import { expect, test } from '@playwright/test';

/**
 * C2 — les quatre états de dégâts sont quatre rendus différents, et un bâtiment
 * attaqué les traverse bien dans l'ordre.
 *
 * La galerie `?debug=gallery&view=damage` construit 3 types × 4 états ; on
 * compare les métriques réellement chargées (triangles restants, pièces
 * retirées, inclinaison, hauteur, matériau), pas des constantes.
 */

type DamageInfo = { label: string; triangles: number; scaleY: number; tilt: number; detail: boolean; color: string };

test('les quatre états de dégâts sont distincts', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/?debug=gallery&view=damage');
  await page.waitForFunction(() => !!(window as unknown as { __drDamage?: unknown }).__drDamage, undefined, {
    timeout: 120_000,
  });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 120_000 });
  await page.waitForTimeout(1500);
  const cells = (await page.evaluate(() =>
    (window as unknown as { __drDamage: () => DamageInfo[] }).__drDamage(),
  )) as DamageInfo[];
  expect(cells.length, 'cellules de la galerie').toBe(12);

  for (const type of ['archers', 'farm', 'tavern']) {
    const states = cells.filter((cell) => cell.label.startsWith(`${type}:`));
    expect(states.length, `états de ${type}`).toBe(4);
    const signatures = new Set(states.map((s) => `${s.triangles}|${s.scaleY}|${s.tilt}|${s.detail}|${s.color}`));
    expect(signatures.size, `${type} doit rendre 4 états distincts : ${JSON.stringify(states)}`).toBe(4);

    const intact = states.find((s) => s.label.endsWith(':intact'))!;
    const damaged = states.find((s) => s.label.endsWith(':damaged'))!;
    const critical = states.find((s) => s.label.endsWith(':critical'))!;
    const ruin = states.find((s) => s.label.endsWith(':ruin'))!;

    // Not a tint: attachments really disappear, the silhouette leans and drops.
    expect(intact.detail, 'intact garde ses annexes').toBe(true);
    expect(critical.detail, 'critique perd ses annexes').toBe(false);
    expect(ruin.detail, 'ruine perd ses annexes').toBe(false);
    // Critique = structure seule ; la ruine garde la structure basse et y
    // ajoute des décombres, donc elle a plus de géométrie que le critique.
    expect(ruin.triangles, 'la ruine ajoute des décombres').toBeGreaterThan(critical.triangles);
    expect(critical.triangles, 'le critique a perdu ses annexes').toBeLessThan(intact.triangles);
    expect(ruin.scaleY, 'la ruine est basse').toBeLessThan(critical.scaleY);
    expect(Math.abs(ruin.tilt), 'la ruine penche').toBeGreaterThan(Math.abs(damaged.tilt));
    expect(intact.color, 'intact garde l’atlas').not.toBe(ruin.color);
    expect(damaged.color, 'abîmé et intact diffèrent').not.toBe(intact.color);
  }

  // A1 — the contact sheet goes to the CI artifact, never to git.
  await page.screenshot({ path: 'test-results/damage-states-contact-sheet.png', fullPage: true });
});

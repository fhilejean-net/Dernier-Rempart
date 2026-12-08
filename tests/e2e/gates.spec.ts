import { test, expect } from '@playwright/test';

/**
 * A1 — les portes se traversent aux vraies touches.
 *
 * Pas de bot, pas de téléportation en cours de marche : le héros est posé
 * devant une porte, puis le test enfonce de vraies touches et vérifie qu'il
 * sort, puis qu'il rentre. Les trois viewports demandés passent dans ce seul
 * test, sur la même page : un redimensionnement ne doit pas coincer le roi.
 */

type Point = { x: number; y: number };
type Door = { name: string; inside: Point; outside: Point; axis: Point };

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
  { width: 2576, height: 973 },
];

/** The two keys whose 8-way vector is closest to a world direction. */
function keysFor(from: Point, to: Point): string[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let best: string[] = [];
  let bestDot = -Infinity;
  for (const [name, kx, ky] of [
    ['N', 0, -1],
    ['NE', 1, -1],
    ['E', 1, 0],
    ['SE', 1, 1],
    ['S', 0, 1],
    ['SW', -1, 1],
    ['W', -1, 0],
    ['NW', -1, -1],
  ] as const) {
    const len = Math.hypot(kx, ky);
    const dot = (dx * kx + dy * ky) / len;
    if (dot > bestDot) {
      bestDot = dot;
      best = name.split('').map((letter) => ({ N: 'KeyW', E: 'KeyD', S: 'KeyS', W: 'KeyA' })[letter] as string);
    }
  }
  return best;
}

/** Signed distance along the doorway axis, from the inside point. */
function along(point: Point, door: Door): number {
  return (point.x - door.inside.x) * door.axis.x + (point.y - door.inside.y) * door.axis.y;
}

async function hero(page: import('@playwright/test').Page): Promise<Point> {
  return page.evaluate(() => {
    const g = (window as unknown as { __drGame: { hero: { x: number; y: number } } }).__drGame;
    return { x: g.hero.x, y: g.hero.y };
  });
}

/** Hold real keys until the hero crossed, or give up. The software renderer
 * in CI can draw at ~1 fps, so a fixed hold would be a frame-rate test. */
async function holdUntil(
  page: import('@playwright/test').Page,
  keys: string[],
  done: (p: Point) => boolean,
  maxMs = 9000,
): Promise<void> {
  for (const key of keys) await page.keyboard.down(key);
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    if (done(await hero(page))) break;
    await page.waitForTimeout(350);
  }
  for (const key of keys) await page.keyboard.up(key);
  await page.waitForTimeout(200);
}

test('A1 — sortir et rentrer par chaque porte, au clavier, en 3 viewports', async ({ page }) => {
  test.setTimeout(420_000);
  await page.goto('/?debug=1&norender=1');
  await page.waitForFunction(() => {
    const w = window as unknown as { __drGame?: unknown; __drDoors?: unknown };
    return !!w.__drGame && !!w.__drDoors;
  });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 120_000 });
  await page.waitForTimeout(600);

  const geometry = await page.evaluate(() => {
    const w = window as unknown as {
      __drDoors: () => {
        bailey: { angle: number; wall: number; clear: number; inside: Point; outside: Point }[];
        training: { gate: Point; inside: Point; outside: Point };
        pit: { gate: Point; inside: Point; outside: Point };
      };
    };
    return w.__drDoors();
  });
  const makeDoor = (name: string, d: { inside: Point; outside: Point }): Door => {
    const dx = d.outside.x - d.inside.x;
    const dy = d.outside.y - d.inside.y;
    const len = Math.hypot(dx, dy) || 1;
    return { name, inside: d.inside, outside: d.outside, axis: { x: dx / len, y: dy / len } };
  };
  const doors: Door[] = [
    ...geometry.bailey.map((gate, i) => makeDoor(`enceinte ${i + 1}`, gate)),
    makeDoor('camp d’entraînement', geometry.training),
    makeDoor('arène', geometry.pit),
  ];

  // The unit test owns the 2.5-diameter rule; this one records the same gap
  // so a regression in the visible piers fails here too.
  for (const gate of geometry.bailey) expect(gate.clear).toBeGreaterThanOrEqual(60);

  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(500);
    for (const door of doors) {
      await page.evaluate(
        (d: Door) => {
          const w = window as unknown as {
            __drGame: {
              paused: boolean;
              phase: string;
              prepLeft: number;
              enemies: unknown[];
              zones: { training: { active: boolean }; pit: { active: boolean; countdown: number } };
            };
            __drHeroAt: (x: number, y: number) => void;
          };
          const g = w.__drGame;
          g.paused = false;
          g.phase = 'prep';
          g.prepLeft = 999;
          g.enemies.length = 0;
          g.zones.training.active = false;
          g.zones.pit.active = false;
          g.zones.pit.countdown = 0;
          w.__drHeroAt(d.inside.x, d.inside.y);
        },
        door,
      );

      await holdUntil(page, keysFor(door.inside, door.outside), (p) => along(p, door) > 70);
      const out = await hero(page);
      expect(along(out, door), `${door.name}, ${viewport.width}×${viewport.height} : sortie bloquée`).toBeGreaterThan(70);

      // Back to just outside the stones, then walk in: the point of the
      // return trip is the doorway itself, not the long walk from the road.
      await page.evaluate(
        (d: Door) => {
          (window as unknown as { __drHeroAt: (x: number, y: number) => void }).__drHeroAt(
            d.inside.x + d.axis.x * 90,
            d.inside.y + d.axis.y * 90,
          );
        },
        door,
      );
      await holdUntil(page, keysFor(door.outside, door.inside), (p) => along(p, door) < 30, 6000);
      const back = await hero(page);
      expect(along(back, door), `${door.name}, ${viewport.width}×${viewport.height} : retour bloqué`).toBeLessThan(30);
    }
  }
});

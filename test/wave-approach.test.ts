import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../src/data/enemies';
import { approachLanes, gateRadius } from '../src/data/lanes';
import { spawnDepthFor, visibleGroundRadius } from '../src/data/spawn-visibility';
import { openingPace } from '../src/game/waves';
import { makeGame } from './helpers/game';

/**
 * A2 — the first enemy must stay in view for a readable time before it can
 * reach the wall. Measured with the real road, the real walk speed and the
 * reference 1280×720 camera at zoom 1 (the viewport the balance gate uses).
 *
 * The hero walking out only makes the enemy visible *earlier*, so the fixed
 * keep camera used here is the conservative case for the minimum.
 */
const REFERENCE = { width: 1280, height: 720, zoom: 1 };

function visibleWalk(wave: number): number {
  const { game } = makeGame();
  const lane = approachLanes(game.worldSize, game.keepX, game.keepY, game.save.dungeon)[0];
  const radius = visibleGroundRadius(REFERENCE.width, REFERENCE.height, REFERENCE.zoom);
  let inside = 0;
  for (let i = 1; i < lane.points.length; i++) {
    const a = lane.points[i - 1];
    const b = lane.points[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    const ra = Math.hypot(a.x - game.keepX, a.y - game.keepY);
    const rb = Math.hypot(b.x - game.keepX, b.y - game.keepY);
    if (rb <= radius) inside += seg;
    else if (ra < radius) inside += seg * ((radius - ra) / (rb - ra));
  }
  return inside / (ENEMIES.bandit.speed * openingPace(wave));
}

describe('A2 — l’approche de la vague 1 reste lisible', () => {
  it('le premier ennemi reste visible ≥ 20 s en vague 1, ≥ 15 s en vagues 2 et 3', () => {
    const wave1 = visibleWalk(1);
    const wave2 = visibleWalk(2);
    const wave3 = visibleWalk(3);
    expect(wave1, `vague 1 : ${wave1.toFixed(1)} s visibles`).toBeGreaterThanOrEqual(20);
    expect(wave2, `vague 2 : ${wave2.toFixed(1)} s visibles`).toBeGreaterThanOrEqual(15);
    expect(wave3, `vague 3 : ${wave3.toFixed(1)} s visibles`).toBeGreaterThanOrEqual(15);
    // The tuning asked for by the brief, measured: 20.8 / 15.9 / 15.0 s.
    expect(wave1).toBeLessThan(23);
    expect(wave2).toBeLessThan(18);
    expect(wave3).toBeLessThan(17);
  });

  it('les ennemis naissent toujours hors du champ de vision', () => {
    const { game } = makeGame();
    const depth = spawnDepthFor(game.worldSize, game.save.dungeon);
    const radius = visibleGroundRadius(REFERENCE.width, REFERENCE.height, REFERENCE.zoom);
    expect(depth).toBeGreaterThan(radius);
    // The gap the player actually sees is the road from the visibility circle
    // to the gate, and it must be a real part of the lane.
    const lanes = approachLanes(game.worldSize, game.keepX, game.keepY, game.save.dungeon);
    expect(lanes.length).toBe(4);
    const gate = gateRadius(game.worldSize, game.save.dungeon);
    const lane = lanes[0];
    const end = lane.points[lane.points.length - 1];
    expect(Math.hypot(end.x - game.keepX, end.y - game.keepY)).toBeLessThanOrEqual(gate + 1);
  });
});

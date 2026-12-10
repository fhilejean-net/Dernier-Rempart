import { describe, expect, it } from 'vitest';
import { gateRadius } from '../src/data/lanes';
import { spawnRingDistance, terrainHalfExtent } from '../src/data/spawn-visibility';
import { updateWorld } from '../src/game/world';
import { makeGame } from './helpers/game';

/**
 * I2 — the spawn ring is only real if the simulation lets an enemy stand on
 * it. The first version placed the roads at ~2 400 u but kept the enemy clamp
 * at the village edge (`-60 … worldSize + 60`, ~1 660 u): the very first
 * update teleported every body onto the map's corner, ~1 150 u from the keep,
 * inside the frame on a wide screen. The pure projection test could not see
 * it because it never ran a frame; this one does.
 */
describe('I2 — le point d’apparition survit à une frame de simulation', () => {
  it('les bornes du monde contiennent toute la bague d’apparition', () => {
    const { game } = makeGame();
    const gate = gateRadius(game.worldSize, game.save.dungeon);
    const ring = spawnRingDistance(gate);
    expect(terrainHalfExtent(gate)).toBeGreaterThan(ring);
  });

  it('après une frame, aucun ennemi n’a été ramené vers le village', () => {
    const { game } = makeGame();
    // Wave 2+ musters at the far camp; the opening scouts use the tree line on
    // purpose (they step out of the forest the king can no longer enter).
    game.wave = 2;
    const gate = gateRadius(game.worldSize, game.save.dungeon);
    const ring = spawnRingDistance(gate);
    game.enemies.length = 0;
    for (let lane = 0; lane < 4; lane++) game.spawnEnemy('bandit', lane, false);
    expect(game.enemies.length).toBe(4);

    const spawned = game.enemies.map((e) => Math.hypot(e.x - game.keepX, e.y - game.keepY));
    for (const [i, d] of spawned.entries()) {
      expect(d, `route ${i} : apparition à ${d.toFixed(0)} u`).toBeGreaterThanOrEqual(ring * 0.98);
    }

    updateWorld(game, 1 / 60);

    for (const [i, enemy] of game.enemies.entries()) {
      const d = Math.hypot(enemy.x - game.keepX, enemy.y - game.keepY);
      // One frame at ~58 u/s moves an enemy by less than a unit. Anything near
      // the village edge means the clamp fired and the spawn was a lie.
      expect(d, `route ${i} : ${d.toFixed(0)} u après une frame`).toBeGreaterThanOrEqual(ring * 0.97);
      expect(Math.abs(d - spawned[i]), `route ${i} : saut de ${(d - spawned[i]).toFixed(0)} u`).toBeLessThan(20);
    }
  });

  it('la bague est hors du village : un spawn ne peut pas être dans la cour', () => {
    const { game } = makeGame();
    const ring = spawnRingDistance(gateRadius(game.worldSize, game.save.dungeon));
    // The village half-diagonal is the furthest a keep-centred point inside
    // the palisade can be; the ring has to be well beyond it.
    const village = Math.hypot(game.worldSize / 2, game.worldSize / 2);
    expect(ring).toBeGreaterThan(village);
  });
});

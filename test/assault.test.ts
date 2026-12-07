import { describe, expect, it } from 'vitest';
import { approachLanes, gateRadius } from '../src/data/lanes';
import { makeGame } from './helpers/game';

describe('E8 — répartition de l’assaut', () => {
  it('30 ennemis sur une route bloquée : ≥70 % atteignent la porte en <60 s, pas de file >8 immobile >3 s', () => {
    const { game } = makeGame();
    game.wave = 12;
    game.phase = 'wave';
    game.plan.total = 999;
    game.spawnedTotal = 999;
    game.spawnIndex = 999;
    game.spawnQueue = [];
    game.donjonHp = 1e9;
    game.donjonMax = 1e9;
    // The hero watches from far away: this test is about the road, not combat.
    game.hero.x = game.keepX;
    game.hero.y = game.keepY;

    const lanes = approachLanes(game.worldSize, game.keepX, game.keepY, game.save.dungeon);
    const lane = lanes[0];
    const gate = gateRadius(game.worldSize, game.save.dungeon);
    // Put a real wall across the middle of the road: the exact situation the
    // player hit (a building parked on the invasion road).
    const slot = game.slots[0];
    const mid = lane.points[Math.max(1, Math.floor(lane.points.length * 0.55))];
    slot.x = mid.x;
    slot.y = mid.y;
    slot.building = { type: 'wall', tier: 1, hp: 500000, maxHp: 500000 } as never;

    for (let i = 0; i < 30; i++) game.spawnEnemy('bandit', 0, false);
    expect(game.enemies.length).toBe(30);

    const reached = new Set<number>();
    const history = new Map<number, { x: number; y: number }>();
    // Continuous immobility, not a 3 s spot check: a queue that forms and
    // dissolves between samples must still be caught.
    const staticFor = new Map<number, number>();
    let maxStaticCluster = 0;
    const dt = 0.05;

    // I2 moved the roads out to the spawn ring: the road alone is 2 420 u,
    // i.e. ~42 s at the bandit's 58 u/s (27 s with the off-screen march). The
    // old 40 s window was measured against a spawn clamped to the village
    // edge and can no longer be walked by anyone. 60 s keeps the intent — most
    // of the horde gets past a wall parked on the road, no permanent jam.
    const frames = Math.round(60 / dt);
    for (let i = 0; i < frames; i++) {
      game.update(dt);
      const cells = new Map<string, number>();
      for (const e of game.enemies) {
        if (!e.alive || e.pit) continue;
        const keepD = Math.hypot(e.x - game.keepX, e.y - game.keepY);
        // The target is the bailey itself: reaching the gate is counted,
        // attacking the blocker alone is not enough.
        if (keepD <= gate + 70) reached.add(e.id);
        const previous = history.get(e.id);
        history.set(e.id, { x: e.x, y: e.y });
        const moved = previous ? Math.hypot(e.x - previous.x, e.y - previous.y) : Infinity;
        const still = moved > 2 ? 0 : (staticFor.get(e.id) ?? 0) + dt;
        staticFor.set(e.id, still);
        if (still >= 3) {
          const key = `${Math.round(e.x / 40)}:${Math.round(e.y / 40)}`;
          cells.set(key, (cells.get(key) ?? 0) + 1);
        }
      }
      for (const count of cells.values()) maxStaticCluster = Math.max(maxStaticCluster, count);
    }

    const ratio = reached.size / 30;
    expect(ratio, `${reached.size}/30 atteignent la porte`).toBeGreaterThanOrEqual(0.7);
    expect(maxStaticCluster, 'file immobile > 8').toBeLessThanOrEqual(8);
  });
});

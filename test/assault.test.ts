import { describe, expect, it } from 'vitest';
import { approachLanes, gateRadius } from '../src/data/lanes';
import { baileyGates, baileyWallRadius } from '../src/data/bailey';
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

  it('60 ennemis bousculés devant la porte de droite finissent tous par entrer (vague non bloquée)', () => {
    const { game } = makeGame();
    game.wave = 1;
    game.phase = 'wave';
    game.donjonHp = 1e9;
    game.donjonMax = 1e9;
    // The hero watches from a corner: no kill, no level-up pause.
    game.hero.x = 40;
    game.hero.y = 40;
    game.hero.hp = 1e9;
    game.hero.maxHp = 1e9;
    const lanes = approachLanes(game.worldSize, game.keepX, game.keepY, game.save.dungeon);
    // Lanes 0 (east) and 3 (west merge) share the same right-hand gate.
    for (let i = 0; i < 60; i++) {
      const laneIndex = i % 2 === 0 ? 0 : 3;
      game.spawnEnemy('bandit', laneIndex, false);
      const e = game.enemies[game.enemies.length - 1];
      const lane = lanes[laneIndex];
      e.lane = laneIndex;
      e.laneStep = lane.points.length - 2;
      const gateNode = lane.points[e.laneStep];
      const doorNode = lane.points[e.laneStep + 1];
      const len = Math.hypot(doorNode.x - gateNode.x, doorNode.y - gateNode.y) || 1;
      const ux = (doorNode.x - gateNode.x) / len;
      const uy = (doorNode.y - gateNode.y) / len;
      // Outside the wall, beside the doorway axis, 34 u before the gate node.
      const off = ((i % 5) - 2) * 20 + (laneIndex === 0 ? 6 : -6);
      e.x = gateNode.x - ux * 34 - uy * off;
      e.y = gateNode.y - uy * 34 + ux * off;
      e.laneStuck = 0;
    }
    expect(game.enemies.length).toBe(60);
    const dt = 0.05;
    const stillFor = new Map<number, number>();
    let worstOutsideStill = 0;
    for (let frame = 0; frame < Math.round(10 / dt); frame++) {
      game.paused = false;
      game.update(dt);
      game.phase = 'wave';
      for (const e of game.enemies) {
        if (!e.alive) continue;
        const dx = e.x - game.keepX;
        const dy = e.y - game.keepY;
        const r = Math.hypot(dx, dy);
        const wall = baileyWallRadius(Math.atan2(dy, dx), game.worldSize, game.save.dungeon);
        const prev = stillFor.get(e.id) ?? 0;
        const still = r > wall + 2 ? prev + dt : 0;
        stillFor.set(e.id, still);
        worstOutsideStill = Math.max(worstOutsideStill, still);
      }
    }
    const outside = game.enemies.filter((e) => {
      if (!e.alive) return false;
      const dx = e.x - game.keepX;
      const dy = e.y - game.keepY;
      return Math.hypot(dx, dy) > baileyWallRadius(Math.atan2(dy, dx), game.worldSize, game.save.dungeon) + 2;
    });
    expect(outside.length, 'des ennemis restent coincés dehors').toBe(0);
    expect(worstOutsideStill, 'un ennemi reste immobile hors du mur').toBeLessThan(4);
  });

  it('un ennemi sans route coincé dehors près d’une porte rentre par la porte, sans frapper le Donjon à travers le mur', () => {
    const { game } = makeGame();
    // Wave 4+: the Donjon can be damaged (it is immune before wave 4).
    game.wave = 5;
    game.phase = 'wave';
    game.donjonHp = 1e9;
    game.donjonMax = 1e9;
    // The hero watches from a corner: no kill, no level-up pause.
    game.hero.x = 40;
    game.hero.y = 40;
    game.hero.hp = 1e9;
    game.hero.maxHp = 1e9;
    const w = { worldSize: game.worldSize, keepX: game.keepX, keepY: game.keepY, dungeon: game.save.dungeon };
    const gate = baileyGates(w)[0];
    game.spawnEnemy('bandit', 0, false);
    const e = game.enemies[game.enemies.length - 1];
    // Knocked off its lane (summon, charge, old save): no road left.
    e.lane = -1;
    e.laneStep = 0;
    const bearing = gate + 0.16;
    const wall = baileyWallRadius(bearing, w.worldSize, w.dungeon);
    e.x = w.keepX + Math.cos(bearing) * (wall + 70);
    e.y = w.keepY + Math.sin(bearing) * (wall + 70);
    const isOutside = () => {
      const dx = e.x - game.keepX;
      const dy = e.y - game.keepY;
      return Math.hypot(dx, dy) > baileyWallRadius(Math.atan2(dy, dx), w.worldSize, w.dungeon) + 2;
    };
    expect(isOutside(), 'l’ennemi commence dehors, à côté de la porte').toBe(true);
    const dt = 0.05;
    for (let frame = 0; frame < Math.round(15 / dt); frame++) {
      const hpBefore = game.donjonHp;
      game.paused = false;
      game.update(dt);
      game.phase = 'wave';
      if (isOutside()) expect(game.donjonHp, 'dégâts au Donjon à travers le mur').toBe(hpBefore);
    }
    expect(isOutside(), 'l’ennemi reste coincé dehors').toBe(false);
    expect(game.donjonHp, 'l’ennemi a atteint le Donjon').toBeLessThan(1e9);
  });
});

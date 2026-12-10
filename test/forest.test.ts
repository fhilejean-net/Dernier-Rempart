import { describe, expect, it } from 'vitest';
import { forestInnerRadius, forestLanes, insideForest, resolveForestMove } from '../src/data/forest';

/**
 * The tree belt is the edge of the playable field. A road cut through it is a
 * clearing for the horde, never a corridor for the king: walking toward the
 * spawn, on a road or not, stops at the tree line.
 */
const WORLD = { worldSize: 1220, keepX: 700, keepY: 600, dungeon: 1 };
const CENTER = { x: WORLD.worldSize / 2, y: WORLD.worldSize / 2 };

function distanceFromCentre(x: number, y: number): number {
  return Math.hypot(x - CENTER.x, y - CENTER.y);
}

describe('forêt — limite du terrain', () => {
  it('la trouée de la route reste ouverte à la horde', () => {
    const lane = forestLanes(WORLD)[0];
    const spawn = lane.points[0];
    expect(insideForest(spawn.x, spawn.y, WORLD, true), 'la trouée reste ouverte à la horde').toBe(false);
    expect(insideForest(spawn.x, spawn.y, WORLD, false), 'le couvert forestier entoure la route').toBe(true);
  });

  it('le joueur qui marche vers le spawn est arrêté à la lisière, route comprise', () => {
    const spawn = forestLanes(WORLD)[0].points[0];
    let x = WORLD.keepX;
    let y = WORLD.keepY;
    for (let step = 0; step < 900; step++) {
      const prevX = x;
      const prevY = y;
      const dx = spawn.x - x;
      const dy = spawn.y - y;
      const length = Math.hypot(dx, dy) || 1;
      const next = resolveForestMove(x + (dx / length) * 8, y + (dy / length) * 8, prevX, prevY, WORLD, 12);
      x = next.x;
      y = next.y;
    }
    const inner = forestInnerRadius(WORLD);
    expect(distanceFromCentre(x, y), 'le joueur reste du bon côté des arbres').toBeLessThanOrEqual(inner + 0.5);
    expect(Math.hypot(x - spawn.x, y - spawn.y), 'il n’atteint jamais le spawn').toBeGreaterThan(200);
  });
});

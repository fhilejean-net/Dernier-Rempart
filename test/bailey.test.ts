import { describe, expect, it } from 'vitest';
import { baileyGates, baileyWallRadius, isBaileyGate, resolveBailey, type BaileyWorld } from '../src/data/bailey';
import { gateRadius } from '../src/data/lanes';
import { makeGame } from './helpers/game';

function world(): BaileyWorld {
  const { game } = makeGame();
  return { worldSize: game.worldSize, keepX: game.keepX, keepY: game.keepY, dungeon: game.save.dungeon };
}

describe('G — l’enceinte est un mur, pas un décor', () => {
  it('la silhouette de collision est exactement celle du rempart', () => {
    const w = world();
    // The renderer calls the same pure function: a regular octagon whose
    // apothem is gateRadius(level), plus the ±1.8 % organic wobble.
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const radius = baileyWallRadius(angle, w.worldSize, w.dungeon);
      const apothem = (w.worldSize / 2) * (0.585 + w.dungeon * 0.0125);
      expect(radius).toBeGreaterThan(apothem * 0.95);
      expect(radius).toBeLessThan(apothem * 1.12);
    }
  });

  it('un combattant ne peut pas sortir en traversant un pan de mur', () => {
    const w = world();
    const gates = baileyGates(w);
    // A bearing far from every gate.
    let angle = 0;
    for (let i = 0; i < 360; i++) {
      const candidate = (i / 360) * Math.PI * 2;
      if (!isBaileyGate(candidate, gates, w.dungeon)) {
        angle = candidate;
        break;
      }
    }
    const wall = baileyWallRadius(angle, w.worldSize, w.dungeon);
    const inside = { x: w.keepX + Math.cos(angle) * (wall - 40), y: w.keepY + Math.sin(angle) * (wall - 40) };
    // A 200-unit step in one frame: no tunnelling.
    const outside = { x: w.keepX + Math.cos(angle) * (wall + 160), y: w.keepY + Math.sin(angle) * (wall + 160) };
    const resolved = resolveBailey(outside.x, outside.y, inside.x, inside.y, w, 12);
    const distance = Math.hypot(resolved.x - w.keepX, resolved.y - w.keepY);
    expect(distance).toBeLessThanOrEqual(wall - 12 + 0.001);
  });

  it('un combattant extérieur reste dehors (pas d’entrée à travers la palissade)', () => {
    const w = world();
    const gates = baileyGates(w);
    let angle = 0;
    for (let i = 0; i < 360; i++) {
      const candidate = (i / 360) * Math.PI * 2;
      if (!isBaileyGate(candidate, gates, w.dungeon)) {
        angle = candidate;
        break;
      }
    }
    const wall = baileyWallRadius(angle, w.worldSize, w.dungeon);
    const outside = { x: w.keepX + Math.cos(angle) * (wall + 80), y: w.keepY + Math.sin(angle) * (wall + 80) };
    const deepInside = { x: w.keepX + Math.cos(angle) * (wall - 180), y: w.keepY + Math.sin(angle) * (wall - 180) };
    const resolved = resolveBailey(deepInside.x, deepInside.y, outside.x, outside.y, w, 10);
    const distance = Math.hypot(resolved.x - w.keepX, resolved.y - w.keepY);
    expect(distance).toBeGreaterThanOrEqual(wall + 10 - 0.001);
  });

  it('les deux zones restent hors de l’enceinte après une amélioration du Donjon', () => {
    const { game } = makeGame();
    game.zones.training.level = 3;
    game.save.flags.trainRooms = 3;
    game.save.dungeon = 8;
    game.initSlots();
    const gate = gateRadius(game.worldSize, game.save.dungeon);
    for (const zone of [game.zones.training, game.zones.pit]) {
      const distance = Math.hypot(zone.x - game.keepX, zone.y - game.keepY);
      expect(distance, `zone ${zone.x.toFixed(0)}/${zone.y.toFixed(0)}`).toBeGreaterThan(gate + 40);
    }
    // Progress survives the replot.
    expect(game.zones.training.level).toBe(3);
    expect(game.save.flags.trainRooms).toBe(3);
  });

  it('les quatre portes laissent passer tout le monde', () => {
    const w = world();
    const gates = baileyGates(w);
    expect(gates.length).toBeGreaterThanOrEqual(3);
    for (const gate of gates) {
      const wall = baileyWallRadius(gate, w.worldSize, w.dungeon);
      const outside = { x: w.keepX + Math.cos(gate) * (wall + 90), y: w.keepY + Math.sin(gate) * (wall + 90) };
      const inside = { x: w.keepX + Math.cos(gate) * (wall - 90), y: w.keepY + Math.sin(gate) * (wall - 90) };
      const entered = resolveBailey(inside.x, inside.y, outside.x, outside.y, w, 12);
      expect(Math.hypot(entered.x - inside.x, entered.y - inside.y), `porte ${gate.toFixed(2)}`).toBeLessThan(0.001);
      const left = resolveBailey(outside.x, outside.y, inside.x, inside.y, w, 12);
      expect(Math.hypot(left.x - outside.x, left.y - outside.y)).toBeLessThan(0.001);
    }
  });
});

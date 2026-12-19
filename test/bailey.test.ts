import { describe, expect, it } from 'vitest';
import {
  baileyGates,
  baileyWallRadius,
  isBaileyGate,
  nearestGateInsidePoint,
  outsideBailey,
  resolveBailey,
  resolveBaileyMove,
  type BaileyWorld,
} from '../src/data/bailey';
import { approachLanes, gateAngles, gateRadius } from '../src/data/lanes';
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

  it('les deux poternes des zones ouvrent le mur face au terrain d’entraînement et à la fosse', () => {
    const { game } = makeGame();
    const w: BaileyWorld = { worldSize: game.worldSize, keepX: game.keepX, keepY: game.keepY, dungeon: game.save.dungeon };
    const gates = baileyGates(w);
    const attack = gateAngles(approachLanes(w.worldSize, w.keepX, w.keepY, w.dungeon));
    // Three attack gates first (gate 0 = main gate), then one postern per zone.
    expect(gates.length).toBe(5);
    expect(gates.slice(0, 3)).toEqual(attack);
    const posterns = gates.slice(3);
    for (const [name, zone] of [['entraînement', game.zones.training], ['fosse', game.zones.pit]] as const) {
      const bearing = Math.atan2(zone.y - w.keepY, zone.x - w.keepX);
      const delta = (g: number) => Math.abs(Math.atan2(Math.sin(g - bearing), Math.cos(g - bearing)));
      const postern = posterns.find((g) => delta(g) < 0.01);
      expect(postern, `poterne alignée avec la zone ${name}`).toBeDefined();
      const wall = baileyWallRadius(bearing, w.worldSize, w.dungeon);
      const out = { x: w.keepX + Math.cos(bearing) * (wall + 80), y: w.keepY + Math.sin(bearing) * (wall + 80) };
      const inn = { x: w.keepX + Math.cos(bearing) * (wall - 80), y: w.keepY + Math.sin(bearing) * (wall - 80) };
      // On the postern ray the wall is open: the hero walks straight through.
      const entered = resolveBaileyMove(inn.x, inn.y, out.x, out.y, w, 12);
      expect(Math.hypot(entered.x - inn.x, entered.y - inn.y), `passage de la poterne ${name}`).toBeLessThan(0.001);
      // Beside the doorway, the same wall blocks and a lost fighter is routed
      // back to the nearest gate mouth (inside the bailey).
      const off = { x: w.keepX + Math.cos(bearing + 0.18) * (wall + 80), y: w.keepY + Math.sin(bearing + 0.18) * (wall + 80) };
      expect(outsideBailey(off.x, off.y, w)).toBe(true);
      expect(outsideBailey(inn.x, inn.y, w)).toBe(false);
      const mouth = nearestGateInsidePoint(off.x, off.y, w);
      expect(outsideBailey(mouth.x, mouth.y, w)).toBe(false);
    }
    for (const p of posterns) {
      for (const a of attack) {
        expect(Math.abs(Math.atan2(Math.sin(p - a), Math.cos(p - a))), 'poterne trop proche d’une porte d’attaque').toBeGreaterThanOrEqual(0.22 - 1e-9);
      }
    }
  });

  it('les cinq portes (trois portes d’attaque et deux poternes) laissent passer tout le monde', () => {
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

import { describe, expect, it } from 'vitest';
import { HERO_HEIGHT } from '../src/data/balance';
import {
  assistGateDirection,
  baileyGateClear,
  baileyGates,
  baileyWallRadius,
  resolveBaileyMove,
} from '../src/data/bailey';
import { updateHero } from '../src/game/world';
import { makeGame } from './helpers/game';

const DT = 1 / 60;
const BODY = 12;

function world() {
  const { game } = makeGame();
  return {
    worldSize: game.worldSize,
    keepX: game.keepX,
    keepY: game.keepY,
    dungeon: game.save.dungeon,
  };
}

/** Bearing in the middle of the widest stretch of solid wall (far from all gates). */
function solidWallBearing(gates: number[]): number {
  const tau = Math.PI * 2;
  const sorted = gates.map((g) => ((g % tau) + tau) % tau).sort((x, y) => x - y);
  let best = { gap: 0, mid: 0 };
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    const b = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + Math.PI * 2;
    const gap = b - a;
    if (gap > best.gap) best = { gap, mid: a + gap / 2 };
  }
  return Math.atan2(Math.sin(best.mid), Math.cos(best.mid));
}

/** Walk the hero for `seconds` with a fixed stick direction. */
function walk(game: ReturnType<typeof makeGame>['game'], x: number, y: number, ax: number, ay: number, seconds: number): void {
  game.hero.x = x;
  game.hero.y = y;
  game.hero.vx = 0;
  game.hero.vy = 0;
  game.downTimer = 0;
  game.gateBlocked = 0;
  game.input.axis = () => ({ x: ax, y: ay });
  for (let t = 0; t < seconds / DT; t++) updateHero(game, DT);
}

describe('A1 — chaque porte de l’enceinte se traverse', () => {
  it('la largeur libre de chaque porte fait au moins 2,5 diamètres de héros', () => {
    const gates = baileyGates(world());
    expect(gates.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < gates.length; i++) {
      expect(baileyGateClear(i), `porte ${i}`).toBeGreaterThanOrEqual(2.5 * BODY * 2);
    }
  });

  it('le héros sort et rentre par chaque porte, décalé de ± 0,8 H et à 45°', () => {
    const w = world();
    const gates = baileyGates(w);
    for (let i = 0; i < gates.length; i++) {
      const gate = gates[i];
      const ux = Math.cos(gate);
      const uy = Math.sin(gate);
      const perpX = -uy;
      const perpY = ux;
      const wall = baileyWallRadius(gate, w.worldSize, w.dungeon);
      for (const offsetSign of [-1, 1]) {
        const side = offsetSign * 0.8 * HERO_HEIGHT;
        const startR = wall - 46;
        const sx = w.keepX + ux * startR + perpX * side;
        const sy = w.keepY + uy * startR + perpY * side;
        // 45° off the outward radial, on the doorway side: a thumb push, not
        // a perfect line. The assist and the slide must bring him through.
        const turn = -offsetSign * (Math.PI / 4);
        const ax = Math.cos(gate + turn);
        const ay = Math.sin(gate + turn);
        const { game } = makeGame();
        walk(game, sx, sy, ax, ay, 4);
        const dx = game.hero.x - w.keepX;
        const dy = game.hero.y - w.keepY;
        const r = Math.hypot(dx, dy);
        const exitWall = baileyWallRadius(Math.atan2(dy, dx), w.worldSize, w.dungeon);
        expect(r, `porte ${i}, décalage ${offsetSign}, sortie en ${r.toFixed(0)} u`).toBeGreaterThan(exitWall + 25);
      }
    }
  });

  it('le long d’un mur, le héros glisse au lieu de s’arrêter net', () => {
    const w = world();
    // On the widest stretch of solid wall, away from every gate and postern.
    const bearing = solidWallBearing(baileyGates(w));
    const wall = baileyWallRadius(bearing, w.worldSize, w.dungeon);
    const start = { x: w.keepX + Math.cos(bearing) * (wall - 20), y: w.keepY + Math.sin(bearing) * (wall - 20) };
    const { game } = makeGame();
    // Pushing out at 30° to the wall: the radial part is absorbed, the
    // tangential part must keep sliding along the stones.
    const ax = Math.cos(bearing + Math.PI / 6);
    const ay = Math.sin(bearing + Math.PI / 6);
    walk(game, start.x, start.y, ax, ay, 1.2);
    const startAngle = Math.atan2(start.y - w.keepY, start.x - w.keepX);
    const endAngle = Math.atan2(game.hero.y - w.keepY, game.hero.x - w.keepX);
    const turned = Math.abs(Math.atan2(Math.sin(endAngle - startAngle), Math.cos(endAngle - startAngle)));
    const moved = Math.hypot(game.hero.x - start.x, game.hero.y - start.y);
    const r = Math.hypot(game.hero.x - w.keepX, game.hero.y - w.keepY);
    expect(moved, 'aucun glissement : le héros est collé').toBeGreaterThan(35);
    expect(turned, 'le glissement doit suivre la paroi').toBeGreaterThan(0.05);
    expect(r, 'il ne doit pas traverser le mur').toBeLessThanOrEqual(wall + 0.5);
  });

  it('coincé contre un pilier, il est poussé doucement vers la porte', () => {
    const w = world();
    const gate = baileyGates(w)[0];
    const wall = baileyWallRadius(gate, w.worldSize, w.dungeon);
    const bearing = gate + 0.5;
    const start = {
      x: w.keepX + Math.cos(bearing) * (wall - 30),
      y: w.keepY + Math.sin(bearing) * (wall - 30),
    };
    const { game } = makeGame();
    walk(game, start.x, start.y, Math.cos(bearing), Math.sin(bearing), 4);
    const dx = game.hero.x - w.keepX;
    const dy = game.hero.y - w.keepY;
    const r = Math.hypot(dx, dy);
    const exitWall = baileyWallRadius(Math.atan2(dy, dx), w.worldSize, w.dungeon);
    expect(r, `le héros doit sortir par la porte, pas rester au mur (${r.toFixed(0)} u)`).toBeGreaterThan(exitWall + 20);
  });

  it('l’assistance ne détourne pas un joueur qui longe le mur', () => {
    const w = world();
    const gate = baileyGates(w)[0];
    const wall = baileyWallRadius(gate, w.worldSize, w.dungeon);
    const bearing = gate + 0.2;
    const x = w.keepX + Math.cos(bearing) * (wall - 40);
    const y = w.keepY + Math.sin(bearing) * (wall - 40);
    // Tangent, not radial: no doorway pull.
    const tangent = bearing + Math.PI / 2;
    const assisted = assistGateDirection(x, y, Math.cos(tangent), Math.sin(tangent), w);
    expect(assisted.active).toBe(false);
  });

  it('le glissement ne traverse jamais la paroi d’un coup', () => {
    const w = world();
    // A large step straight at the wall, off every doorway.
    const angle = solidWallBearing(baileyGates(w));
    const wall = baileyWallRadius(angle, w.worldSize, w.dungeon);
    const inside = { x: w.keepX + Math.cos(angle) * (wall - 30), y: w.keepY + Math.sin(angle) * (wall - 30) };
    const out = {
      x: w.keepX + Math.cos(angle) * (wall + 200),
      y: w.keepY + Math.sin(angle) * (wall + 200),
    };
    const moved = resolveBaileyMove(out.x, out.y, inside.x, inside.y, w, BODY);
    const r = Math.hypot(moved.x - w.keepX, moved.y - w.keepY);
    expect(r).toBeLessThanOrEqual(wall - BODY + 0.5);
  });
});

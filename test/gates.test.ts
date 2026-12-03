import { describe, expect, it } from 'vitest';
import {
  approachLanes,
  distanceToLanes,
  GATE_GUARD_KIND,
  gateAngles,
  gateGuardPoints,
  gateRadius,
} from '../src/data/lanes';

/** The layout `Game.initSlots` uses, so the test measures the real bailey. */
function layout(dungeon: number): { size: number; keepX: number; keepY: number } {
  const size = 1220 + 58 * (dungeon - 1);
  const half = size / 2;
  return { size, keepX: half + size * 0.07, keepY: half - size * 0.025 };
}

const DUNGEONS = [1, 2, 5, 10];

describe('un emplacement de tour à chaque porte (D7)', () => {
  it('chaque point d’arrivée a un emplacement de tour', () => {
    for (const dungeon of DUNGEONS) {
      const { size, keepX, keepY } = layout(dungeon);
      const lanes = approachLanes(size, keepX, keepY, dungeon);
      const gates = gateAngles(lanes);
      const guards = gateGuardPoints(size, keepX, keepY, dungeon, [], 1);
      expect(guards, `donjon ${dungeon}`).toHaveLength(gates.length);
      for (const gate of gates) {
        const gateX = keepX + Math.cos(gate) * gateRadius(size, dungeon);
        const gateY = keepY + Math.sin(gate) * gateRadius(size, dungeon);
        const nearest = Math.min(...guards.map((g) => Math.hypot(g.x - gateX, g.y - gateY)));
        expect(nearest, `donjon ${dungeon}, porte ${Math.round((gate * 180) / Math.PI)}°`).toBeLessThan(220);
      }
    }
  });

  it('les emplacements sont dans l’enceinte, hors des routes et espacés', () => {
    for (const dungeon of DUNGEONS) {
      const { size, keepX, keepY } = layout(dungeon);
      const lanes = approachLanes(size, keepX, keepY, dungeon);
      const taken = [{ x: keepX, y: keepY }];
      const guards = gateGuardPoints(size, keepX, keepY, dungeon, taken, 1);
      for (let i = 0; i < guards.length; i++) {
        const guard = guards[i];
        const r = Math.hypot(guard.x - keepX, guard.y - keepY);
        expect(r, `donjon ${dungeon}`).toBeGreaterThan(size * 0.18);
        expect(r, `donjon ${dungeon}`).toBeLessThan(gateRadius(size, dungeon));
        expect(distanceToLanes(guard.x, guard.y, lanes), `donjon ${dungeon}`).toBeGreaterThan(60);
        for (let j = 0; j < i; j++) {
          expect(Math.hypot(guard.x - guards[j].x, guard.y - guards[j].y), `donjon ${dungeon}`).toBeGreaterThan(70);
        }
      }
    }
  });

  it('l’emplacement offre une tour de défense', () => {
    expect(GATE_GUARD_KIND).toBe('archers');
  });
});

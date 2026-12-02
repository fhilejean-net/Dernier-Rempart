import { describe, expect, it } from 'vitest';
import { approachLanes } from '../src/data/lanes';
import { ENEMIES } from '../src/data/enemies';
import { distanceToLane, laneTarget, type LaneWalker } from '../src/game/lane-follow';

/**
 * C3 — a road is only a road if every walker reaches the gate.
 *
 * The walker here is exactly the state `updateEnemies` drives: the helper
 * advances the lane index and returns the point to walk to, the test moves the
 * walker at the enemy's speed. Nothing is mocked from the game logic.
 */

const WORLD = 1220;
const LANES = approachLanes(WORLD, 700, 600, 1);
const DT = 0.05;
const TYPES = ['bandit', 'loup', 'brute', 'archer', 'chef_bande'].filter((id) => ENEMIES[id]);

describe('suivi des routes', () => {
  it('les quatre routes existent et sont distinctes', () => {
    expect(LANES.length).toBe(4);
    expect(new Set(LANES.map((lane) => lane.id)).size).toBe(4);
    for (const lane of LANES) expect(lane.points.length).toBeGreaterThanOrEqual(4);
  });

  for (const laneIndex of [0, 1, 2, 3]) {
    for (const type of TYPES) {
      it(`route ${LANES[laneIndex].id} · ${type} atteint la porte sans blocage`, () => {
        const def = ENEMIES[type];
        const lane = LANES[laneIndex];
        const walker: LaneWalker = { x: lane.points[0].x, y: lane.points[0].y, lane: laneIndex, laneStep: 1 };
        let time = 0;
        let stalledFor = 0;
        let worstStall = 0;
        let lastX = walker.x;
        let lastY = walker.y;
        while (time < 180) {
          const target = laneTarget(walker, LANES, DT);
          if (!target) break;
          const dx = target.x - walker.x;
          const dy = target.y - walker.y;
          const distance = Math.hypot(dx, dy) || 1;
          const step = Math.min(distance, def.speed * DT);
          walker.x += (dx / distance) * step;
          walker.y += (dy / distance) * step;
          const moved = Math.hypot(walker.x - lastX, walker.y - lastY);
          lastX = walker.x;
          lastY = walker.y;
          stalledFor = moved < 0.5 ? stalledFor + DT : 0;
          worstStall = Math.max(worstStall, stalledFor);
          time += DT;
        }
        expect(walker.laneStep, `${type} sur ${lane.id} doit avoir consommé la route`).toBeGreaterThan(lane.points.length - 2);
        expect(time, `${type} met ${time.toFixed(1)} s sur ${lane.id}`).toBeLessThan(180);
        expect(worstStall, 'aucun blocage de plus de 2 s').toBeLessThan(2);
      });
    }
  }

  it('une foule de 60+ atteint la porte', () => {
    const walkers: LaneWalker[] = Array.from({ length: 64 }, (_, i) => {
      const lane = LANES[i % 4];
      return { x: lane.points[0].x + (i % 5) * 6 - 12, y: lane.points[0].y + (i % 7) * 6 - 18, lane: i % 4, laneStep: 1 };
    });
    for (let step = 0; step < 3600; step++) {
      for (const walker of walkers) {
        const target = laneTarget(walker, LANES, DT);
        if (!target) continue;
        const dx = target.x - walker.x;
        const dy = target.y - walker.y;
        const distance = Math.hypot(dx, dy) || 1;
        const move = Math.min(distance, 62 * DT);
        walker.x += (dx / distance) * move;
        walker.y += (dy / distance) * move;
      }
    }
    const arrived = walkers.filter((walker) => walker.laneStep > LANES[walker.lane].points.length - 2).length;
    expect(arrived, 'toute la foule doit avoir atteint la porte').toBe(walkers.length);
  });

  it('un ennemi bloqué est recalé sur la route', () => {
    const lane = LANES[1];
    const walker: LaneWalker = { x: lane.points[2].x + 220, y: lane.points[2].y + 140, lane: 1, laneStep: 2 };
    const before = distanceToLane(walker.x, walker.y, lane);
    // Clearly off the road: wider than the 48-unit cobbled ribbon.
    expect(before).toBeGreaterThan(30);
    // The walker does not move at all (blocked by geometry, knocked back...).
    for (let i = 0; i < 40; i++) laneTarget(walker, LANES, DT);
    const after = distanceToLane(walker.x, walker.y, lane);
    expect(after, 'le recalage doit ramener l’ennemi sur la route').toBeLessThan(2);
  });
});

import { describe, expect, it } from 'vitest';
import { approachLanes, distanceToLanes, gateAngles, laneBridge, laneDirect, laneLength } from '../src/data/lanes';
import { ENEMIES } from '../src/data/enemies';
import { distanceToLane, laneClamp, laneTarget, type LaneWalker } from '../src/game/lane-follow';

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

/** Bearing of the polyline at a fraction of its arc length. */
function tangentAt(points: { x: number; y: number }[], fraction: number): number {
  const target = laneLength({ id: 'north', width: 1, points, gateAngle: 0, camp: 'clearing' }) * fraction;
  let walked = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const d = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    if (walked + d >= target) return Math.atan2(points[i + 1].y - points[i].y, points[i + 1].x - points[i].x);
    walked += d;
  }
  return 0;
}

describe('génération des routes (D3)', () => {
  it('arrive à des angles irréguliers, jamais sur les axes cardinaux', () => {
    const bearings = [0, 1, 2, 3].map((i) => {
      const lane = LANES[i];
      // Points run spawn → gate: 98 % of the arc is the arrival tangent.
      return (tangentAt(lane.points, 0.98) * 180) / Math.PI;
    });
    for (const bearing of bearings) {
      const modulo = ((bearing % 90) + 90) % 90;
      expect(Math.min(modulo, 90 - modulo), `${bearing.toFixed(1)}° est trop proche d’un axe`).toBeGreaterThan(12);
    }
    expect(bearings.length).toBe(4);
  });

  it('garde des écarts de 50° à 130° entre arrivées, jamais tous égaux', () => {
    const sorted = [...LANES.map((lane) => lane.gateAngle)].sort((a, b) => a - b);
    const gaps: number[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const next = sorted[(i + 1) % sorted.length] + (i === sorted.length - 1 ? Math.PI * 2 : 0);
      gaps.push(((next - sorted[i]) * 180) / Math.PI);
    }
    // The Y branch shares the east gate, so the unique arrival bearings are 3.
    expect(gateAngles(LANES).length).toBe(3);
    const unique = [...new Set(LANES.map((lane) => lane.gateAngle))].sort((a, b) => a - b);
    const uniqueGaps: number[] = [];
    for (let i = 0; i < unique.length; i++) {
      const next = unique[(i + 1) % unique.length] + (i === unique.length - 1 ? Math.PI * 2 : 0);
      uniqueGaps.push(((next - unique[i]) * 180) / Math.PI);
    }
    for (const gap of uniqueGaps) {
      expect(gap).toBeGreaterThan(50);
      expect(gap).toBeLessThan(130);
    }
    expect(new Set(gaps.map((gap) => gap.toFixed(1))).size).toBeGreaterThan(1);
  });

  it('des routes sinueuses, sans long segment droit', () => {
    for (const lane of LANES) {
      const sinuosity = laneLength(lane) / Math.max(1, laneDirect(lane));
      expect(sinuosity, `${lane.id} sinuosité`).toBeGreaterThanOrEqual(1.3);
      let longest = 0;
      for (let i = 0; i < lane.points.length - 1; i++) {
        longest = Math.max(longest, Math.hypot(lane.points[i + 1].x - lane.points[i].x, lane.points[i + 1].y - lane.points[i].y));
      }
      expect(longest / laneLength(lane), `${lane.id} plus long segment`).toBeLessThan(0.2);
    }
  });

  it('n’a pas deux routes parallèles sur leurs 30 premiers pourcents', () => {
    for (const a of [0, 1, 2]) {
      for (const b of [0, 1, 2]) {
        if (b <= a) continue;
        const ta = tangentAt(LANES[a].points, 0.3);
        const tb = tangentAt(LANES[b].points, 0.3);
        const delta = Math.abs(Math.atan2(Math.sin(ta - tb), Math.cos(ta - tb))) * (180 / Math.PI);
        expect(delta, `routes ${a}/${b}`).toBeGreaterThan(15);
      }
    }
  });

  it('a une jonction en Y et un pont', () => {
    const branch = LANES.find((lane) => lane.junction);
    expect(branch, 'une route doit bifurquer/fusionner').toBeTruthy();
    const host = LANES[branch!.junction!.lane];
    const branchEnd = branch!.points[branch!.points.length - 1];
    const hostEnd = host.points[host.points.length - 1];
    expect(Math.hypot(branchEnd.x - hostEnd.x, branchEnd.y - hostEnd.y)).toBeLessThan(1);
    expect(Math.hypot(branch!.junction!.point.x - host.points[Math.floor(host.points.length * 0.46)].x, branch!.junction!.point.y - host.points[Math.floor(host.points.length * 0.46)].y)).toBeLessThan(60);
    const bridge = LANES.map(laneBridge).find(Boolean);
    expect(bridge, 'au moins une route passe un pont').toBeTruthy();
  });

  it('les longueurs de route diffèrent', () => {
    const lengths = LANES.map(laneLength).map((length) => Math.round(length / 10));
    expect(new Set(lengths).size).toBeGreaterThan(1);
  });

  it('la graine change les angles, pas la validité', () => {
    const other = approachLanes(WORLD, 700, 600, 1, 3);
    const a = LANES.map((lane) => lane.gateAngle.toFixed(3)).join();
    const b = other.map((lane) => lane.gateAngle.toFixed(3)).join();
    expect(a).not.toBe(b);
    for (const lane of other) expect(laneLength(lane)).toBeGreaterThan(0);
    expect(distanceToLanes(other[0].points[0].x, other[0].points[0].y, other)).toBeLessThan(1);
  });
});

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

  it('la cible de marche reste sur la route, même après un recul', () => {
    const lane = LANES[1];
    for (const spot of [2, 5, 9, 14]) {
      const walker: LaneWalker = {
        x: lane.points[spot].x + 34,
        y: lane.points[spot].y - 28,
        lane: 1,
        laneStep: spot,
      };
      const target = laneTarget(walker, LANES, DT);
      expect(target, `nœud ${spot}`).toBeTruthy();
      expect(distanceToLane(target!.x, target!.y, lane), `nœud ${spot} : la cible est sur le ruban`).toBeLessThan(1);
    }
  });

  it('un ennemi poussé hors de la route est retenu dans l’accotement', () => {
    const lane = LANES[2];
    const limit = lane.width / 2 + 22;
    const pushed = { x: lane.points[6].x + 260, y: lane.points[6].y - 40 };
    const held = laneClamp(pushed.x, pushed.y, lane.points, limit);
    expect(distanceToLane(held.x, held.y, lane), 'jamais plus loin que l’accotement').toBeLessThanOrEqual(limit + 0.01);
    // A body already on the ribbon is untouched.
    const onRoad = { x: lane.points[6].x, y: lane.points[6].y };
    expect(laneClamp(onRoad.x, onRoad.y, lane.points, limit)).toEqual(onRoad);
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

  it('le dernier tronçon vers la porte n’est jamais sauté : un ennemi bousculé devant le seuil garde sa cible', () => {
    for (const laneIndex of [0, 3]) {
      const lane = LANES[laneIndex];
      const gateNode = lane.points[lane.points.length - 2];
      const doorNode = lane.points[lane.points.length - 1];
      const ux = doorNode.x - gateNode.x;
      const uy = doorNode.y - gateNode.y;
      const len = Math.hypot(ux, uy) || 1;
      // Shoved sideways just before the doorway: still outside the wall and
      // 30 u from the gate node (closer than the old 46 u skip radius).
      const walker: LaneWalker = {
        x: gateNode.x - (ux / len) * 30 - (uy / len) * 40,
        y: gateNode.y - (uy / len) * 30 + (ux / len) * 40,
        lane: laneIndex,
        laneStep: lane.points.length - 2,
      };
      for (let i = 0; i < 4; i++) {
        expect(laneTarget(walker, LANES, DT), `route ${laneIndex} : cible perdue au seuil`).toBeTruthy();
      }
      // Truly past the door node (inside the bailey), the lane is finished.
      const inside: LaneWalker = { x: doorNode.x, y: doorNode.y, lane: laneIndex, laneStep: lane.points.length - 1 };
      expect(laneTarget(inside, LANES, DT)).toBeNull();
    }
  });
});

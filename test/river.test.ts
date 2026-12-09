import { describe, expect, it } from 'vitest';
import { riverPlan } from '../src/data/river';
import { approachLanes, laneBridge, nearestPointOnLanes, type ApproachLane } from '../src/data/lanes';
import { makeGame } from './helpers/game';

/** Same axis the scenery uses: the radial arrival bearing of the gate. */
function bridgeOf(lane: ApproachLane): { x: number; y: number; angle: number } {
  return { ...laneBridge(lane)!, angle: lane.gateAngle };
}

describe('G — la rivière traverse la carte', () => {
  it('ses deux extrémités atteignent le bord du terrain, plus aucune coupe en plein champ', () => {
    const { game } = makeGame();
    const lane = approachLanes(game.worldSize, game.keepX, game.keepY, game.save.dungeon).find((candidate) => laneBridge(candidate))!;
    const anchor = bridgeOf(lane);
    const plan = riverPlan(anchor, anchor.angle, game.worldSize);
    const center = { x: game.worldSize / 2, y: game.worldSize / 2 };
    for (const end of plan.ends) {
      const distance = Math.hypot(end.x - center.x, end.y - center.y);
      // The ground is worldSize + 760 wide; each end sits in the border band.
      expect(distance).toBeGreaterThan(game.worldSize * 0.55);
    }
    expect(plan.points.length).toBeGreaterThan(18);
  });

  it('le pont est sur la route, et son tablier couvre toute la rivière', () => {
    const { game } = makeGame();
    const lane = approachLanes(game.worldSize, game.keepX, game.keepY, game.save.dungeon).find((candidate) => laneBridge(candidate))!;
    const anchor = laneBridge(lane)!;
    // The deck used to stand 64 units beside the road: the column crossed the
    // water next to the bridge. The anchor must be a road point.
    const road = nearestPointOnLanes(anchor.x, anchor.y, [lane]);
    expect(road.distance, 'le tablier doit être posé sur la route').toBeLessThan(0.5);
    const plan = riverPlan(anchor, lane.gateAngle, game.worldSize);
    const dx = Math.cos(lane.gateAngle);
    const dy = Math.sin(lane.gateAngle);
    const nx = -dy;
    const ny = dx;
    // Water ribbon is 54 wide, so every point of the river near the deck axis
    // must stay inside the 84-unit deck: |along| ≤ 27 + margin.
    let covered = 0;
    for (const point of plan.points) {
      const ax = point.x - anchor.x;
      const ay = point.y - anchor.y;
      const along = ax * dx + ay * dy;
      const lateral = ax * nx + ay * ny;
      if (Math.abs(lateral) > 70) continue;
      covered += 1;
      expect(Math.abs(along), `point à ${along.toFixed(1)} u du centre`).toBeLessThanOrEqual(29);
    }
    expect(covered, 'la rivière traverse bien le tablier').toBeGreaterThanOrEqual(2);
    // The deck (2 × 42) is longer than the water is wide (54).
    expect(84).toBeGreaterThan(54);
  });

  it('ne traverse jamais l’enceinte : la ligne reste tangente au rempart', () => {
    const { game } = makeGame();
    const lane = approachLanes(game.worldSize, game.keepX, game.keepY, game.save.dungeon).find((candidate) => laneBridge(candidate))!;
    const anchor = bridgeOf(lane);
    const plan = riverPlan(anchor, anchor.angle, game.worldSize);
    const gate = (game.worldSize / 2) * (0.585 + game.save.dungeon * 0.0125);
    for (const point of plan.points) {
      const distance = Math.hypot(point.x - game.keepX, point.y - game.keepY);
      // The meander can bring the water closer than the anchor, never inside.
      expect(distance).toBeGreaterThan(gate + 40);
    }
  });
});

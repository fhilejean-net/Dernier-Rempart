import { describe, expect, it } from 'vitest';
import { riverPlan } from '../src/data/river';
import { approachLanes, laneBridge, type ApproachLane } from '../src/data/lanes';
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

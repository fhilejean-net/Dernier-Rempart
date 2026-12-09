import { approachLanes, distanceToLanes, gateRadius, nearestPointOnLanes, type ApproachLane } from './lanes';

/**
 * The forest that rings the battlefield and swallows every invasion road.
 *
 * The horde musters far outside the camera, walks the road through this belt
 * and emerges from the trees. The player sees a real tree line instead of the
 * old smooth green domes, and the same belt is a hard boundary: the king may
 * follow a road through the forest, never step into the trees.
 */
export interface ForestWorld {
  worldSize: number;
  keepX: number;
  keepY: number;
  dungeon: number;
}

/** Depth of the planted belt, measured outwards from its inner edge. */
export const FOREST_DEPTH = 340;
/**
 * How far past the map rim the tree line starts.
 *
 * A belt laid on the rim itself cut the meadow where the king goes out to meet
 * the first scouts: the sortie then waited for the horde at the slow end of
 * its walk, and the first kill fell from 21 s to 54 s. Set back by 350 units,
 * the woods still ring the horizon and still stop the king, and the meadow he
 * crosses to reach the road keeps the opening loop intact.
 */
export const FOREST_RIM_OUTSET = 350;
/** Half-width of the walkable clearing cut for each road, in world units. */
export const FOREST_CORRIDOR = 48;
/** Trees stay this far from a road centreline (corridor + shoulder). */
export const FOREST_TREE_CLEAR = FOREST_CORRIDOR + 10;

const LANE_CACHE = new Map<string, ApproachLane[]>();

/** Invasion roads for a world, computed once per world/dungeon pair. */
export function forestLanes(world: ForestWorld): ApproachLane[] {
  const key = `${world.worldSize}|${world.keepX.toFixed(1)}|${world.keepY.toFixed(1)}|${world.dungeon}`;
  const cached = LANE_CACHE.get(key);
  if (cached) return cached;
  const lanes = approachLanes(world.worldSize, world.keepX, world.keepY, world.dungeon);
  LANE_CACHE.set(key, lanes);
  if (LANE_CACHE.size > 12) {
    const oldest = LANE_CACHE.keys().next();
    if (!oldest.done) LANE_CACHE.delete(oldest.value);
  }
  return lanes;
}

/**
 * The forest rings the MAP, not the keep: the keep sits off-centre on most
 * layouts, and a keep-centred ring disappeared entirely on the near side.
 * The belt starts just past the map rim and runs out into the fog, so every
 * spawn — including the near rim — emerges from trees.
 */
function forestCenter(world: ForestWorld): { x: number; y: number } {
  return { x: world.worldSize / 2, y: world.worldSize / 2 };
}

/** Radius of the first tree line, from the map centre. */
export function forestInnerRadius(world: ForestWorld): number {
  const c = forestCenter(world);
  const offset = Math.hypot(world.keepX - c.x, world.keepY - c.y);
  // Never crowd the wall, even on an off-centre layout: keep 300 units of
  // meadow between the bailey and the first trunks.
  return Math.max(world.worldSize / 2 + FOREST_RIM_OUTSET, gateRadius(world.worldSize, world.dungeon) + 300 + offset);
}

/** Outer edge of the planted belt, from the map centre. */
export function forestOuterRadius(world: ForestWorld): number {
  return forestInnerRadius(world) + FOREST_DEPTH;
}

/** True when a point lies beyond the tree line, away from every road. */
export function insideForest(x: number, y: number, world: ForestWorld): boolean {
  const c = forestCenter(world);
  const distance = Math.hypot(x - c.x, y - c.y);
  if (distance <= forestInnerRadius(world)) return false;
  return distanceToLanes(x, y, forestLanes(world)) > FOREST_CORRIDOR;
}

/**
 * Keep a body on the village side of the tree line, except in the road
 * clearings. The radial clamp preserves the tangential part of the step (the
 * same slide as the bailey wall), so a diagonal run along the trees keeps
 * moving instead of freezing against an invisible corner.
 *
 * A body that is already deep in the forest (an old save, a debug teleport)
 * is pushed to the nearest road clearing rather than across the whole belt.
 */
export function resolveForestMove(
  x: number,
  y: number,
  prevX: number,
  prevY: number,
  world: ForestWorld,
  bodyRadius: number,
): { x: number; y: number } {
  if (!insideForest(x, y, world)) return { x, y };
  const center = forestCenter(world);
  const cx = center.x;
  const cy = center.y;
  const inner = Math.max(40, forestInnerRadius(world) - bodyRadius);
  const prevDistance = Math.hypot(prevX - cx, prevY - cy);
  if (prevDistance <= inner + 0.5) {
    const dx = x - cx;
    const dy = y - cy;
    const distance = Math.max(0.001, Math.hypot(dx, dy));
    const tx = -dy / distance;
    const ty = dx / distance;
    const along = (x - prevX) * tx + (y - prevY) * ty;
    const angle = Math.atan2(dy, dx) + along / inner;
    return { x: cx + Math.cos(angle) * inner, y: cy + Math.sin(angle) * inner };
  }
  // Already out in the woods: hug the nearest road instead of teleporting home.
  const nearest = nearestPointOnLanes(x, y, forestLanes(world));
  if (nearest.distance <= FOREST_CORRIDOR) return { x, y };
  const dx = x - nearest.x;
  const dy = y - nearest.y;
  const distance = Math.max(0.001, Math.hypot(dx, dy));
  return {
    x: nearest.x + (dx / distance) * FOREST_CORRIDOR,
    y: nearest.y + (dy / distance) * FOREST_CORRIDOR,
  };
}

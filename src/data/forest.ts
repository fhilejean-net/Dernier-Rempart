import { approachLanes, distanceToLanes, gateRadius, type ApproachLane } from './lanes';

/**
 * The forest that rings the battlefield. Its inner tree line is the edge of the
 * playable field.
 *
 * The horde musters beyond the trees, walks the road through this belt and
 * steps out of the forest at the inner line. The player sees a real tree line
 * instead of the old smooth green domes, and the belt is a hard boundary: no
 * road carries the king into the trees, and the enemy spawn stays unreachable.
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
/** Half-width of the clearing cut for each road, in world units. */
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

/**
 * True when a point lies inside the tree mass.
 *
 * `roadsAreOpen` is for the scenery: the forest keeps a clearing over every
 * road so the horde can walk out of the trees. The player never gets that
 * exemption — `resolveForestMove` stops the king at the tree line.
 */
export function insideForest(x: number, y: number, world: ForestWorld, roadsAreOpen = true): boolean {
  const c = forestCenter(world);
  const distance = Math.hypot(x - c.x, y - c.y);
  if (distance <= forestInnerRadius(world)) return false;
  if (!roadsAreOpen) return true;
  return distanceToLanes(x, y, forestLanes(world)) > FOREST_CORRIDOR;
}

/**
 * Keep the player on the meadow side of the trees.
 *
 * The clamp is radial and keeps the tangential part of the step (the same
 * slide as the bailey wall), so a run along the tree line keeps moving instead
 * of freezing against an invisible corner. The road clearing is for the enemy
 * column, not a corridor for the king: nothing on the field leads him to the
 * spawn.
 */
export function resolveForestMove(
  x: number,
  y: number,
  prevX: number,
  prevY: number,
  world: ForestWorld,
  bodyRadius: number,
): { x: number; y: number } {
  const c = forestCenter(world);
  const cx = c.x;
  const cy = c.y;
  const distance = Math.max(0.001, Math.hypot(x - cx, y - cy));
  const inner = Math.max(40, forestInnerRadius(world) - bodyRadius);
  if (distance <= inner) return { x, y };
  const dx = x - cx;
  const dy = y - cy;
  const tx = -dy / distance;
  const ty = dx / distance;
  const along = (x - prevX) * tx + (y - prevY) * ty;
  const angle = Math.atan2(dy, dx) + along / inner;
  return { x: cx + Math.cos(angle) * inner, y: cy + Math.sin(angle) * inner };
}

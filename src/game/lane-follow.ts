import type { ApproachLane } from '../data/lanes';

/**
 * C3 — following an invasion road.
 *
 * The old code only advanced to the next waypoint when the enemy got inside a
 * 42-unit circle around it. A knocked-back or collided enemy could never reach
 * that circle and froze on the road (that is why the densified spline had been
 * reverted). Progress is now measured on the *segment*: the walker advances as
 * soon as it is past the node, and anything that stops making progress for
 * 1.5 s is snapped back onto the road.
 */
export interface LaneWalker {
  x: number;
  y: number;
  lane: number;
  laneStep: number;
  laneStuck?: number;
  laneLastX?: number;
  laneLastY?: number;
}

/** Units of real displacement that count as progress. */
const PROGRESS = 18;
/** Seconds without progress before the walker is put back on the road. */
const STUCK_LIMIT = 1.5;

function projectOnSegment(x: number, y: number, a: { x: number; y: number }, b: { x: number; y: number }): { t: number; px: number; py: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const length2 = abx * abx + aby * aby;
  const t = length2 > 0.0001 ? ((x - a.x) * abx + (y - a.y) * aby) / length2 : 0;
  const clamped = Math.max(0, Math.min(1, t));
  return { t, px: a.x + abx * clamped, py: a.y + aby * clamped };
}

/**
 * Advances `walker` along its lane and returns the point to walk to, or null
 * once the lane has delivered it (the caller then targets the keep).
 */
export function laneTarget(walker: LaneWalker, lanes: ApproachLane[], dt: number): { x: number; y: number } | null {
  if (walker.lane < 0 || walker.lane >= lanes.length) return null;
  const points = lanes[walker.lane].points;
  const lastStep = points.length - 2;
  if (lastStep < 0) return null;

  // Past the node → next node. Bounded so a malformed lane can never loop.
  for (let guard = 0; guard <= points.length; guard++) {
    if (walker.laneStep > lastStep) return null;
    const a = points[walker.laneStep];
    const b = points[walker.laneStep + 1];
    const projection = projectOnSegment(walker.x, walker.y, a, b);
    const nearNode = Math.hypot(a.x - walker.x, a.y - walker.y) < 46;
    if (projection.t > 0.9 || nearNode) walker.laneStep += 1;
    else break;
  }
  if (walker.laneStep > lastStep) return null;

  const moved = Math.hypot(walker.x - (walker.laneLastX ?? walker.x), walker.y - (walker.laneLastY ?? walker.y));
  if (moved > PROGRESS) {
    walker.laneLastX = walker.x;
    walker.laneLastY = walker.y;
    walker.laneStuck = 0;
  } else {
    walker.laneStuck = (walker.laneStuck ?? 0) + dt;
    if (walker.laneStuck > STUCK_LIMIT) {
      const a = points[walker.laneStep];
      const b = points[walker.laneStep + 1];
      const projection = projectOnSegment(walker.x, walker.y, a, b);
      walker.x = projection.px;
      walker.y = projection.py;
      walker.laneStuck = 0;
      walker.laneLastX = walker.x;
      walker.laneLastY = walker.y;
    }
  }

  return { x: points[walker.laneStep].x, y: points[walker.laneStep].y };
}

/** Distance from a point to a lane polyline; used by the regression test. */
export function distanceToLane(x: number, y: number, lane: ApproachLane): number {
  let best = Infinity;
  for (let i = 0; i < lane.points.length - 1; i++) {
    const projection = projectOnSegment(x, y, lane.points[i], lane.points[i + 1]);
    best = Math.min(best, Math.hypot(x - projection.px, y - projection.py));
  }
  return best;
}

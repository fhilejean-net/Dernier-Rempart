import type { ApproachLane, LanePoint } from '../data/lanes';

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
/**
 * How far ahead on the polyline the walker aims.
 *
 * Aiming at the next node let a pushed enemy walk in a straight line from
 * wherever it landed to that node: across the inside of a bend, i.e. through
 * the field. A longer lookahead, anchored on the projection of the body onto
 * the road, keeps the walk on the ribbon.
 */
const LOOKAHEAD = 84;

function projectOnSegment(x: number, y: number, a: { x: number; y: number }, b: { x: number; y: number }): { t: number; px: number; py: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const length2 = abx * abx + aby * aby;
  const t = length2 > 0.0001 ? ((x - a.x) * abx + (y - a.y) * aby) / length2 : 0;
  const clamped = Math.max(0, Math.min(1, t));
  return { t, px: a.x + abx * clamped, py: a.y + aby * clamped };
}

/** Nearest point on a polyline, with the distance to it. */
export function nearestOnLane(x: number, y: number, points: LanePoint[]): { x: number; y: number; distance: number } {
  let best = { x, y, distance: Infinity };
  for (let i = 0; i < points.length - 1; i++) {
    const projection = projectOnSegment(x, y, points[i], points[i + 1]);
    const distance = Math.hypot(x - projection.px, y - projection.py);
    if (distance < best.distance) best = { x: projection.px, y: projection.py, distance };
  }
  return best;
}

/**
 * Keep a walker inside the road shoulder. The horde may be shoved by a hero
 * hit, a crowd or a charge; without this rail it walks the rest of the way on
 * a diagonal through the field.
 */
export function laneClamp(x: number, y: number, points: LanePoint[], limit: number): { x: number; y: number } {
  const nearest = nearestOnLane(x, y, points);
  if (nearest.distance <= limit || nearest.distance < 0.001) return { x, y };
  // A body nowhere near its lane is not a shoved walker: it belongs to a
  // summon, a debug teleport or an old save. Snapping it would teleport it
  // across the map; leave it alone and let its own steering decide.
  if (nearest.distance > limit * 6) return { x, y };
  const dx = x - nearest.x;
  const dy = y - nearest.y;
  return {
    x: nearest.x + (dx / nearest.distance) * limit,
    y: nearest.y + (dy / nearest.distance) * limit,
  };
}

/** Point `ahead` units further along the polyline from a segment index. */
function lookaheadPoint(points: LanePoint[], step: number, start: { x: number; y: number }, ahead: number): LanePoint {
  let left = ahead;
  let from = start;
  for (let i = step + 1; i < points.length; i++) {
    const to = points[i];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length >= left) {
      const t = left / length;
      return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    }
    left -= length;
    from = to;
  }
  return points[points.length - 1];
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
    const lastSegment = walker.laneStep === lastStep;
    // The final segment is the doorway: never skip it because the body is
    // merely near its start. A walker pressed against the wall beside the
    // door must still be steered to the doorway axis, or it would switch to
    // "target the keep" outside the wall and freeze there for the whole wave.
    if (projection.t > (lastSegment ? 0.92 : 0.9) || (!lastSegment && nearNode)) walker.laneStep += 1;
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

  // Aim along the road, from where the body actually is: the returned point
  // is always ON the lane, so the body cannot cut a corner through the field.
  const a = points[walker.laneStep];
  const b = points[walker.laneStep + 1];
  const projection = projectOnSegment(walker.x, walker.y, a, b);
  return lookaheadPoint(points, walker.laneStep, { x: projection.px, y: projection.py }, LOOKAHEAD);
}

/** Distance from a point to a lane polyline; used by the regression test. */
export function distanceToLane(x: number, y: number, lane: ApproachLane): number {
  return nearestOnLane(x, y, lane.points).distance;
}

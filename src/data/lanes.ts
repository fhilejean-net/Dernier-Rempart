import type { BuildingType } from '../types';
import { spawnDepthFor } from './spawn-visibility';

/**
 * The four invasion roads, generated from a fixed seed per chapter.
 *
 * The old roads were four cardinal spokes at exactly 0/90/180/270°, which read
 * as a cross from above. They now arrive at irregular bearings, each with its
 * own length, a sine wander that vanishes at the gate (so the gate faces the
 * road) and a Y junction: the fourth column merges into the second road before
 * the walls.
 *
 * Enemy movement, the road ribbons, the prop exclusions and the bailey gates
 * all consume this single polyline, so what you see is what the horde walks.
 */
export interface LanePoint {
  x: number;
  y: number;
}

export interface ApproachLane {
  id: 'north' | 'east' | 'south' | 'west';
  /** Main cobbled width; the earth shoulder is wider. */
  width: number;
  /** Spawn (index 0) → gate (last index). */
  points: LanePoint[];
  /** Bearing of the gate, in radians, matching the road's arrival tangent. */
  gateAngle: number;
  /** Scenery identity placed at the spawn: clearing, pass, forest or bridge. */
  camp: 'clearing' | 'pass' | 'forest' | 'bridge';
  /** Point where this road merges into another one, if it is a branch. */
  junction?: { lane: number; point: LanePoint };
}

/** Must match the octagonal bailey radius used by `rampartModel`. */
export function gateRadius(worldSize: number, dungeon = 1): number {
  const lvl = Math.max(1, Math.min(10, dungeon));
  return (worldSize / 2) * (0.585 + lvl * 0.0125);
}

/**
 * How far outside its gate a road starts.
 *
 * I2 — this used to be `world 0.26` (416 units at Donjon 1), which an
 * ultra-wide screen zoomed out can see: silhouettes popped into existence in
 * the frame. The distance now comes from the real frustum of every supported
 * viewport (see `data/spawn-visibility`), so a spawn is always off-screen by
 * construction — 15 % beyond the furthest visible ground.
 */
export function spawnDepth(worldSize: number, dungeon = 1): number {
  return spawnDepthFor(worldSize, gateRadius(worldSize, dungeon));
}

/**
 * Fixed, seeded bearing sets. No bearing is within 12° of a cardinal axis and
 * every gap is between 50° and 130°. Chapter 1 uses the reference set
 * 24/140/255/322; later chapters rotate by a few degrees, never by 90.
 */
const ANGLE_SETS: number[][] = [
  [24, 140, 255, 322],
  [18, 131, 247, 318],
  [33, 152, 262, 341],
  [27, 143, 258, 326],
  [21, 128, 236, 305],
];

function hash(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Centripetal Catmull-Rom, sampled so no segment dominates the polyline. */
function sampleSpline(control: LanePoint[], perSegment = 9): LanePoint[] {
  if (control.length < 2) return control.slice();
  const out: LanePoint[] = [];
  for (let i = 0; i < control.length - 1; i++) {
    const p0 = control[Math.max(0, i - 1)];
    const p1 = control[i];
    const p2 = control[i + 1];
    const p3 = control[Math.min(control.length - 1, i + 2)];
    for (let s = 0; s < perSegment; s++) {
      const t = s / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  out.push(control[control.length - 1]);
  return out;
}

function lengthOf(points: LanePoint[]): number {
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) total += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
  return total;
}

/** Total road length from the spawn point to the gate. */
export function laneLength(lane: ApproachLane): number {
  return lengthOf(lane.points);
}

/** Straight-line distance between the two ends of a lane. */
export function laneDirect(lane: ApproachLane): number {
  const a = lane.points[0];
  const b = lane.points[lane.points.length - 1];
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export const LANE_NAMES: ApproachLane['id'][] = ['north', 'east', 'south', 'west'];
export const LANE_CAMPS: ApproachLane['camp'][] = ['clearing', 'forest', 'pass', 'bridge'];

export function approachLanes(worldSize: number, keepX: number, keepY: number, dungeon = 1, seed = 1): ApproachLane[] {
  const gate = gateRadius(worldSize, dungeon);
  const rand = hash(seed * 97 + dungeon * 13 + 7);
  const chapter = ((seed - 1) % ANGLE_SETS.length + ANGLE_SETS.length) % ANGLE_SETS.length;
  const baseSet = ANGLE_SETS[chapter];
  const angles = baseSet.map((angle) => angle + (rand() - 0.5) * 6);
  // I2 — every road starts at the same ring, beyond the widest camera
  // frustum: a shorter road would put its spawn point back inside the frame
  // on an ultra-wide screen. Variety comes from the wander, not the length.
  const spawn = spawnDepth(worldSize, dungeon);
  const amplitudeScale = [1, 0.9, 1.12, 0.95];
  const widths = [44, 52, 58, 40];
  const lanes: ApproachLane[] = [];

  for (let i = 0; i < 4; i++) {
    const angle = (angles[i] * Math.PI) / 180;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const perpX = -dirY;
    const perpY = dirX;
    const run = gate + spawn;
    const span = run - gate;
    // Amplitude relative to the OUTSIDE stretch. The old 0.26 × run was most of
    // the road length, so the sine doubled back and drew teardrops instead of
    // a road. 0.24 × span keeps sinuosity ≥ 1.3 without self-intersection.
    // I2 made the approach about three times longer; the amplitude follows the
    // span so the road keeps the same sinuosity (≥ 1.3, checked by
    // test/lanes.test.ts) instead of becoming a straight runway.
    const amplitude = span * 0.32 * amplitudeScale[i];
    const waves = 1.42 + i * 0.1;
    const phase = 0.7 + i * 1.9 + seed * 0.37;
    const control: LanePoint[] = [];
    // t = 0 at the spawn, t = 1 at the gate. The lateral sine is multiplied by
    // smoothstep(1 − t), flat at the gate, so the arrival tangent is exactly
    // radial and the gate can face the road.
    for (let k = 0; k <= 7; k++) {
      const t = k / 7;
      // Full amplitude until the last quarter, then a smooth fade to zero at
      // the gate (zero slope there, so the arrival stays radial).
      const envelope = t <= 0.72 ? 1 : 1 - smooth((t - 0.72) / 0.28);
      const d = run - span * t;
      const lateral = Math.sin(t * Math.PI * waves + phase) * amplitude * envelope;
      control.push({ x: keepX + dirX * d + perpX * lateral, y: keepY + dirY * d + perpY * lateral });
    }
    // Pin the last metres exactly on the radial so the gate opening lines up.
    control[7] = { x: keepX + dirX * gate, y: keepY + dirY * gate };
    control[6] = { x: keepX + dirX * (gate + 34), y: keepY + dirY * (gate + 34) };
    const points = sampleSpline(control, 9);
    points.push({ x: keepX + dirX * (gate - 16), y: keepY + dirY * (gate - 16) });
    lanes.push({
      id: LANE_NAMES[i],
      width: widths[i],
      points,
      gateAngle: angle,
      camp: LANE_CAMPS[i],
    });
  }

  // Y junction: the west column leaves its own clearing, joins the east road
  // at mid-distance and shares the final stretch and gate. Two columns pour
  // through one gate, which is exactly the merge the brief asks for.
  // Merge into the ADJACENT arrival (21°/322°), not the opposite one: a
  // west→east merger cut straight across the bailey.
  const host = lanes[0];
  const cut = Math.floor(host.points.length * 0.46);
  const join = host.points[cut];
  const own = (angles[3] * Math.PI) / 180;
  const ownX = Math.cos(own);
  const ownY = Math.sin(own);
  const start = { x: keepX + ownX * (gate + spawn), y: keepY + ownY * (gate + spawn) };
  const mid = {
    x: (start.x + join.x) / 2 + Math.cos(own + 1.1) * 60,
    y: (start.y + join.y) / 2 + Math.sin(own + 1.1) * 60,
  };
  // Quadratic Bézier, not a Catmull-Rom: the uneven spacing of a branch
  // control polygon made the spline shoot 1 500 units outside the map.
  const branch: LanePoint[] = [];
  for (let k = 0; k < 28; k++) {
    const t = k / 28;
    const u = 1 - t;
    branch.push({
      x: u * u * start.x + 2 * u * t * mid.x + t * t * join.x,
      y: u * u * start.y + 2 * u * t * mid.y + t * t * join.y,
    });
  }
  branch.push(join);
  const merged = [...branch, ...host.points.slice(cut + 1)];
  // Keep every segment short enough for the "no straight stretch" rule.
  lanes[3] = {
    id: 'west',
    width: 40,
    points: merged,
    gateAngle: host.gateAngle,
    camp: 'bridge',
    junction: { lane: 0, point: join },
  };

  return lanes;
}

/** Unique gate bearings, in the order the roads arrive. */
export function gateAngles(lanes: ApproachLane[]): number[] {
  const out: number[] = [];
  for (const lane of lanes) {
    if (!out.some((angle) => Math.abs(Math.atan2(Math.sin(angle - lane.gateAngle), Math.cos(angle - lane.gateAngle))) < 0.02)) {
      out.push(lane.gateAngle);
    }
  }
  return out;
}

/** The tower a gate guard plot offers: a watchpost, cheap and direct. */
export const GATE_GUARD_KIND: BuildingType = 'archers';

/** A buildable tower plot watching one gate. */
export interface GateGuardPoint {
  /** Bearing of the arrival road this plot guards, in radians. */
  angle: number;
  x: number;
  y: number;
}

/**
 * One guard plot per gate enemies can actually reach.
 *
 * Two roads can share a gate (the west column merges into the north one), so
 * `gateAngles` dedupes them: what matters is that every *arrival point* has a
 * build circle for a tower, not every lane. The plot sits inside the bailey,
 * close to its gate and clear of the roads and of the existing plots, so a
 * watchpost built there covers the column while it crosses the gate.
 */
export function gateGuardPoints(
  worldSize: number,
  keepX: number,
  keepY: number,
  dungeon = 1,
  taken: { x: number; y: number }[] = [],
  seed = 1,
): GateGuardPoint[] {
  const lanes = approachLanes(worldSize, keepX, keepY, dungeon, seed);
  const radius = gateRadius(worldSize, dungeon);
  const occupied = taken.map((point) => ({ ...point }));
  const out: GateGuardPoint[] = [];
  for (const angle of gateAngles(lanes)) {
    let best: GateGuardPoint | null = null;
    let bestScore = -Infinity;
    // Scan from just inside the wall inwards: the outer ring is closest to
    // the gate, and the clearance term keeps the circle off its neighbours.
    for (let r = radius - 95; r >= worldSize * 0.2; r -= 5) {
      for (const offset of [0, 0.08, -0.08, 0.16, -0.16, 0.24, -0.24]) {
        const x = keepX + Math.cos(angle + offset) * r;
        const y = keepY + Math.sin(angle + offset) * r;
        if (distanceToLanes(x, y, lanes) < 62) continue;
        let clear = Infinity;
        for (const point of occupied) clear = Math.min(clear, Math.hypot(x - point.x, y - point.y));
        // Clearance matters up to 100 units; beyond that, staying near the
        // gate wins.
        const score = Math.min(clear, 100) - (radius - r) * 0.08 - Math.abs(offset) * 30;
        if (score > bestScore) {
          bestScore = score;
          best = { angle, x, y };
        }
      }
    }
    if (best) {
      out.push(best);
      occupied.push({ x: best.x, y: best.y });
    }
  }
  return out;
}

/**
 * Bridge anchor for the bridge road, about 120 units outside its gate.
 *
 * The deck must sit ON the road, not beside it. The old anchor was a pure
 * radial point: the road wanders 64 units sideways there, so the deck stood
 * on the grass and the horde crossed the water next to it. The anchor is now
 * the road point nearest to that radial mark, so the deck and the bridge cut
 * line up with the column that walks over them.
 *
 * The river itself stays perpendicular to the arrival axis: the deck is across
 * the water, and the water line stays outside the bailey even when the road
 * arrives at a steep angle.
 */
export function laneBridge(lane: ApproachLane): LanePoint | null {
  if (lane.camp !== 'bridge') return null;
  // The polyline ends with a point pushed 16 units inside the gate; the gate
  // itself is the point before it.
  const gate = lane.points[Math.max(0, lane.points.length - 2)];
  if (!gate) return null;
  const offset = 120;
  const mark = { x: gate.x + Math.cos(lane.gateAngle) * offset, y: gate.y + Math.sin(lane.gateAngle) * offset };
  let best = { x: lane.points[0].x, y: lane.points[0].y };
  let bestDistance = Infinity;
  for (let i = 0; i < lane.points.length - 1; i++) {
    const a = lane.points[i];
    const b = lane.points[i + 1];
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const len = vx * vx + vy * vy;
    const t = len > 0 ? Math.max(0, Math.min(1, ((mark.x - a.x) * vx + (mark.y - a.y) * vy) / len)) : 0;
    const px = a.x + vx * t;
    const py = a.y + vy * t;
    const distance = Math.hypot(mark.x - px, mark.y - py);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = { x: px, y: py };
    }
  }
  return best;
}

/**
 * Bearing of the road where it passes a point.
 *
 * A bridge deck must run along the road that crosses it, not along the radial
 * axis of the gate: the road wanders, and a deck built on the radial met the
 * road at a corner instead of at its end.
 */
export function laneTangentAt(lane: ApproachLane, point: LanePoint): number {
  let bestIndex = 0;
  let best = Infinity;
  lane.points.forEach((candidate, index) => {
    const distance = (candidate.x - point.x) ** 2 + (candidate.y - point.y) ** 2;
    if (distance < best) {
      best = distance;
      bestIndex = index;
    }
  });
  const a = lane.points[Math.max(0, bestIndex - 1)];
  const b = lane.points[Math.min(lane.points.length - 1, bestIndex + 1)];
  return Math.atan2(b.y - a.y, b.x - a.x);
}

/** Distance from a point to a segment, used to keep props off the roads. */
export function pointToSegment(x: number, y: number, a: LanePoint, b: LanePoint): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len = vx * vx + vy * vy;
  const t = len > 0 ? Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / len)) : 0;
  return Math.hypot(x - (a.x + vx * t), y - (a.y + vy * t));
}

/** Nearest point on any road centreline, with its distance. */
export function nearestPointOnLanes(x: number, y: number, lanes: ApproachLane[]): { x: number; y: number; distance: number } {
  let best = { x, y, distance: Infinity };
  for (const lane of lanes) {
    for (let i = 0; i < lane.points.length - 1; i++) {
      const a = lane.points[i];
      const b = lane.points[i + 1];
      const vx = b.x - a.x;
      const vy = b.y - a.y;
      const len = vx * vx + vy * vy;
      const t = len > 0 ? Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / len)) : 0;
      const px = a.x + vx * t;
      const py = a.y + vy * t;
      const distance = Math.hypot(x - px, y - py);
      if (distance < best.distance) best = { x: px, y: py, distance };
    }
  }
  return best;
}

/** Nearest distance to any road centreline. */
export function distanceToLanes(x: number, y: number, lanes: ApproachLane[]): number {
  let best = Infinity;
  for (const lane of lanes) {
    for (let i = 0; i < lane.points.length - 1; i++) {
      best = Math.min(best, pointToSegment(x, y, lane.points[i], lane.points[i + 1]));
    }
  }
  return best;
}

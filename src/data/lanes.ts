/**
 * The four invasion roads. Every road starts far outside the playfield, runs to
 * the matching gate of the outer bailey and stops just inside it. Scenery and
 * enemy movement consume the same points, so a visible road is always a road
 * enemies actually use.
 *
 * The long outside stretch is deliberate: walkers spend 25-35 s on the road
 * before reaching the walls, which is what makes the first waves readable.
 *
 * Order is the wave direction order: 0 north, 1 east, 2 south, 3 west.
 */
export interface LanePoint {
  x: number;
  y: number;
}

export interface ApproachLane {
  id: 'north' | 'east' | 'south' | 'west';
  /** Main cobbled width; the earth shoulder is wider. */
  width: number;
  points: LanePoint[];
}

/** Must match the octagonal bailey radius used by `rampartModel`. */
export function gateRadius(worldSize: number, dungeon = 1): number {
  const lvl = Math.max(1, Math.min(10, dungeon));
  return (worldSize / 2) * (0.585 + lvl * 0.0125);
}

/** How far outside the island a wave spawns. Keeps early waves slow. */
export function spawnDepth(worldSize: number): number {
  return Math.round(worldSize * 0.26);
}

export function approachLanes(worldSize: number, keepX: number, keepY: number, dungeon = 1): ApproachLane[] {
  const half = worldSize / 2;
  const gate = gateRadius(worldSize, dungeon);
  const outside = gate + 34;
  const edge = spawnDepth(worldSize);
  const inside = 16;
  return [
    {
      id: 'north',
      width: 42,
      points: [
        { x: keepX + half * 0.19, y: -edge },
        { x: keepX + half * 0.15, y: keepY - gate - half * 0.34 },
        { x: keepX + half * 0.03, y: keepY - outside - 86 },
        { x: keepX, y: keepY - gate },
        { x: keepX + 2, y: keepY - gate + inside },
      ],
    },
    {
      id: 'east',
      width: 48,
      points: [
        { x: worldSize + edge, y: keepY + half * 0.17 },
        { x: keepX + gate + half * 0.22, y: keepY + half * 0.2 },
        { x: keepX + outside + 92, y: keepY + half * 0.035 },
        { x: keepX + gate, y: keepY },
        { x: keepX + gate - inside, y: keepY + 2 },
      ],
    },
    {
      id: 'south',
      width: 62,
      points: [
        { x: keepX + half * 0.11, y: worldSize + edge },
        { x: keepX + half * 0.17, y: keepY + gate + half * 0.32 },
        { x: keepX + half * 0.03, y: keepY + outside + 104 },
        { x: keepX, y: keepY + gate },
        { x: keepX - 2, y: keepY + gate - inside },
      ],
    },
    {
      id: 'west',
      width: 42,
      points: [
        { x: -edge, y: keepY - half * 0.14 },
        { x: keepX - gate - half * 0.23, y: keepY - half * 0.18 },
        { x: keepX - outside - 84, y: keepY - half * 0.035 },
        { x: keepX - gate, y: keepY },
        { x: keepX - gate + inside, y: keepY - 2 },
      ],
    },
  ];
}

/** Distance from a point to a segment, used to keep props off the roads. */
export function pointToSegment(x: number, y: number, a: LanePoint, b: LanePoint): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len = vx * vx + vy * vy;
  const t = len > 0 ? Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / len)) : 0;
  return Math.hypot(x - (a.x + vx * t), y - (a.y + vy * t));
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

/** Total road length from the spawn point to the gate. */
export function laneLength(lane: ApproachLane): number {
  let total = 0;
  for (let i = 0; i < lane.points.length - 1; i++) {
    total += Math.hypot(lane.points[i + 1].x - lane.points[i].x, lane.points[i + 1].y - lane.points[i].y);
  }
  return total;
}

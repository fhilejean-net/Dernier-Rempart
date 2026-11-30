/**
 * The four invasion roads. Every road starts outside the playfield, runs to
 * the matching gate of the outer bailey and stops just inside it. Scenery and
 * enemy movement consume the same points, so a visible road is always a road
 * enemies actually use.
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

/** Must match the bailey radius used by `rampartModel`. */
export function gateRadius(worldSize: number): number {
  return (worldSize / 2) * 0.72;
}

export function approachLanes(worldSize: number, keepX: number, keepY: number): ApproachLane[] {
  const half = worldSize / 2;
  const gate = gateRadius(worldSize);
  const outside = gate + 30;
  const edge = 42;
  const inside = 14;
  return [
    {
      id: 'north',
      width: 42,
      points: [
        { x: keepX + half * 0.2, y: -edge },
        { x: keepX + half * 0.16, y: keepY - gate - half * 0.3 },
        { x: keepX + half * 0.02, y: keepY - outside - 72 },
        { x: keepX, y: keepY - gate },
        { x: keepX + 2, y: keepY - gate + inside },
      ],
    },
    {
      id: 'east',
      width: 48,
      points: [
        { x: worldSize + edge, y: keepY + half * 0.17 },
        { x: keepX + gate + half * 0.21, y: keepY + half * 0.2 },
        { x: keepX + outside + 82, y: keepY + half * 0.035 },
        { x: keepX + gate, y: keepY },
        { x: keepX + gate - inside, y: keepY + 2 },
      ],
    },
    {
      id: 'south',
      width: 62,
      points: [
        { x: keepX - half * 0.1, y: worldSize + edge },
        { x: keepX - half * 0.16, y: keepY + gate + half * 0.29 },
        { x: keepX - half * 0.03, y: keepY + outside + 98 },
        { x: keepX, y: keepY + gate },
        { x: keepX - 2, y: keepY + gate - inside },
      ],
    },
    {
      id: 'west',
      width: 42,
      points: [
        { x: -edge, y: keepY - half * 0.14 },
        { x: keepX - gate - half * 0.22, y: keepY - half * 0.18 },
        { x: keepX - outside - 78, y: keepY - half * 0.035 },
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

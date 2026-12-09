export interface RiverPoint {
  x: number;
  y: number;
}

export interface RiverPlan {
  /** Centreline from one border to the other. */
  points: RiverPoint[];
  /** The two ends, where a source/marsh pond hides the ribbon's cut. */
  ends: [RiverPoint, RiverPoint];
}

/**
 * A river that actually crosses the map.
 *
 * The old ribbon was only 920 units long and stopped dead in the meadow. It
 * now runs from one side of the terrain to the other, under the bridge, and
 * ends in fog and trees; `ends` is where the scenery puts a pond so the water
 * never reads as a cut rectangle. The line stays tangent to the bailey (it is
 * perpendicular to the bridge road, hundreds of units outside the wall), so
 * extending it cannot flood the village.
 */
export function riverPlan(anchor: RiverPoint, angle: number, worldSize: number): RiverPlan {
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const center = worldSize / 2;
  // The ground mesh is `worldSize + 760` wide; stay 60 units inside it so the
  // water always has terrain under it.
  const reach = worldSize / 2 + 320;
  // Each side of the bridge has its own distance to the border: the map is a
  // rectangle, so a symmetric span would stop short on one side.
  const limitFor = (sign: number): number => {
    let best = Infinity;
    for (const [component, anchorComponent] of [
      [nx, anchor.x],
      [ny, anchor.y],
    ] as const) {
      const direction = component * sign;
      if (Math.abs(direction) < 1e-4) continue;
      const target = direction > 0 ? center + reach : center - reach;
      const distance = (target - anchorComponent) / direction;
      if (distance > 0) best = Math.min(best, distance);
    }
    return Number.isFinite(best) ? best : worldSize;
  };
  const forward = Math.max(180, Math.min(worldSize * 0.95, limitFor(1) * 0.98));
  const backward = Math.max(180, Math.min(worldSize * 0.95, limitFor(-1) * 0.98));
  const span = forward + backward;
  const steps = Math.max(20, Math.ceil(span / 58));
  const points: RiverPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const s = -backward + t * span;
    // A gentle meander (±46) that cannot bring the water inside the bailey.
    // It is dead straight for 60 units either side of the bridge, then eases
    // into the meander: a drifting centreline used to slide the water along
    // the deck, so one end of the bridge stood on grass.
    const straight = Math.max(0, Math.min(1, (Math.abs(s) - 60) / 120));
    const driftFade = straight * straight * (3 - 2 * straight);
    const drift = (Math.sin(t * 2.6 * Math.PI) * 34 + Math.sin(t * 5.1 * Math.PI + 0.7) * 12) * driftFade;
    points.push({
      x: anchor.x + nx * s + Math.cos(angle) * drift,
      y: anchor.y + ny * s + Math.sin(angle) * drift,
    });
  }
  return { points, ends: [points[0], points[points.length - 1]] };
}

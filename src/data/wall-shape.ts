/**
 * Shape helpers for the visible bailey wall.
 *
 * They live in a DOM-free module so the unit tests can prove two things
 * without a WebGL context: the wall ribbons stop inside the gatehouse piers
 * (never across the doorway, never in the middle of a field), and every span
 * covers the whole outline between two gates.
 */
export const WALL_PIER_HALF = 6.5;

export interface WallSpan {
  start: number;
  end: number;
}

/** Half-angle of the gap cut out of a wall span for one gatehouse. */
export function wallGateCut(gateAngle: number, gateWidth: number, radius: number): number {
  // The last wall section ends this far inside the pier footprint, measured
  // sideways from the gate axis: enough overlap to hide the joint, never
  // enough to narrow the visible doorway (clear half-width = gateWidth − 6.5).
  const reach = Math.max(0, gateWidth - WALL_PIER_HALF + 1.8);
  return Math.asin(Math.min(0.45, reach / Math.max(1, radius)));
}

/** Angular spans covered by masonry, in [0, 4π] to keep the wrap span last. */
export function wallSpans(
  gates: number[],
  gateWidths: number[],
  radiusAt: (angle: number) => number,
): WallSpan[] {
  const twoPi = Math.PI * 2;
  const items = gates
    .map((angle, i) => {
      const a = ((angle % twoPi) + twoPi) % twoPi;
      return { a, w: gateWidths[i] ?? 38 };
    })
    .sort((p, q) => p.a - q.a);
  const spans: WallSpan[] = [];
  for (let i = 0; i < items.length; i++) {
    const cur = items[i];
    const next = items[(i + 1) % items.length];
    const start = cur.a + wallGateCut(cur.a, cur.w, radiusAt(cur.a));
    const end =
      next.a +
      (i + 1 >= items.length ? twoPi : 0) -
      wallGateCut(next.a, next.w, radiusAt(next.a));
    if (end > start + 0.001) spans.push({ start, end });
  }
  return spans;
}

/** Shortest absolute angle between two bearings. */
export function angleGap(a: number, b: number): number {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

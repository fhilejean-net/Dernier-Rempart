/**
 * Outer half-width of the training hall, in H, for a number of earned rooms.
 *
 * The base hall is ±1.3 H; each earned room adds a 0.95 H wing at
 * ±(1.9 + rank × 0.95) H. The palisade cut in `zones.ts` and its tests read
 * this single table instead of hard-coding a wider gap.
 */
export function trainingHallHalf(rooms: number): { left: number; right: number } {
  const earned = Math.max(0, Math.min(4, Math.round(rooms)));
  const side = (sign: -1 | 1): number => {
    let outer = 1.3;
    for (let i = 0; i < earned; i++) {
      if ((i % 2 === 0 ? 1 : -1) !== sign) continue;
      const rank = Math.floor(i / 2);
      outer = Math.max(outer, 1.9 + rank * 0.95 + 0.475);
    }
    return outer;
  };
  return { left: side(-1), right: side(1) };
}

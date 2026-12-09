/**
 * Whether the attack clip must replay on this frame.
 *
 * The clip key alone is not enough: two attacks in a row keep the key on
 * 'attack', so a check of the key never restarts the clip and the finished
 * pose freezes the king in place. Pit fights show it most, because one pit
 * fighter survives 4–6 hits in a row. Every new swing (a new `swing` id) must
 * restart the clip.
 */
export function attackNeedsRestart(currentKey: string | null, lastSwing: number, swing: number): boolean {
  return currentKey !== 'attack' || swing !== lastSwing;
}

/**
 * The pit's +Z gate, in one place.
 *
 * The palisade drawing (`zones.ts`) and the squad entry (`field-zones.ts`)
 * used to own separate numbers: six fighters were spread ±90 u while the
 * visible opening is ~±21 u, so two of them walked through the fence on their
 * way in. The render gap and the walkable portal are now read from here, and
 * the test asserts every fighter starts inside the portal.
 */

/** Half-angle of the palisade opening, in radians (drawing). */
export const PIT_GATE_HALF = 0.36;

/** Inner face of the two masonry pillars, from the gate axis. */
export const PIT_PORTAL_HALF = 21.5;

/** Conservative body radius that must fit between the pillars. */
export const PIT_BODY_RADIUS = 13;

/** Centre offset available to a fighter: the portal, minus its body. */
export const PIT_ENTRY_HALF = PIT_PORTAL_HALF - PIT_BODY_RADIUS;

/** Lateral offset of fighter `index` in a squad of `count` entering by +Z. */
export function pitEntryOffset(index: number, count: number): number {
  if (count <= 1) return 0;
  return ((index / (count - 1)) * 2 - 1) * PIT_ENTRY_HALF;
}

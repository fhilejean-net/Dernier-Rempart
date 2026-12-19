import { HERO_HEIGHT } from './balance';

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

/**
 * H — the arena gate faces the keep, not world +Y.
 *
 * The renderer turns the pit group by this bearing, so the portcullis and the
 * palisade opening look at the castle. The squad must enter through that same
 * opening: its muster points are derived from the bearing instead of the old
 * hard-coded +Y offsets, which only matched a gate that never turned.
 */
export function pitGateAngle(zone: { x: number; y: number }, keepX: number, keepY: number): number {
  return Math.atan2(keepX - zone.x, keepY - zone.y);
}

/**
 * World → pit-local coordinates. Local +Z is the gate axis (toward the keep),
 * local +X is its right-hand side. The visual ellipse and the gameplay clamp
 * must use the same frame now that the arena turns to face the castle.
 */
export function pitLocalPoint(
  zone: { x: number; y: number },
  keepX: number,
  keepY: number,
  x: number,
  y: number,
): { x: number; y: number; angle: number } {
  const angle = pitGateAngle(zone, keepX, keepY);
  const gateX = Math.sin(angle);
  const gateY = Math.cos(angle);
  const dx = x - zone.x;
  const dy = y - zone.y;
  return { x: dx * gateY - dy * gateX, y: dx * gateX + dy * gateY, angle };
}

/** Local → world, the inverse of `pitLocalPoint`. */
export function pitWorldPoint(
  zone: { x: number; y: number },
  angle: number,
  localX: number,
  localY: number,
): { x: number; y: number } {
  const gateX = Math.sin(angle);
  const gateY = Math.cos(angle);
  return { x: zone.x + localX * gateY + localY * gateX, y: zone.y - localX * gateX + localY * gateY };
}

/**
 * Clamp a point inside the rotated sand ellipse. `inset` leaves the palisade
 * itself outside the walkable sand (0.9 for enemies, 0.92 for the hero).
 */
export function pitClamp(
  zone: { x: number; y: number; rx: number; ry: number },
  keepX: number,
  keepY: number,
  x: number,
  y: number,
  inset = 0.9,
): { x: number; y: number } {
  const local = pitLocalPoint(zone, keepX, keepY, x, y);
  const nx = local.x / (zone.rx * inset);
  const ny = local.y / (zone.ry * inset);
  const n = Math.hypot(nx, ny);
  if (n <= 1) return { x, y };
  const lx = (nx / n) * zone.rx * inset;
  const ly = (ny / n) * zone.ry * inset;
  return pitWorldPoint(zone, local.angle, lx, ly);
}

/**
 * Muster point of fighter `index`, just outside the gate on the keep's side.
 * Local +Z is the gate axis, local +X is its right-hand side; `pitEntryOffset`
 * keeps every body inside the portal.
 */
export function pitEntryPoint(
  zone: { x: number; y: number; ry: number },
  keepX: number,
  keepY: number,
  index: number,
  count: number,
): { x: number; y: number; angle: number } {
  const angle = pitGateAngle(zone, keepX, keepY);
  // Local +Z is the gate. Mustering on the keep's side means +Z, not the
  // back of the ellipse: the old `- gate * out` put the squad behind the
  // palisade, so their walk-in crossed the back fence instead of the portal.
  return { ...pitWorldPoint(zone, angle, pitEntryOffset(index, count), zone.ry + 24), angle };
}

/** ——— Fosse des Dalles ——— */

/** Number of ember tiles set into the sand. */
export const PIT_TRAP_COUNT = 3;

/** Radius in which the hero lights the active tile. */
export const PIT_TRAP_RADIUS = 34;

/** Radius of the flame eruption. */
export const PIT_TRAP_BLAST = 82;

/** Seconds the hero must stay on the active tile before the eruption. */
export const PIT_TRAP_ARM_SECONDS = 0.45;

/** Seconds before the next tile can be lit. */
export const PIT_TRAP_COOLDOWN = 1.1;

/** Public fervour gauge: kills and eruptions fill it, 100 triggers an ovation. */
export const PIT_FERVEUR_MAX = 100;
export const PIT_FERVEUR_KILL = 12;
export const PIT_FERVEUR_ERUPTION = 26;
export const PIT_FERVEUR_EXTRA_HIT = 10;
export const PIT_FERVEUR_CHAMPION = 30;
export const PIT_OVATION_HEAL = 0.18;

/** Crowd combo: each kill or eruption in a chain boosts the next gain. */
export const PIT_COMBO_WINDOW = 3.5;
export const PIT_COMBO_STEP = 0.12;
export const PIT_COMBO_MAX_BONUS = 1.2;

/** The tile that just erupted keeps burning: area damage over time. */
export const PIT_BURN_SECONDS = 2.4;
export const PIT_BURN_RADIUS = PIT_TRAP_BLAST * 0.85;
export const PIT_BURN_TICK_SECONDS = 0.4;
export const PIT_BURN_TICK_DAMAGE = 0.3;
export const PIT_BURN_TICK_PER_LEVEL = 0.04;

export type PitTrial = 'melee' | 'champion';

/** Every third round is a champion duel. */
export function pitTrialForRound(round: number): PitTrial {
  return round > 0 && round % 3 === 0 ? 'champion' : 'melee';
}

/**
 * Local positions of the three ember tiles, as a triangle around the arena
 * centre. Stored once so the arena art, the renderer marker and the gameplay
 * eruption all share the exact same spots.
 */
export function pitTrapSpots(): { x: number; y: number }[] {
  return [
    { x: -1.6 * HERO_HEIGHT, y: 0.65 * HERO_HEIGHT },
    { x: 1.6 * HERO_HEIGHT, y: 0.65 * HERO_HEIGHT },
    { x: 0, y: -1.45 * HERO_HEIGHT },
  ];
}

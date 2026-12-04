/**
 * G3 — boss rules, kept pure so the phase thresholds, telegraph windows and
 * dodge geometry can be tested without a renderer.
 *
 * A boss has three phases. It announces a ground attack (circle or cone) for
 * 0.8 s, then resolves it; a hero who leaves the shape or rolls through it
 * takes nothing. After a big attack the boss is vulnerable for 2.2 s.
 */

export const BOSS_TELEGRAPH_SECONDS = 0.8;
export const BOSS_VULNERABLE_SECONDS = 2.2;
export const BOSS_VULNERABLE_MULT = 1.5;
export const BOSS_PHASE_THRESHOLDS = [0.66, 0.33] as const;
export const BOSS_CIRCLE_RADIUS = 132;
export const BOSS_CONE_LENGTH = 300;
export const BOSS_CONE_HALF_ANGLE = 0.62;
export const BOSS_ATTACK_INTERVAL = 5.2;

export type TelegraphKind = 'circle' | 'cone';

/** 0 above 66 % HP, 1 between 66 % and 33 %, 2 below 33 %. */
export function bossPhaseFor(hp: number, maxHp: number): number {
  const ratio = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
  if (ratio <= BOSS_PHASE_THRESHOLDS[1]) return 2;
  if (ratio <= BOSS_PHASE_THRESHOLDS[0]) return 1;
  return 0;
}

/** Cohérence du telegraph : 0.8 s, jamais une attaque instantanée. */
export function telegraphIsReadable(seconds: number): boolean {
  return Math.abs(seconds - BOSS_TELEGRAPH_SECONDS) < 1e-9;
}

/**
 * Does a resolved telegraph hit the hero? `angle` is the cone direction at
 * the start of the wind-up; `heroAngle` its bearing from the boss. The circle
 * is centred on the hero's position at wind-up, so simply walking or rolling
 * out of it is a real dodge.
 */
export function telegraphHits(
  kind: TelegraphKind,
  distance: number,
  heroAngleDelta: number,
): boolean {
  if (kind === 'circle') return distance <= BOSS_CIRCLE_RADIUS;
  return distance <= BOSS_CONE_LENGTH && Math.abs(heroAngleDelta) <= BOSS_CONE_HALF_ANGLE;
}

import type { BuildingType } from '../types';
import { HERO_HEIGHT } from './balance';

/**
 * E2/G — the one scale table, in hero heights. `kit.ts` turns it into world
 * units for the models, the game sizes build circles from the footprint, and
 * the CI scale gate reads the same numbers. No second table to drift.
 *
 * G: the E2 pass had shrunk every house to a shed (a 2.2 H "tower" next to a
 * 1 H king, a 1.9 H farm). Heights are now 2.6–3.0 H for the built village —
 * the king is clearly one storey shorter than his watchposts — while the
 * Donjon keeps its 3.4–4.6 H and stays the tallest silhouette on the field.
 *
 * H — the table is the P1 height; `GROWTH` lifts every tier by 0.75 %. The
 * towers were lowered by 0.07–0.02 H so their P5 body still clears the
 * 0.88 × Donjon 1 cap (2.99 H): they now grow instead of shrinking, and stay
 * under the keep at every tier.
 */
export const BUILDING_HEIGHT_H: Record<BuildingType, number> = {
  archers: 2.88, // tour de guet
  siege: 2.78,
  wall: 2.05,
  barracks: 3.05,
  trap: 0.85,
  mage: 2.88, // tourelle
  forge: 2.9,
  chapel: 2.9,
  farm: 2.6,
  mine: 2.85,
  market: 2.9,
  tavern: 2.9,
  stable: 2.85,
  flag: 1.5,
  torch: 1.2,
  garden: 1.0,
  fountain: 1.6,
  statue: 1.8,
};

/** Largest horizontal dimension, in hero heights. */
export const BUILDING_FOOT_H: Record<BuildingType, number> = {
  archers: 2.0,
  siege: 3.05,
  wall: 2.0,
  barracks: 4.15,
  trap: 1.55,
  mage: 2.0,
  forge: 3.15,
  chapel: 3.15,
  farm: 3.7,
  mine: 3.15,
  market: 3.15,
  tavern: 3.15,
  stable: 3.15,
  flag: 1.1,
  torch: 0.95,
  garden: 2.2,
  fountain: 2.2,
  statue: 2.0,
};

/** Build-circle radius: half the footprint, plus a small ring margin. */
export function buildRadiusFor(type: BuildingType): number {
  return Math.max(30, (BUILDING_FOOT_H[type] * HERO_HEIGHT) / 2 + 6);
}

/** Widest building circle in the game, used by the layout guard. */
export const MAX_BUILD_RADIUS = Math.max(...Object.keys(BUILDING_FOOT_H).map((type) => buildRadiusFor(type as BuildingType)));

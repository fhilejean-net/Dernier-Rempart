import type { BuildingType } from '../types';
import { HERO_HEIGHT } from './balance';

/**
 * E2 — the one scale table, in hero heights. `kit.ts` turns it into world
 * units for the models, the game sizes build circles from the footprint, and
 * the CI scale gate reads the same numbers. No second table to drift.
 */
export const BUILDING_HEIGHT_H: Record<BuildingType, number> = {
  archers: 2.2, // tour de guet ≤ 2,3 H
  siege: 2.0,
  wall: 1.5,
  barracks: 2.3,
  trap: 0.75,
  mage: 2.25, // tourelle ≤ 2,3 H
  forge: 2.1,
  chapel: 2.2,
  farm: 1.9, // grange ≤ 2 H
  mine: 2.1,
  market: 2.1,
  tavern: 2.1,
  stable: 2.0,
  flag: 1.25,
  torch: 1.0,
  garden: 0.9,
  fountain: 1.35,
  statue: 1.5,
};

/** Largest horizontal dimension, in hero heights. */
export const BUILDING_FOOT_H: Record<BuildingType, number> = {
  archers: 1.8,
  siege: 2.8,
  wall: 1.8,
  barracks: 3.8,
  trap: 1.4,
  mage: 1.8,
  forge: 2.9,
  chapel: 2.9,
  farm: 3.4,
  mine: 2.9,
  market: 2.9,
  tavern: 2.9,
  stable: 2.9,
  flag: 1.0,
  torch: 0.9,
  garden: 2.0,
  fountain: 2.0,
  statue: 1.8,
};

/** Build-circle radius: half the footprint, plus a small ring margin. */
export function buildRadiusFor(type: BuildingType): number {
  return Math.max(30, (BUILDING_FOOT_H[type] * HERO_HEIGHT) / 2 + 6);
}

/** Widest building circle in the game, used by the layout guard. */
export const MAX_BUILD_RADIUS = Math.max(...Object.keys(BUILDING_FOOT_H).map((type) => buildRadiusFor(type as BuildingType)));

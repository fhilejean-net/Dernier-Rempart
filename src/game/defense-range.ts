import { BUILDINGS, SOLDIER_ENGAGE_RADIUS, buildingStats } from '../data/buildings';
import type { BuildingType } from '../types';
import type { Game } from './game';

export interface DefenseRangeView {
  /** Building centre. */
  x: number;
  y: number;
  /** Real firing radius of this building, in world units. */
  range: number;
  /**
   * Firing radius at the next tier, or null when this is the last tier (or
   * when the building's reach does not grow with tiers, like the barracks).
   */
  nextRange: number | null;
  /** Colour of the current ring; the next-tier ring is a dashed outline. */
  color: string;
}

const RANGE_COLOR: Record<string, string> = {
  archers: '#ffd166',
  mage: '#9fe3ff',
  siege: '#ff9d7a',
  trap: '#e0c9a0',
  barracks: '#ff8f8f',
};

/**
 * The reach of one defence, read from the very numbers the combat code uses:
 * `buildingStats(...).range` for every armed building, and
 * `SOLDIER_ENGAGE_RADIUS` for the barracks (the radius its soldiers query,
 * see `updateSoldiers`). Nothing here is decorative.
 */
export function defenseRangeFor(type: BuildingType, tier: number, branch: number | undefined): {
  range: number;
  nextRange: number | null;
} {
  const def = BUILDINGS[type];
  if (!def || def.cat !== 'defense') return { range: 0, nextRange: null };
  if (type === 'barracks') {
    // Soldiers chase beyond this radius once engaged, but 460 u is where they
    // pick a target: that is the ring the player needs to see.
    return { range: SOLDIER_ENGAGE_RADIUS, nextRange: null };
  }
  const range = buildingStats(type, tier, branch).range;
  if (!(range >= 40)) return { range: 0, nextRange: null };
  const maxTier = def.maxTier ?? 5;
  const next = tier < maxTier ? buildingStats(type, tier + 1, branch).range : 0;
  return { range, nextRange: next > range + 0.5 ? next : null };
}

/**
 * The defence range to draw, if the hero stands inside a built defence plot's
 * circle. The range is the exact number the tower uses to acquire targets.
 */
export function defenseRangeAt(game: Game, heroX: number, heroY: number): DefenseRangeView | null {
  let best: { distance: number; view: DefenseRangeView } | null = null;
  for (const slot of game.slots) {
    const building = slot.building;
    if (!building || building.hp <= 0) continue;
    const def = BUILDINGS[building.type];
    if (!def || def.cat !== 'defense') continue;
    const { range, nextRange } = defenseRangeFor(building.type, building.tier, building.branch);
    if (!(range > 0)) continue;
    const distance = Math.hypot(heroX - slot.x, heroY - slot.y);
    if (distance > game.slotRadius(slot)) continue;
    // Several defence circles may overlap; show the nearest building.
    if (!best || distance < best.distance) {
      best = {
        distance,
        view: {
          x: slot.x,
          y: slot.y,
          range,
          nextRange,
          color: RANGE_COLOR[building.type] ?? '#ffd166',
        },
      };
    }
  }
  return best?.view ?? null;
}

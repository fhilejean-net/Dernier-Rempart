import { BUILDINGS, buildingStats } from '../data/buildings';
import type { Game } from './game';

export interface DefenseRangeView {
  /** Building centre. */
  x: number;
  y: number;
  /** Real firing radius of this building, in world units. */
  range: number;
  color: string;
}

const RANGE_COLOR: Record<string, string> = {
  archers: '#ffd166',
  mage: '#9fe3ff',
  siege: '#ff9d7a',
  trap: '#e0c9a0',
};

/**
 * The defence range to draw, if the hero stands inside a built defence plot's
 * circle. The range is `buildingStats(...).range`, the exact number the tower
 * uses to acquire targets — not a decorative circle.
 */
export function defenseRangeAt(game: Game, heroX: number, heroY: number): DefenseRangeView | null {
  let best: { distance: number; view: DefenseRangeView } | null = null;
  for (const slot of game.slots) {
    const building = slot.building;
    if (!building || building.hp <= 0) continue;
    const def = BUILDINGS[building.type];
    if (!def || def.cat !== 'defense') continue;
    const stats = buildingStats(building.type, building.tier, building.branch);
    if (!(stats.range >= 40)) continue;
    const distance = Math.hypot(heroX - slot.x, heroY - slot.y);
    if (distance > game.slotRadius(slot)) continue;
    // Several defence circles may overlap; show the nearest building.
    if (!best || distance < best.distance) {
      best = {
        distance,
        view: {
          x: slot.x,
          y: slot.y,
          range: stats.range,
          color: RANGE_COLOR[building.type] ?? '#ffd166',
        },
      };
    }
  }
  return best?.view ?? null;
}

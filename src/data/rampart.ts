import type { L10n } from '../types';

/**
 * The city barriers, bought at the rampart yard.
 *
 * They are separate from the Donjon: the keep opens new plots, the yard makes
 * the wall itself sturdier. Every level changes the silhouette (wood, stone,
 * walkway, tower crowns) and adds 4 % to the Donjon's maximum HP, so the coins
 * spent on stone are felt in the next wave.
 */
export const RAMPART_MAX = 5;

/** Build-circle radius of the yard, in world units. */
export const RAMPART_YARD_RADIUS = 46;

export const RAMPART_NAMES: L10n[] = [
  { fr: 'Palissade de rondins', en: 'Log Palisade' },
  { fr: 'Palissade renforcée', en: 'Reinforced Palisade' },
  { fr: 'Rempart de pierre', en: 'Stone Rampart' },
  { fr: 'Rempart crénelé', en: 'Crenellated Rampart' },
  { fr: 'Forteresse de pierre', en: 'Stone Fortress' },
];

export const RAMPART_DESC: L10n[] = [
  {
    fr: 'Des rondins serrés. Elle arrête un homme, pas une horde.',
    en: 'Tight logs. It stops a man, not a horde.',
  },
  {
    fr: 'Pieux plus hauts, sabots de pierre et tours de guet.',
    en: 'Taller stakes, stone footings and watchtowers.',
  },
  {
    fr: 'Un vrai mur de maçonnerie, avec créneaux et châtelets.',
    en: 'A real masonry wall, with crenellations and gatehouses.',
  },
  {
    fr: 'Un chemin de ronde couvert et des tours couronnées.',
    en: 'A covered walkway and crowned towers.',
  },
  {
    fr: 'Mâchicoulis, tours de fer et bastion : la ville est une forteresse.',
    en: 'Machicolations, iron towers and a bastion: the city is a fortress.',
  },
];

/** Cost to go from `level` to `level + 1`; the Donjon raises the price. */
const BASE_COST = [0, 140, 340, 820, 1750];

export function clampRampart(level: unknown): number {
  const n = Math.floor(Number(level) || 1);
  return Math.max(1, Math.min(RAMPART_MAX, n));
}

export function rampartName(level: number): L10n {
  return RAMPART_NAMES[clampRampart(level) - 1];
}

export function rampartDescription(level: number): L10n {
  return RAMPART_DESC[clampRampart(level) - 1];
}

/** 0 when the wall is already a fortress. */
export function rampartUpgradeCost(level: number, dungeon = 1): number {
  const current = clampRampart(level);
  if (current >= RAMPART_MAX) return 0;
  const scale = 1 + (Math.max(1, dungeon) - 1) * 0.45;
  return Math.round(BASE_COST[current] * scale);
}

/** Donjon HP multiplier: every stone course is 4 % more keep. */
export function rampartHpMult(level: number): number {
  return 1 + 0.04 * (clampRampart(level) - 1);
}

/** The silhouette the renderer builds for a bought level. */
export interface RampartDesign {
  level: number;
  /** Wood at 1–2, masonry from 3. */
  stone: boolean;
  /** Stone footings, taller stakes and pointed tips at 2+. */
  reinforced: boolean;
  /** Covered walkway and crowned towers at 4+. */
  walkway: boolean;
  /** Machicolations, iron roofs and the tallest bastion at 5. */
  fortress: boolean;
  /**
   * Extra wall thickness, in world units. Height stays out of it: the scale
   * gate caps the whole bailey at 2 H, and the older stone wall already used
   * that room. Mass, footings and ironwork carry the weight instead.
   */
  depthBonus: number;
}

export function rampartDesign(level: number): RampartDesign {
  const lv = clampRampart(level);
  return {
    level: lv,
    stone: lv >= 3,
    reinforced: lv >= 2,
    walkway: lv >= 4,
    fortress: lv >= 5,
    depthBonus: [0, 2, 4.5, 6, 7.5][lv - 1],
  };
}

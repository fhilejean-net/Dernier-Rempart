import type { BuildingType } from '../../types';

/**
 * E3 — tier vocabulary. Every building gains two readable pieces per tier,
 * tagged `aggressive` (spikes, plates, weapons, war banners) or `techno`
 * (gears, pulleys, winches, steam, emissive runes). The list is data first so
 * the unit test can score it without building geometry, and the same list is
 * what kitBuilding actually bolts onto the plot.
 *
 * P1 Rustique: the plain kit body, no addition.
 * P2 Renforcé: iron-banded wood, chains, first spikes, banner.
 * P3 Ingénierie: stone and iron frame, pulleys, winch, lantern.
 * P4 Machine de guerre: dark plates, spikes, gears, ballista, war banner.
 * P5 Forteresse technologique: black steel and matte gold, geared mechanism,
 *    pistons, steam, emissive channels.
 */
export type TierPieceKind = 'aggressive' | 'techno';

export interface TierPiece {
  /** Kit part used for the visible geometry. `runes` is drawn emissive. */
  part: string;
  kind: TierPieceKind;
  name: string;
  /** Height of the piece, as a fraction of the plot's hero-height table. */
  h: number;
  /** Offset in the plot, as a fraction of the plot height. */
  x: number;
  z: number;
  rot?: number;
}

type Spec = [part: string, kind: TierPieceKind, name: string, h: number, x: number, z: number, rot?: number];

/**
 * Eight pieces per building, in tier order: P2 gets the first two, P3 the
 * next two, and so on. No two building types share the same vocabulary.
 */
const TIERS: Record<BuildingType, [Spec, Spec, Spec, Spec, Spec, Spec, Spec, Spec]> = {
  archers: [
    ['fence_stone_straight', 'aggressive', 'Pieux de guet', 0.1, 0.34, 0.26, 0.2],
    ['flag_red', 'aggressive', 'Bannière de guerre', 0.34, -0.3, 0.24, -0.2],
    ['bucket_arrows', 'aggressive', 'Râtelier de flèches', 0.09, 0.24, -0.3, 0.6],
    ['wall_straight_gate', 'techno', 'Herse de soute', 0.13, -0.22, -0.3, 0],
    ['catapult_turret_blue', 'aggressive', 'Baliste pivotante', 0.2, 0.18, 0.06, 0.8],
    ['catapult_arm_blue', 'techno', 'Arbalète à manivelle', 0.16, -0.2, 0.02, -0.5],
    ['building_watermill_wheel_blue', 'techno', 'Treuil à engrenages', 0.22, 0.32, 0.3, 0.4],
    ['runes', 'techno', 'Canaux lumineux', 0.05, 0, 0.12, 0],
  ],
  barracks: [
    ['weaponrack', 'aggressive', 'Râtelier d’armes', 0.16, 0.32, 0.22, 0.2],
    ['flag_red', 'aggressive', 'Bannière de milice', 0.34, -0.32, 0.22, -0.2],
    ['wall_straight_gate', 'aggressive', 'Herse de caserne', 0.16, -0.12, -0.32, 0],
    ['fence_stone_straight', 'aggressive', 'Pieux défensifs', 0.1, 0.34, -0.24, Math.PI / 2],
    ['catapult_turret_blue', 'aggressive', 'Scorpion de rempart', 0.2, 0.16, 0.02, 0.6],
    ['pallet', 'techno', 'Plaques de fer', 0.06, -0.26, -0.06, 0.4],
    ['building_watermill_wheel_blue', 'techno', 'Cabestan de herse', 0.2, 0.3, 0.3, 0.2],
    ['runes', 'techno', 'Runes de ralliement', 0.05, 0, 0.1, 0],
  ],
  forge: [
    ['barrel', 'techno', 'Tonneau de charbon', 0.09, 0.32, 0.24, 0],
    ['resource_stone', 'aggressive', 'Enclume massive', 0.1, -0.3, 0.2, 0.5],
    ['building_lumbermill_saw_blue', 'techno', 'Soufflet à came', 0.18, 0.3, -0.16, 0.5],
    ['crate_A_big', 'aggressive', 'Caisse de minerai', 0.12, -0.3, -0.14, 0.2],
    ['catapult_arm_blue', 'techno', 'Marteau-pilon', 0.24, 0.16, 0.08, -0.7],
    ['wall_straight', 'aggressive', 'Cheminée blindée', 0.2, -0.24, -0.26, 0],
    ['building_watermill_wheel_blue', 'techno', 'Engrenage de forge', 0.26, 0.34, 0.3, 0.2],
    ['runes', 'techno', 'Braises émissives', 0.06, 0, 0.06, 0],
  ],
  farm: [
    ['fence_wood_straight', 'aggressive', 'Clôture à pieux', 0.07, 0.36, 0.28, Math.PI / 2],
    ['barrel', 'aggressive', 'Tonneau de grain', 0.08, -0.3, 0.24, 0],
    ['building_windmill_top_fan_blue', 'techno', 'Rotor de minoterie', 0.28, 0.28, -0.14, 0.4],
    ['crate_B_small', 'aggressive', 'Sacs de récolte', 0.07, -0.28, -0.2, 0.2],
    ['wall_straight_gate', 'techno', 'Herse de grange', 0.13, 0.18, 0.02, 0],
    ['weaponrack', 'aggressive', 'Faux de guerre', 0.14, -0.26, 0.06, 0.4],
    ['building_watermill_wheel_blue', 'techno', 'Roue de moulin', 0.24, 0.32, 0.3, 0.2],
    ['runes', 'techno', 'Sillons lumineux', 0.04, 0, 0.14, 0],
  ],
  mine: [
    ['ladder', 'aggressive', 'Échelle de puits', 0.26, 0.3, 0.22, 0.1],
    ['resource_stone', 'aggressive', 'Bloc de minerai', 0.09, -0.32, 0.2, 0.5],
    ['crate_long_A', 'techno', 'Wagonnet sur rails', 0.14, 0.36, 0.24, 0.1],
    ['wall_straight', 'aggressive', 'Pièces de boisage', 0.12, -0.34, 0.24, 0.3],
    ['building_lumbermill_saw_blue', 'techno', 'Treuil de puits', 0.16, 0.16, 0.04, 0.5],
    ['fence_stone_straight', 'aggressive', 'Étai de pierre', 0.1, -0.24, -0.3, Math.PI / 2],
    ['building_watermill_wheel_blue', 'techno', 'Cabestan de mine', 0.22, 0.32, 0.28, 0.2],
    ['runes', 'techno', 'Veines lumineuses', 0.05, 0, 0.1, 0],
  ],
  market: [
    ['pallet', 'aggressive', 'Étal fortifié', 0.06, 0.32, 0.24, 0],
    ['crate_B_big', 'aggressive', 'Caisse de marchandise', 0.12, -0.3, 0.22, 0.4],
    ['bucket_arrows', 'techno', 'Balance de comptoir', 0.08, 0.28, -0.2, 0.4],
    ['flag_yellow', 'aggressive', 'Enseigne de guerre', 0.3, -0.3, -0.16, 0.2],
    ['catapult_arm_blue', 'techno', 'Grue de chargement', 0.24, 0.18, 0.04, -0.6],
    ['wall_straight', 'aggressive', 'Coffre blindé', 0.16, -0.26, -0.3, 0],
    ['building_watermill_wheel_blue', 'techno', 'Poulie de monnaie', 0.22, 0.32, 0.3, 0.2],
    ['runes', 'techno', 'Sceaux lumineux', 0.05, 0, 0.12, 0],
  ],
  tavern: [
    ['barrel', 'aggressive', 'Tonneau cerclé', 0.1, 0.32, 0.24, 0],
    ['crate_A_small', 'aggressive', 'Caisse de vivres', 0.08, -0.3, 0.22, 0.3],
    ['flag_yellow', 'aggressive', 'Enseigne de taverne', 0.32, 0.28, -0.18, 0.2],
    ['barrel', 'techno', 'Tonnelet à pression', 0.06, -0.28, -0.18, 0],
    ['catapult_arm_blue', 'techno', 'Tireuse à bière', 0.16, 0.16, 0.04, -0.5],
    ['wall_straight', 'aggressive', 'Mur de salle', 0.14, -0.24, -0.3, 0],
    ['building_watermill_wheel_blue', 'techno', 'Poulie de service', 0.2, 0.32, 0.3, 0.2],
    ['runes', 'techno', 'Lanternes braise', 0.05, 0, 0.1, 0],
  ],
  chapel: [
    ['resource_stone', 'aggressive', 'Pierre de soubassement', 0.09, 0.3, 0.22, 0.4],
    ['bucket_water', 'techno', 'Bénitier de guerre', 0.08, -0.3, 0.2, 0.3],
    ['wall_straight_gate', 'aggressive', 'Portail blindé', 0.15, 0.18, 0.02, 0],
    ['ladder', 'techno', 'Échelle de clocher', 0.24, -0.26, -0.18, 0.2],
    ['catapult_turret_blue', 'aggressive', 'Baliste de clocher', 0.18, 0.2, 0.06, 0.6],
    ['flag_yellow', 'aggressive', 'Bannière bénie', 0.3, -0.3, -0.26, 0],
    ['building_watermill_wheel_blue', 'techno', 'Mécanisme de cloche', 0.2, 0.32, 0.3, 0.2],
    ['runes', 'techno', 'Vitrail lumineux', 0.06, 0, 0.12, 0],
  ],
  mage: [
    ['resource_stone', 'aggressive', 'Pierre runique', 0.1, 0.3, 0.22, 0.4],
    ['flag_blue', 'aggressive', 'Bannière arcanique', 0.32, -0.3, 0.22, 0],
    ['bucket_water', 'techno', 'Cristal de canalisation', 0.09, 0.28, -0.18, 0.3],
    ['wall_straight_gate', 'techno', 'Portail scellé', 0.16, 0.16, 0.02, 0],
    ['catapult_turret_blue', 'techno', 'Lentille mobile', 0.18, -0.22, 0.02, 0.5],
    ['fence_stone_straight', 'aggressive', 'Pieux de sanctuaire', 0.1, -0.26, -0.3, Math.PI / 2],
    ['building_watermill_wheel_blue', 'techno', 'Anneau d’engrenages', 0.24, 0.32, 0.3, 0.2],
    ['runes', 'techno', 'Runes de foudre', 0.06, 0, 0.1, 0],
  ],
  siege: [
    ['catapult_turret_blue', 'aggressive', 'Tourelle de siège', 0.22, 0.2, 0.06, 0.5],
    ['pallet', 'aggressive', 'Plaques de blindage', 0.06, -0.3, 0.22, 0.3],
    ['catapult_arm_blue', 'techno', 'Bras de contrepoids', 0.26, 0.18, 0.02, -0.6],
    ['bucket_arrows', 'aggressive', 'Râtelier de traits', 0.08, -0.3, -0.18, 0.3],
    ['wall_straight', 'aggressive', 'Plaque d’acier', 0.16, 0.3, -0.24, 0],
    ['building_lumbermill_saw_blue', 'techno', 'Treuil de tension', 0.18, -0.24, 0.06, 0.4],
    ['building_watermill_wheel_blue', 'techno', 'Roue de manivelle', 0.24, 0.34, 0.3, 0.2],
    ['runes', 'techno', 'Flamme alchimique', 0.06, 0, 0.08, 0],
  ],
  wall: [
    ['fence_stone_straight', 'aggressive', 'Pieux de renfort', 0.1, 0.36, 0, Math.PI / 2],
    ['flag_red', 'aggressive', 'Bannière de rempart', 0.28, -0.34, 0.04, 0],
    ['wall_straight_gate', 'techno', 'Herse de brèche', 0.14, 0.2, 0, 0],
    ['resource_stone', 'aggressive', 'Moellons de renfort', 0.08, -0.28, 0.06, 0.2],
    ['weaponrack', 'aggressive', 'Armes de rempart', 0.14, 0.24, 0.02, 0],
    ['pallet', 'techno', 'Plaques de fer', 0.06, -0.24, -0.04, 0],
    ['building_watermill_wheel_blue', 'techno', 'Poulie de herse', 0.16, 0.32, -0.06, 0.2],
    ['runes', 'techno', 'Glyphes de garde', 0.04, 0, 0.04, 0],
  ],
  trap: [
    ['resource_stone', 'aggressive', 'Bloc de pierre', 0.12, 0.3, 0.2, 0.4],
    ['fence_wood_straight', 'aggressive', 'Pieux acérés', 0.08, -0.3, 0.18, Math.PI / 2],
    ['wall_straight_gate', 'techno', 'Grille de fosse', 0.14, 0.16, 0.02, 0],
    ['barrel', 'techno', 'Huile bouillante', 0.09, -0.28, -0.18, 0],
    ['weaponrack', 'aggressive', 'Pertuisanes', 0.14, 0.28, -0.2, 0.3],
    ['pallet', 'techno', 'Plaques de couverture', 0.06, -0.24, -0.28, 0],
    ['building_watermill_wheel_blue', 'techno', 'Engrenage de herse', 0.2, 0.32, 0.28, 0.2],
    ['runes', 'techno', 'Runes d’alarme', 0.04, 0, 0.1, 0],
  ],
  stable: [
    ['fence_wood_straight', 'aggressive', 'Clôture renforcée', 0.08, 0.36, 0.24, Math.PI / 2],
    ['building_grain', 'aggressive', 'Réserve de foin', 0.14, -0.3, 0.22, 0],
    ['crate_A_big', 'techno', 'Selle de guerre', 0.08, 0.28, -0.18, 0.3],
    ['wall_straight_gate', 'aggressive', 'Portail d’écurie', 0.15, 0.16, 0.02, 0],
    ['pallet', 'techno', 'Armure de monture', 0.06, -0.28, -0.16, 0],
    ['weaponrack', 'aggressive', 'Lances de cavalerie', 0.14, 0.28, 0.04, 0.2],
    ['building_watermill_wheel_blue', 'techno', 'Manège de dressage', 0.22, 0.32, 0.3, 0.2],
    ['runes', 'techno', 'Fers lumineux', 0.04, 0, 0.1, 0],
  ],
  flag: [
    ['fence_stone_straight', 'aggressive', 'Socle de pierre', 0.07, 0.3, 0.2, 0],
    ['wall_straight', 'aggressive', 'Haste blindée', 0.16, -0.28, 0.16, 0],
    ['bucket_arrows', 'aggressive', 'Pointes de hampe', 0.05, 0.26, -0.18, 0.3],
    ['catapult_arm_blue', 'techno', 'Poulie de hissage', 0.16, -0.26, -0.16, 0.2],
    ['pallet', 'techno', 'Plaque de base', 0.05, 0.26, 0.04, 0],
    ['weaponrack', 'aggressive', 'Râtelier de bannières', 0.12, 0.28, 0.24, 0.4],
    ['runes', 'techno', 'Braise de hampe', 0.04, 0, 0.06, 0],
    ['flag_yellow', 'aggressive', 'Oriflamme de guerre', 0.24, -0.3, -0.04, 0],
  ],
  torch: [
    ['fence_stone_straight', 'aggressive', 'Socle de fer', 0.06, 0.28, 0.18, 0],
    ['barrel', 'techno', 'Réservoir d’huile', 0.08, -0.26, 0.16, 0],
    ['wall_straight', 'aggressive', 'Haste de fer', 0.16, 0.24, -0.16, 0],
    ['catapult_arm_blue', 'techno', 'Bras de brasero', 0.12, -0.24, -0.14, 0.2],
    ['pallet', 'techno', 'Grille de combustion', 0.04, 0.24, 0.04, 0],
    ['bucket_arrows', 'aggressive', 'Piques de garde', 0.05, -0.26, 0.04, 0.3],
    ['runes', 'techno', 'Cœur de braise', 0.04, 0, 0.06, 0],
    ['flag_red', 'aggressive', 'Fanion de veille', 0.2, 0.28, 0.22, 0],
  ],
  garden: [
    ['fence_stone_straight', 'aggressive', 'Muret de garde', 0.07, 0.34, 0.22, 0],
    ['resource_stone', 'aggressive', 'Rocher de bordure', 0.06, -0.3, 0.18, 0.3],
    ['fence_wood_straight', 'techno', 'Treillage', 0.08, 0.26, -0.18, 0],
    ['bucket_water', 'techno', 'Bassin d’irrigation', 0.06, -0.26, -0.16, 0],
    ['catapult_arm_blue', 'techno', 'Pompe à balancier', 0.12, 0.28, 0.04, -0.4],
    ['weaponrack', 'aggressive', 'Piques de clôture', 0.1, -0.28, 0.04, 0.2],
    ['runes', 'techno', 'Lueurs de jardin', 0.03, 0, 0.08, 0],
    ['flag_yellow', 'aggressive', 'Bannière fleurie', 0.2, 0.3, 0.26, 0],
  ],
  fountain: [
    ['resource_stone', 'aggressive', 'Margelle blindée', 0.08, 0.3, 0.2, 0.2],
    ['fence_stone_straight', 'aggressive', 'Garde-corps de pierre', 0.07, -0.3, 0.16, Math.PI / 2],
    ['bucket_water', 'techno', 'Réservoir de pression', 0.08, 0.26, -0.16, 0],
    ['catapult_arm_blue', 'techno', 'Balancier de pompe', 0.14, -0.26, -0.14, -0.3],
    ['wall_straight', 'aggressive', 'Pilier de bassin', 0.14, 0.26, 0.04, 0],
    ['pallet', 'techno', 'Grille de filtration', 0.05, -0.24, 0.04, 0],
    ['runes', 'techno', 'Eau lumineuse', 0.04, 0, 0.06, 0],
    ['flag_blue', 'aggressive', 'Fanion royal', 0.2, 0.28, 0.24, 0],
  ],
  statue: [
    ['resource_stone', 'aggressive', 'Socle massif', 0.1, 0.28, 0.2, 0],
    ['weaponrack', 'aggressive', 'Armes du fondateur', 0.12, -0.28, 0.16, 0.3],
    ['wall_straight', 'aggressive', 'Pilier blindé', 0.16, 0.24, -0.16, 0],
    ['catapult_arm_blue', 'techno', 'Bras de victoire', 0.12, -0.24, -0.14, 0.2],
    ['pallet', 'techno', 'Plaque commémorative', 0.04, 0.24, 0.04, 0],
    ['bucket_arrows', 'aggressive', 'Pointes de socle', 0.05, -0.24, 0.04, 0.2],
    ['runes', 'techno', 'Runes de gloire', 0.04, 0, 0.06, 0],
    ['flag_red', 'aggressive', 'Étendard du fondateur', 0.2, 0.26, 0.24, 0],
  ],
};

/** Cumulative pieces for a building at `tier` (2 → first two, 5 → all eight). */
export function tierPieces(type: BuildingType, tier: number): TierPiece[] {
  const rows = TIERS[type];
  if (!rows) return [];
  const out: TierPiece[] = [];
  const count = Math.max(0, Math.min(8, (Math.min(5, Math.max(1, tier)) - 1) * 2));
  for (let i = 0; i < count; i++) {
    const [part, kind, name, h, x, z, rot] = rows[i];
    out.push({ part, kind, name, h, x, z, rot });
  }
  return out;
}

/** Score used by the E3 test: cumulative aggressive + techno pieces. */
export function tierScore(type: BuildingType, tier: number): { aggressive: number; techno: number } {
  const pieces = tierPieces(type, tier);
  return {
    aggressive: pieces.filter((p) => p.kind === 'aggressive').length,
    techno: pieces.filter((p) => p.kind === 'techno').length,
  };
}

/** All building types, for the docs and the tier capture script. */
export const TIER_TYPES: BuildingType[] = [
  'archers',
  'barracks',
  'forge',
  'farm',
  'tavern',
  'chapel',
  'market',
  'mine',
  'wall',
  'trap',
  'siege',
  'mage',
  'stable',
  'flag',
  'torch',
  'garden',
  'fountain',
  'statue',
];

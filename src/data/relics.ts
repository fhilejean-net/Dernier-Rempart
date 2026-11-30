import type { L10n } from '../types';

export type RelicRarity = 'common' | 'rare' | 'epic' | 'legend' | 'mythic';

export interface RelicDef {
  id: string;
  name: L10n;
  desc: L10n;
  rarity: RelicRarity;
  effect: { key: string; value: number };
  icon: string;
}

const R = (fr: string, en: string): L10n => ({ fr, en });
const RELIC = (
  id: string,
  fr: string,
  en: string,
  descFr: string,
  descEn: string,
  rarity: RelicRarity,
  key: string,
  value: number,
  icon: string,
): RelicDef => ({
  id,
  name: R(fr, en),
  desc: R(descFr, descEn),
  rarity,
  effect: { key, value },
  icon,
});

/** 28 collectible relics. Values are per rank; ranks multiply by 1 + 0.5 x (rank - 1). */
export const RELICS: RelicDef[] = [
  RELIC('anneau_fer', 'Anneau de fer', 'Iron Ring', '+8 % de dégâts.', '+8% damage.', 'common', 'damage', 0.08, '💍'),
  RELIC('pierre_voeu', 'Pierre de vœu', 'Wishstone', '+8 % de PV.', '+8% HP.', 'common', 'hp', 0.08, '🪨'),
  RELIC('piece_ancienne', 'Pièce ancienne', 'Ancient Coin', '+7 % de pièces.', '+7% coins.', 'common', 'coin', 0.07, '🪙'),
  RELIC('aimant_rouille', 'Aimant rouillé', 'Rusty Lodestone', '+18 d’aimant.', '+18 magnet.', 'common', 'magnet', 18, '🧲'),
  RELIC('plume_hibou', 'Plume de hibou', 'Owl Feather', '+6 % de cadence.', '+6% attack speed.', 'common', 'rate', 0.06, '🪶'),
  RELIC('oeil_chat', 'Œil de chat', 'Cat’s Eye', '+4 % de critique.', '+4% crit.', 'common', 'crit', 0.04, '🐈'),
  RELIC('graine_ble', 'Graine de blé', 'Wheat Seed', '+10 % de production.', '+10% production.', 'common', 'production', 0.1, '🌾'),
  RELIC('plume_scribe', 'Plume de scribe', 'Scribe’s Quill', '+12 % d’XP.', '+12% XP.', 'rare', 'xp', 0.12, '✒'),
  RELIC('dent_loup', 'Dent de loup', 'Wolf Fang', '+10 % de dégâts.', '+10% damage.', 'rare', 'damage', 0.1, '🦷'),
  RELIC('cape_marcheur', 'Cape du marcheur', 'Walker’s Cloak', '+8 % de vitesse.', '+8% speed.', 'rare', 'speed', 0.08, '🧥'),
  RELIC('bouclier_ecorce', 'Bouclier d’écorce', 'Bark Shield', '+14 % de PV.', '+14% HP.', 'rare', 'hp', 0.14, '🛡'),
  RELIC('bourse_cuir', 'Bourse de cuir', 'Leather Purse', '+12 % de pièces.', '+12% coins.', 'rare', 'coin', 0.12, '👛'),
  RELIC('oeil_aigle', 'Œil d’aigle', 'Eagle Eye', '+6 % de critique.', '+6% crit.', 'rare', 'crit', 0.06, '🦅'),
  RELIC('encensoir', 'Encensoir', 'Censer', '+1,2 régénération par seconde.', '+1.2 regeneration per second.', 'rare', 'regen', 1.2, '🕯'),
  RELIC('sceau_macon', 'Sceau de maçon', 'Mason’s Seal', '+15 % de PV des bâtiments.', '+15% building HP.', 'rare', 'buildingHp', 0.15, '🧱'),
  RELIC('oeuf_dragon', 'Œuf de dragon', 'Dragon Egg', '+16 % de dégâts contre les boss.', '+16% damage to bosses.', 'epic', 'bossDamage', 0.16, '🥚'),
  RELIC('orbe_givre', 'Orbe de givre', 'Frost Orb', '+12 % de dégâts de zone.', '+12% area damage.', 'epic', 'area', 0.12, '🔮'),
  RELIC('couronne_ronce', 'Couronne de ronces', 'Thorn Crown', '+18 % de dégâts.', '+18% damage.', 'epic', 'damage', 0.18, '👑'),
  RELIC('calice_rouge', 'Calice rouge', 'Red Chalice', '+20 % de PV.', '+20% HP.', 'epic', 'hp', 0.2, '🍷'),
  RELIC('givre_eternel', 'Givre éternel', 'Eternal Frost', '+20 % de production.', '+20% production.', 'epic', 'production', 0.2, '❄'),
  RELIC('oeil_cyclope', 'Œil de cyclope', 'Cyclops Eye', '+45 d’aimant.', '+45 magnet.', 'epic', 'magnet', 45, '👁'),
  RELIC('sablier', 'Sablier brisé', 'Broken Hourglass', 'Compétences 12 % plus rapides.', 'Skills 12% faster.', 'epic', 'cooldown', 0.12, '⏳'),
  RELIC('banniere_ancienne', 'Bannière ancienne', 'Ancient Banner', '+22 % de pièces.', '+22% coins.', 'legend', 'coin', 0.22, '🚩'),
  RELIC('coeur_troll', 'Cœur de troll', 'Troll Heart', 'Régénération +2,5 /s.', '+2.5 regen/s.', 'legend', 'regen', 2.5, '💗'),
  RELIC('serre_griffon', 'Serre de griffon', 'Griffin Talon', '+14 % de cadence.', '+14% attack speed.', 'legend', 'rate', 0.14, '🦅'),
  RELIC('tome_lich', 'Tome du liche', 'Lich Tome', '+25 % d’XP et +10 % de dégâts.', '+25% XP and +10% damage.', 'legend', 'xp', 0.25, '📖'),
  RELIC('eclat_etoile', 'Éclat d’étoile', 'Star Shard', '+25 % de dégâts et +10 % de critique.', '+25% damage and +10% crit.', 'mythic', 'damage', 0.25, '✦'),
  RELIC('coeur_royaume', 'Cœur du royaume', 'Heart of the Realm', '+30 % de PV et +15 % de production.', '+30% HP and +15% production.', 'mythic', 'hp', 0.3, '❤'),
];

export const RARITY: Record<RelicRarity, { color: string; label: L10n; weight: number }> = {
  common: { color: '#b8c4cf', label: { fr: 'Commun', en: 'Common' }, weight: 55 },
  rare: { color: '#6fc3e8', label: { fr: 'Rare', en: 'Rare' }, weight: 27 },
  epic: { color: '#b98bff', label: { fr: 'Épique', en: 'Epic' }, weight: 12 },
  legend: { color: '#f2b64c', label: { fr: 'Légendaire', en: 'Legendary' }, weight: 4.5 },
  mythic: { color: '#ff6b7a', label: { fr: 'Mythique', en: 'Mythic' }, weight: 1.5 },
};

export function relicById(id: string): RelicDef | undefined {
  return RELICS.find((r) => r.id === id);
}

export function relicRankValue(def: RelicDef, rank: number): number {
  return def.effect.value * (1 + 0.5 * (Math.max(1, rank) - 1));
}

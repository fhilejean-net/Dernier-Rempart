import type { EquipSlot, HeroId, L10n, StatKey, TalentBranch } from '../types';

const N = (fr: string, en: string): L10n => ({ fr, en });

export interface HeroDef {
  id: HeroId;
  name: L10n;
  title: L10n;
  desc: L10n;
  hp: number;
  damage: number;
  rate: number;
  range: number;
  speed: number;
  attack: 'melee' | 'projectile' | 'aoe';
  aoe: number;
  color: string;
  accent: string;
  unlockWave: number;
  portrait: string;
}

export const HEROES: Record<HeroId, HeroDef> = {
  knight: {
    id: 'knight',
    name: N('Chevalier', 'Knight'),
    title: N('Le Rempart', 'The Rampart'),
    desc: N(
      'Robuste combattant de mêlée qui frappe en arc devant lui et encaisse les coups.',
      'Sturdy melee fighter who strikes in an arc and takes the hits.',
    ),
    hp: 280,
    damage: 22,
    rate: 1.1,
    range: 96,
    speed: 118,
    attack: 'melee',
    aoe: 0,
    color: '#3f6fa8',
    accent: '#f0d58a',
    unlockWave: 0,
    portrait: 'knight',
  },
  archer: {
    id: 'archer',
    name: N('Archère', 'Archer'),
    title: N('L’Œil vif', 'The Sharp Eye'),
    desc: N(
      'Tire des flèches rapides à longue portée. Fragile, mais insaisissable.',
      'Fires swift arrows at long range. Fragile, but elusive.',
    ),
    hp: 170,
    damage: 15,
    rate: 1.5,
    range: 330,
    speed: 132,
    attack: 'projectile',
    aoe: 0,
    color: '#4c8a55',
    accent: '#e8cf7a',
    unlockWave: 12,
    portrait: 'archer',
  },
  mage: {
    id: 'mage',
    name: N('Mage', 'Mage'),
    title: N('La Tempête', 'The Storm'),
    desc: N(
      'Projette des éclairs qui explosent en zone. Idéal contre les hordes.',
      'Hurls bolts that burst in an area. Ideal against hordes.',
    ),
    hp: 200,
    damage: 19,
    rate: 1.05,
    range: 290,
    speed: 122,
    attack: 'aoe',
    aoe: 52,
    color: '#6a5bb8',
    accent: '#9fe3ff',
    unlockWave: 25,
    portrait: 'mage',
  },
};

export const STAT_DEFS: {
  key: StatKey;
  name: L10n;
  icon: string;
  desc: L10n;
}[] = [
  { key: 'damage', name: N('Dégâts', 'Damage'), icon: '⚔', desc: N('+14 % de dégâts par niveau.', '+14% damage per level.') },
  { key: 'rate', name: N('Cadence', 'Attack Speed'), icon: '⏱', desc: N('+5 % de cadence par niveau.', '+5% attack speed per level.') },
  { key: 'hp', name: N('PV', 'Health'), icon: '❤', desc: N('+10 % de points de vie par niveau.', '+10% health per level.') },
  { key: 'speed', name: N('Vitesse', 'Speed'), icon: '💨', desc: N('+3 % de vitesse de déplacement.', '+3% movement speed.') },
  { key: 'magnet', name: N('Aimant', 'Magnet'), icon: '🧲', desc: N('+9 unités de portée d’attraction.', '+9 pickup radius units.') },
  { key: 'coin', name: N('Butin', 'Loot'), icon: '◉', desc: N('+6 % de valeur des pièces.', '+6% coin value.') },
  { key: 'regen', name: N('Régénération', 'Regeneration'), icon: '✚', desc: N('+0,4 PV par seconde.', '+0.4 HP per second.') },
  { key: 'crit', name: N('Critiques', 'Criticals'), icon: '✧', desc: N('+2,5 % de chances de critique.', '+2.5% critical chance.') },
];

export const EQUIP_DEFS: {
  slot: EquipSlot;
  name: L10n;
  icon: string;
  bonus: L10n;
  tiers: { fr: string[]; en: string[] };
}[] = [
  {
    slot: 'weapon',
    name: N('Arme', 'Weapon'),
    icon: '🗡',
    bonus: N('+12 % de dégâts par palier.', '+12% damage per tier.'),
    tiers: {
      fr: ['Gourdin', 'Épée courte', 'Épée large', 'Hache de guerre', 'Marteau d’armes', 'Lame runique', 'Épée royale', 'Lame du dernier rempart'],
      en: ['Club', 'Short Sword', 'Broadsword', 'War Axe', 'Warhammer', 'Runic Blade', 'Royal Sword', 'Blade of the Last Rampart'],
    },
  },
  {
    slot: 'helm',
    name: N('Casque', 'Helmet'),
    icon: '⛑',
    bonus: N('+8 % de PV et +2 % de critique par palier.', '+8% HP and +2% crit per tier.'),
    tiers: {
      fr: ['Capuche', 'Casque de cuir', 'Chapel de fer', 'Heaume', 'Heaume à cornes', 'Heaume de plates', 'Heaume doré', 'Couronne de guerre'],
      en: ['Hood', 'Leather Cap', 'Iron Chapel', 'Great Helm', 'Horned Helm', 'Plate Helm', 'Gilded Helm', 'Crown of War'],
    },
  },
  {
    slot: 'armor',
    name: N('Armure', 'Armour'),
    icon: '🛡',
    bonus: N('+10 % de PV par palier.', '+10% HP per tier.'),
    tiers: {
      fr: ['Tunique', 'Gambison', 'Cotte de mailles', 'Armure de cuir clouté', 'Plates partielles', 'Armure de plates', 'Plates dorées', 'Harnois royal'],
      en: ['Tunic', 'Gambeson', 'Chainmail', 'Studded Leather', 'Half Plate', 'Full Plate', 'Gilded Plate', 'Royal Harness'],
    },
  },
  {
    slot: 'offhand',
    name: N('Main gauche', 'Off-hand'),
    icon: '🪶',
    bonus: N('+7 % de cadence et +1 % de critique par palier.', '+7% attack speed and +1% crit per tier.'),
    tiers: {
      fr: ['Rien', 'Petit bouclier', 'Bouclier rond', 'Écu', 'Écu renforcé', 'Écu royal', 'Bouclier de tournoi', 'Aegis du royaume'],
      en: ['None', 'Small Shield', 'Round Shield', 'Kite Shield', 'Reinforced Shield', 'Royal Shield', 'Tourney Shield', 'Aegis of the Realm'],
    },
  },
  {
    slot: 'mount',
    name: N('Bottes', 'Boots'),
    icon: '👢',
    bonus: N('+7 % de vitesse et +12 d’aimant par palier.', '+7% speed and +12 magnet per tier.'),
    tiers: {
      fr: ['Sandales', 'Bottes de cuir', 'Bottes cloutées', 'Bottes de fer', 'Bottes de plates', 'Bottes dorées', 'Bottes de chevalier', 'Bottes royales'],
      en: ['Sandals', 'Leather Boots', 'Studded Boots', 'Iron Boots', 'Plate Boots', 'Gilded Boots', 'Knightly Boots', 'Royal Boots'],
    },
  },
];

export interface SkillDef {
  id: string;
  hero: HeroId;
  name: L10n;
  desc: L10n;
  cooldown: number;
  unlockLevel: number;
  kind: string;
  icon: string;
}

export const SKILLS: SkillDef[] = [
  // Chevalier
  { id: 'whirl', hero: 'knight', name: N('Tourbillon', 'Whirlwind'), desc: N('Frappe tout autour du héros pendant 1,5 s.', 'Strikes all around the hero for 1.5s.'), cooldown: 9, unlockLevel: 2, kind: 'whirl', icon: '🌀' },
  { id: 'cry', hero: 'knight', name: N('Cri de guerre', 'War Cry'), desc: N('+60 % de dégâts et +25 % de vitesse pendant 6 s.', '+60% damage and +25% speed for 6s.'), cooldown: 20, unlockLevel: 5, kind: 'cry', icon: '📢' },
  { id: 'charge', hero: 'knight', name: N('Charge', 'Charge'), desc: N('Fonce vers l’avant et renverse les ennemis.', 'Charges forward, knocking enemies aside.'), cooldown: 14, unlockLevel: 9, kind: 'charge', icon: '💥' },
  { id: 'bulwark', hero: 'knight', name: N('Rempart', 'Bulwark'), desc: N('Bouclier de 40 % des PV max pendant 8 s.', 'Shield of 40% max HP for 8s.'), cooldown: 28, unlockLevel: 14, kind: 'shield', icon: '🛡' },
  // Archère
  { id: 'volley', hero: 'archer', name: N('Salve', 'Volley'), desc: N('Tire un cône de 7 flèches.', 'Fires a cone of 7 arrows.'), cooldown: 8, unlockLevel: 2, kind: 'volley', icon: '🏹' },
  { id: 'rain', hero: 'archer', name: N('Pluie de flèches', 'Arrow Rain'), desc: N('Fait pleuvoir des flèches pendant 2,5 s.', 'Rains arrows for 2.5s.'), cooldown: 18, unlockLevel: 5, kind: 'rain', icon: '🌧' },
  { id: 'snipe', hero: 'archer', name: N('Tir perçant', 'Piercing Shot'), desc: N('Un trait qui traverse tous les ennemis.', 'A bolt that pierces every enemy.'), cooldown: 13, unlockLevel: 9, kind: 'snipe', icon: '➶' },
  { id: 'dash', hero: 'archer', name: N('Esquive', 'Dash'), desc: N('Bondit et gagne 50 % de cadence pendant 5 s.', 'Leaps away and gains 50% attack speed for 5s.'), cooldown: 22, unlockLevel: 14, kind: 'dash', icon: '💨' },
  // Mage
  { id: 'frostnova', hero: 'mage', name: N('Nova de givre', 'Frost Nova'), desc: N('Gèle et ralentit les ennemis proches.', 'Freezes and slows nearby enemies.'), cooldown: 11, unlockLevel: 2, kind: 'frostnova', icon: '❄' },
  { id: 'meteor', hero: 'mage', name: N('Météore', 'Meteor'), desc: N('Écrase la zone la plus dense en flammes.', 'Crashes fire onto the densest area.'), cooldown: 20, unlockLevel: 5, kind: 'meteor', icon: '☄' },
  { id: 'storm', hero: 'mage', name: N('Chaîne d’éclairs', 'Chain Lightning'), desc: N('Foudre qui rebondit sur 6 ennemis.', 'Lightning that bounces to 6 enemies.'), cooldown: 14, unlockLevel: 9, kind: 'storm', icon: '⚡' },
  { id: 'blink', hero: 'mage', name: N('Translation', 'Blink'), desc: N('Se téléporte et soigne 25 % des PV.', 'Teleports and heals 25% HP.'), cooldown: 24, unlockLevel: 14, kind: 'blink', icon: '✨' },
];

export interface TalentNode {
  id: string;
  branch: TalentBranch;
  name: L10n;
  desc: L10n;
  maxRank: number;
  effect: { key: string; value: number };
  icon: string;
}

export const TALENT_BRANCHES: { id: TalentBranch; name: L10n; icon: string }[] = [
  { id: 'war', name: N('Guerre', 'War'), icon: '⚔' },
  { id: 'fortune', name: N('Fortune', 'Fortune'), icon: '◉' },
  { id: 'command', name: N('Commandement', 'Command'), icon: '♜' },
];

export const TALENTS: TalentNode[] = [
  { id: 'w1', branch: 'war', name: N('Lame affûtée', 'Keen Blade'), desc: N('+5 % de dégâts par rang.', '+5% damage per rank.'), maxRank: 5, effect: { key: 'damage', value: 0.05 }, icon: '⚔' },
  { id: 'w2', branch: 'war', name: N('Frappe rapide', 'Swift Strike'), desc: N('+4 % de cadence par rang.', '+4% attack speed per rank.'), maxRank: 5, effect: { key: 'rate', value: 0.04 }, icon: '⏱' },
  { id: 'w3', branch: 'war', name: N('Précision', 'Precision'), desc: N('+2 % de critique par rang.', '+2% crit per rank.'), maxRank: 5, effect: { key: 'crit', value: 0.02 }, icon: '✧' },
  { id: 'w4', branch: 'war', name: N('Fureur', 'Fury'), desc: N('+10 % de dégâts critiques par rang.', '+10% critical damage per rank.'), maxRank: 3, effect: { key: 'critDamage', value: 0.1 }, icon: '🔥' },
  { id: 'f1', branch: 'fortune', name: N('Cupidité', 'Greed'), desc: N('+6 % de pièces par rang.', '+6% coins per rank.'), maxRank: 5, effect: { key: 'coin', value: 0.06 }, icon: '◉' },
  { id: 'f2', branch: 'fortune', name: N('Pierre d’aimant', 'Lodestone'), desc: N('+15 d’aimant par rang.', '+15 magnet per rank.'), maxRank: 5, effect: { key: 'magnet', value: 15 }, icon: '🧲' },
  { id: 'f3', branch: 'fortune', name: N('Industrie', 'Industry'), desc: N('+6 % de production par rang.', '+6% production per rank.'), maxRank: 5, effect: { key: 'production', value: 0.06 }, icon: '⚒' },
  { id: 'f4', branch: 'fortune', name: N('Chance', 'Luck'), desc: N('+5 % de coffres et reliques par rang.', '+5% chest and relic chance per rank.'), maxRank: 3, effect: { key: 'luck', value: 0.05 }, icon: '🎁' },
  { id: 'c1', branch: 'command', name: N('Vigueur', 'Vigour'), desc: N('+6 % de PV par rang.', '+6% HP per rank.'), maxRank: 5, effect: { key: 'hp', value: 0.06 }, icon: '❤' },
  { id: 'c2', branch: 'command', name: N('Foi', 'Faith'), desc: N('+0,5 régénération par rang.', '+0.5 regeneration per rank.'), maxRank: 5, effect: { key: 'regen', value: 0.5 }, icon: '✚' },
  { id: 'c3', branch: 'command', name: N('Enjambée', 'Stride'), desc: N('+4 % de vitesse par rang.', '+4% speed per rank.'), maxRank: 5, effect: { key: 'speed', value: 0.04 }, icon: '💨' },
  { id: 'c4', branch: 'command', name: N('Remparts', 'Battlements'), desc: N('+12 % de PV des bâtiments par rang.', '+12% building HP per rank.'), maxRank: 3, effect: { key: 'buildingHp', value: 0.12 }, icon: '🧱' },
];

export const TALENT_POINTS_PER_LEVEL = 1;

export function heroStatUpgradeCost(key: StatKey, level: number): number {
  const base: Record<StatKey, number> = {
    damage: 40,
    rate: 55,
    hp: 35,
    speed: 60,
    magnet: 45,
    coin: 60,
    regen: 70,
    crit: 80,
  };
  return Math.round(base[key] * Math.pow(1.52, level));
}

export function heroDef(id: HeroId): HeroDef {
  return HEROES[id];
}

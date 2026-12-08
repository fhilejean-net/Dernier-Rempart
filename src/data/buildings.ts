import type { BuildingCat, BuildingType, L10n, SlotDef } from '../types';
import { tierCap, upgradeCost } from './balance';

/**
 * Radius at which barracks soldiers look for a target, in world units. It is
 * used by `updateSoldiers` and drawn as the barracks' defence ring, so the
 * circle the player sees is the circle the soldiers actually use.
 */
export const SOLDIER_ENGAGE_RADIUS = 460;

export interface BranchDef {
  id: string;
  name: L10n;
  desc: L10n;
  icon: string;
  mods: {
    damage?: number;
    rate?: number;
    range?: number;
    aoe?: number;
    production?: number;
    hp?: number;
    heal?: number;
    aura?: number;
  };
}

export interface BuildingDef {
  id: BuildingType;
  cat: BuildingCat;
  unlock: number;
  maxTier: number;
  baseCost: number;
  names: { fr: string[]; en: string[] };
  desc: L10n;
  icon: string;
  color: string;
  base: {
    damage?: number;
    rate?: number;
    range?: number;
    aoe?: number;
    hp?: number;
    production?: number;
    aura?: number;
    heal?: number;
    soldiers?: number;
    soldierHp?: number;
    soldierDamage?: number;
  };
  branches?: [BranchDef, BranchDef];
  /** Visual footprint in world units. */
  size: number;
  effect?: 'slow' | 'burn' | 'revive' | 'buff' | 'sniper';
}

export interface BuildingStats {
  damage: number;
  rate: number;
  range: number;
  aoe: number;
  hp: number;
  production: number;
  aura: number;
  heal: number;
  soldiers: number;
  soldierHp: number;
  soldierDamage: number;
}

const D = (fr: string, en: string): L10n => ({ fr, en });

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  archers: {
    id: 'archers',
    cat: 'defense',
    unlock: 1,
    maxTier: 5,
    baseCost: 50,
    size: 54,
    icon: '🏹',
    color: '#c98b4b',
    names: {
      fr: ['Poste de guet', 'Tour de pierre', 'Tour à créneaux', 'Tour royale', 'Tour du ciel'],
      en: ['Watchpost', 'Stone Tower', 'Crenellated Tower', 'Royal Tower', 'Sky Tower'],
    },
    desc: D(
      'Tire des flèches sur les ennemis à portée. Le pilier de toute défense.',
      'Looses arrows at enemies in range. The backbone of any defence.',
    ),
    base: { damage: 10, rate: 1.15, range: 250, hp: 340 },
    branches: [
      {
        id: 'sniper',
        name: D('Arbalétriers', 'Crossbowmen'),
        desc: D('Dégâts massifs sur une cible unique, cadence réduite.', 'Massive single-target damage, slower fire.'),
        icon: '🎯',
        mods: { damage: 2.2, rate: 0.62, range: 1.3 },
      },
      {
        id: 'fire',
        name: D('Flèches de feu', 'Fire Arrows'),
        desc: D('Flèches enflammées qui brûlent les groupes.', 'Flaming arrows that scorch groups.'),
        icon: '🔥',
        mods: { damage: 0.8, rate: 1.2, aoe: 58 },
      },
    ],
  },
  siege: {
    id: 'siege',
    cat: 'defense',
    unlock: 4,
    maxTier: 5,
    baseCost: 320,
    size: 66,
    icon: '🛞',
    color: '#8d6b47',
    names: {
      fr: ['Baliste légère', 'Catapulte', 'Trébuchet', 'Bombarde', 'Bombarde royale'],
      en: ['Light Ballista', 'Catapult', 'Trebuchet', 'Bombard', 'Royal Bombard'],
    },
    desc: D(
      'Projectiles lourds qui explosent en zone. Lente mais dévastatrice.',
      'Heavy projectiles that explode in an area. Slow but devastating.',
    ),
    base: { damage: 34, rate: 0.5, range: 340, aoe: 58, hp: 420 },
    branches: [
      {
        id: 'heavy',
        name: D('Bombarde lourde', 'Heavy Bombard'),
        desc: D('Dégâts et rayon d’explosion accrus.', 'More damage and a wider blast.'),
        icon: '💥',
        mods: { damage: 1.9, aoe: 1.35, rate: 0.8 },
      },
      {
        id: 'rapid',
        name: D('Mortier', 'Mortar'),
        desc: D('Tir rapide, explosions plus petites.', 'Rapid fire, smaller blasts.'),
        icon: '🧨',
        mods: { damage: 0.62, rate: 2.1, aoe: 0.8 },
      },
    ],
  },
  wall: {
    id: 'wall',
    cat: 'defense',
    unlock: 1,
    maxTier: 3,
    baseCost: 40,
    size: 70,
    icon: '🧱',
    color: '#9b8a6b',
    names: {
      fr: ['Palissade', 'Mur de bois', 'Rempart de pierre'],
      en: ['Palisade', 'Timber Wall', 'Stone Rampart'],
    },
    desc: D(
      'Barre la route aux ennemis proches et encaisse les coups à la place du Donjon.',
      'Blocks nearby enemies and soaks hits meant for the Dungeon.',
    ),
    base: { hp: 600 },
  },
  barracks: {
    id: 'barracks',
    cat: 'defense',
    unlock: 3,
    maxTier: 5,
    baseCost: 180,
    size: 62,
    icon: '⚔️',
    color: '#a34e3f',
    names: {
      fr: ['Tente de milice', 'Caserne de bois', 'Caserne de pierre', 'Bastion', 'Forteresse de guerre'],
      en: ['Militia Tent', 'Timber Barracks', 'Stone Barracks', 'Bastion', 'War Fortress'],
    },
    desc: D(
      'Recrute automatiquement des soldats qui interceptent les ennemis.',
      'Automatically recruits soldiers who intercept enemies.',
    ),
    base: { soldiers: 2, soldierHp: 70, soldierDamage: 8, hp: 300 },
  },
  trap: {
    id: 'trap',
    cat: 'defense',
    unlock: 4,
    maxTier: 3,
    baseCost: 90,
    size: 46,
    icon: '🕳️',
    color: '#5c5b52',
    names: {
      fr: ['Pieux', 'Fosses à pointes', 'Huile bouillante'],
      en: ['Spikes', 'Spike Pits', 'Boiling Oil'],
    },
    desc: D(
      'Inflige de lourds dégâts de zone aux ennemis qui passent dessus.',
      'Deals heavy area damage to enemies passing over it.',
    ),
    base: { damage: 55, rate: 0.4, range: 60, aoe: 50, hp: 200 },
  },
  mage: {
    id: 'mage',
    cat: 'defense',
    unlock: 6,
    maxTier: 5,
    baseCost: 640,
    size: 52,
    icon: '✦',
    color: '#6f6bd6',
    names: {
      fr: ['Tour du savoir', 'Flèche arcanique', 'Tour de cristal', "Sanctuaire de foudre", 'Citadelle arcanique'],
      en: ['Tower of Lore', 'Arcane Spire', 'Crystal Tower', 'Storm Sanctuary', 'Arcane Citadel'],
    },
    desc: D(
      'Frappe à distance avec éclairs et givre. Se débloque au Donjon 6.',
      'Strikes at range with lightning and frost. Unlocks at Dungeon 6.',
    ),
    base: { damage: 22, rate: 0.8, range: 290, aoe: 55, hp: 300 },
    branches: [
      {
        id: 'storm',
        name: D('Foudre', 'Storm'),
        desc: D('Éclairs qui rebondissent sur plusieurs cibles.', 'Lightning that chains between targets.'),
        icon: '⚡',
        mods: { damage: 1.45, rate: 1.05 },
      },
      {
        id: 'frost',
        name: D('Givre', 'Frost'),
        desc: D('Grande zone gelée qui ralentit les ennemis.', 'Large frozen blast that slows enemies.'),
        icon: '❄️',
        mods: { aoe: 1.5, damage: 0.85 },
      },
    ],
  },
  forge: {
    id: 'forge',
    cat: 'support',
    unlock: 5,
    maxTier: 5,
    baseCost: 420,
    size: 56,
    icon: '🔨',
    color: '#c65b2e',
    names: {
      fr: ['Enclume', 'Forge de bois', 'Forge de pierre', 'Grande forge', 'Forge royale'],
      en: ['Anvil', 'Timber Forge', 'Stone Forge', 'Great Forge', 'Royal Forge'],
    },
    desc: D(
      'Dégâts accrus pour le héros et toutes les tours.',
      'Increased damage for the hero and every tower.',
    ),
    base: { aura: 0.08, hp: 320 },
  },
  chapel: {
    id: 'chapel',
    cat: 'support',
    unlock: 4,
    maxTier: 5,
    baseCost: 360,
    size: 58,
    icon: '✝',
    color: '#d9cbb0',
    names: {
      fr: ['Autel de pierre', 'Chapelle de bois', 'Chapelle de pierre', 'Grand sanctuaire', 'Cathédrale'],
      en: ['Stone Altar', 'Timber Chapel', 'Stone Chapel', 'Great Sanctuary', 'Cathedral'],
    },
    desc: D(
      'Régénère le héros et le ranime plus vite après une chute.',
      'Regenerates the hero and revives them faster after a fall.',
    ),
    base: { heal: 0.012, hp: 300 },
    effect: 'revive',
  },
  farm: {
    id: 'farm',
    cat: 'economy',
    unlock: 1,
    maxTier: 5,
    baseCost: 45,
    size: 62,
    icon: '🌾',
    color: '#d8b24a',
    names: {
      fr: ['Champ', 'Ferme', 'Ferme à moulin', 'Grand domaine', 'Domaine royal'],
      en: ['Field', 'Farm', 'Mill Farm', 'Great Estate', 'Royal Estate'],
    },
    desc: D(
      'Produit régulièrement des tas de pièces à ramasser sur place.',
      'Regularly produces piles of coins to pick up on site.',
    ),
    base: { production: 16, hp: 260 },
  },
  mine: {
    id: 'mine',
    cat: 'economy',
    unlock: 2,
    maxTier: 5,
    baseCost: 110,
    size: 64,
    icon: '⛏',
    color: '#8a8f9c',
    names: {
      fr: ['Affleurement', 'Puits de mine', 'Mine étayée', 'Mine profonde', 'Mine d’or royal'],
      en: ['Outcrop', 'Mineshaft', 'Timbered Mine', 'Deep Mine', 'Royal Gold Mine'],
    },
    desc: D(
      'Produit davantage de pièces que la ferme, mais doit être visitée.',
      'Produces more coins than a farm, but must be visited.',
    ),
    base: { production: 26, hp: 280 },
  },
  market: {
    id: 'market',
    cat: 'economy',
    unlock: 3,
    maxTier: 5,
    baseCost: 260,
    size: 66,
    icon: '⚖',
    color: '#c9a05a',
    names: {
      fr: ['Étal', 'Marché de bois', 'Halle de pierre', 'Grand bazar', 'Bourse royale'],
      en: ['Stall', 'Timber Market', 'Stone Hall', 'Grand Bazaar', 'Royal Exchange'],
    },
    desc: D(
      'Chaque pièce ramassée vaut plus cher dans tout le royaume.',
      'Every coin picked up is worth more across the realm.',
    ),
    base: { aura: 0.1, hp: 280 },
  },
  tavern: {
    id: 'tavern',
    cat: 'economy',
    unlock: 6,
    maxTier: 5,
    baseCost: 480,
    size: 58,
    icon: '🍺',
    color: '#b07a3c',
    names: {
      fr: ['Tonneau de bière', 'Taverne', 'Auberge', 'Grande auberge', 'Taverne du royaume'],
      en: ['Ale Barrel', 'Tavern', 'Inn', 'Great Inn', 'Realm’s Tavern'],
    },
    desc: D(
      'Offre un buff aléatoire au début de chaque vague.',
      'Grants a random buff at the start of every wave.',
    ),
    base: { aura: 0.06, production: 6, hp: 260 },
  },
  stable: {
    id: 'stable',
    cat: 'economy',
    unlock: 7,
    maxTier: 5,
    baseCost: 560,
    size: 68,
    icon: '🐴',
    color: '#9a6b42',
    names: {
      fr: ['Enclos', 'Écurie de bois', 'Grande écurie', 'Écurie de pierre', 'Écurie royale'],
      en: ['Paddock', 'Timber Stable', 'Great Stable', 'Stone Stable', 'Royal Stable'],
    },
    desc: D(
      'Le héros se déplace plus vite et attire les pièces de plus loin.',
      'The hero moves faster and pulls coins from farther away.',
    ),
    base: { aura: 0.04, production: 4, hp: 300 },
  },
  flag: {
    id: 'flag',
    cat: 'deco',
    unlock: 1,
    maxTier: 5,
    baseCost: 25,
    size: 34,
    icon: '🚩',
    color: '#c53b47',
    names: {
      fr: ['Oriflamme', 'Bannière', 'Étendard', 'Grand étendard', 'Bannière royale'],
      en: ['Pennant', 'Banner', 'Standard', 'Great Standard', 'Royal Banner'],
    },
    desc: D('Décore la base et rapporte un petit revenu.', 'Decorates the base and yields a small income.'),
    base: { production: 3, hp: 120 },
  },
  torch: {
    id: 'torch',
    cat: 'deco',
    unlock: 1,
    maxTier: 5,
    baseCost: 20,
    size: 28,
    icon: '🔥',
    color: '#e8a33c',
    names: {
      fr: ['Torche', 'Brasero', 'Torchère', 'Grande torchère', 'Feu éternel'],
      en: ['Torch', 'Brazier', 'Torch Post', 'Great Torch', 'Eternal Flame'],
    },
    desc: D('Éclaire les remparts et rapporte quelques pièces.', 'Lights the walls and yields a few coins.'),
    base: { production: 2, hp: 100 },
  },
  garden: {
    id: 'garden',
    cat: 'deco',
    unlock: 5,
    maxTier: 5,
    baseCost: 150,
    size: 56,
    icon: '🌿',
    color: '#62a35a',
    names: {
      fr: ['Massif fleuri', 'Jardin', 'Jardin ouvragé', 'Jardin royal', 'Jardins suspendus'],
      en: ['Flower Bed', 'Garden', 'Ornate Garden', 'Royal Garden', 'Hanging Gardens'],
    },
    desc: D('Embellit la base et génère un revenu passif.', 'Beautifies the base and generates passive income.'),
    base: { production: 5, hp: 140 },
  },
  fountain: {
    id: 'fountain',
    cat: 'deco',
    unlock: 8,
    maxTier: 5,
    baseCost: 900,
    size: 60,
    icon: '⛲',
    color: '#5aa9c9',
    names: {
      fr: ['Bassin', 'Fontaine', 'Fontaine de pierre', 'Grande fontaine', 'Fontaine des rois'],
      en: ['Basin', 'Fountain', 'Stone Fountain', 'Great Fountain', 'Fountain of Kings'],
    },
    desc: D('Prestige et revenu, et un léger soin continu du héros.', 'Prestige and income, plus a slight heal over time.'),
    base: { production: 9, heal: 0.003, hp: 180 },
  },
  statue: {
    id: 'statue',
    cat: 'deco',
    unlock: 8,
    maxTier: 5,
    baseCost: 1200,
    size: 58,
    icon: '🗿',
    color: '#b8b3a5',
    names: {
      fr: ['Buste', 'Statue', 'Statue de pierre', 'Statue dorée', 'Statue du fondateur'],
      en: ['Bust', 'Statue', 'Stone Statue', 'Gilded Statue', 'Statue of the Founder'],
    },
    desc: D('Inspire les défenseurs : petits dégâts et revenu bonus.', 'Inspires defenders: small damage and income bonus.'),
    base: { production: 7, aura: 0.03, hp: 200 },
  },
};

export const BUILDING_ORDER: BuildingType[] = [
  'archers',
  'wall',
  'trap',
  'siege',
  'barracks',
  'mage',
  'forge',
  'chapel',
  'farm',
  'mine',
  'market',
  'tavern',
  'stable',
  'flag',
  'torch',
  'garden',
  'fountain',
  'statue',
];

export function unlockedBuildings(dungeon: number): BuildingType[] {
  return BUILDING_ORDER.filter((id) => BUILDINGS[id].unlock <= dungeon);
}

export function buildingStats(type: BuildingType, tier: number, branch = 0): BuildingStats {
  const def = BUILDINGS[type];
  const t = Math.max(1, tier);
  const b = def.branches ? def.branches[branch] ?? def.branches[0] : null;
  const m = b?.mods ?? {};
  const dmgMult = Math.pow(1.68, t - 1) * (m.damage ?? 1);
  const rateMult = Math.pow(1.05, t - 1) * (m.rate ?? 1);
  const rangeMult = Math.pow(1.03, t - 1) * (m.range ?? 1);
  const aoeMult = Math.pow(1.12, t - 1) * (m.aoe ?? 1);
  const hpMult = Math.pow(1.72, t - 1) * (m.hp ?? 1);
  const prodMult = Math.pow(1.85, t - 1) * (m.production ?? 1);
  const auraMult = Math.pow(1.5, t - 1) * (m.aura ?? 1);
  const healMult = Math.pow(1.6, t - 1) * (m.heal ?? 1);
  return {
    damage: (def.base.damage ?? 0) * dmgMult,
    rate: (def.base.rate ?? 0) * rateMult,
    range: (def.base.range ?? 0) * rangeMult,
    aoe: (def.base.aoe ?? 0) * aoeMult,
    hp: (def.base.hp ?? 100) * hpMult,
    production: (def.base.production ?? 0) * prodMult,
    aura: (def.base.aura ?? 0) * auraMult,
    heal: (def.base.heal ?? 0) * healMult,
    soldiers: (def.base.soldiers ?? 0) + Math.floor((t - 1) / 2),
    soldierHp: (def.base.soldierHp ?? 0) * Math.pow(1.6, t - 1),
    soldierDamage: (def.base.soldierDamage ?? 0) * Math.pow(1.65, t - 1),
  };
}

export function buildCost(type: BuildingType): number {
  return BUILDINGS[type].baseCost;
}

export function nextTierCost(type: BuildingType, tier: number): number {
  return upgradeCost(BUILDINGS[type].baseCost, tier);
}

export function canUpgrade(type: BuildingType, tier: number, dungeon: number): boolean {
  const def = BUILDINGS[type];
  return tier < tierCap(dungeon, def.maxTier);
}

/**
 * World slots. `nx` / `ny` are normalized coordinates in [-1, 1] and map to
 * `half * 0.82` world units around the keep.
 *
 * Laid out on a relaxed golden-angle spiral: centre-to-centre distance stays
 * above ~124 world units, so no two build circles ever overlap. Only the
 * three closest plots are unlocked at the start; the rest appear with the
 * Donjon, three at a time. Every plot has one concrete building: entering the
 * circle builds it with a single gesture, like the ads.
 */
export const SLOTS: SlotDef[] = [
  // Donjon 1 — the opening three, 150 units from the keep.
  { id: 's1', nx: 0.07, ny: 0.30, unlock: 1, kind: 'archers' },
  { id: 's2', nx: 0.210, ny: 0.214, unlock: 1, kind: 'farm' },
  { id: 's3', nx: -0.189, ny: 0.233, unlock: 1, kind: 'barracks' },
  // Donjon 2
  { id: 's4', nx: -0.234, ny: -0.420, unlock: 2, kind: 'wall' },
  { id: 's5', nx: -0.299, ny: -0.023, unlock: 2, kind: 'mine' },
  { id: 's6', nx: 0.296, ny: -0.051, unlock: 2, kind: 'market' },
  // Donjon 3
  { id: 's7', nx: -0.416, ny: -0.250, unlock: 3, kind: 'trap' },
  { id: 's8', nx: 0.192, ny: -0.442, unlock: 3, kind: 'wall' },
  { id: 's9', nx: -0.441, ny: 0.191, unlock: 3, kind: 'chapel' },
  // Donjon 4
  { id: 's10', nx: 0.457, ny: 0.148, unlock: 3, kind: 'forge' },
  { id: 's11', nx: 0.388, ny: -0.289, unlock: 2, kind: 'archers' },
  { id: 's12', nx: 0.147, ny: 0.463, unlock: 2, kind: 'farm' },
  // Donjon 5
  { id: 's13', nx: -0.100, ny: 0.474, unlock: 5, kind: 'siege' },
  { id: 's14', nx: -0.553, ny: -0.038, unlock: 5, kind: 'mage' },
  { id: 's15', nx: 0.390, ny: 0.394, unlock: 5, kind: 'tavern' },
  // Donjon 6
  { id: 's16', nx: 0.547, ny: -0.093, unlock: 6, kind: 'stable' },
  { id: 's17', nx: -0.349, ny: 0.431, unlock: 6, kind: 'wall' },
  { id: 's18', nx: -0.029, ny: -0.574, unlock: 6, kind: 'chapel' },
  // Donjon 7
  { id: 's19', nx: 0.478, ny: -0.531, unlock: 7, kind: 'siege' },
  { id: 's20', nx: -0.001, ny: 0.720, unlock: 7, kind: 'market' },
  { id: 's21', nx: -0.488, ny: -0.529, unlock: 7, kind: 'archers' },
  // Donjon 8
  { id: 's22', nx: -0.599, ny: 0.400, unlock: 8, kind: 'garden' },
  { id: 's23', nx: 0.192, ny: -0.694, unlock: 8, kind: 'wall' },
  { id: 's24', nx: 0.330, ny: 0.640, unlock: 8, kind: 'fountain' },
  { id: 's25', nx: -0.670, ny: -0.263, unlock: 8, kind: 'mine' },
  // Donjon 9
  // Cheap, repeatable village dressing from the second realm on: the ad always
  // has a 20-coin action within reach, even when every tower is maxed.
  { id: 's26', nx: 0.330, ny: 0.040, unlock: 2, kind: 'flag' },
  { id: 's27', nx: -0.262, ny: 0.671, unlock: 9, kind: 'statue' },
  { id: 's28', nx: -0.320, ny: 0.070, unlock: 2, kind: 'torch' },
  // Donjon 10
  { id: 's29', nx: -0.701, ny: 0.166, unlock: 10, kind: 'garden' },
  { id: 's30', nx: -0.262, ny: -0.670, unlock: 10, kind: 'archers' },
  { id: 's31', nx: 0.714, ny: 0.095, unlock: 10, kind: 'torch' },
];

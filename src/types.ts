// Shared types for Dernier Rempart.

export type Lang = 'fr' | 'en';

export interface L10n {
  fr: string;
  en: string;
}

export type HeroId = 'knight' | 'archer' | 'mage';
export type StatKey = 'damage' | 'rate' | 'hp' | 'speed' | 'magnet' | 'coin' | 'regen' | 'crit';
export type EquipSlot = 'weapon' | 'helm' | 'armor' | 'offhand' | 'mount';
export type TalentBranch = 'war' | 'fortune' | 'command';

export type BuildingType =
  | 'archers'
  | 'siege'
  | 'wall'
  | 'barracks'
  | 'trap'
  | 'mage'
  | 'forge'
  | 'chapel'
  | 'farm'
  | 'mine'
  | 'market'
  | 'tavern'
  | 'stable'
  | 'flag'
  | 'torch'
  | 'garden'
  | 'fountain'
  | 'statue';

export type BuildingCat = 'defense' | 'economy' | 'support' | 'deco';

export interface SlotDef {
  id: string;
  nx: number;
  ny: number;
  unlock: number;
  kind: BuildingType | 'free';
  /**
   * Gate guard plot: one per arrival road, always available so no invasion
   * road reaches the walls unwatched. It never takes part in the three-circle
   * rotation of the ad.
   */
  guard?: boolean;
  /** The rampart yard: one site, always open, upgrades the city wall. */
  rampart?: boolean;
}

export interface BuildingState {
  type: BuildingType;
  tier: number;
  branch: number;
  hp: number;
  maxHp: number;
  cooldown: number;
  prodTimer: number;
  flash: number;
  /** C1 — pooled fire/smoke emitter timer for a badly damaged building. */
  fxTimer?: number;
  soldiers: number;
  soldierHp: number;
  soldierMaxHp: number;
  buffTimer: number;
  /** C2: hammer cadence of the villagers repairing this building. */
  repairTimer?: number;
}

export interface BuildTask {
  type: BuildingType;
  branch: number;
  upgrade: boolean;
  progress: number;
  duration: number;
  cost: number;
  broken?: boolean;
}

export interface SlotRuntime extends SlotDef {
  x: number;
  y: number;
  building: BuildingState | null;
  task: BuildTask | null;
  pulse: number;
  touched: number;
  /** Seconds the hero has stood still inside the circle. */
  dwell: number;
  /** 0..1 construction progress once the dwell delay has elapsed. */
  buildProgress: number;
  /** False right after a purchase: leaving the circle is required first. */
  armed: boolean;
}

export type EnemyBehavior =
  | 'melee'
  | 'fast'
  | 'tank'
  | 'ranged'
  | 'siege'
  | 'flying'
  | 'kamikaze'
  | 'summoner'
  | 'boss';

export interface EnemyDef {
  id: string;
  chapter: number;
  name: L10n;
  behavior: EnemyBehavior;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  threat: number;
  xp: number;
  coins: number;
  attackRange: number;
  attackRate: number;
  color: string;
  accent: string;
  flying?: boolean;
  siege?: boolean;
  boss?: boolean;
  summon?: string;
  aura?: string;
  art: string;
}

export interface SpawnGroup {
  enemyId: string;
  count: number;
  direction: number;
  elite: boolean;
  delay?: number;
}

export type WaveSpecial = 'horde' | 'fog' | 'storm' | null;

export interface WavePlan {
  index: number;
  chapter: number;
  isBoss: boolean;
  special: WaveSpecial;
  directions: number[];
  groups: SpawnGroup[];
  total: number;
  reward: number;
  title: L10n | null;
  threat: number;
}

export interface Settings {
  sound: boolean;
  reducedFx: boolean;
  vibration: boolean;
  lang: Lang;
  quality: 'auto' | 'high' | 'medium' | 'low';
  /** Optional "Confirm" tap inside the build circle before spending. */
  confirmBuy: boolean;
  /** Chosen soundtrack mood; see src/audio/manifest.ts. */
  musicStyle: 'menestrel' | 'tambours' | 'solennel';
  /** G9 — three independent buses, 0..1, persisted. */
  musicVolume: number;
  sfxVolume: number;
  ambienceVolume: number;
}

export interface HeroStatsSave {
  damage: number;
  rate: number;
  hp: number;
  speed: number;
  magnet: number;
  coin: number;
  regen: number;
  crit: number;
}

export interface HeroSave {
  id: HeroId;
  level: number;
  xp: number;
  stats: HeroStatsSave;
  equipment: Record<EquipSlot, number>;
  talents: Record<string, number>;
  relics: (string | null)[];
  unlocked: HeroId[];
}

export interface QuestSave {
  id: string;
  progress: number;
  goal: number;
  claimed: boolean;
}

export interface QuestBook {
  date: string;
  items: QuestSave[];
}

export interface PrestigeSave {
  count: number;
  bonuses: Record<string, number>;
  skins: string[];
  activeSkin: string | null;
}

export interface GameStatsSave {
  kills: number;
  waves: number;
  bosses: number;
  coinsEarned: number;
  builds: number;
  prestiges: number;
  maxCombo: number;
  playtime: number;
  bestWave: number;
  heroesUnlocked: number;
}

export interface SaveData {
  version: number;
  createdAt: number;
  lastSeen: number;
  coins: number;
  crowns: number;
  maxWave: number;
  currentWave: number;
  dungeon: number;
  /** City barrier level, bought at the rampart yard (1..5). */
  rampart: number;
  buildings: Record<string, BuildingState>;
  /** Construction costs paid but not completed yet, refunded if the game reloads. */
  pendingBuilds: { slotId: string; cost: number }[];
  hero: HeroSave;
  auto: boolean;
  settings: Settings;
  stats: GameStatsSave;
  achievements: Record<string, boolean>;
  relics: Record<string, number>;
  quests: QuestBook;
  daily: { last: string; streak: number };
  prestige: PrestigeSave;
  tutorial: number;
  flags: Record<string, number>;
}

export interface RuntimeHero {
  id: HeroId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: number;
  hp: number;
  maxHp: number;
  level: number;
  damage: number;
  rate: number;
  range: number;
  speed: number;
  magnet: number;
  coinBonus: number;
  regen: number;
  crit: number;
  attackCd: number;
  skillCd: Record<string, number>;
  buffs: Record<string, { time: number; power: number }>;
  anim: number;
  /** Counts auto-attacks; the view restarts the attack clip on every change. */
  swing: number;
  moving: boolean;
  hitFlash: number;
  downCount: number;
  /** World yaw, so the hero faces where he actually walks. */
  facing: number;
}

export interface Enemy {
  alive: boolean;
  id: number;
  def: EnemyDef;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  elite: boolean;
  attackCd: number;
  /** Short visible wind-up after a strike. */
  attackFlash: number;
  /** C3: lane progress watchdog (seconds stuck, last position that moved). */
  laneStuck?: number;
  laneLastX?: number;
  laneLastY?: number;
  hitFlash: number;
  slowT: number;
  slowPct: number;
  burnT: number;
  burnDps: number;
  kbx: number;
  kby: number;
  anim: number;
  targetSlot: number;
  boss: boolean;
  summonCd: number;
  scale: number;
  /** 0 north, 1 east, 2 south, 3 west; -1 for summoned units. */
  lane: number;
  /** Next waypoint on the invasion road, or route.length once inside. */
  laneStep: number;
  dir: number;
  /** World yaw, so the model looks where it is actually walking. */
  facing: number;
  /** E7: spawned by the pit, steers at the hero and never leaves the arena. */
  pit?: boolean;
  /** E8.1: seconds spent blocked by a building across the lane. */
  blockT?: number;
  /** Opening scouts sprint out of the belt for these seconds (wave 1 only). */
  chargeT?: number;
  /** G3: 0..2, recomputed from HP; changes speed, adds and attacks. */
  bossPhase?: number;
  /** G3: seconds left on the current red ground telegraph. */
  telegraph?: number;
  telegraphKind?: 'circle' | 'cone';
  telegraphAngle?: number;
  /** G3: circle centre (hero position at wind-up) or cone origin. */
  telegraphX?: number;
  telegraphY?: number;
  /** G3: seconds of exposed state after a heavy attack (+50 % damage). */
  vulnerable?: number;
  bossAttackCd?: number;
  /** G3: bitmask of phases whose adds have already arrived. */
  summoned?: number;
  /** G — seconds left of the mist emergence; the model scales in from fog. */
  spawnT?: number;
  /** G — seconds left before a pit fighter has walked in through the gate. */
  pitEnter?: number;
}

export interface Coin {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  life: number;
  grounded: boolean;
  big: boolean;
  spin: number;
}

export interface Projectile {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  radius: number;
  life: number;
  friendly: boolean;
  kind: 'arrow' | 'bolt' | 'stone' | 'fire' | 'magic' | 'frost' | 'enemy' | 'spear';
  aoe: number;
  targetId: number;
  color: string;
  slow: number;
  burn: number;
  pierce: number;
  tx: number;
  ty: number;
  homing: boolean;
}

export interface Soldier {
  alive: boolean;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  damage: number;
  attackCd: number;
  slotId: number;
  targetId: number;
  anim: number;
  returning: number;
}

export interface Particle {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'dust' | 'spark' | 'blood' | 'star' | 'smoke' | 'leaf';
  rot: number;
  vr: number;
  grav: number;
}

export interface FloatText {
  alive: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  size: number;
}

export interface Shockwave {
  alive: boolean;
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
}

export interface ChestDrop {
  alive: boolean;
  x: number;
  y: number;
  tier: number;
  bob: number;
}

export type Phase = 'menu' | 'prep' | 'wave' | 'summary' | 'reward' | 'defeat' | 'victory';

/**
 * A power offered after a level-up. The catalogue lives in
 * `data/level-cards`; the id is the key `Game.cardPower` counts.
 */
export type CardId =
  | 'damage'
  | 'rate'
  | 'crit'
  | 'execution'
  | 'cleave'
  | 'lightning'
  | 'aura'
  | 'frost'
  | 'armor'
  | 'thorns'
  | 'regen'
  | 'ward'
  | 'lifesteal'
  | 'killHeal'
  | 'magnet'
  | 'greed'
  | 'scholar'
  | 'range'
  | 'dash'
  | 'frenzy'
  | 'speed';

export type CardKind = 'attack' | 'defense' | 'utility';

export interface LevelCard {
  id: CardId;
  name: L10n;
  desc: L10n;
  icon: string;
  kind: CardKind;
}

export type BuffKind = 'damage' | 'coin' | 'speed' | 'magnet';

export interface ActiveBuff {
  kind: BuffKind;
  time: number;
  power: number;
}

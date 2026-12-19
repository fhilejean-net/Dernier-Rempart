// Central balance curves. Every tunable number lives in src/data so the game
// can be re-balanced without touching the simulation code.

export const BALANCE = {
  /** E4: long, quiet preparation windows. 90 s for waves 1–5, 100 s after,
   * and 120 s from chapter 3 (wave 21). The first build still releases wave 1
   * early, so the opening never feels like a waiting room. */
  prepSeconds: 90,
  initialPrepSeconds: 90,
  /** Seconds at which the preparation warning fires. */
  prepWarnEarly: 15,
  prepWarnLate: 5,
  /** Training: fast three-station circuit, fatigue slopes and caps. */
  trainingDwell: 0.6,
  trainingStationSeconds: 1.2,
  trainingFatiguePerSecond: 3,
  trainingRestPerSecond: 10,
  /** A lap finished under this time is a blazing lap: bonus point and coins.
   *  Three 1.2 s drills plus the run between pads take about 5.5 s, so only a
   *  clean, direct lap beats the par. */
  trainingLapParSeconds: 5,
  trainingFastCoinBase: 8,
  trainingFastCoinPerLevel: 4,
  /** Pit: round cadence and loot share of an equivalent wave. */
  pitDwell: 0.6,
  pitCountdown: 3,
  pitRoundSeconds: 90,
  pitCooldown: 2.5,
  pitLootShare: 0.35,
  /** Pause resume countdown. */
  resumeCountdown: 3,
  /** Seconds an enemy takes to fade in from the mist (0.4 → full scale). */
  spawnEmergeSeconds: 0.8,
  /** Wave-end mini report, then the next prep starts on its own. */
  summarySeconds: 3,
  /** Frozen beat before the three level-up cards appear. */
  cardPauseSeconds: 0.5,
  /** Ambient coin drops near the hero, so there is always something to grab. */
  coinDripSeconds: 0.62,
  coinDripPrepSeconds: 1.6,
  /** Radius of a build circle in world units. */
  buildRadius: 54,
  /** Standstill required before coins start flying. */
  buildDwell: 0.55,
  /** Seconds of construction for a normal build. */
  buildSeconds: 1.7,
  /** Expensive plots take longer and vibrate. */
  buildSecondsBig: 2.6,
  /** Enemy HP / damage growth per wave. Kept below 1.10 so the 50-wave
   * campaign stays clearable with five building tiers; the bot in
   * scripts/balance-bot.ts is the guardrail for this curve. */
  waveHpScale: 1.024,
  waveDmgScale: 1.04,
  chapterScale: 1.22,
  /** Bonus coins per remaining prep second when launching early. */
  launchBonusPerSecond: 3,
  /** Coins kept on defeat (brief: 50%). */
  defeatKeep: 0.5,
  heroReviveSeconds: 1.4,
  heroDownPenalty: 0.25,
  baseCoinValue: 1,
  maxRelicSlots: 6,
  startingRelicSlots: 3,
  offlineCapHours: 8,
  autosaveSeconds: 10,
  maxParticles: 420,
  maxEnemies: 320,
  maxWave: 50,
  prestigeMinWave: 30,
  maxHeroLevel: 40,
  maxStatLevel: 20,
  maxEquipTier: 8,
  talentPointsPerLevel: 1,
  dungeonCount: 10,
} as const;

export function fmt(n: number): string {
  const neg = n < 0;
  const v = Math.abs(n);
  let s: string;
  if (v < 1000) s = String(Math.floor(v));
  else if (v < 1e6) s = trim(v / 1e3) + 'K';
  else if (v < 1e9) s = trim(v / 1e6) + 'M';
  else if (v < 1e12) s = trim(v / 1e9) + 'B';
  else s = trim(v / 1e12) + 'T';
  return (neg ? '-' : '') + s;
}

function trim(v: number): string {
  const s = v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
  return s.replace(/\.0+$/, '').replace(/(\.\d)0$/, '$1');
}

/** E4.1 — long preparation windows, longer as the campaign escalates. */
export function prepSecondsFor(wave: number): number {
  if (wave <= 5) return 90;
  if (wave <= 20) return 100;
  return 120;
}

/** Cost to upgrade a building from `tier` to `tier + 1`: base x 1.5^tier. */
export function upgradeCost(base: number, tier: number): number {
  // I3 — 1.42 instead of 1.5: the early upgrades sat just above the player's
  // purse for half a minute at a time ("achat abordable" peaked at 51 s).
  return Math.round(base * Math.pow(1.3, tier));
}

/** Coins needed to raise the Donjon from `level` to `level + 1`. */
export function dungeonCost(level: number): number {
  // I3 — 380 instead of 500: the second Donjon landed at 7.9 min because the
  // bot spent its purse on defences first; 380 puts it at the 5-minute mark.
  return Math.round(380 * Math.pow(1.9, level - 1));
}

/** Highest wave that must be reached before the next Donjon level. */
export function dungeonWaveReq(level: number): number {
  return 3 + (level - 1) * 5;
}

/** Upgrade depth allowed by the current Donjon level (1..maxTier). */
export function tierCap(dungeon: number, maxTier: number): number {
  // Buildings are deliberately not capped by the Donjon any more. A player
  // who has the coins should always be able to improve the base; the Donjon
  // still unlocks plots, relics and realm bonuses.
  void dungeon;
  return maxTier;
}

/** Donjon level needed before a building can reach this tier. */
export function dungeonForTier(tier: number): number {
  return tier <= 2 ? 1 : 1 + (tier - 2) * 3;
}

export function heroXpForLevel(level: number): number {
  return Math.round(55 * Math.pow(level, 1.45));
}

export function statUpgradeCost(key: string, level: number): number {
  const base: Record<string, number> = {
    damage: 40,
    rate: 55,
    hp: 35,
    speed: 60,
    magnet: 45,
    coin: 60,
    regen: 70,
    crit: 80,
  };
  return Math.round((base[key] ?? 50) * Math.pow(1.52, level));
}

export function equipUpgradeCost(slot: string, tier: number): number {
  const base: Record<string, number> = {
    weapon: 150,
    helm: 110,
    armor: 130,
    offhand: 120,
    mount: 260,
  };
  return Math.round((base[slot] ?? 140) * Math.pow(1.95, tier));
}

export function relicSlotsForDungeon(dungeon: number): number {
  if (dungeon >= 10) return 6;
  if (dungeon >= 8) return 5;
  if (dungeon >= 6) return 4;
  return 3;
}

export function dungeonName(level: number): { fr: string; en: string } {
  const names = [
    { fr: 'Camp de tentes', en: 'Tent Camp' },
    { fr: 'Palissade', en: 'Palisade' },
    { fr: 'Hameau', en: 'Hamlet' },
    { fr: 'Village fortifié', en: 'Fortified Village' },
    { fr: 'Bourg', en: 'Borough' },
    { fr: 'Fort de pierre', en: 'Stone Fort' },
    { fr: 'Citadelle', en: 'Citadel' },
    { fr: 'Château', en: 'Castle' },
    { fr: 'Grand château', en: 'Grand Castle' },
    { fr: 'Forteresse royale', en: 'Royal Fortress' },
  ];
  return names[Math.max(0, Math.min(9, level - 1))];
}

/** The four readable damage states every fortification goes through. */
export type DamageState = 'intact' | 'damaged' | 'critical' | 'ruin';

export function damageState(hp: number, maxHp: number): DamageState {
  if (hp <= 0) return 'ruin';
  const ratio = maxHp > 0 ? hp / maxHp : 1;
  if (ratio >= 0.75) return 'intact';
  if (ratio >= 0.4) return 'damaged';
  return 'critical';
}

/** One hero height in world units; SCALE.md and the renderer share it. */
export const HERO_HEIGHT = 34;

/**
 * E2: the keep is the tallest and widest thing in the realm, but at hero
 * scale: 3.4 H at level 1 and 4.6 H at level 10 (maximum allowed). The old
 * 4→6.5 H keep made the watchtowers look like toys and filled the frame on a
 * wide screen.
 */
export function donjonHeight(level: number): number {
  const lv = clamp(Math.round(level), 1, 10);
  return Math.round(HERO_HEIGHT * (3.4 + (lv - 1) * (1.2 / 9)));
}

/** Largest horizontal dimension of the Donjon, in world units (≤ 5 H). */
export function donjonFootprint(level: number): number {
  const lv = clamp(Math.round(level), 1, 10);
  // 4.3 H at level 1 → 4.9 H at level 10: the keep is no longer squeezed
  // into a narrow tower by its own width cap, and the stone terrace around it
  // has room for the corner turrets while the keep is still narrow. Still
  // under the E2 5×5 H cap, even after the keep is yawed a few degrees.
  return Math.round(HERO_HEIGHT * (4.3 + (lv - 1) * (0.6 / 9)));
}

/**
 * The courtyard radius follows the Donjon footprint: plots are pushed outside
 * the keep instead of shrinking the keep to fit them.
 */
export function courtRadius(level: number): number {
  return Math.round(donjonFootprint(level) / 2 + 62);
}

export function dungeonHp(level: number): number {
  return Math.round(1200 * Math.pow(1.75, level - 1));
}

export function dungeonDamageBonus(level: number): number {
  // Each Donjon level empowers the whole realm.
  return 1 + (level - 1) * 0.14;
}

export function prestigeCrowns(bestWave: number, bosses: number, dungeons: number): number {
  const w = Math.max(0, bestWave - 10);
  return Math.floor(Math.pow(w, 1.25) / 5) + bosses * 3 + dungeons * 2;
}

export function dailySeed(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

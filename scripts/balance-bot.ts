/**
 * Deterministic balance bot.
 *
 * It plays a whole campaign in an accelerated model built from the real data
 * tables (waves, enemies, buildings, hero curves and economy). The model does
 * not render or simulate every collision: it estimates a wave's clear time from
 * the wave's total effective HP and the bot's effective DPS, then feeds the
 * resulting rewards back into upgrades. This is deliberately fast enough to run
 * on every balance change, and it is deterministic (no Math.random).
 *
 * Usage: npm run balance
 *        npm run balance -- --json
 */
import {
  BALANCE,
  dungeonCost,
  dungeonHp,
  dungeonWaveReq,
  equipUpgradeCost,
  heroXpForLevel,
  tierCap,
} from '../src/data/balance';
import { BUILDINGS, buildingStats, type BuildingType } from '../src/data/buildings';
import { ENEMIES, enemyScale } from '../src/data/enemies';
import { HEROES, heroStatUpgradeCost } from '../src/data/heroes';
import { costForBuild, costForUpgrade } from '../src/game/progress';
import { buildSpawnQueue, generateWave, threatBudget } from '../src/game/waves';
import { SLOTS } from '../src/data/buildings';
import type { BuildingSave, SaveData, SlotRuntime, StatKey } from '../src/types';

const PREP_SECONDS = BALANCE.prepSeconds;
const BUILD_SECONDS = 2.2;
const APPROACH_SECONDS = 5.5;
const TOWER_UPTIME = 0.62;
const HERO_UPTIME = 0.72;
const AO_EFFICIENCY = 1.7;
const COIN_COLLECTION = 0.82;
const RETRY_FACTOR = 1.35;
const MAX_SIM_SECONDS = 16 * 3600;

type Slot = SlotRuntime & { def: (typeof SLOTS)[number] };

interface WaveStats {
  wave: number;
  time: number;
  prep: number;
  totalHp: number;
  dps: number;
  enemies: number;
  reward: number;
  coinsAfter: number;
  donjonLevel: number;
  towers: number;
  failed: boolean;
}

function makeBuilding(type: BuildingType, tier: number, branch = 0): BuildingSave {
  const st = buildingStats(type, tier, branch);
  return {
    type,
    tier,
    branch,
    hp: st.hp,
    maxHp: st.hp,
    cooldown: 0,
    prodTimer: 0,
    flash: 0,
    soldiers: 0,
    soldierHp: 0,
    soldierMaxHp: 0,
    buffTimer: 0,
  };
}

function emptySave(): SaveData {
  const now = Date.now();
  return {
    version: 1,
    createdAt: now,
    lastSeen: now,
    coins: 75,
    crowns: 0,
    maxWave: 1,
    currentWave: 1,
    dungeon: 1,
    buildings: {},
    pendingBuilds: [],
    hero: {
      id: 'knight',
      level: 1,
      xp: 0,
      stats: { damage: 0, rate: 0, hp: 0, speed: 0, magnet: 0, coin: 0, regen: 0, crit: 0 },
      equipment: { weapon: 0, helm: 0, armor: 0, offhand: 0, mount: 0 },
      talents: {},
      relics: [null, null, null],
      unlocked: ['knight'],
    },
    auto: false,
          settings: { sound: false, reducedFx: true, vibration: false, lang: 'fr', quality: 'low', confirmBuy: false },
    stats: {
      kills: 0,
      waves: 0,
      bosses: 0,
      coinsEarned: 0,
      builds: 0,
      prestiges: 0,
      maxCombo: 0,
      playtime: 0,
      bestWave: 1,
      heroesUnlocked: 1,
    },
    achievements: {},
    relics: {},
    quests: { date: 'bot', items: [] },
    daily: { last: '', streak: 0 },
    prestige: { count: 0, bonuses: {}, skins: ['azure'], activeSkin: null },
    tutorial: 5,
    flags: {},
  };
}

function slotsFor(save: SaveData): Slot[] {
  return SLOTS.filter((s) => s.unlock <= save.dungeon).map((s) => ({
    ...s,
    x: 450 + s.nx * 450,
    y: 450 + s.ny * 450,
    building: save.buildings[s.id] ?? null,
    task: null,
    pulse: 0,
    touched: 0,
  }));
}

function heroDps(save: SaveData): { hero: number; towers: number; soldiers: number } {
  const def = HEROES[save.hero.id];
  const st = save.hero.stats;
  const eq = save.hero.equipment;
  const dungeonMult = 1 + (save.dungeon - 1) * 0.14;
  const damage = def.damage * (1 + 0.14 * st.damage) * (1 + 0.12 * eq.weapon) * dungeonMult;
  const rate = def.rate * (1 + 0.05 * st.rate) * (1 + 0.07 * eq.offhand);
  const crit = Math.min(0.85, 0.05 + 0.025 * st.crit + 0.02 * eq.helm + 0.01 * eq.offhand);
  const critDamage = 1.8;
  const hero = damage * rate * (1 + crit * (critDamage - 1)) * AO_EFFICIENCY * HERO_UPTIME;

  let towers = 0;
  let soldiers = 0;
  for (const b of Object.values(save.buildings)) {
    if (!b) continue;
    const s = buildingStats(b.type, b.tier, b.branch);
    if (b.type === 'barracks') {
      soldiers += s.soldiers * (s.soldierDamage / 0.8) * 0.72;
    } else if (b.type === 'wall') {
      continue;
    } else if (s.damage > 0) {
      let dps = s.damage * s.rate * TOWER_UPTIME;
      if (b.type === 'siege' || b.type === 'mage' || b.type === 'trap') dps *= AO_EFFICIENCY * 0.55 + 0.45;
      towers += dps;
    }
  }
  return { hero, towers, soldiers };
}

function waveTotalHp(wave: number): { hp: number; count: number; reward: number; boss: boolean } {
  const plan = generateWave(wave);
  const scale = enemyScale(wave, plan.chapter);
  let hp = 0;
  let count = 0;
  for (const group of plan.groups) {
    const e = ENEMIES[group.enemyId];
    if (!e) continue;
    const elite = group.elite ? 2.2 : 1;
    const horde = plan.special === 'horde' ? 0.35 : 1;
    hp += e.hp * scale.hp * elite * horde * group.count;
    count += group.count;
  }
  return { hp, count, reward: plan.reward, boss: plan.isBoss };
}

function spend(save: SaveData, reserve = 0): void {
  const canAfford = (cost: number) => save.coins - cost >= reserve;
  // 1. The Donjon unlock is the strongest long-term purchase; take it as soon
  //    as the wave requirement and the price are met.
  if (save.dungeon < BALANCE.dungeonCount) {
    const req = dungeonWaveReq(save.dungeon);
    const cost = dungeonCost(save.dungeon);
    if (save.stats.bestWave >= req && save.coins >= cost) {
      save.coins -= cost;
      save.dungeon += 1;
    }
  }

  const slots = slotsFor(save);
  const freeCount = slots.filter((s) => !s.building).length;
  const archerCount = slots.filter((s) => s.building?.type === 'archers').length;

  const build = (slot: Slot, type: BuildingType): boolean => {
    if (slot.building || !BUILDINGS[type] || BUILDINGS[type].unlock > save.dungeon) return false;
    const cost = costForBuild(type, save.dungeon);
    if (!canAfford(cost)) return false;
    save.coins -= cost;
    const b = makeBuilding(type, 1);
    save.buildings[slot.id] = b;
    slot.building = b;
    save.stats.builds += 1;
    return true;
  };

  // 2. Fill the assignment slots first (they are intentionally themed), then
  //    free slots with a second archer/farm and finally walls.
  for (const slot of slots) {
    if (slot.building) continue;
    if (slot.kind !== 'free') {
      build(slot, slot.kind as BuildingType);
    }
  }
  for (const slot of slots) {
    if (slot.building || slot.kind !== 'free') continue;
    const type: BuildingType = archerCount < 2 ? 'archers' : freeCount > 2 ? 'farm' : 'wall';
    build(slot, type);
  }

  const upgrade = (slot: Slot): boolean => {
    const b = slot.building;
    if (!b) return false;
    if (!tierCap(save.dungeon, BUILDINGS[b.type].maxTier) || b.tier >= tierCap(save.dungeon, BUILDINGS[b.type].maxTier)) return false;
    const cost = costForUpgrade(save, b.type, b.tier);
    if (!canAfford(cost)) return false;
    save.coins -= cost;
    b.tier += 1;
    const st = buildingStats(b.type, b.tier, b.branch);
    b.maxHp = st.hp;
    b.hp = st.hp;
    save.stats.builds += 1;
    return true;
  };

  const upgradeOrder: BuildingType[] = ['archers', 'barracks', 'siege', 'mage', 'farm', 'mine', 'wall', 'market', 'forge', 'chapel', 'trap', 'tavern', 'stable'];
  for (const type of upgradeOrder) {
    for (const slot of slots) {
      if (slot.building?.type === type) upgrade(slot);
    }
  }

  // 3. Hero growth is a reliable sink once the base is standing.
  const stats: StatKey[] = ['damage', 'rate', 'hp', 'coin', 'crit'];
  for (const key of stats) {
    for (let i = 0; i < 3; i++) {
      const level = save.hero.stats[key];
      if (level >= BALANCE.maxStatLevel) break;
      const cost = heroStatUpgradeCost(key, level);
      if (!canAfford(cost)) break;
      save.coins -= cost;
      save.hero.stats[key] += 1;
    }
  }
  for (const slot of ['weapon', 'helm', 'armor', 'offhand', 'mount'] as const) {
    const tier = save.hero.equipment[slot];
    if (tier >= BALANCE.maxEquipTier) continue;
    const cost = equipUpgradeCost(slot, tier);
    if (!canAfford(cost)) continue;
    save.coins -= cost;
    save.hero.equipment[slot] = tier + 1;
  }
}

function heroXp(save: SaveData, amount: number): void {
  save.hero.xp += amount;
  while (save.hero.level < BALANCE.maxHeroLevel && save.hero.xp >= heroXpForLevel(save.hero.level)) {
    save.hero.xp -= heroXpForLevel(save.hero.level);
    save.hero.level += 1;
  }
}

export function runCampaign(): { waves: WaveStats[]; totalSeconds: number; dungeon2Seconds: number | null; boss1Seconds: number | null; finalWave: number } {
  const save = emptySave();
  const waves: WaveStats[] = [];
  let seconds = 0;
  let dungeon2Seconds: number | null = null;
  let boss1Seconds: number | null = null;

  for (let wave = 1; wave <= BALANCE.maxWave; wave++) {
    save.currentWave = wave;
    save.maxWave = Math.max(save.maxWave, wave);
    const prep = PREP_SECONDS * 0.72 + BUILD_SECONDS * 2;
    seconds += prep;
    const nextReq = save.dungeon < BALANCE.dungeonCount ? dungeonWaveReq(save.dungeon) : Infinity;
    // A player chasing the five-minute Donjon 2 milestone keeps 400 coins in
    // hand once the wave requirement is within reach, instead of spending it
    // all on one more tower.
    // Only the early Donjon milestones get a full savings fund. Saving for the
    // 68k Donjon 10 while the base is under-built starves every tower and
    // makes late waves unwinnable.
    const reserve = save.dungeon <= 3 && save.stats.bestWave >= nextReq - 2 ? dungeonCost(save.dungeon) : 0;
    spend(save, reserve);
    if (save.dungeon >= 2) dungeon2Seconds ??= seconds;

    const hp = waveTotalHp(wave);
    const dps = heroDps(save);
    const totalDps = Math.max(1, dps.hero + dps.towers + dps.soldiers);
    const plan = generateWave(wave);
    const queue = buildSpawnQueue(plan);
    const spawnWindow = queue.length ? Math.max(...queue.map((q) => q.delay)) : 0;
    // Model the spawn stream as a pipeline: the first half of the wave is not
    // exposed to full DPS yet, so use 65% of total DPS for the HP race.
    const clear = Math.max(APPROACH_SECONDS, spawnWindow * 0.65 + hp.hp / (totalDps * 0.72));
    const time = Math.min(600, Math.max(8, clear));
    const failed = time >= 600;
    seconds += time * (failed ? RETRY_FACTOR : 1);

    if (plan.isBoss && boss1Seconds === null) boss1Seconds = seconds;

    const killCoins = (() => {
      let n = 0;
      const scale = enemyScale(wave, plan.chapter);
      void scale;
      for (const group of plan.groups) {
        const e = ENEMIES[group.enemyId];
        if (e) n += e.coins * group.count * (1 + wave * 0.05) * (group.elite ? 2.5 : 1);
      }
      return n * COIN_COLLECTION;
    })();
    const production = (() => {
      let perSecond = 0;
      for (const b of Object.values(save.buildings)) {
        if (!b) continue;
        perSecond += buildingStats(b.type, b.tier, b.branch).production / 60;
      }
      return perSecond * time;
    })();
    const reward = hp.reward;
    save.coins += killCoins + reward + production;
    save.stats.coinsEarned += killCoins + reward + production;
    save.stats.bestWave = wave;
    heroXp(save, (() => {
      let xp = 0;
      for (const group of plan.groups) {
        const e = ENEMIES[group.enemyId];
        if (e) xp += e.xp * group.count * (1 + wave * 0.06) * (group.elite ? 2 : 1) * 0.35;
      }
      return xp;
    })());
    save.coins = Math.floor(save.coins);
    const dpsAfter = heroDps(save);
    waves.push({
      wave,
      time: Math.round(time),
      prep: Math.round(prep),
      totalHp: Math.round(hp.hp),
      dps: Math.round(dpsAfter.hero + dpsAfter.towers + dpsAfter.soldiers),
      enemies: hp.count,
      reward: Math.round(reward + killCoins + production),
      coinsAfter: Math.round(save.coins),
      donjonLevel: save.dungeon,
      towers: Object.keys(save.buildings).length,
      failed,
    });
    if (failed) break;
    if (seconds > MAX_SIM_SECONDS) break;
  }

  return { waves, totalSeconds: seconds, dungeon2Seconds, boss1Seconds, finalWave: waves[waves.length - 1]?.wave ?? 0 };
}

{
  const result = runCampaign();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log('vague  temps  PV vague  DPS   ennemis  or après  donjon  échec');
    for (const w of result.waves) {
      console.log(
        `${String(w.wave).padStart(4)}  ${String(w.time).padStart(5)}s  ${String(w.totalHp).padStart(8)}  ${String(w.dps).padStart(5)}  ${String(w.enemies).padStart(7)}  ${String(w.coinsAfter).padStart(8)}  ${String(w.donjonLevel).padStart(6)}  ${w.failed ? 'oui' : ''}`,
      );
    }
    const h = (s: number | null) => (s === null ? 'n/a' : `${(s / 3600).toFixed(2)} h (${Math.round(s / 60)} min)`);
    console.log(`\nDonjon 2 : ${h(result.dungeon2Seconds)}`);
    console.log(`Premier boss : ${h(result.boss1Seconds)}`);
    console.log(`Campagne vague ${result.finalWave}/50 : ${h(result.totalSeconds)}`);
    console.log(`Menace vague 50 : ${Math.round(threatBudget(50))} points, ${waveTotalHp(50).count} ennemis, ${Math.round(waveTotalHp(50).hp)} PV`);
    console.log(`Donjon 10 PV : ${Math.round(dungeonHp(10))}`);
  }
}

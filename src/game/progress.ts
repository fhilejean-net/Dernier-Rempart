import type { L10n, QuestBook, QuestSave, SaveData } from '../types';
import {
  BALANCE,
  clamp,
  dungeonCost,
  dungeonWaveReq,
  equipUpgradeCost,
  heroXpForLevel,
  prestigeCrowns,
  relicSlotsForDungeon,
  tierCap,
} from '../data/balance';
import { BUILDINGS, buildingStats, nextTierCost } from '../data/buildings';
import { EQUIP_DEFS, HEROES, SKILLS, STAT_DEFS, TALENTS, TALENT_POINTS_PER_LEVEL, heroStatUpgradeCost } from '../data/heroes';
import { CROWN_UPGRADES, QUESTS, SKINS, achievementValue, ACHIEVEMENTS } from '../data/meta';
import { RELICS, relicRankValue } from '../data/relics';
import type { BuildingType, EquipSlot, HeroId, StatKey } from '../types';

const N = (fr: string, en: string): L10n => ({ fr, en });

export interface DerivedHero {
  id: HeroId;
  maxHp: number;
  damage: number;
  rate: number;
  range: number;
  speed: number;
  magnet: number;
  coinMult: number;
  regen: number;
  crit: number;
  critDamage: number;
  aoe: number;
  xpMult: number;
  luck: number;
  bossMult: number;
  areaMult: number;
  cooldownMult: number;
  reviveTime: number;
  productionMult: number;
  buildingHpMult: number;
  skillDamage: number;
}

export interface Auras {
  damage: number;
  coin: number;
  production: number;
  speed: number;
  magnet: number;
  heal: number;
}

export function crownBonus(save: SaveData, key: string): number {
  let total = 0;
  for (const up of CROWN_UPGRADES) {
    if (up.effect.key !== key) continue;
    const lvl = save.prestige.bonuses[up.id] ?? 0;
    total += up.effect.value * lvl;
  }
  return total;
}

export function availableTalentPoints(save: SaveData): number {
  const spent = Object.values(save.hero.talents).reduce((a, b) => a + b, 0);
  return Math.max(0, save.hero.level * TALENT_POINTS_PER_LEVEL - spent);
}

export function talentRanks(save: SaveData, key: string): number {
  let total = 0;
  for (const node of TALENTS) {
    if (node.effect.key === key) total += save.hero.talents[node.id] ?? 0;
  }
  return total;
}

export function equippedRelicEffects(save: SaveData): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of save.hero.relics) {
    if (!id) continue;
    const rank = save.relics[id] ?? 0;
    const def = RELICS.find((r) => r.id === id);
    if (!def || rank <= 0) continue;
    out[def.effect.key] = (out[def.effect.key] ?? 0) + relicRankValue(def, rank);
  }
  return out;
}

export function buildingAuras(save: SaveData): Auras {
  const auras: Auras = { damage: 0, coin: 0, production: 0, speed: 0, magnet: 0, heal: 0 };
  for (const b of Object.values(save.buildings)) {
    if (!b) continue;
    const def = BUILDINGS[b.type];
    if (!def) continue;
    const st = buildingStats(b.type, b.tier, b.branch);
    if (def.cat === 'support' && b.type === 'forge') auras.damage += st.aura;
    if (def.cat === 'economy' && b.type === 'market') auras.coin += st.aura;
    if (def.cat === 'economy' && b.type === 'stable') {
      auras.speed += st.aura;
      auras.magnet += (def.base.aura ?? 0) * 0 + st.aura * 120;
    }
    if (def.cat === 'deco' && b.type === 'statue') auras.damage += st.aura;
    if (def.cat === 'economy' && b.type === 'tavern') auras.damage += st.aura;
    if (b.type === 'chapel' || b.type === 'fountain') auras.heal += st.heal;
  }
  return auras;
}

export function productionPerSecond(save: SaveData): number {
  let production = 0;
  for (const b of Object.values(save.buildings)) {
    if (!b) continue;
    const st = buildingStats(b.type, b.tier, b.branch);
    if (st.production > 0) production += st.production;
  }
  const auras = buildingAuras(save);
  const prestigeProd = crownBonus(save, 'production');
  const relicProd = equippedRelicEffects(save).production ?? 0;
  return (production / 60) * (1 + prestigeProd + relicProd + auras.production);
}

export function computeHero(save: SaveData): DerivedHero {
  const def = HEROES[save.hero.id] ?? HEROES.knight;
  const st = save.hero.stats;
  const eq = save.hero.equipment;
  const relics = equippedRelicEffects(save);
  const auras = buildingAuras(save);
  const prestigeDmg = crownBonus(save, 'damage') + (save.prestige.bonuses.might ?? 0) * 0;
  const prestigeHp = crownBonus(save, 'hp');
  const prestigeCoin = crownBonus(save, 'coin');
  const prestigeMagnet = crownBonus(save, 'magnet');
  const dungeonMult = 1 + (save.dungeon - 1) * 0.14;

  const damage =
    def.damage *
    (1 + 0.14 * st.damage) *
    (1 + 0.12 * eq.weapon) *
    (1 + talentRanks(save, 'damage') * 0.05) *
    (1 + prestigeDmg) *
    (1 + (relics.damage ?? 0)) *
    (1 + auras.damage) *
    dungeonMult;

  const rate =
    def.rate *
    (1 + 0.05 * st.rate) *
    (1 + 0.07 * eq.offhand) *
    (1 + talentRanks(save, 'rate') * 0.04) *
    (1 + (relics.rate ?? 0));

  const maxHp =
    def.hp *
    (1 + 0.1 * st.hp) *
    (1 + 0.08 * eq.helm + 0.1 * eq.armor) *
    (1 + talentRanks(save, 'hp') * 0.06) *
    (1 + prestigeHp) *
    (1 + (relics.hp ?? 0)) *
    (1 + (crownBonus(save, 'hp') * 0));

  const speed =
    def.speed *
    (1 + 0.03 * st.speed) *
    (1 + 0.07 * eq.mount) *
    (1 + talentRanks(save, 'speed') * 0.04) *
    (1 + (relics.speed ?? 0)) *
    (1 + auras.speed);

  const magnet =
    80 +
    9 * st.magnet +
    12 * eq.mount +
    talentRanks(save, 'magnet') * 15 +
    prestigeMagnet +
    (relics.magnet ?? 0) +
    auras.magnet;

  const coinMult =
    (1 + 0.06 * st.coin) *
    (1 + talentRanks(save, 'coin') * 0.06) *
    (1 + prestigeCoin) *
    (1 + (relics.coin ?? 0)) *
    (1 + auras.coin);

  const regen = 0.4 * st.regen + talentRanks(save, 'regen') * 0.5 + (relics.regen ?? 0) + auras.heal * maxHp;

  const crit = clamp(
    0.05 + 0.025 * st.crit + 0.02 * eq.helm + 0.01 * eq.offhand + talentRanks(save, 'crit') * 0.02 + (relics.crit ?? 0),
    0,
    0.85,
  );

  const critDamage = 1.8 + talentRanks(save, 'critDamage') * 0.1;
  const xpMult = 1 + (relics.xp ?? 0) + crownBonus(save, 'xp');
  const luck = (relics.luck ?? 0) + talentRanks(save, 'luck') * 0.05 + crownBonus(save, 'luck') + save.prestige.count * 0.02;

  return {
    id: def.id,
    maxHp,
    damage,
    rate: Math.min(10, rate),
    range: def.range,
    speed,
    magnet,
    coinMult,
    regen,
    crit,
    critDamage,
    aoe: def.aoe,
    xpMult,
    luck,
    bossMult: 1 + (relics.bossDamage ?? 0),
    areaMult: 1 + (relics.area ?? 0),
    cooldownMult: Math.max(0.4, 1 - (relics.cooldown ?? 0)),
    reviveTime: Math.max(4, BALANCE.heroReviveSeconds - save.dungeon * 0.3),
    productionMult: 1 + crownBonus(save, 'production') + (relics.production ?? 0),
    buildingHpMult: 1 + talentRanks(save, 'buildingHp') * 0.12 + (relics.buildingHp ?? 0),
    skillDamage: 1 + save.hero.level * 0.02,
  };
}

export function startingCoins(save: SaveData): number {
  return 75 + crownBonus(save, 'startCoins');
}

// ——— Dungeon ———
export function canUpgradeDungeon(save: SaveData): { ok: boolean; reason: 'max' | 'wave' | 'coins' | null; cost: number; waveReq: number } {
  const cost = dungeonCost(save.dungeon);
  if (save.dungeon >= 10) return { ok: false, reason: 'max', cost: 0, waveReq: 0 };
  const waveReq = dungeonWaveReq(save.dungeon);
  if (save.stats.bestWave < waveReq) return { ok: false, reason: 'wave', cost, waveReq };
  if (save.coins < cost) return { ok: false, reason: 'coins', cost, waveReq };
  return { ok: true, reason: null, cost, waveReq };
}

export function upgradeDungeon(save: SaveData): boolean {
  const check = canUpgradeDungeon(save);
  if (!check.ok) return false;
  save.coins -= check.cost;
  save.dungeon = Math.min(10, save.dungeon + 1);
  save.hero.relics = save.hero.relics.slice(0, relicSlotsForDungeon(save.dungeon));
  while (save.hero.relics.length < relicSlotsForDungeon(save.dungeon)) save.hero.relics.push(null);
  return true;
}

// ——— Buildings ———
export function realmCostMult(dungeon: number): number {
  // The Donjon opens plots and relics; it must not make every purchase 70 %
  // dearer overnight. A mild inflation keeps the early loop (a buy every few
  // seconds) intact through the whole realm.
  return Math.pow(1.08, dungeon - 1);
}

export function costForBuild(type: BuildingType, dungeon: number): number {
  return Math.round(BUILDINGS[type].baseCost * realmCostMult(dungeon));
}

export function costForUpgrade(save: SaveData, type: BuildingType, tier: number): number {
  return Math.round(nextTierCost(type, tier) * realmCostMult(save.dungeon));
}

// ——— Hero progression ———
export function xpToNext(level: number): number {
  return heroXpForLevel(level);
}

export function addHeroXp(save: SaveData, amount: number): { levels: number; points: number } {
  if (save.hero.level >= BALANCE.maxHeroLevel) {
    save.hero.xp = Math.min(save.hero.xp, xpToNext(save.hero.level));
    return { levels: 0, points: 0 };
  }
  save.hero.xp += amount;
  let levels = 0;
  while (save.hero.level < BALANCE.maxHeroLevel && save.hero.xp >= xpToNext(save.hero.level)) {
    save.hero.xp -= xpToNext(save.hero.level);
    save.hero.level += 1;
    levels += 1;
  }
  return { levels, points: levels * TALENT_POINTS_PER_LEVEL };
}

export function canBuyStat(save: SaveData, key: StatKey): { ok: boolean; cost: number } {
  const lvl = save.hero.stats[key] ?? 0;
  const cost = heroStatUpgradeCost(key, lvl);
  return { ok: lvl < BALANCE.maxStatLevel && save.coins >= cost, cost };
}

export function buyStat(save: SaveData, key: StatKey): boolean {
  const lvl = save.hero.stats[key] ?? 0;
  if (lvl >= BALANCE.maxStatLevel) return false;
  const cost = heroStatUpgradeCost(key, lvl);
  if (save.coins < cost) return false;
  save.coins -= cost;
  save.hero.stats[key] = lvl + 1;
  return true;
}

export function equipTierCost(slot: EquipSlot, tier: number): number {
  return equipUpgradeCost(slot, tier);
}

export function buyEquip(save: SaveData, slot: EquipSlot): boolean {
  const tier = save.hero.equipment[slot] ?? 0;
  if (tier >= BALANCE.maxEquipTier) return false;
  const cost = equipTierCost(slot, tier);
  if (save.coins < cost) return false;
  save.coins -= cost;
  save.hero.equipment[slot] = tier + 1;
  return true;
}

export function spendTalent(save: SaveData, nodeId: string): boolean {
  const node = TALENTS.find((n) => n.id === nodeId);
  if (!node) return false;
  const rank = save.hero.talents[nodeId] ?? 0;
  if (rank >= node.maxRank) return false;
  if (availableTalentPoints(save) <= 0) return false;
  save.hero.talents[nodeId] = rank + 1;
  return true;
}

export function respecTalents(save: SaveData): number {
  const spent = Object.values(save.hero.talents).reduce((a, b) => a + b, 0);
  save.hero.talents = {};
  return spent;
}

export function skillsForHero(hero: HeroId): typeof SKILLS {
  return SKILLS.filter((s) => s.hero === hero);
}

export function unlockedSkills(save: SaveData): typeof SKILLS {
  return SKILLS.filter((s) => s.hero === save.hero.id && save.hero.level >= s.unlockLevel);
}

export function switchHero(save: SaveData, id: HeroId): boolean {
  if (!HEROES[id] || !save.hero.unlocked.includes(id)) return false;
  save.hero.id = id;
  save.hero.relics = save.hero.relics.slice(0, relicSlotsForDungeon(save.dungeon));
  return true;
}

export function unlockHeroes(save: SaveData): HeroId[] {
  const unlocked: HeroId[] = [];
  for (const h of Object.values(HEROES)) {
    if (h.unlockWave > 0 && save.stats.bestWave >= h.unlockWave && !save.hero.unlocked.includes(h.id)) {
      save.hero.unlocked.push(h.id);
      unlocked.push(h.id);
    }
  }
  save.stats.heroesUnlocked = save.hero.unlocked.length;
  return unlocked;
}

// ——— Relics ———
export function addRelic(save: SaveData, id: string): { rank: number; isNew: boolean } {
  const rank = save.relics[id] ?? 0;
  save.relics[id] = rank + 1;
  return { rank: rank + 1, isNew: rank === 0 };
}

export function randomRelic(rng: () => number): string {
  const total = RELICS.reduce((sum, r) => sum + ({ common: 55, rare: 27, epic: 12, legend: 4.5, mythic: 1.5 }[r.rarity]), 0);
  let roll = rng() * total;
  for (const r of RELICS) {
    roll -= { common: 55, rare: 27, epic: 12, legend: 4.5, mythic: 1.5 }[r.rarity];
    if (roll <= 0) return r.id;
  }
  return RELICS[0].id;
}

export function equipRelic(save: SaveData, id: string, index: number): boolean {
  if (!save.relics[id]) return false;
  const slots = relicSlotsForDungeon(save.dungeon);
  if (index < 0 || index >= slots) return false;
  if (save.hero.relics.includes(id) && save.hero.relics[index] !== id) return false;
  save.hero.relics[index] = save.hero.relics[index] === id ? null : id;
  return true;
}

// ——— Crowns / prestige ———
export function crownUpgradeCost(id: string, level: number): number {
  const up = CROWN_UPGRADES.find((u) => u.id === id);
  if (!up) return 0;
  return Math.round(up.cost * Math.pow(up.growth, level));
}

export function buyCrownUpgrade(save: SaveData, id: string): boolean {
  const up = CROWN_UPGRADES.find((u) => u.id === id);
  if (!up) return false;
  const lvl = save.prestige.bonuses[id] ?? 0;
  if (lvl >= up.max) return false;
  const cost = crownUpgradeCost(id, lvl);
  if (save.crowns < cost) return false;
  save.crowns -= cost;
  save.prestige.bonuses[id] = lvl + 1;
  return true;
}

export function buySkin(save: SaveData, id: string): boolean {
  const skin = SKINS.find((s) => s.id === id);
  if (!skin || save.prestige.skins.includes(id)) return false;
  if (save.crowns < skin.cost) return false;
  save.crowns -= skin.cost;
  save.prestige.skins.push(id);
  return true;
}

export function setSkin(save: SaveData, id: string | null): void {
  if (id && !save.prestige.skins.includes(id)) return;
  save.prestige.activeSkin = id;
}

export function prestigeValue(save: SaveData): number {
  const dungeonLevels = save.dungeon;
  return prestigeCrowns(save.stats.bestWave, save.stats.bosses, dungeonLevels);
}

export function canPrestige(save: SaveData): boolean {
  return save.stats.bestWave >= BALANCE.prestigeMinWave;
}

export function doPrestige(save: SaveData): number {
  if (!canPrestige(save)) return 0;
  const crowns = prestigeValue(save);
  save.crowns += crowns;
  save.prestige.count += 1;
  save.stats.prestiges += 1;
  save.coins = startingCoins(save);
  save.dungeon = 1;
  save.maxWave = 1;
  save.currentWave = 1;
  save.buildings = {};
  save.pendingBuilds = [];
  save.hero.relics = [null, null, null];
  return crowns;
}

// ——— Quests ———
function hashDate(date: string): number {
  let h = 2166136261;
  for (let i = 0; i < date.length; i++) {
    h ^= date.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function makeDailyQuests(date: string, bestWave: number): QuestBook {
  const h = hashDate(date);
  const items: QuestSave[] = [];
  const count = 3;
  const tier = clamp(Math.floor(bestWave / 10), 0, 2);
  for (let i = 0; i < count; i++) {
    const def = QUESTS[(h + i * 7) % QUESTS.length];
    if (items.some((it) => it.id === def.id)) continue;
    const goal = def.goals[tier];
    items.push({ id: def.id, progress: 0, goal, claimed: false });
  }
  // Ensure exactly three quests when hash collisions happen.
  for (const def of QUESTS) {
    if (items.length >= count) break;
    if (!items.some((it) => it.id === def.id)) {
      items.push({ id: def.id, progress: 0, goal: def.goals[tier], claimed: false });
    }
  }
  return { date, items };
}

export function touchDailyQuests(save: SaveData, today: string): boolean {
  if (save.quests.date === today) return false;
  save.quests = makeDailyQuests(today, save.stats.bestWave);
  return true;
}

export function addQuestProgress(save: SaveData, stat: string, amount: number): void {
  for (const item of save.quests.items) {
    const def = QUESTS.find((q) => q.id === item.id);
    if (!def || def.stat !== stat || item.claimed) continue;
    item.progress = Math.min(item.goal, item.progress + amount);
  }
}

export function claimQuest(save: SaveData, id: string): { coins: number; crowns: number } {
  const item = save.quests.items.find((q) => q.id === id);
  const def = QUESTS.find((q) => q.id === id);
  if (!item || !def || item.claimed || item.progress < item.goal) return { coins: 0, crowns: 0 };
  item.claimed = true;
  const mult = 1 + save.stats.bestWave * 0.02;
  const coins = Math.round(def.coins * mult);
  save.coins += coins;
  save.crowns += def.crowns;
  save.stats.coinsEarned += coins;
  return { coins, crowns: def.crowns };
}

// ——— Daily login ———
export function dailyStatus(save: SaveData, today: string): { available: boolean; streak: number; reward: number } {
  const available = save.daily.last !== today;
  const streak = available ? save.daily.streak + 1 : save.daily.streak;
  const idx = clamp((streak - 1) % 7, 0, 6);
  const reward = Math.round(120 * Math.pow(1.55, idx));
  return { available, streak: Math.max(1, streak), reward };
}

export function claimDaily(save: SaveData, today: string): number {
  if (save.daily.last === today) return 0;
  const status = dailyStatus(save, today);
  save.daily.streak = status.streak;
  save.daily.last = today;
  save.coins += status.reward;
  save.stats.coinsEarned += status.reward;
  if (status.streak % 7 === 0) save.crowns += 2;
  return status.reward;
}

// ——— Achievements ———
export function checkAchievements(save: SaveData): { id: string; reward: number }[] {
  const unlocked: { id: string; reward: number }[] = [];
  for (const a of ACHIEVEMENTS) {
    if (save.achievements[a.id]) continue;
    if (achievementValue(save, a.stat) >= a.goal) {
      save.achievements[a.id] = true;
      save.coins += a.reward;
      save.stats.coinsEarned += a.reward;
      unlocked.push({ id: a.id, reward: a.reward });
    }
  }
  return unlocked;
}

export function achievementCount(save: SaveData): number {
  return Object.keys(save.achievements).filter((id) => save.achievements[id]).length;
}

// ——— Offline earnings ———
export function offlineEarnings(save: SaveData, now = Date.now()): { seconds: number; coins: number } {
  const elapsed = Math.max(0, (now - save.lastSeen) / 1000);
  const capped = Math.min(elapsed, BALANCE.offlineCapHours * 3600);
  const perSecond = productionPerSecond(save);
  const coins = Math.floor(perSecond * capped * 0.5);
  return { seconds: capped, coins };
}

// ——— Helper exports used by UI ———
export function heroNextStatCost(save: SaveData, key: StatKey): number {
  return heroStatUpgradeCost(key, save.hero.stats[key] ?? 0);
}

export function allRelicCount(save: SaveData): number {
  return RELICS.filter((r) => (save.relics[r.id] ?? 0) > 0).length;
}

export function nextHeroUnlock(): number {
  return HEROES.archer.unlockWave;
}

export const STAT_KEYS: StatKey[] = STAT_DEFS.map((s) => s.key);
export const EQUIP_SLOTS: EquipSlot[] = EQUIP_DEFS.map((e) => e.slot);
export const BUILDING_CAP = (dungeon: number, type: BuildingType) => tierCap(dungeon, BUILDINGS[type].maxTier);

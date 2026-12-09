import type { HeroId, HeroSave, SaveData } from '../types';
import { BALANCE, dailySeed } from '../data/balance';
import { BUILDINGS } from '../data/buildings';
import { HEROES } from '../data/heroes';
import { makeDailyQuests } from '../game/progress';
import { BUS_DEFAULT_VOLUMES } from '../audio/manifest';
import { clampRampart } from '../data/rampart';

/** G9: a hand-edited or old save may hold anything; clamp to 0..1. */
function volumeOrDefault(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
}

export const SAVE_VERSION = 1;
const STORAGE_KEY = 'dernier-rempart-save';
const memoryStorage = new Map<string, string>();

function storageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memoryStorage.get(key) ?? null;
  }
}

function storageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    memoryStorage.set(key, value);
  }
}

function storageRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    memoryStorage.delete(key);
  }
}

function freshHero(): HeroSave {
  const id: HeroId = 'knight';
  return {
    id,
    level: 1,
    xp: 0,
    stats: { damage: 0, rate: 0, hp: 0, speed: 0, magnet: 0, coin: 0, regen: 0, crit: 0 },
    equipment: { weapon: 0, helm: 0, armor: 0, offhand: 0, mount: 0 },
    talents: {},
    relics: [null, null, null],
    unlocked: ['knight'],
  };
}

export function createSave(): SaveData {
  const now = Date.now();
  return {
    version: SAVE_VERSION,
    createdAt: now,
    lastSeen: now,
    coins: 75,
    crowns: 0,
    maxWave: 1,
    currentWave: 1,
    dungeon: 1,
    rampart: 1,
    buildings: {},
    pendingBuilds: [],
    hero: freshHero(),
    auto: false,
    settings: {
      sound: true,
      reducedFx: false,
      vibration: true,
      lang: 'fr',
      quality: 'auto',
      confirmBuy: false,
      musicStyle: 'menestrel',
      musicVolume: BUS_DEFAULT_VOLUMES.music,
      sfxVolume: BUS_DEFAULT_VOLUMES.sfx,
      ambienceVolume: BUS_DEFAULT_VOLUMES.ambience,
    },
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
    quests: makeDailyQuests(dailySeed(), 1),
    daily: { last: '', streak: 0 },
    prestige: { count: 0, bonuses: {}, skins: ['azure'], activeSkin: null },
    tutorial: 0,
    flags: {},
  };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Fill missing fields from defaults so old or hand-edited saves always load. */
export function normalizeSave(raw: unknown): SaveData {
  const base = createSave();
  if (!isObj(raw)) return base;
  const data = raw as Partial<SaveData & Record<string, unknown>>;
  const pendingBuilds = Array.isArray(data.pendingBuilds)
    ? data.pendingBuilds
        .filter((p) => isObj(p) && typeof p.slotId === 'string' && Number.isFinite(Number(p.cost)))
        .map((p) => ({ slotId: String((p as { slotId: unknown }).slotId), cost: Math.max(0, Number((p as { cost: unknown }).cost)) }))
    : [];
  const heroRaw = (isObj(data.hero) ? data.hero : {}) as Partial<HeroSave>;
  const heroBase = freshHero();
  const hero: HeroSave = {
    ...heroBase,
    ...heroRaw,
    stats: { ...heroBase.stats, ...(isObj(heroRaw.stats) ? heroRaw.stats : {}) },
    equipment: { ...heroBase.equipment, ...(isObj(heroRaw.equipment) ? heroRaw.equipment : {}) },
    talents: { ...(isObj(heroRaw.talents) ? heroRaw.talents : {}) },
    relics: Array.isArray(heroRaw.relics) ? heroRaw.relics.slice(0, 6) : heroBase.relics,
    unlocked: Array.isArray(heroRaw.unlocked) ? (heroRaw.unlocked as HeroId[]) : heroBase.unlocked,
  } as HeroSave;
  if (!HEROES[hero.id]) hero.id = 'knight';
  if (!hero.unlocked.includes('knight')) hero.unlocked.unshift('knight');
  while (hero.relics.length < BALANCE.startingRelicSlots) hero.relics.push(null);

  const buildings: SaveData['buildings'] = {};
  if (isObj(data.buildings)) {
    for (const [id, val] of Object.entries(data.buildings)) {
      if (!isObj(val)) continue;
      const type = val.type as keyof typeof BUILDINGS;
      if (!BUILDINGS[type]) continue;
      buildings[id] = {
        type,
        tier: Math.max(1, Math.min(5, Number(val.tier) || 1)),
        branch: Number(val.branch) === 1 ? 1 : 0,
        hp: Number(val.hp) || 1,
        maxHp: Number(val.maxHp) || 1,
        cooldown: 0,
        prodTimer: 0,
        flash: 0,
        soldiers: 0,
        soldierHp: 0,
        soldierMaxHp: 0,
        buffTimer: 0,
      };
    }
  }

  const save: SaveData = {
    ...base,
    ...data,
    hero,
    buildings,
    pendingBuilds,
    settings: { ...base.settings, ...(isObj(data.settings) ? data.settings : {}) },
    stats: { ...base.stats, ...(isObj(data.stats) ? data.stats : {}) },
    achievements: { ...(isObj(data.achievements) ? data.achievements : {}) },
    relics: { ...(isObj(data.relics) ? data.relics : {}) },
    prestige: { ...base.prestige, ...(isObj(data.prestige) ? data.prestige : {}) },
    daily: { ...base.daily, ...(isObj(data.daily) ? data.daily : {}) },
    quests: isObj(data.quests) && Array.isArray((data.quests as Record<string, unknown>).items)
      ? (data.quests as SaveData['quests'])
      : makeDailyQuests(dailySeed(), Number(data.maxWave) || 1),
    flags: { ...((isObj(data.flags) ? data.flags : {}) as Record<string, number>) },
  };

  save.version = SAVE_VERSION;
  save.coins = Math.max(0, Number(save.coins) || 0);
  save.crowns = Math.max(0, Number(save.crowns) || 0);
  save.dungeon = Math.max(1, Math.min(10, Math.floor(Number(save.dungeon) || 1)));
  save.rampart = clampRampart(save.rampart);
  save.maxWave = Math.max(1, Math.floor(Number(save.maxWave) || 1));
  save.currentWave = Math.max(1, Math.floor(Number(save.currentWave) || 1));
  if (!save.quests.items?.length) save.quests = makeDailyQuests(dailySeed(), save.maxWave);
  if (!save.prestige.skins.includes('azure')) save.prestige.skins.unshift('azure');
  if (!save.settings.lang) save.settings.lang = 'fr';
  if (typeof save.settings.confirmBuy !== 'boolean') save.settings.confirmBuy = false;
  // G9 — three buses survive an old save and cannot leave 0..1.
  save.settings.musicVolume = volumeOrDefault(save.settings.musicVolume, BUS_DEFAULT_VOLUMES.music);
  save.settings.sfxVolume = volumeOrDefault(save.settings.sfxVolume, BUS_DEFAULT_VOLUMES.sfx);
  save.settings.ambienceVolume = volumeOrDefault(save.settings.ambienceVolume, BUS_DEFAULT_VOLUMES.ambience);
  return save;
}

export function migrate(raw: unknown): SaveData {
  if (!isObj(raw)) return createSave();
  // Future migrations switch on the stored version here.
  return normalizeSave(raw);
}

export function loadSave(): SaveData {
  const text = storageGet(STORAGE_KEY);
  if (!text) return createSave();
  try {
    return migrate(JSON.parse(text));
  } catch {
    try {
      return migrate(JSON.parse(text.slice(1)));
    } catch {
      return createSave();
    }
  }
}

/** A3 — the title only offers Continuer when a real save exists on disk. */
export function hasStoredSave(): boolean {
  return !!storageGet(STORAGE_KEY);
}

export function persistSave(save: SaveData): boolean {
  try {
    save.lastSeen = Date.now();
    storageSet(STORAGE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function clearSave(): void {
  storageRemove(STORAGE_KEY);
}

export function resetSaveData(): SaveData {
  clearSave();
  const s = createSave();
  persistSave(s);
  return s;
}

function b64encode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

function b64decode(text: string): string {
  const bin = atob(text);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function exportCode(save: SaveData): string {
  const payload = { ...save, lastSeen: Date.now() };
  return 'DR1.' + b64encode(JSON.stringify(payload));
}

export function importCode(code: string): SaveData | null {
  const trimmed = code.trim().replace(/\s+/g, '');
  const body = trimmed.startsWith('DR1.') ? trimmed.slice(4) : trimmed;
  try {
    const parsed = JSON.parse(b64decode(body));
    const save = normalizeSave(parsed);
    return save;
  } catch {
    return null;
  }
}


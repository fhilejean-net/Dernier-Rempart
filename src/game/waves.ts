import type { L10n, SpawnGroup, WavePlan, WaveSpecial } from '../types';
import { CHAPTERS, chapterOf, isBossWave, waveTitle } from '../data/chapters';
import { ENEMIES } from '../data/enemies';

const DIRECTION_ANGLE = [0, 1, 2, 3];

function hash(n: number): () => number {
  let s = (n * 2654435761) >>> 0;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** Threat budget grows smoothly so waves get denser, not just tougher. */
export function threatBudget(wave: number): number {
  const w = Math.max(1, wave);
  return 7 + 2.6 * w + 0.04 * w * w;
}

export function waveReward(wave: number, boss: boolean): number {
  // A little more early cash so the Donjon 2 milestone (wave 4, 500 coins)
  // is reachable in the intended five minutes without skipping buildings.
  const base = 65 * Math.pow(1.14, Math.max(0, wave - 1));
  return Math.round(base * (boss ? 2.4 : 1));
}

export function generateWave(wave: number): WavePlan {
  const chapter = chapterOf(wave);
  const rand = hash(wave * 7919 + chapter * 104729);
  const local = ((wave - 1) % 10) + 1;
  const boss = isBossWave(wave);
  const special: WaveSpecial = CHAPTERS[chapter - 1].specials[local]?.special ?? null;
  const chDef = CHAPTERS[chapter - 1];
  const pool = [...chDef.pool];

  let directions = 1;
  if (wave >= 3) directions = 2;
  if (wave >= 12) directions = 3;
  if (wave >= 26) directions = 4;
  if (special === 'horde' && directions < 4) directions += 1;

  const budget = threatBudget(wave) * (special === 'horde' ? 1.55 : 1) * (boss ? 0.7 : 1);
  const groups: SpawnGroup[] = [];
  const perDir: number[] = new Array(directions).fill(0);

  if (boss) {
    const bossId = chDef.boss;
    groups.push({ enemyId: bossId, count: 1, direction: 0, elite: false });
  }

  let spent = 0;
  let guard = 0;
  const eliteChance = Math.min(0.28, 0.02 + wave * 0.005);
  while (spent < budget && guard < 400) {
    guard++;
    let id = pool[Math.floor(rand() * pool.length)];
    if (special === 'horde') {
      // Hordes favour fast, cheap units so the screen fills with bodies.
      const cheap = pool.filter((p) => ENEMIES[p].threat <= 1.8);
      if (cheap.length) id = cheap[Math.floor(rand() * cheap.length)];
    }
    const def = ENEMIES[id];
    if (!def) break;
    const elite = rand() < eliteChance && !def.boss;
    const effectiveThreat = def.threat * (elite ? 1.8 : 1);
    const remaining = budget - spent;
    const maxTake = Math.max(1, Math.floor(remaining / effectiveThreat));
    const take = Math.min(maxTake, special === 'horde' ? 8 + Math.floor(rand() * 10) : 2 + Math.floor(rand() * 7));
    if (take <= 0) break;
    const direction = Math.floor(rand() * directions);
    groups.push({ enemyId: id, count: take, direction, elite });
    perDir[direction] += take;
    spent += take * effectiveThreat;
  }

  if (special === 'horde') {
    // Guarantee the advertised 200+ swarm for late hordes.
    const cheap = pool
      .map((id) => ENEMIES[id])
      .filter(Boolean)
      .sort((a, b) => a.threat - b.threat || a.hp - b.hp)[0];
    if (cheap) {
      const existing = groups.filter((g) => g.enemyId === cheap.id).reduce((n, g) => n + g.count, 0);
      // Start with a readable 60-body horde at wave 5 and grow to 240 at
      // wave 50. The old 120 + 4*wave curve put 140 bodies on wave 5.
      const targetCount = Math.min(280, 40 + wave * 4);
      if (existing < targetCount) {
        groups.push({ enemyId: cheap.id, count: targetCount - existing, direction: Math.floor(rand() * directions), elite: false });
      }
    }
  }

  const total = groups.reduce((n, g) => n + g.count, 0);
  void perDir;
  const title = chapterTitle(wave, special, boss);
  return {
    index: wave,
    chapter,
    isBoss: boss,
    special,
    directions: DIRECTION_ANGLE.slice(0, directions),
    groups,
    total,
    reward: waveReward(wave, boss),
    title,
    threat: Math.round(spent),
  };
}

function chapterTitle(wave: number, special: WaveSpecial, boss: boolean): L10n | null {
  const t = waveTitle(wave);
  if (t) return t;
  if (special === 'horde') return { fr: 'Horde !', en: 'Horde!' };
  if (special === 'fog') return { fr: 'Brouillard', en: 'Fog' };
  if (special === 'storm') return { fr: 'Orage', en: 'Storm' };
  if (boss) return { fr: 'Boss', en: 'Boss' };
  return null;
}

export interface WaveComposition {
  enemyId: string;
  count: number;
}

export function waveComposition(plan: WavePlan): WaveComposition[] {
  const map = new Map<string, number>();
  for (const g of plan.groups) map.set(g.enemyId, (map.get(g.enemyId) ?? 0) + g.count);
  return [...map.entries()]
    .map(([enemyId, count]) => ({ enemyId, count }))
    .sort((a, b) => b.count - a.count);
}

export function isEliteWave(plan: WavePlan): boolean {
  return plan.groups.some((g) => g.elite);
}

/** Deterministic spawn timeline; later waves send reinforcements in several waves. */
export function buildSpawnQueue(plan: WavePlan): {
  enemyId: string;
  direction: number;
  elite: boolean;
  delay: number;
  waveIndex: number;
}[] {
  const out: { enemyId: string; direction: number; elite: boolean; delay: number; waveIndex: number }[] = [];
  const rand = hash(plan.index * 3571 + 17);
  let order = 0;
  for (const g of plan.groups) {
    for (let i = 0; i < g.count; i++) {
      const batch = Math.floor(i / 7);
      const delay = 0.6 + batch * 1.15 + order * 0.03 + rand() * 0.5;
      out.push({
        enemyId: g.enemyId,
        direction: g.direction,
        elite: g.elite,
        delay,
        waveIndex: order++,
      });
    }
  }
  out.sort((a, b) => a.delay - b.delay);
  return out;
}

export const SPECIAL_LABEL: Record<Exclude<WaveSpecial, null>, L10n> = {
  horde: { fr: 'Horde', en: 'Horde' },
  fog: { fr: 'Brouillard', en: 'Fog' },
  storm: { fr: 'Orage', en: 'Storm' },
};

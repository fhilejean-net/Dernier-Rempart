import type { L10n, SpawnGroup, WavePlan, WaveSpecial } from '../types';
import { CHAPTERS, chapterOf, isBossWave, waveTitle } from '../data/chapters';
import { ENEMIES } from '../data/enemies';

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
  // Generous on purpose: a wave purse must buy the next thing immediately.
  const base = 80 * Math.pow(1.18, Math.max(0, wave - 1));
  return Math.round(base * (boss ? 2.4 : 1));
}

/**
 * Opening waves are hand-authored, like the ad: 3 slow bandits, then five,
 * then eight. They are winnable by the hero alone and never spawn behind the
 * player. A mini-horde arrives at wave 8 so the first "mow them down" moment
 * lands before the second chapter.
 */
const SCRIPTED: Record<number, { enemy: string; count: number }[]> = {
  // The ad's escalation, exactly: 3, 6, 12, 25, then a mini-boss and 40.
  1: [{ enemy: 'bandit', count: 3 }],
  2: [{ enemy: 'bandit', count: 6 }],
  3: [{ enemy: 'bandit', count: 8 }, { enemy: 'pillard', count: 4 }],
  4: [{ enemy: 'bandit', count: 16 }, { enemy: 'pillard', count: 9 }],
  5: [{ enemy: 'chef_bande', count: 1 }, { enemy: 'bandit', count: 40 }],
  6: [{ enemy: 'bandit', count: 18 }, { enemy: 'pillard', count: 8 }, { enemy: 'loup', count: 3 }],
  7: [{ enemy: 'bandit', count: 24 }, { enemy: 'pillard', count: 12 }, { enemy: 'loup', count: 6 }],
  // The 5-minute mow-down: 64 low-HP bodies, in under 20 s of contact.
  8: [{ enemy: 'bandit', count: 80 }],
  9: [{ enemy: 'bandit', count: 28 }, { enemy: 'pillard', count: 18 }, { enemy: 'loup', count: 8 }],
};

/** Number of roads a wave uses. New roads are introduced slowly. */
export function directionsFor(wave: number, special: WaveSpecial): number {
  let directions = 1;
  if (wave >= 6) directions = 2;
  if (wave >= 16) directions = 3;
  if (wave >= 21) directions = 4;
  // Even a scripted horde keeps the single road during the opening waves.
  if (special === 'horde' && wave >= 6 && directions < 4) directions += 1;
  return directions;
}

export function generateWave(wave: number): WavePlan {
  const chapter = chapterOf(wave);
  const rand = hash(wave * 7919 + chapter * 104729);
  const local = ((wave - 1) % 10) + 1;
  const boss = isBossWave(wave);
  const miniBoss = wave === 5;
  const special: WaveSpecial = CHAPTERS[chapter - 1].specials[local]?.special ?? null;
  const chDef = CHAPTERS[chapter - 1];
  const pool = [...chDef.pool];
  const directions = directionsFor(wave, special);
  const groups: SpawnGroup[] = [];

  if (boss) {
    groups.push({ enemyId: chDef.boss, count: 1, direction: 0, elite: false });
  }

  const scripted = !boss ? SCRIPTED[wave] : undefined;
  if (scripted) {
    let unit = 0;
    for (const line of scripted) {
      // Scripted waves use a single road until wave 6.
      const direction = directions > 1 ? Math.floor(rand() * directions) : 0;
      groups.push({ enemyId: line.enemy, count: line.count, direction, elite: false });
      unit += line.count;
    }
    void unit;
  } else {
    // Chapter 2 is where the screen really fills with bodies: the budget is
    // boosted so wave 11 already fields roughly a hundred attackers.
    const armyBoost = wave >= 11 ? 1.65 + Math.min(0.9, (wave - 11) * 0.05) : 1;
    const budget = threatBudget(wave) * armyBoost * (special === 'horde' ? 1.55 : 1) * (boss ? 0.7 : 1);
    let spent = 0;
    let guard = 0;
    const eliteChance = Math.min(0.28, 0.02 + wave * 0.005);
    while (spent < budget && guard < 400) {
      guard++;
      let id = pool[Math.floor(rand() * pool.length)];
      if (special === 'horde') {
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
      spent += take * effectiveThreat;
    }

    if (special === 'horde') {
      const cheap = pool
        .map((id) => ENEMIES[id])
        .filter(Boolean)
        .sort((a, b) => a.threat - b.threat || a.hp - b.hp)[0];
      if (cheap) {
        const existing = groups.filter((g) => g.enemyId === cheap.id).reduce((n, g) => n + g.count, 0);
        const targetCount = Math.min(280, 60 + wave * 4);
        if (existing < targetCount) {
          groups.push({ enemyId: cheap.id, count: targetCount - existing, direction: Math.floor(rand() * directions), elite: false });
        }
      }
    }
  }

  // G7 — late waves were a wall of flyers: wave 41 fielded 63 flying enemies
  // and no normal profile could clear it. Cap the air share at 30 % and the
  // bodies at a readable number; hordes keep their bigger budget.
  const isAir = (g: SpawnGroup): boolean => !!ENEMIES[g.enemyId]?.flying;
  let total = groups.reduce((n, g) => n + g.count, 0);
  const airCap = Math.max(6, Math.floor(total * 0.3));
  let air = groups.reduce((n, g) => n + (isAir(g) ? g.count : 0), 0);
  if (air > airCap) {
    const ratio = airCap / air;
    for (const group of groups) {
      if (isAir(group)) group.count = Math.max(1, Math.floor(group.count * ratio));
    }
    total = groups.reduce((n, g) => n + g.count, 0);
    air = groups.reduce((n, g) => n + (isAir(g) ? g.count : 0), 0);
  }
  const bodyCap = special === 'horde' ? 220 : 90;
  if (total > bodyCap) {
    const ratio = bodyCap / total;
    for (const group of groups) group.count = Math.max(1, Math.floor(group.count * ratio));
    total = groups.reduce((n, g) => n + g.count, 0);
  }
  const title = chapterTitle(wave, special, boss);
  return {
    index: wave,
    chapter,
    isBoss: boss || miniBoss,
    special,
    directions: [0, 1, 2, 3].slice(0, directions),
    groups,
    total,
    reward: waveReward(wave, boss),
    title,
    threat: Math.round(groups.reduce((n, g) => n + g.count * (ENEMIES[g.enemyId]?.threat ?? 1), 0)),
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

/** Enemy walk speed multiplier during the opening waves. */
export function openingPace(wave: number): number {
  // A2 — the approach is now readable instead of a sprint: the first enemy
  // stays in view for 20.8 s before the gate, 15.9 s at wave 2 and 15.0 s at
  // wave 3 (measured on the 1280×720 reference camera, see
  // test/wave-approach.test.ts). The hero is expected to walk out and meet
  // them; the bot does exactly that, through the same input path as a player.
  // Wave 3 needs 0.76: at 0.78 the real walk is 14.7 s, under the 15 s floor.
  if (wave <= 1) return 0.55;
  if (wave === 2) return 0.72;
  return 0.76;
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
  // The opening waves walk in one at a time, visibly, instead of appearing as
  // a clump at the lane entrance.
  // The opening waves walk in one at a time so each kill reads; the horde
  // arrives as a wall of bodies, not a trickle.
  const batchSize = plan.index <= 5 ? 1 : plan.index === 8 ? 10 : 3;
  const batchGap = plan.index <= 5 ? 0.7 : plan.index === 8 ? 0.22 : 1.1;
  let batch = -1;
  for (const g of plan.groups) {
    for (let i = 0; i < g.count; i++) {
      if (i % batchSize === 0) batch += 1;
      const delay = 0.8 + batch * batchGap + order * 0.02 + rand() * 0.4;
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

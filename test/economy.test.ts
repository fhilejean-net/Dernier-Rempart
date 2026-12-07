import { describe, expect, it } from 'vitest';
import { createSave, exportCode, importCode, normalizeSave } from '../src/core/save';
import {
  BALANCE,
  dungeonCost,
  dungeonHp,
  dungeonWaveReq,
  fmt,
  heroXpForLevel,
  prestigeCrowns,
  tierCap,
  upgradeCost,
} from '../src/data/balance';
import { BUILDINGS } from '../src/data/buildings';
import { ACHIEVEMENTS } from '../src/data/meta';
import {
  addHeroXp,
  addQuestProgress,
  buyStat,
  checkAchievements,
  costForBuild,
  costForUpgrade,
  doPrestige,
  offlineEarnings,
  prestigeValue,
  productionPerSecond,
  startingCoins,
  touchDailyQuests,
} from '../src/game/progress';
import type { BuildingState, SaveData } from '../src/types';

function fresh(): SaveData {
  return normalizeSave(createSave());
}

function building(type: BuildingState['type'], tier = 1): BuildingState {
  return {
    type,
    tier,
    branch: 0,
    hp: 100,
    maxHp: 100,
    cooldown: 0,
    prodTimer: 0,
    flash: 0,
    soldiers: 0,
    soldierHp: 0,
    soldierMaxHp: 0,
    buffTimer: 0,
  };
}

describe('économie', () => {
  it('démarre avec les valeurs du brief', () => {
    const save = fresh();
    expect(save.coins).toBe(75);
    expect(save.dungeon).toBe(1);
    expect(save.maxWave).toBe(1);
    expect(save.hero.id).toBe('knight');
    expect(save.pendingBuilds).toEqual([]);
    expect(save.quests.items).toHaveLength(3);
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(50);
  });

  it('courbe d’amélioration ~ base × 1,5^niveau', () => {
    // I3 lowered the curve from 1.5 to 1.3: the old one left the cheapest
    // upgrade above the player's purse for up to 51 s at a time.
    expect(upgradeCost(100, 0)).toBe(100);
    expect(upgradeCost(100, 1)).toBe(130);
    expect(upgradeCost(100, 2)).toBe(169);
    expect(upgradeCost(100, 3)).toBe(220);
  });

  it('les coûts de construction augmentent avec le Donjon et les paliers', () => {
    expect(costForBuild('archers', 2)).toBeGreaterThan(costForBuild('archers', 1));
    const save = fresh();
    save.dungeon = 3;
    const up1 = costForUpgrade(save, 'archers', 1);
    const up2 = costForUpgrade(save, 'archers', 2);
    expect(up2).toBeGreaterThan(up1);
    expect(up1).toBeGreaterThan(BUILDINGS.archers.baseCost);
  });

  it('Donjon : coût, PV et palier de vague progressent', () => {
    // I3: 380 puts the second Donjon at the five-minute mark (measured 4.9).
    expect(dungeonCost(1)).toBe(380);
    expect(dungeonCost(2)).toBeGreaterThan(dungeonCost(1));
    expect(dungeonHp(2)).toBeGreaterThan(dungeonHp(1));
    expect(dungeonWaveReq(1)).toBe(3);
    expect(dungeonWaveReq(2)).toBeGreaterThan(dungeonWaveReq(1));
    expect(tierCap(1, 5)).toBe(5);
    expect(tierCap(4, 5)).toBe(5);
    expect(tierCap(10, 5)).toBe(5);
  });

  it('les pièces formatent en K/M/B', () => {
    expect(fmt(999)).toBe('999');
    expect(fmt(1500)).toMatch(/1\.5K/);
    expect(fmt(2_000_000)).toMatch(/2M/);
    expect(fmt(3_000_000_000)).toMatch(/3B/);
  });

  it('les fermes produisent un revenu passif récupérable hors-ligne', () => {
    const save = fresh();
    save.buildings.farm1 = building('farm');
    const perSecond = productionPerSecond(save);
    expect(perSecond).toBeGreaterThan(0);

    const now = Date.now();
    save.lastSeen = now - 20 * 3600 * 1000;
    const offline = offlineEarnings(save, now);
    expect(offline.seconds).toBe(BALANCE.offlineCapHours * 3600);
    expect(offline.coins).toBe(Math.floor(perSecond * offline.seconds * 0.5));

    save.lastSeen = now - 60_000;
    expect(offlineEarnings(save, now).seconds).toBeCloseTo(60, 0);
  });

  it('achète des niveaux de stats jusqu’au plafond', () => {
    const save = fresh();
    save.coins = 1_000_000;
    for (let i = 0; i < BALANCE.maxStatLevel; i++) expect(buyStat(save, 'damage')).toBe(true);
    expect(save.hero.stats.damage).toBe(BALANCE.maxStatLevel);
    expect(buyStat(save, 'damage')).toBe(false);

    save.coins = 0;
    expect(buyStat(save, 'hp')).toBe(false);
  });

  it('gagne des niveaux et des points de talent avec l’XP', () => {
    const save = fresh();
    const need = heroXpForLevel(1);
    const result = addHeroXp(save, need + heroXpForLevel(2) + 1);
    expect(result.levels).toBeGreaterThanOrEqual(2);
    expect(save.hero.level).toBe(1 + result.levels);
    expect(result.points).toBe(result.levels * BALANCE.talentPointsPerLevel);
  });

  it('la Renaissance donne des couronnes et réinitialise le royaume', () => {
    const save = fresh();
    save.stats.bestWave = 45;
    save.stats.bosses = 4;
    save.dungeon = 4;
    save.coins = 999_999;
    save.buildings.farm1 = building('farm');
    save.pendingBuilds.push({ slotId: 's1', cost: 50 });
    const expected = prestigeCrowns(45, 4, 4);
    expect(prestigeValue(save)).toBe(expected);
    const crowns = doPrestige(save);
    expect(crowns).toBe(expected);
    expect(save.crowns).toBe(expected);
    expect(save.dungeon).toBe(1);
    expect(save.coins).toBe(startingCoins(save));
    expect(save.buildings).toEqual({});
    expect(save.pendingBuilds).toEqual([]);
    expect(save.stats.bestWave).toBe(45);
  });

  it('valide les quêtes du jour et les succès', () => {
    const save = fresh();
    const before = save.quests.date;
    expect(touchDailyQuests(save, before)).toBe(false);
    expect(touchDailyQuests(save, '2099-01-01')).toBe(true);
    addQuestProgress(save, 'waves', 999);
    expect(save.quests.items.some((q) => q.progress > 0)).toBe(true);

    save.stats.kills = 100_000;
    save.stats.waves = 10_000;
    const unlocked = checkAchievements(save);
    expect(unlocked.length).toBeGreaterThan(0);
    expect(save.coins).toBeGreaterThan(75);
  });
});

describe('sauvegarde', () => {
  it('normalise une sauvegarde ancienne ou corrompue', () => {
    const save = normalizeSave({ coins: -10, dungeon: 99, maxWave: -3, hero: { level: 5 } });
    expect(save.coins).toBe(0);
    expect(save.dungeon).toBe(10);
    expect(save.maxWave).toBe(1);
    expect(save.hero.level).toBe(5);
    expect(save.settings.lang).toBe('fr');
    expect(save.pendingBuilds).toEqual([]);
    expect(save.quests.items.length).toBe(3);
  });

  it('nettoie les constructions en attente', () => {
    const save = normalizeSave({
      pendingBuilds: [
        { slotId: 's1', cost: 50 },
        { slotId: 'bad', cost: 'nope' },
        { cost: 20 },
      ],
    });
    expect(save.pendingBuilds).toEqual([{ slotId: 's1', cost: 50 }]);
  });

  it('exporte et importe un code de sauvegarde', () => {
    const save = fresh();
    save.coins = 1234;
    save.dungeon = 3;
    save.stats.bestWave = 22;
    save.buildings.farm1 = building('farm', 2);
    const code = exportCode(save);
    expect(code.startsWith('DR1.')).toBe(true);
    const imported = importCode(code);
    expect(imported).not.toBeNull();
    expect(imported?.coins).toBe(1234);
    expect(imported?.dungeon).toBe(3);
    expect(imported?.buildings.farm1.type).toBe('farm');
    expect(importCode('not-a-save')).toBeNull();
  });
});

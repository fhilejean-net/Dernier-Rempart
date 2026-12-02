import { describe, expect, it } from 'vitest';
import { CHAPTERS, chapterOf, isBossWave } from '../src/data/chapters';
import { ENEMIES } from '../src/data/enemies';
import { buildSpawnQueue, generateWave, threatBudget, waveComposition, waveReward } from '../src/game/waves';

describe('générateur de vagues', () => {
  it('produit une vague jouable et déterministe pour les 50 vagues', () => {
    for (let wave = 1; wave <= 50; wave++) {
      const a = generateWave(wave);
      const b = generateWave(wave);
      expect(a.total).toBeGreaterThan(0);
      expect(a.total).toBe(b.total);
      expect(a.chapter).toBe(chapterOf(wave));
      expect(a.directions.length).toBeGreaterThanOrEqual(1);
      expect(a.directions.length).toBeLessThanOrEqual(4);
      expect(a.reward).toBe(waveReward(wave, isBossWave(wave)));
      for (const group of a.groups) {
        expect(ENEMIES[group.enemyId]).toBeDefined();
        expect(a.directions).toContain(group.direction);
        expect(group.count).toBeGreaterThan(0);
      }
      expect(waveComposition(a).reduce((n, c) => n + c.count, 0)).toBe(a.total);
      const queue = buildSpawnQueue(a);
      expect(queue).toHaveLength(a.total);
      for (let i = 1; i < queue.length; i++) expect(queue[i].delay).toBeGreaterThanOrEqual(queue[i - 1].delay);
    }
  });

  it('place les boss à chaque dixième vague, dans le bon chapitre', () => {
    for (const wave of [10, 20, 30, 40, 50]) {
      const plan = generateWave(wave);
      expect(plan.isBoss).toBe(true);
      expect(plan.groups[0].enemyId).toBe(CHAPTERS[plan.chapter - 1].boss);
      expect(ENEMIES[plan.groups[0].enemyId].boss).toBe(true);
    }
    for (const wave of [1, 9, 11, 19, 49]) expect(generateWave(wave).isBoss).toBe(false);
  });

  it('augmente le budget de menace avec la vague', () => {
    const values = [1, 2, 5, 10, 20, 30, 40, 50].map(threatBudget);
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThan(values[i - 1]);
  });

  it('élargit les directions : 1, puis 2, 3 et 4', () => {
    for (const wave of [1, 2, 3, 4, 5]) expect(generateWave(wave).directions).toHaveLength(1);
    expect(generateWave(6).directions).toHaveLength(2);
    expect(generateWave(16).directions).toHaveLength(3);
    expect(generateWave(21).directions).toHaveLength(4);
  });

  it('suit l’escalade de la pub : 3, 6, 12, 25 puis mini-boss + 40', () => {
    expect(generateWave(1).total).toBe(3);
    expect(generateWave(2).total).toBe(6);
    expect(generateWave(3).total).toBe(12);
    expect(generateWave(4).total).toBe(25);
    expect(generateWave(5).total).toBe(41);
    expect(generateWave(5).isBoss).toBe(true);
    expect(generateWave(8).total).toBe(80);
    for (const wave of [1, 2, 3, 4, 5]) {
      expect(generateWave(wave).groups.every((g) => g.direction === 0)).toBe(true);
    }
  });

  it('déclenche des vagues spéciales scriptées', () => {
    const horde = generateWave(48);
    expect(horde.special).toBe('horde');
    expect(horde.total).toBeGreaterThanOrEqual(200);
    const fog = generateWave(9);
    expect(fog.special).toBe('fog');
    const storm = generateWave(35);
    expect(storm.special).toBe('storm');
  });

  it('récompense davantage les boss et les vagues tardives', () => {
    expect(generateWave(10).reward).toBeGreaterThan(generateWave(9).reward);
    expect(generateWave(20).reward).toBeGreaterThan(generateWave(10).reward);
    expect(generateWave(50).reward).toBeGreaterThan(generateWave(40).reward);
  });

  it('passe en mode infini après 50 avec boss tous les 10', () => {
    const endless = generateWave(60);
    expect(endless.chapter).toBe(5);
    expect(endless.isBoss).toBe(true);
    expect(endless.total).toBeGreaterThan(0);
  });
});

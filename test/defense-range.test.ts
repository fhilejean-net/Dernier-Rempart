import { describe, expect, it } from 'vitest';
import { BUILDINGS, SOLDIER_ENGAGE_RADIUS, buildingStats } from '../src/data/buildings';
import { defenseRangeFor } from '../src/game/defense-range';
import type { BuildingType } from '../src/types';

/**
 * The ring the player sees must be the number the combat code fires with.
 * `world.ts` acquires tower targets with `buildingStats(type, tier, branch)`,
 * so the ring reads the same function — these tests pin that, for every
 * defence, at every tier, and check the next-tier ring is the next tier's
 * real reach.
 */
const DEFENCES = (Object.keys(BUILDINGS) as BuildingType[]).filter((id) => BUILDINGS[id].cat === 'defense');

describe('anneau de portée des défenses', () => {
  it('couvre toutes les défenses construisibles', () => {
    expect(DEFENCES.length).toBeGreaterThanOrEqual(6);
    for (const id of ['archers', 'siege', 'mage', 'trap', 'barracks'] as BuildingType[]) {
      expect(DEFENCES).toContain(id);
    }
  });

  it('la portée affichée est exactement la portée de tir du code', () => {
    for (const id of DEFENCES) {
      if (id === 'barracks') continue;
      const maxTier = BUILDINGS[id].maxTier;
      for (let tier = 1; tier <= maxTier; tier++) {
        const { range } = defenseRangeFor(id, tier, undefined);
        expect(range, `${id} palier ${tier}`).toBe(buildingStats(id, tier, undefined).range);
      }
    }
  });

  it('la caserne montre le rayon dans lequel ses soldats cherchent une cible', () => {
    expect(defenseRangeFor('barracks', 1, undefined).range).toBe(SOLDIER_ENGAGE_RADIUS);
    // Soldiers gain bodies, not reach: no dashed ring to promise a bigger one.
    expect(defenseRangeFor('barracks', 1, undefined).nextRange).toBeNull();
  });

  it('l’anneau du palier suivant est la portée réelle du palier suivant', () => {
    for (const id of DEFENCES) {
      if (id === 'barracks') continue;
      // A wall segment is a defence without reach: no ring, so nothing to check.
      if (defenseRangeFor(id, 1, undefined).range <= 0) continue;
      const maxTier = BUILDINGS[id].maxTier;
      for (let tier = 1; tier < maxTier; tier++) {
        const { range, nextRange } = defenseRangeFor(id, tier, undefined);
        expect(nextRange, `${id} palier ${tier}`).toBe(buildingStats(id, tier + 1, undefined).range);
        expect(nextRange!).toBeGreaterThan(range);
      }
      expect(defenseRangeFor(id, maxTier, undefined).nextRange, `${id} au dernier palier`).toBeNull();
    }
  });

  it('un palier 2 lit bien une portée plus grande (le libellé « 12 → 15 » a un sens)', () => {
    const { range, nextRange } = defenseRangeFor('archers', 2, undefined);
    expect(nextRange).toBeGreaterThan(range);
    expect(range).toBeGreaterThan(0);
  });
});

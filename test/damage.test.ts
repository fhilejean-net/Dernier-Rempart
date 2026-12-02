import { describe, expect, it } from 'vitest';
import { damageState } from '../src/data/balance';

/**
 * C2 — the hp → state machine behind the four visuals.
 *
 * The gallery test (`tests/e2e/damage.spec.ts`) proves the renderer draws four
 * genuinely different things; this proves the game moves a building through
 * the four bands, boundaries included, and leaves it a ruin.
 */
describe('états de dégâts', () => {
  it('les quatre bandes sont celles du brief', () => {
    expect(damageState(100, 100)).toBe('intact');
    expect(damageState(75, 100)).toBe('intact');
    expect(damageState(74, 100)).toBe('damaged');
    expect(damageState(40, 100)).toBe('damaged');
    expect(damageState(39, 100)).toBe('critical');
    expect(damageState(1, 100)).toBe('critical');
    expect(damageState(0, 100)).toBe('ruin');
  });

  it('un bâtiment attaqué traverse les quatre états puis reste en ruine', () => {
    const maxHp = 400;
    let hp = maxHp;
    const seen: string[] = [];
    for (const damage of [40, 60, 40, 40, 80, 80, 60]) {
      hp = Math.max(0, hp - damage);
      const state = damageState(hp, maxHp);
      if (seen[seen.length - 1] !== state) seen.push(state);
    }
    expect(seen).toEqual(['intact', 'damaged', 'critical', 'ruin']);
    expect(damageState(hp, maxHp)).toBe('ruin');
  });
});

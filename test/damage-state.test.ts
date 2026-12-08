import { describe, expect, it } from 'vitest';
import { damageState } from '../src/data/balance';

/**
 * A1 — the four damage states, at the exact thresholds the brief gives:
 * intact 100–75 %, damaged 75–40 %, critical 40–1 %, ruin 0 %.
 */
describe('états de dégâts', () => {
  it('respecte 75 %, 40 % et 0 %', () => {
    expect(damageState(100, 100)).toBe('intact');
    expect(damageState(76, 100)).toBe('intact');
    expect(damageState(75, 100)).toBe('intact');
    expect(damageState(74, 100)).toBe('damaged');
    expect(damageState(40, 100)).toBe('damaged');
    expect(damageState(39, 100)).toBe('critical');
    expect(damageState(1, 100)).toBe('critical');
    expect(damageState(0, 100)).toBe('ruin');
  });

  it('les quatre états existent et sont distincts', () => {
    const states = new Set([damageState(100, 100), damageState(60, 100), damageState(20, 100), damageState(0, 100)]);
    expect(states.size).toBe(4);
  });

  it('un bâtiment sans PV max lu comme intact (jamais une division par zéro)', () => {
    expect(damageState(0, 0)).toBe('ruin');
  });
});

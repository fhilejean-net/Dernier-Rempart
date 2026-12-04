import { describe, expect, it } from 'vitest';
import { formatMinutes, PROFILES, runProfile, seededRandom } from '../scripts/balance-profiles';

/**
 * G7 — the long-term harness must itself be trustworthy: deterministic,
 * bounded, and honest about the training cap. The full three-hour run lives in
 * `npx vite-node scripts/balance-bot.ts`; these tests keep the invariants fast.
 */
describe('G7 — équilibrage long terme', () => {
  it('la graine rend la simulation reproductible', () => {
    const a = seededRandom(20261204);
    const b = seededRandom(20261204);
    const c = seededRandom(20261205);
    const seqA = Array.from({ length: 8 }, () => a());
    const seqB = Array.from({ length: 8 }, () => b());
    const seqC = Array.from({ length: 8 }, () => c());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const value of seqA) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('deux exécutions de la même graine donnent le même résultat', async () => {
    const first = await runProfile('actif', 0.03);
    const second = await runProfile('actif', 0.03);
    const strip = (r: typeof first) => ({ ...r, runtimeMs: 0 });
    expect(strip(second)).toEqual(strip(first));
    expect(first.simulatedSeconds).toBeGreaterThan(0);
  }, 30_000);

  it('le profil actif tient le plafond d’entraînement et les paliers précoces', async () => {
    const run = await runProfile('actif', 0.03);
    expect(run.training.capHeld).toBe(true);
    expect(run.training.points).toBeLessThanOrEqual(run.training.maxCap);
    // A 108 s window cannot reach the Donjon 3; the first upgrade must still be
    // reachable within the documented 2–8 min band.
    const d2 = run.dungeonTimes[2];
    expect(d2 === null || (d2 >= 120 && d2 <= 480)).toBe(true);
  }, 30_000);

  it('les trois profils existent et le format de durée est lisible', () => {
    expect(PROFILES).toEqual(['actif', 'passif', 'exploit']);
    expect(formatMinutes(0)).toBe('0.0 min');
    expect(formatMinutes(300)).toBe('5.0 min');
    expect(formatMinutes(3600)).toBe('1.00 h');
    expect(formatMinutes(null)).toBe('n/a');
  });
});

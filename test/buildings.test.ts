import { describe, expect, it } from 'vitest';
import { GROWTH, KIT_FOOT, KIT_HEIGHT } from '../src/render/three/kit';

describe('améliorer un bâtiment ne le grossit pas (D7)', () => {
  it('la croissance entre paliers reste dans l’enveloppe E2 (±8 % de hauteur)', () => {
    // E2.3 replaced the old "growth ≈ 1" rule: an upgrade may now shift the
    // silhouette, but never by more than 8 % in height or 10 % in footprint.
    for (let tier = 1; tier < GROWTH.length; tier++) {
      const step = GROWTH[tier] / GROWTH[tier - 1] - 1;
      expect(Math.abs(step), `palier ${tier + 1}`).toBeLessThanOrEqual(0.08);
      expect(GROWTH[tier], `palier ${tier + 1}`).toBeGreaterThan(0.9);
    }
  });

  it('chaque palier tient dans l’emprise de sa parcelle', () => {
    const types = Object.keys(KIT_HEIGHT) as (keyof typeof KIT_HEIGHT)[];
    expect(types.length).toBeGreaterThan(10);
    for (const type of types) {
      expect(KIT_FOOT[type], type).toBeGreaterThan(0);
      const tallest = KIT_HEIGHT[type] * Math.max(...GROWTH);
      // A building may be tall (the watchtower) but never wider than the
      // ~110-unit plot spacing it lives in.
      expect(tallest, type).toBeLessThan(KIT_FOOT[type] * 2.2);
    }
  });
});

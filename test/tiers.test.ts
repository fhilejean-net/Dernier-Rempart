import { describe, expect, it } from 'vitest';
import { TIER_TYPES, tierPieces, tierScore } from '../src/render/three/tierDetails';

describe('E3 — progression des paliers', () => {
  it('le score cumulé augmente d’au moins 2 pièces à chaque palier, pour chaque bâtiment', () => {
    for (const type of TIER_TYPES) {
      for (let tier = 1; tier < 5; tier++) {
        const before = tierScore(type, tier);
        const after = tierScore(type, tier + 1);
        const gained = after.aggressive + after.techno - before.aggressive - before.techno;
        expect(gained, `${type} P${tier}→P${tier + 1}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('le palier 5 mêle agressif et techno pour chaque bâtiment', () => {
    for (const type of TIER_TYPES) {
      const p2 = tierScore(type, 2);
      expect(p2.aggressive + p2.techno, type).toBeGreaterThanOrEqual(2);
      const p5 = tierScore(type, 5);
      expect(p5.aggressive, `${type} agressif`).toBeGreaterThan(0);
      expect(p5.techno, `${type} techno`).toBeGreaterThan(0);
    }
  });

  it('les pièces sont décrites (nom lisible) et propres au type', () => {
    for (const type of TIER_TYPES) {
      const names = tierPieces(type, 5).map((piece) => piece.name);
      expect(new Set(names).size, type).toBe(names.length);
      for (const name of names) expect(name.length, type).toBeGreaterThan(2);
    }
    const signatures = new Map<string, string>();
    for (const type of TIER_TYPES) {
      const signature = tierPieces(type, 5)
        .map((piece) => piece.part)
        .join('|');
      // Two buildings may share one kit part, but not the whole vocabulary.
      const clash = signatures.get(signature);
      expect(clash, `${type} identique à ${clash}`).toBeUndefined();
      signatures.set(signature, type);
    }
  });

  it('le palier 5 est la somme des huit pièces précédentes', () => {
    for (const type of TIER_TYPES) {
      expect(tierPieces(type, 5)).toHaveLength(8);
      expect(tierPieces(type, 1)).toHaveLength(0);
      const p5 = tierPieces(type, 5);
      expect(p5.filter((p) => p.kind === 'aggressive').length).toBeGreaterThanOrEqual(3);
      expect(p5.filter((p) => p.kind === 'techno').length).toBeGreaterThanOrEqual(3);
    }
  });
});

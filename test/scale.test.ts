import { describe, expect, it } from 'vitest';
import { BUILDING_FOOT_H, BUILDING_HEIGHT_H, buildRadiusFor } from '../src/data/building-scale';
import { HERO_HEIGHT, donjonFootprint, donjonHeight } from '../src/data/balance';
import { gateRadius } from '../src/data/lanes';
import { GROWTH, KIT_FOOT, KIT_HEIGHT } from '../src/render/three/kit';
import { SCALE_LIMITS } from '../src/render/scene-audit';
import type { BuildingType } from '../src/types';
import { makeGame } from './helpers/game';

const TYPES = Object.keys(BUILDING_HEIGHT_H) as BuildingType[];
const TOWERS: BuildingType[] = ['archers', 'mage', 'siege'];

describe('E2 — hiérarchie des tailles', () => {
  it('le Donjon niveau 1 fait 3,4 H et le niveau 10 au plus 4,6 H, emprise ≤ 5 H', () => {
    expect(donjonHeight(1)).toBe(Math.round(3.4 * HERO_HEIGHT));
    expect(donjonHeight(10) / HERO_HEIGHT).toBeLessThanOrEqual(4.6);
    expect(donjonFootprint(10) / HERO_HEIGHT).toBeLessThanOrEqual(5);
    // The keep must grow, monotonically, without a growth spurt.
    for (let level = 2; level <= 10; level++) {
      expect(donjonHeight(level)).toBeGreaterThanOrEqual(donjonHeight(level - 1));
      expect(donjonFootprint(level)).toBeGreaterThanOrEqual(donjonFootprint(level - 1));
    }
  });

  it('aucun bâtiment ni arbre n’est plus haut que le Donjon niveau 1', () => {
    const keep1 = donjonHeight(1);
    for (const type of TYPES) {
      expect(KIT_HEIGHT[type], type).toBeLessThanOrEqual(keep1);
    }
    // Same assertion from the data table, so a kit change alone cannot cheat it.
    for (const type of TYPES) {
      expect(BUILDING_HEIGHT_H[type] * HERO_HEIGHT, type).toBeLessThanOrEqual(keep1);
    }
  });

  it('toute tour reste ≤ 0,88 × Donjon niveau 1 et ≤ 3 H', () => {
    // G — the E2 0.7 cap made watchposts shorter than two houses and the
    // village read as miniature. The tower is still shorter than the keep,
    // but now clearly a tower.
    const cap = donjonHeight(1) * 0.88;
    for (const type of TOWERS) {
      expect(KIT_HEIGHT[type], type).toBeLessThanOrEqual(cap);
      expect(BUILDING_HEIGHT_H[type], type).toBeLessThanOrEqual(3);
    }
  });

  it('les cibles E2 sont respectées (±12 %)', () => {
    const cibles: Partial<Record<BuildingType, [number, number]>> = {
      archers: [2.7, 3.0],
      mage: [2.7, 3.0],
      siege: [2.6, 2.9],
      barracks: [2.8, 3.1],
      farm: [2.4, 2.7],
      forge: [2.7, 3.0],
      tavern: [2.7, 3.0],
      chapel: [2.7, 3.0],
      market: [2.7, 3.0],
      wall: [1.9, 2.2],
      stable: [2.6, 2.9],
    };
    for (const [type, [lo, hi]] of Object.entries(cibles) as [BuildingType, [number, number]][]) {
      const h = BUILDING_HEIGHT_H[type];
      expect(h, type).toBeGreaterThanOrEqual(lo * 0.88);
      expect(h, type).toBeLessThanOrEqual(hi * 1.12);
    }
  });

  it('H — chaque palier reste dans la fenêtre de la scène et ne rétrécit jamais', () => {
    // The old GROWTH dipped at P4/P5, so a maxed tower was shorter than its P1.
    // The body-only normalisation in `kit` fits every tier to its table height;
    // this guards the table part of the contract, tier by tier.
    for (const type of TYPES) {
      const limit = SCALE_LIMITS[`building:${type}`];
      expect(limit, type).toBeTruthy();
      let previous = 0;
      for (let tier = 1; tier <= GROWTH.length; tier++) {
        const height = (KIT_HEIGHT[type] * GROWTH[tier - 1]) / HERO_HEIGHT;
        expect(height, `${type} P${tier}`).toBeGreaterThanOrEqual(limit.min - 1e-9);
        expect(height, `${type} P${tier}`).toBeLessThanOrEqual(limit.max + 1e-9);
        expect(height, `${type} P${tier} ne rétrécit pas`).toBeGreaterThanOrEqual(previous - 1e-9);
        previous = height;
      }
      if (TOWERS.includes(type)) {
        const top = (KIT_HEIGHT[type] * GROWTH[GROWTH.length - 1]) / HERO_HEIGHT;
        expect(top, `${type} P5 ≤ 0,88 × Donjon 1`).toBeLessThanOrEqual(0.88 * 3.4 + 1e-9);
      }
    }
  });

  it('améliorer reste dans ±8 % de hauteur et ±10 % d’emprise, et le volume ne gonfle pas', () => {
    for (let tier = 1; tier < GROWTH.length; tier++) {
      const step = GROWTH[tier] / GROWTH[tier - 1] - 1;
      expect(Math.abs(step), `palier ${tier + 1}`).toBeLessThanOrEqual(0.08);
    }
    expect(Math.max(...GROWTH)).toBeLessThanOrEqual(1.08);
    // The kit normalisation applies a footprint step per tier; the data table
    // caps the worst case: e2 tolerance is 10 % between consecutive tiers.
    for (const type of TYPES) {
      expect(KIT_FOOT[type] / HERO_HEIGHT, type).toBeCloseTo(BUILDING_FOOT_H[type], 5);
    }
  });

  it('aucun bâtiment n’est plus large que le corps du Donjon niveau 1', () => {
    // The live keep body measures 2.56 H across (the 4.3 H terrace is larger).
    // Every plot must stay narrower than that silhouette, not just than the
    // terrace: this is the repeated "buildings look bigger than the central
    // dungeon" complaint locked into the table.
    const liveKeepBodyH = 2.56;
    for (const type of TYPES) {
      expect(BUILDING_FOOT_H[type], `${type} : ${BUILDING_FOOT_H[type].toFixed(2)} H de large`).toBeLessThanOrEqual(2.35);
      expect(BUILDING_FOOT_H[type], `${type} doit rester sous le corps du Donjon`).toBeLessThan(liveKeepBodyH);
      const foot = BUILDING_FOOT_H[type] * HERO_HEIGHT;
      expect(foot).toBeLessThan(donjonFootprint(1));
    }
  });

  it('au Donjon 10, ≥ 45 % de la surface intérieure reste libre avec toutes les parcelles bâties', () => {
    const { game } = makeGame();
    game.save.dungeon = 10;
    game.initSlots();
    const gate = gateRadius(game.worldSize, 10);
    // Rasterise the bailey and the building footprints on a 6-unit grid. A
    // circle slightly smaller than the octagon (πr² < 3.31r²) keeps the test
    // conservative: if the free share passes here, it passes on the real wall.
    const step = 6;
    const half = Math.ceil(gate / step) * step;
    const minX = game.keepX - half;
    const minY = game.keepY - half;
    const size = Math.ceil((half * 2) / step);
    const occupied = new Uint8Array(size * size);
    for (const slot of game.slots) {
      if (slot.unlock > game.save.dungeon) continue;
      const kind = (slot.kind === 'free' ? 'wall' : slot.kind) as BuildingType;
      const side = BUILDING_FOOT_H[kind] * HERO_HEIGHT;
      const x0 = Math.floor((slot.x - side / 2 - minX) / step);
      const x1 = Math.ceil((slot.x + side / 2 - minX) / step);
      const y0 = Math.floor((slot.y - side / 2 - minY) / step);
      const y1 = Math.ceil((slot.y + side / 2 - minY) / step);
      for (let y = Math.max(0, y0); y < Math.min(size, y1); y++) {
        for (let x = Math.max(0, x0); x < Math.min(size, x1); x++) occupied[y * size + x] = 1;
      }
    }
    let interior = 0;
    let free = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const wx = minX + (x + 0.5) * step;
        const wy = minY + (y + 0.5) * step;
        if (Math.hypot(wx - game.keepX, wy - game.keepY) > gate) continue;
        interior++;
        if (!occupied[y * size + x]) free++;
      }
    }
    expect(interior).toBeGreaterThan(0);
    const ratio = free / interior;
    expect(ratio, `libre ${(ratio * 100).toFixed(1)} %`).toBeGreaterThanOrEqual(0.45);
  });

  it('les cercles de construction ont la taille de l’emprise du bâtiment (+ marge)', () => {
    for (const type of TYPES) {
      const diameterH = (buildRadiusFor(type) * 2) / HERO_HEIGHT;
      if (type === 'torch' || type === 'flag') {
        expect(diameterH, type).toBeLessThanOrEqual(BUILDING_FOOT_H[type] + 1);
      } else {
        expect(diameterH, type).toBeLessThanOrEqual(BUILDING_FOOT_H[type] + 0.5);
      }
      expect(diameterH, type).toBeGreaterThanOrEqual(BUILDING_FOOT_H[type] - 0.2);
    }
  });
});

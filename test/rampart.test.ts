import { describe, expect, it } from 'vitest';
import { approachLanes, distanceToLanes, gateRadius } from '../src/data/lanes';
import { RAMPART_MAX, clampRampart, rampartDesign, rampartHpMult, rampartUpgradeCost } from '../src/data/rampart';
import { makeGame } from './helpers/game';
import { createSave, normalizeSave } from '../src/core/save';

describe('chantier des remparts', () => {
  it('le chantier est contre la muraille, hors des routes et des autres cercles', () => {
    for (const dungeon of [1, 4, 6, 10]) {
      const { game } = makeGame();
      game.save.dungeon = dungeon;
      game.initSlots();
      const yard = game.slots.find((slot) => slot.rampart);
      expect(yard, `Donjon ${dungeon} : un chantier doit exister`).toBeTruthy();
      const wall = gateRadius(game.worldSize, dungeon);
      const distance = Math.hypot(yard!.x - game.keepX, yard!.y - game.keepY);
      expect(distance, `Donjon ${dungeon} : le chantier est dans la ville`).toBeLessThan(wall - 20);
      expect(distance, `Donjon ${dungeon} : le chantier est le long de la muraille`).toBeGreaterThan(wall - 260);
      const lanes = approachLanes(game.worldSize, game.keepX, game.keepY, dungeon);
      expect(distanceToLanes(yard!.x, yard!.y, lanes), `Donjon ${dungeon} : route`).toBeGreaterThan(70);
      for (const slot of game.slots) {
        // Locked plots are not drawn; only the rings the player can see must
        // stay apart. Guards are always drawn.
        if (slot === yard || (!slot.guard && slot.unlock > dungeon)) continue;
        const gap = Math.hypot(slot.x - yard!.x, slot.y - yard!.y) - (game.slotRadius(slot) + game.slotRadius(yard!));
        expect(gap, `Donjon ${dungeon} : chevauchement avec ${slot.id}`).toBeGreaterThan(0);
      }
    }
  });

  it('rester dans le cercle paie l’amélioration, une fois par niveau', () => {
    const { game, save } = makeGame();
    const yard = game.slots.find((slot) => slot.rampart)!;
    expect(save.rampart).toBe(1);
    save.coins = 100000;
    game.hero.x = yard.x;
    game.hero.y = yard.y;
    const before = save.coins;
    for (let i = 0; i < 200 && save.rampart === 1; i++) game.interactBuildings(0.05);
    expect(save.rampart).toBe(2);
    expect(save.coins).toBe(before - rampartUpgradeCost(1, save.dungeon));
    expect(rampartHpMult(save.rampart)).toBeGreaterThan(rampartHpMult(1));
  });

  it('le prix suit le Donjon et le dernier niveau n’offre plus rien', () => {
    expect(rampartUpgradeCost(1, 5)).toBeGreaterThan(rampartUpgradeCost(1, 1));
    expect(rampartUpgradeCost(RAMPART_MAX, 10)).toBe(0);
    const { game, save } = makeGame();
    save.rampart = RAMPART_MAX;
    const yard = game.slots.find((slot) => slot.rampart)!;
    expect(game.circleAction(yard)).toBeNull();
  });

  it('chaque niveau change la silhouette : bois, pierre, chemin de ronde, forteresse', () => {
    expect(rampartDesign(1)).toMatchObject({ stone: false, reinforced: false, walkway: false, fortress: false });
    expect(rampartDesign(2)).toMatchObject({ stone: false, reinforced: true, walkway: false, fortress: false });
    expect(rampartDesign(3)).toMatchObject({ stone: true, reinforced: true, walkway: false, fortress: false });
    expect(rampartDesign(4)).toMatchObject({ stone: true, walkway: true, fortress: false });
    expect(rampartDesign(5)).toMatchObject({ stone: true, walkway: true, fortress: true });
    // Each step is thicker, so the wall visibly gains mass without outgrowing
    // the 2 H bailey cap.
    for (let level = 2; level <= RAMPART_MAX; level++) {
      expect(rampartDesign(level).depthBonus).toBeGreaterThan(rampartDesign(level - 1).depthBonus);
    }
  });

  it('un ancien sauvegarde sans remparts retombe au niveau 1', () => {
    const raw = { ...createSave(), rampart: undefined } as Record<string, unknown>;
    expect(normalizeSave(raw).rampart).toBe(1);
    expect(normalizeSave({ ...createSave(), rampart: 99 }).rampart).toBe(RAMPART_MAX);
    expect(clampRampart('3')).toBe(3);
  });
});

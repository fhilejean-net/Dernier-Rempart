import { describe, expect, it } from 'vitest';
import { donjonHeight } from '../src/data/balance';
import { baileyTowerHeight } from '../src/data/bailey';
import { makeGame } from './helpers/game';

/**
 * B1 — the bailey towers keep their world size when the Donjon grows.
 *
 * `baileyTowerHeight` is the single owner of the tower silhouette; the
 * rampart model builds its mesh from it and records the same numbers. The
 * check goes from Donjon 1 to 10: no tower may shrink, and even the tallest
 * one stays under 0.88 × the level-1 Donjon.
 */
describe('B1 — les tours ne grandissent pas avec le Donjon', () => {
  const variations = [-2, 0, 3]; // the wall's organic height jitter
  const heights = (level: number): number[] => variations.map((variation) => baileyTowerHeight(level, variation));

  it('aucune tour ne rétrécit du Donjon 1 au Donjon 10', () => {
    const level1 = heights(1);
    expect(level1.length).toBeGreaterThan(0);
    for (let level = 2; level <= 10; level++) {
      const current = heights(level);
      for (let i = 0; i < current.length; i++) {
        expect(current[i], `donjon ${level}, variante ${variations[i]}`).toBeGreaterThanOrEqual(level1[i] - 0.001);
      }
    }
  });

  it('la plus haute tour reste sous 0,88 × le Donjon niveau 1', () => {
    const limit = donjonHeight(1) * 0.88;
    for (let level = 1; level <= 10; level++) {
      for (const height of heights(level)) {
        expect(height, `donjon ${level} : ${height.toFixed(1)} u`).toBeLessThanOrEqual(limit);
      }
    }
  });

  it('une construction payée survit à l’amélioration du Donjon', () => {
    const { game } = makeGame();
    game.save.dungeon = 1;
    game.save.coins = 1000;
    game.initSlots();
    const slot = game.slots.find((s) => s.id === 's1')!;
    expect(game.startBuildTask(slot, 'archers', 0, false), 'la tâche doit démarrer').toBe(true);
    game.save.dungeon = 10;
    game.afterDungeonUpgrade();
    const rebuilt = game.slots.find((s) => s.id === 's1');
    expect(rebuilt?.task, 'la tâche payée ne doit pas disparaître').toBeTruthy();
    expect(rebuilt!.task!.type).toBe('archers');
  });

  it('afterDungeonUpgrade conserve aussi les tours des portes', () => {
    const { game } = makeGame();
    game.save.dungeon = 1;
    game.initSlots();
    const gate = game.slots.find((s) => s.guard);
    expect(gate, 'un poste de garde doit exister').toBeTruthy();
    const body = {
      type: 'archers' as const,
      tier: 3,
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
    gate!.building = body;
    game.save.buildings[gate!.id] = body;
    const id = gate!.id;
    game.save.dungeon = 10;
    game.afterDungeonUpgrade();
    const rebuilt = game.slots.find((s) => s.id === id);
    expect(rebuilt, 'le poste de garde garde son identifiant').toBeTruthy();
    expect(rebuilt!.building?.type, 'la tour de porte reste construite').toBe('archers');
    expect(rebuilt!.building?.tier).toBe(3);
  });

  it('afterDungeonUpgrade conserve les tours déjà construites', () => {
    const { game } = makeGame();
    game.save.dungeon = 1;
    game.initSlots();
    const slot = game.slots.find((s) => s.kind === 'archers' && s.unlock <= 1) ?? game.slots.find((s) => s.kind === 'archers');
    expect(slot, 'un emplacement de tour doit exister').toBeTruthy();
    const body = {
      type: 'archers' as const,
      tier: 2,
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
    slot!.building = body;
    game.save.buildings[slot!.id] = body;
    const slotId = slot!.id;
    game.save.dungeon = 10;
    game.afterDungeonUpgrade();
    const rebuilt = game.slots.find((s) => s.id === slotId);
    expect(rebuilt, 'le même emplacement doit survivre à l’amélioration').toBeTruthy();
    expect(rebuilt!.building?.type, 'la tour doit rester construite').toBe('archers');
    expect(rebuilt!.building?.tier).toBe(2);
  });
});

import { describe, expect, it } from 'vitest';
import { buildingStats } from '../src/data/buildings';
import { defenseRangeAt } from '../src/game/defense-range';
import type { BuildingState } from '../src/types';
import { makeGame } from './helpers/game';

function building(type: BuildingState['type'], tier = 1): BuildingState {
  const hp = buildingStats(type, tier, 0).hp;
  return {
    type,
    tier,
    branch: 0,
    hp,
    maxHp: hp,
    cooldown: 0,
    prodTimer: 0,
    flash: 0,
    soldiers: 0,
    soldierHp: 0,
    soldierMaxHp: 0,
    buffTimer: 0,
  };
}

describe('G — portée de défense visible dans le cercle', () => {
  it('affiche la portée réelle de la tour quand le héros est dans son cercle', () => {
    const { game } = makeGame();
    const slot = game.slots[0];
    slot.building = building('archers');
    const view = defenseRangeAt(game, slot.x + 24, slot.y - 18);
    expect(view).not.toBeNull();
    // The circle is the real acquisition radius used by updateBuildings.
    expect(view!.range).toBeCloseTo(buildingStats('archers', 1, 0).range, 5);
    expect(view!.x).toBeCloseTo(slot.x, 5);
    expect(view!.y).toBeCloseTo(slot.y, 5);
  });

  it('ne l’affiche pas hors du cercle de construction', () => {
    const { game } = makeGame();
    const slot = game.slots[0];
    slot.building = building('archers');
    const outside = game.slotRadius(slot) + 30;
    expect(defenseRangeAt(game, slot.x + outside, slot.y)).toBeNull();
  });

  it('ignore les bâtiments qui n’attaquent pas et les ruines', () => {
    const { game } = makeGame();
    const slot = game.slots[0];
    slot.building = building('farm');
    expect(defenseRangeAt(game, slot.x, slot.y)).toBeNull();
    slot.building = building('archers');
    slot.building.hp = 0;
    expect(defenseRangeAt(game, slot.x, slot.y)).toBeNull();
  });

  it('choisit la tour la plus proche quand deux cercles se touchent', () => {
    const { game } = makeGame();
    const first = game.slots[0];
    const second = game.slots[1];
    first.building = building('archers');
    second.building = building('siege');
    // Place the hero near the second building, inside both circles.
    const near = { x: second.x + 12, y: second.y };
    const view = defenseRangeAt(game, near.x, near.y);
    expect(view).not.toBeNull();
    expect(view!.range).toBeCloseTo(buildingStats('siege', 1, 0).range, 5);
  });
});

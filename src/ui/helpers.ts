import type { BuildingType } from '../types';
import { costForBuild } from '../game/progress';

export { EQUIP_SLOTS, canUpgradeDungeon } from '../game/progress';

export function buildCostForDisplay(type: BuildingType, dungeon: number): number {
  return costForBuild(type, dungeon);
}

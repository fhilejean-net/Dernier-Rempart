// Lazy sprite cache. Each unique (type, tier, branch) is rasterised once.
import type { BuildingType, EquipSlot, HeroId } from '../types';
import { makeCanvas, setup } from './artbase';
import { drawArchers, drawBarracks, drawMage, drawSiege, drawTrap, drawWall } from './buildingDefense';
import { drawChapel, drawFarm, drawForge, drawMarket, drawMine, drawStable, drawTavern } from './buildingEconomy';
import { drawDonjon, drawFlag, drawFountain, drawGarden, drawStatue, drawTorch } from './buildingDeco';
import { drawHero } from './heroArt';
import { drawEnemyBody } from './enemyArt';

type Ctx = CanvasRenderingContext2D;

const buildingCache = new Map<string, HTMLCanvasElement>();
const enemyCache = new Map<string, HTMLCanvasElement>();
const heroCache = new Map<string, HTMLCanvasElement>();
const donjonCache = new Map<number, HTMLCanvasElement>();

const BUILDING_DRAWERS: Record<BuildingType, (ctx: Ctx, tier: number, branch: number) => void> = {
  archers: drawArchers,
  siege: drawSiege,
  wall: (ctx, tier) => drawWall(ctx, tier),
  barracks: drawBarracks,
  trap: (ctx, tier) => drawTrap(ctx, tier),
  mage: drawMage,
  forge: (ctx, tier) => drawForge(ctx, tier),
  chapel: (ctx, tier) => drawChapel(ctx, tier),
  farm: (ctx, tier) => drawFarm(ctx, tier),
  mine: (ctx, tier) => drawMine(ctx, tier),
  market: (ctx, tier) => drawMarket(ctx, tier),
  tavern: (ctx, tier) => drawTavern(ctx, tier),
  stable: (ctx, tier) => drawStable(ctx, tier),
  flag: (ctx, tier) => drawFlag(ctx, tier),
  torch: (ctx, tier) => drawTorch(ctx, tier),
  garden: (ctx, tier) => drawGarden(ctx, tier),
  fountain: (ctx, tier) => drawFountain(ctx, tier),
  statue: (ctx, tier) => drawStatue(ctx, tier),
};

export const BUILDING_SPRITE_SIZE = 200;
export const BUILDING_GROUND = 172;

export function buildingSprite(type: BuildingType, tier: number, branch: number): HTMLCanvasElement {
  const key = `${type}|${tier}|${branch}`;
  let c = buildingCache.get(key);
  if (c) return c;
  c = makeCanvas(BUILDING_SPRITE_SIZE, BUILDING_SPRITE_SIZE);
  const ctx = c.getContext('2d');
  if (ctx) {
    setup(ctx);
    BUILDING_DRAWERS[type](ctx, tier, branch);
  }
  if (buildingCache.size > 120) buildingCache.clear();
  buildingCache.set(key, c);
  return c;
}

export function donjonSprite(level: number): HTMLCanvasElement {
  let c = donjonCache.get(level);
  if (c) return c;
  c = makeCanvas(220, 300);
  const ctx = c.getContext('2d');
  if (ctx) {
    setup(ctx);
    drawDonjon(ctx, level);
  }
  donjonCache.set(level, c);
  return c;
}

export const ENEMY_SPRITE_SIZE = 96;
export const ENEMY_GROUND = 82;

export function enemySprite(art: string, elite: boolean, frame = 0): HTMLCanvasElement {
  const key = `e|${art}|${elite ? 1 : 0}|${frame}`;
  let c = enemyCache.get(key);
  if (c) return c;
  c = makeCanvas(ENEMY_SPRITE_SIZE, ENEMY_SPRITE_SIZE);
  const ctx = c.getContext('2d');
  if (ctx) {
    setup(ctx);
    ctx.translate(0, 0);
    drawEnemyBody(ctx, art, frame, elite);
    if (elite) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(48, 80, 30, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
  if (enemyCache.size > 140) enemyCache.clear();
  enemyCache.set(key, c);
  return c;
}

export function heroSprite(
  hero: HeroId,
  equipment: Record<EquipSlot, number>,
  skin: string | null,
  frame: number,
): HTMLCanvasElement {
  const key = `h|${hero}|${equipment.weapon},${equipment.helm},${equipment.armor},${equipment.offhand},${equipment.mount}|${skin ?? ''}|${frame}`;
  let c = heroCache.get(key);
  if (c) return c;
  c = makeCanvas(96, 112);
  const ctx = c.getContext('2d');
  if (ctx) {
    setup(ctx);
    drawHero(ctx, { hero, equipment, skin, frame });
  }
  if (heroCache.size > 80) heroCache.clear();
  heroCache.set(key, c);
  return c;
}

export function clearSpriteCaches(): void {
  buildingCache.clear();
  enemyCache.clear();
  heroCache.clear();
  donjonCache.clear();
}

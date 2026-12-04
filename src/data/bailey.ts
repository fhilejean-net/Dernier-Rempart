import { approachLanes, gateAngles } from './lanes';

/**
 * The outer bailey as a solid wall for the simulation.
 *
 * `rampartModel` draws the palisade/stone ring and `resolveBailey` stops the
 * hero and the horde on the very same octagon, so a fighter can never walk
 * through a wall the player can see. Only the four gate openings let bodies
 * through; everything else is a hard shell.
 */
export interface BaileyWorld {
  worldSize: number;
  keepX: number;
  keepY: number;
  dungeon: number;
}

export interface BaileyPoint {
  x: number;
  y: number;
}

/** Gate half-angle, in radians. Mirrors the opening left in the wall. */
export function baileyGateHalf(dungeon: number): number {
  const level = Math.max(1, Math.min(10, dungeon));
  return level >= 6 ? 0.12 : 0.095;
}

/**
 * Wall radius at a bearing: the irregular octagon used by the renderer,
 * apothem = gateRadius(worldSize, dungeon), plus the organic 1.8 % wobble.
 */
export function baileyWallRadius(angle: number, worldSize: number, dungeon: number): number {
  const level = Math.max(1, Math.min(10, dungeon));
  const radius = (worldSize / 2) * (0.585 + level * 0.0125);
  const sides = 8;
  const sector = (Math.PI * 2) / sides;
  const rel = ((angle % sector) + sector) % sector;
  const poly = radius / Math.cos(rel - sector / 2);
  return poly * (1 + Math.sin(angle * 3 + 0.7) * 0.018);
}

const GATE_CACHE = new Map<string, number[]>();

/** Gate bearings for this bailey, computed once per world/dungeon pair. */
export function baileyGates(world: Pick<BaileyWorld, 'worldSize' | 'keepX' | 'keepY' | 'dungeon'>): number[] {
  const key = `${world.worldSize}|${world.keepX.toFixed(1)}|${world.keepY.toFixed(1)}|${world.dungeon}`;
  const cached = GATE_CACHE.get(key);
  if (cached) return cached;
  const gates = gateAngles(approachLanes(world.worldSize, world.keepX, world.keepY, world.dungeon));
  GATE_CACHE.set(key, gates);
  if (GATE_CACHE.size > 12) {
    const oldest = GATE_CACHE.keys().next();
    if (!oldest.done) GATE_CACHE.delete(oldest.value);
  }
  return gates;
}

/** True when a bearing falls inside a gate opening. */
export function isBaileyGate(angle: number, gates: number[], dungeon: number): boolean {
  const half = baileyGateHalf(dungeon) * 0.96;
  for (const gate of gates) {
    const delta = Math.atan2(Math.sin(angle - gate), Math.cos(angle - gate));
    if (Math.abs(delta) <= half) return true;
  }
  return false;
}

/**
 * Clamp a body on the correct side of the wall.
 *
 * `prev` tells which side the body comes from, so a large frame can never
 * tunnel through: a body outside stays outside (radius ≥ wall + body) and a
 * body inside stays inside (radius ≤ wall − body). A bearing inside a gate
 * opening is free, which is how the horde reaches the Donjon and how the hero
 * leaves for the training ground.
 */
export function resolveBailey(
  x: number,
  y: number,
  prevX: number,
  prevY: number,
  world: BaileyWorld,
  bodyRadius: number,
): BaileyPoint {
  const dx = x - world.keepX;
  const dy = y - world.keepY;
  const distance = Math.hypot(dx, dy);
  if (distance < 0.001) return { x, y };
  const angle = Math.atan2(dy, dx);
  const gates = baileyGates(world);
  if (isBaileyGate(angle, gates, world.dungeon)) return { x, y };

  const prevDx = prevX - world.keepX;
  const prevDy = prevY - world.keepY;
  const prevDistance = Math.hypot(prevDx, prevDy);
  const prevAngle = prevDistance > 0.001 ? Math.atan2(prevDy, prevDx) : angle;
  const prevWall = baileyWallRadius(prevAngle, world.worldSize, world.dungeon);
  const wall = baileyWallRadius(angle, world.worldSize, world.dungeon);
  // Coming from inside or outside? A body exactly on the wall counts as
  // inside so it can never leak outwards.
  const wasInside = prevDistance <= prevWall;
  const target = wasInside
    ? Math.min(distance, Math.max(0, wall - bodyRadius))
    : Math.max(distance, wall + bodyRadius);
  if (target === distance) return { x, y };
  return { x: world.keepX + (dx / distance) * target, y: world.keepY + (dy / distance) * target };
}

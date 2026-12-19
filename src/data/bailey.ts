import { approachLanes, gateAngles } from './lanes';
import { zoneAnchors } from './zone-anchors';

/**
 * The outer bailey as a solid wall for the simulation.
 *
 * `rampartModel` draws the palisade/stone ring and `resolveBailey` stops the
 * hero and the horde on the very same octagon, so a fighter can never walk
 * through a wall the player can see. Only the gate openings let bodies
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
 * Clear width between the two gatehouse piers, in world units.
 *
 * `ramparts.ts` places the piers at ±`gateWidth` with `pierW = 13`, so the
 * visible doorway is `2 × gateWidth − pierW`: 79 u at the main gate, 63 u at
 * a postern. The collision now reads that same number instead of a wider
 * angular sector, so the hero can no longer clip a pier. 63 u is still
 * 2.6 hero diameters.
 */
export function baileyGateClear(gateIndex: number): number {
  const width = gateIndex === 0 ? 46 : 38;
  return width * 2 - 13;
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

/** Wall height in world units, identical to `rampartModel`'s `wallH`. */
export function baileyWallHeight(level: number): number {
  const lvl = Math.max(1, Math.min(10, level));
  return lvl >= 4 ? 42 + Math.min(4, lvl) : 42 + lvl * 0.6;
}

/**
 * B1 — full tower silhouette: shaft + crenellations (stone) or thatch cone
 * (wood). It depends on the Donjon level only through the wall, never through
 * the Donjon's own height: a tower keeps its world size as the keep rises.
 */
export function baileyTowerHeight(level: number, variation = 0): number {
  const stone = level >= 4;
  return baileyWallHeight(level) + variation + (stone ? 4 : 3) + (stone ? 7 : 10);
}

const GATE_CACHE = new Map<string, number[]>();

/** Minimum bearing gap between a zone postern and any gate or other postern. */
const POSTERN_GAP = 0.22;

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/**
 * Secondary exits of the village: one postern facing the training ground and
 * one facing the arena. Each zone already has its own gate turned toward the
 * keep; this puts the matching doorway in the bailey wall on that exact ray
 * (keep → zone centre), so the path from the courtyard to the camp gate is a
 * straight line and the three main gates are no longer the only ways out.
 */
function zonePosterns(world: BaileyWorld): number[] {
  const laneGates = gateAngles(approachLanes(world.worldSize, world.keepX, world.keepY, world.dungeon));
  const spots = zoneAnchors(world.worldSize, world.keepX, world.keepY, world.dungeon);
  const posterns: number[] = [];
  for (const zone of [spots.training, spots.pit]) {
    const angle = Math.atan2(zone.y - world.keepY, zone.x - world.keepX);
    // A zone that happens to sit in front of an attack gate needs no extra
    // doorway: the main gate already opens that ray.
    const clear = [...laneGates, ...posterns].every((gate) => Math.abs(wrapAngle(angle - gate)) > POSTERN_GAP);
    if (clear) posterns.push(angle);
  }
  return posterns;
}

/** All gate bearings in ramp order: the three attack gates first, then the
 * zone posterns. Gate 0 stays the main gate (widest opening). */
export function baileyGates(world: Pick<BaileyWorld, 'worldSize' | 'keepX' | 'keepY' | 'dungeon'>): number[] {
  const key = `${world.worldSize}|${world.keepX.toFixed(1)}|${world.keepY.toFixed(1)}|${world.dungeon}`;
  const cached = GATE_CACHE.get(key);
  if (cached) return cached;
  const gates = [...gateAngles(approachLanes(world.worldSize, world.keepX, world.keepY, world.dungeon)), ...zonePosterns(world)];
  GATE_CACHE.set(key, gates);
  if (GATE_CACHE.size > 12) {
    const oldest = GATE_CACHE.keys().next();
    if (!oldest.done) GATE_CACHE.delete(oldest.value);
  }
  return gates;
}

/**
 * True when a body stands outside the wall and is not inside a doorway.
 * `resolveBailey` pins such a body on the field side whatever it pushes.
 */
export function outsideBailey(x: number, y: number, world: BaileyWorld): boolean {
  if (isBaileyGateOpening(x, y, world)) return false;
  const dx = x - world.keepX;
  const dy = y - world.keepY;
  const distance = Math.hypot(dx, dy);
  if (distance < 0.001) return false;
  const wall = baileyWallRadius(Math.atan2(dy, dx), world.worldSize, world.dungeon);
  return distance > wall;
}

/**
 * Point just inside the nearest gate. Routing a body that stands outside the
 * wall without a lane toward it lets the slide along the wall carry it through
 * the doorway instead of freezing it against the stone.
 */
export function nearestGateInsidePoint(x: number, y: number, world: BaileyWorld): { x: number; y: number; angle: number } {
  const gates = baileyGates(world);
  const bearing = Math.atan2(y - world.keepY, x - world.keepX);
  let best = gates[0] ?? bearing;
  let bestDelta = Infinity;
  for (const gate of gates) {
    const delta = Math.abs(wrapAngle(bearing - gate));
    if (delta < bestDelta) {
      bestDelta = delta;
      best = gate;
    }
  }
  const wall = baileyWallRadius(best, world.worldSize, world.dungeon);
  const inside = Math.max(40, wall - 46);
  return { x: world.keepX + Math.cos(best) * inside, y: world.keepY + Math.sin(best) * inside, angle: best };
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

/** Signed sideways offset of `(x, y)` from the radial axis of a gate. */
export function gateLateral(x: number, y: number, world: BaileyWorld, angle: number): number {
  const dx = x - world.keepX;
  const dy = y - world.keepY;
  return -Math.sin(angle) * dx + Math.cos(angle) * dy;
}

/**
 * True when the body stands in a doorway, measured as the real gap between
 * the piers rather than an angular wedge: `|lateral| ≤ clear / 2`. At the
 * wall this is the exact width the player sees, and it stays constant as the
 * world grows, because the piers are built at a fixed size.
 */
export function isBaileyGateOpening(x: number, y: number, world: BaileyWorld): boolean {
  const gates = baileyGates(world);
  const dx = x - world.keepX;
  const dy = y - world.keepY;
  for (let i = 0; i < gates.length; i++) {
    const gate = gates[i];
    // `gateLateral` measures distance to the whole axis line: without the
    // forward test, the ray opposite each gate was treated as a doorway too,
    // leaving an invisible hole in the wall on the far side of the bailey.
    const along = Math.cos(gate) * dx + Math.sin(gate) * dy;
    if (along <= 0) continue;
    if (Math.abs(gateLateral(x, y, world, gate)) <= baileyGateClear(i) / 2) return true;
  }
  return false;
}

/**
 * Clamp a body on the correct side of the wall.
 *
 * `prev` tells which side the body comes from, so a large frame can never
 * tunnel through: a body outside stays outside (radius ≥ wall + body) and a
 * body inside stays inside (radius ≤ wall − body). Standing in a doorway is
 * free, which is how the horde reaches the Donjon and how the hero leaves for
 * the training ground.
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
  if (isBaileyGateOpening(x, y, world)) return { x, y };

  const angle = Math.atan2(dy, dx);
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

/**
 * Move a body against the bailey, sliding along the stones instead of stopping
 * dead. The radial clamp alone used to eat the whole tangential part of a
 * diagonal step, so a hero held against a wall simply froze there — the "stuck
 * at the gate" bug. We re-apply the sideways part of the step after clamping;
 * the doorway then opens as the body reaches it.
 */
export function resolveBaileyMove(
  x: number,
  y: number,
  prevX: number,
  prevY: number,
  world: BaileyWorld,
  bodyRadius: number,
): BaileyPoint {
  const first = resolveBailey(x, y, prevX, prevY, world, bodyRadius);
  if (first.x === x && first.y === y) return first;
  const rx = first.x - world.keepX;
  const ry = first.y - world.keepY;
  const rl = Math.hypot(rx, ry);
  if (rl < 0.001) return first;
  // Tangent at the clamped point, in the direction that keeps the same side.
  const tx = -ry / rl;
  const ty = rx / rl;
  const along = (x - prevX) * tx + (y - prevY) * ty;
  if (Math.abs(along) < 1e-6) return first;
  return resolveBailey(first.x + tx * along, first.y + ty * along, first.x, first.y, world, bodyRadius);
}

export interface GateAssist {
  /** Gate bearing. */
  angle: number;
  /** Signed sideways offset from the gate axis, in world units. */
  offset: number;
  /** 0 far from the wall, 1 right against it. */
  proximity: number;
}

/**
 * The doorway the hero is trying to use, if any.
 *
 * The gate must be within `maxTurn` of the hero's bearing from the keep: that
 * keeps the assist local, so walking along the wall elsewhere never drags the
 * king toward a distant gate.
 */
export function baileyGateFor(x: number, y: number, world: BaileyWorld, maxTurn = 0.45): GateAssist | null {
  const dx = x - world.keepX;
  const dy = y - world.keepY;
  const distance = Math.hypot(dx, dy);
  if (distance < 0.001) return null;
  const angle = Math.atan2(dy, dx);
  const wall = baileyWallRadius(angle, world.worldSize, world.dungeon);
  const proximity = Math.max(0, Math.min(1, 1 - Math.abs(distance - wall) / 190));
  const gates = baileyGates(world);
  let best: GateAssist | null = null;
  let bestDelta = Infinity;
  for (const gate of gates) {
    const delta = Math.abs(Math.atan2(Math.sin(angle - gate), Math.cos(angle - gate)));
    if (delta > maxTurn || delta >= bestDelta) continue;
    bestDelta = delta;
    best = { angle: gate, offset: gateLateral(x, y, world, gate), proximity };
  }
  return best;
}

/**
 * Passage assistance: when a direction is held near a gate, gently bend it
 * toward the doorway axis. A thumb on a phone, or a diagonal key run, is far
 * less precise than the 63–79 u gap; this makes the door feel generous without
 * widening the collision or changing the walk speed.
 *
 * `blocked` is the time the body has been pushing without moving. After
 * 0.6 s the pull becomes strong and looks a little further for a door, which
 * is the "held against a pier" case.
 */
export function assistGateDirection(
  x: number,
  y: number,
  axisX: number,
  axisY: number,
  world: BaileyWorld,
  blocked = 0,
): { x: number; y: number; active: boolean } {
  const ax = axisX;
  const ay = axisY;
  const length = Math.hypot(ax, ay);
  if (length < 0.06) return { x: ax, y: ay, active: false };
  const dx = x - world.keepX;
  const dy = y - world.keepY;
  const distance = Math.hypot(dx, dy);
  if (distance < 0.001) return { x: ax, y: ay, active: false };
  const angle = Math.atan2(dy, dx);
  const wall = baileyWallRadius(angle, world.worldSize, world.dungeon);
  if (Math.abs(distance - wall) > 190) return { x: ax, y: ay, active: false };
  const radial = (dx / distance) * ax + (dy / distance) * ay;
  const inside = distance <= wall;
  // Only help a deliberate walk through the wall, never a stroll along it.
  if (inside ? radial < 0.25 : radial > -0.25) return { x: ax, y: ay, active: false };
  // A held push through the wall looks up to 0.72 rad around: the octagon
  // makes the wall radius swing by 8 %, so a hero can be well off the axis
  // while still glaring at the same doorway. `blocked` only scales the pull.
  const gate = baileyGateFor(x, y, world, 0.72);
  if (!gate) return { x: ax, y: ay, active: false };
  // On the axis: nothing to correct, and a residual push would jitter.
  if (Math.abs(gate.offset) < 3) return { x: ax, y: ay, active: false };
  const perpX = -Math.sin(gate.angle);
  const perpY = Math.cos(gate.angle);
  const side = gate.offset > 0 ? -1 : 1;
  const strength = (blocked > 0.6 ? 0.8 : 0.5) * gate.proximity * Math.min(1, Math.abs(gate.offset) / 22 + 0.2);
  let ox = ax + perpX * side * strength;
  let oy = ay + perpY * side * strength;
  const len = Math.hypot(ox, oy);
  if (len < 0.001) return { x: ax, y: ay, active: false };
  ox /= len;
  oy /= len;
  return { x: ox, y: oy, active: true };
}

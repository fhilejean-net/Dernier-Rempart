/**
 * C3 — villagers at work: a woodcutter, a farmer, a miner and a smith, each on
 * a closed waypoint loop around their workplace, plus a work pause where they
 * face the job and chop/hammer. Pure geometry and timing, so the loop can be
 * tested without a renderer; `scenery.ts` feeds the poses to one InstancedMesh
 * (one draw call for the whole crowd).
 */

export type VillagerRole = 'wood' | 'farm' | 'mine' | 'forge';

export interface VillagerPlan {
  role: VillagerRole;
  /** Closed loop, counter-clockwise, in world units. */
  loop: { x: number; z: number }[];
  /** Start offset in the walk/work cycle, 0..1. */
  phase: number;
  /** Walking speed, world units per second. */
  speed: number;
  /** Where on the loop the villager stops to work (0..1 of its perimeter). */
  workAt: number;
  /** Seconds spent working before walking again. */
  workSeconds: number;
  /** Heading while working, radians (faces the workplace). */
  workFacing: number;
}

export interface VillagerPose {
  x: number;
  z: number;
  /** Heading, radians, 0 = +x. */
  heading: number;
  /** Vertical bob, world units (the walk bounce or the tool swing). */
  bob: number;
  working: boolean;
}

/** One workplace per cardinal direction: forest west, fields east, mine south, forge north. */
const ROLE_ANGLE: Record<VillagerRole, number> = {
  wood: Math.PI,
  farm: 0,
  mine: Math.PI / 2,
  forge: -Math.PI / 2,
};

/** 14 villagers, the same crowd budget as before: 4 woodcutters, 4 farmers, 3 miners, 3 smiths. */
const ROLES: VillagerRole[] = [
  'wood', 'wood', 'wood', 'wood',
  'farm', 'farm', 'farm', 'farm',
  'mine', 'mine', 'mine',
  'forge', 'forge', 'forge',
];

/**
 * Loops are small rectangles (26–36 u) centred on a workplace ring outside the
 * palisade. They never leave the terrain: the keep is at the centre of a
 * square of side `worldSize`, and the ring is clamped well inside it.
 */
export function villagerPlans(cx: number, cz: number, worldSize: number): VillagerPlan[] {
  const ring = Math.min(210, Math.max(130, worldSize * 0.16));
  return ROLES.map((role, i) => {
    const base = ROLE_ANGLE[role] + ((i % 4) - 1.5) * 0.05;
    const w = 26 + (i % 3) * 5;
    const h = 18 + (i % 2) * 6;
    const x = cx + Math.cos(base) * ring;
    const z = cz + Math.sin(base) * ring;
    // A rectangle read counter-clockwise from the south-west corner.
    const loop = [
      { x: x - w / 2, z: z - h / 2 },
      { x: x + w / 2, z: z - h / 2 },
      { x: x + w / 2, z: z + h / 2 },
      { x: x - w / 2, z: z + h / 2 },
    ];
    return {
      role,
      loop,
      phase: (i * 0.37) % 1,
      speed: 10 + (i % 4) * 1.6,
      workAt: 0.08 + (i % 3) * 0.22,
      workSeconds: 2.4 + (i % 2) * 0.8,
      workFacing: Math.atan2(z - cz, x - cx),
    };
  });
}

function perimeter(loop: { x: number; z: number }[]): { total: number; lengths: number[] } {
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    lengths.push(d);
    total += d;
  }
  return { total: Math.max(1e-3, total), lengths };
}

function pointAt(loop: { x: number; z: number }[], lengths: number[], total: number, distance: number): { x: number; z: number; heading: number } {
  let d = ((distance % total) + total) % total;
  for (let i = 0; i < loop.length; i++) {
    if (d <= lengths[i] || i === loop.length - 1) {
      const a = loop[i];
      const b = loop[(i + 1) % loop.length];
      const t = lengths[i] > 1e-6 ? d / lengths[i] : 0;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: Math.atan2(b.z - a.z, b.x - a.x) };
    }
    d -= lengths[i];
  }
  const a = loop[0];
  return { x: a.x, z: a.z, heading: 0 };
}

/**
 * Where one villager is at `time`: either walking its loop (bob = footfalls)
 * or stopped at the work point (bob = the tool swing, faster and taller).
 */
export function villagerPose(plan: VillagerPlan, time: number): VillagerPose {
  const { total, lengths } = perimeter(plan.loop);
  const walkSeconds = total / plan.speed;
  const cycle = walkSeconds + plan.workSeconds;
  const spent = (((time / cycle + plan.phase) % 1) + 1) % 1 * cycle;
  if (spent < plan.workSeconds) {
    const at = pointAt(plan.loop, lengths, total, plan.workAt * total);
    return {
      x: at.x,
      z: at.z,
      heading: plan.workFacing,
      bob: Math.abs(Math.sin(time * 7.2)) * 2.1,
      working: true,
    };
  }
  const walked = plan.workAt * total + (spent - plan.workSeconds) * plan.speed;
  const at = pointAt(plan.loop, lengths, total, walked);
  return { x: at.x, z: at.z, heading: at.heading, bob: Math.abs(Math.sin(time * 5.5)) * 1.2, working: false };
}

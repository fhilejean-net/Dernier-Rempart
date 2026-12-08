import { describe, expect, it } from 'vitest';
import { villagerPlans, villagerPose, type VillagerRole } from '../src/render/three/villagers';

const KEEP = { x: 912, y: 760 };

describe('villageois au travail', () => {
  const plans = villagerPlans(KEEP.x, KEEP.y, 1600);

  it('quatorze villageois, les quatre métiers présents', () => {
    expect(plans.length).toBe(14);
    const roles = new Set(plans.map((p) => p.role));
    for (const role of ['wood', 'farm', 'mine', 'forge'] as VillagerRole[]) expect(roles).toContain(role);
    // Each trade has at least three pairs of hands.
    for (const role of roles) expect(plans.filter((p) => p.role === role).length).toBeGreaterThanOrEqual(3);
  });

  it('chaque boucle est fermée et reste sur le terrain', () => {
    for (const plan of plans) {
      expect(plan.loop.length).toBeGreaterThanOrEqual(3);
      for (const point of plan.loop) {
        expect(Number.isFinite(point.x) && Number.isFinite(point.z)).toBe(true);
        // 1 600 u of terrain: 800 u from the centre at most.
        expect(Math.hypot(point.x - KEEP.x, point.z - KEEP.y)).toBeLessThan(760);
      }
      // A closed loop: the last waypoint is not the first, the walk wraps.
      expect(plan.loop[0]).not.toEqual(plan.loop[plan.loop.length - 1]);
    }
  });

  it('ils avancent réellement sur deux secondes', () => {
    let moved = 0;
    for (const plan of plans) {
      const a = villagerPose(plan, 10);
      const b = villagerPose(plan, 12);
      if (Math.hypot(b.x - a.x, b.z - a.z) > 1) moved += 1;
    }
    // Some are at their work point at t=10, but two seconds later nearly all
    // have walked: the loop is alive, not a statue.
    expect(moved).toBeGreaterThanOrEqual(10);
  });

  it('le poste de travail fige la position et anime l’outil', () => {
    const plan = plans[0];
    // Find the villager's own work window instead of assuming a time.
    let t = 0;
    while (!villagerPose(plan, t).working && t < 120) t += 0.05;
    expect(t, 'le villageois finit par travailler').toBeLessThan(120);
    const working = villagerPose(plan, t);
    const later = villagerPose(plan, t + 0.25);
    expect(working.working).toBe(true);
    expect(later.working).toBe(true);
    // Standing at the job: same spot, different tool height.
    expect(Math.hypot(later.x - working.x, later.z - working.z)).toBeLessThan(0.001);
    expect(Math.abs(later.bob - working.bob)).toBeGreaterThan(0.2);
  });

  it('la position reste stable dans le temps (pas de saut)', () => {
    for (const plan of plans) {
      let previous = villagerPose(plan, 0);
      for (let t = 0.1; t < 20; t += 0.1) {
        const now = villagerPose(plan, t);
        // The work point can be reached from two sides: allow the jump to the
        // work spot once, but a walking villager never teleports.
        const step = Math.hypot(now.x - previous.x, now.z - previous.z);
        if (!now.working && !previous.working) expect(step).toBeLessThan(4);
        previous = now;
      }
    }
  });
});

/**
 * F1a — six training exercises, authored as bone rotations plus a body
 * transform. The hero renderer applies exactly this data after the skeletal
 * mixer runs, so the six drills are distinct on screen and testable without a
 * GPU: `sampleExercisePose` evaluates the same rotations with a small FK rig.
 *
 * Units are hero heights for positions and radians for rotations. The cycle is
 * four seconds, like the training HUD, and every curve is periodic.
 */

export type ExerciseId = 'strikes' | 'pushups' | 'squats' | 'pullups' | 'run' | 'carry';

export interface ExercisePose {
  /** Extra transform of the whole body, in hero heights / radians. */
  body: { y: number; z: number; rotX: number; rotZ: number };
  /** Bone name → Euler delta added to the animated rig. */
  bones: Record<string, [number, number, number]>;
}

export interface ExerciseDef {
  id: ExerciseId;
  name: { fr: string; en: string };
  /** Four-second loop. */
  cycle: number;
  pose(time: number): ExercisePose;
}

const TAU = Math.PI * 2;
const phase = (time: number, cycle = 4): number => ((time % cycle) / cycle) * TAU;

function zero(): ExercisePose {
  return { body: { y: 0, z: 0, rotX: 0, rotZ: 0 }, bones: {} };
}

export const EXERCISES: ExerciseDef[] = [
  {
    id: 'strikes',
    name: { fr: 'Frappes sur mannequin', en: 'Dummy strikes' },
    cycle: 4,
    pose(time) {
      const p = phase(time);
      const swing = Math.sin(p);
      return {
        // A wide, overhead chopping swing on planted feet: the silhouette
        // reads as a strike even in a single still frame.
        body: { y: 0, z: 0, rotX: 0.04, rotZ: swing * 0.3 },
        bones: {
          spine_03: [-0.12, -swing * 0.42, 0],
          upperarm_r: [0, 0, -1.15 - swing * 1.25],
          lowerarm_r: [0, 0, -0.65 - Math.max(0, swing) * 0.9],
          upperarm_l: [0, 0, 1.05 + Math.max(0, -swing) * 0.8],
          lowerarm_l: [0, 0, 0.35],
          thigh_l: [0.32, 0, 0.12],
          thigh_r: [-0.32, 0, -0.12],
          calf_l: [-0.3, 0, 0],
          calf_r: [-0.3, 0, 0],
        },
      };
    },
  },
  {
    id: 'pushups',
    name: { fr: 'Pompes', en: 'Push-ups' },
    cycle: 4,
    pose(time) {
      const p = phase(time);
      const down = (Math.sin(p) + 1) / 2;
      return {
        // Prone: the whole model lies forward and the arms carry the body.
        body: { y: 0.3 + down * 0.035, z: 0.12, rotX: -1.34, rotZ: 0 },
        bones: {
          spine_03: [down * 0.1, 0, 0],
          upperarm_l: [0, 0, 0.95 + down * 0.55],
          upperarm_r: [0, 0, -0.95 - down * 0.55],
          lowerarm_l: [0, 0, -0.7 - down * 0.5],
          lowerarm_r: [0, 0, 0.7 + down * 0.5],
          thigh_l: [0.1, 0, 0],
          thigh_r: [0.1, 0, 0],
        },
      };
    },
  },
  {
    id: 'squats',
    name: { fr: 'Squats au rondin', en: 'Log squats' },
    cycle: 4,
    pose(time) {
      const p = phase(time);
      const down = (Math.sin(p) + 1) / 2;
      return {
        body: { y: -0.05 - down * 0.14, z: 0, rotX: 0.12 + down * 0.1, rotZ: 0 },
        bones: {
          spine_03: [0.1, 0, 0],
          upperarm_l: [0.8, 0, 0.55],
          upperarm_r: [0.8, 0, -0.55],
          lowerarm_l: [0, 0, -0.35],
          lowerarm_r: [0, 0, 0.35],
          thigh_l: [-0.75 - down * 1.15, 0, 0.08],
          thigh_r: [-0.75 - down * 1.15, 0, -0.08],
          calf_l: [1.2 + down * 1.5, 0, 0],
          calf_r: [1.2 + down * 1.5, 0, 0],
        },
      };
    },
  },
  {
    id: 'pullups',
    name: { fr: 'Tractions', en: 'Pull-ups' },
    cycle: 4,
    pose(time) {
      const p = phase(time);
      const up = (Math.sin(p) + 1) / 2;
      return {
        body: { y: 0.06 + up * 0.16, z: 0, rotX: 0.04, rotZ: 0 },
        bones: {
          spine_03: [0, 0, 0],
          upperarm_l: [0, 0, 2.35 - up * 0.35],
          upperarm_r: [0, 0, -2.35 + up * 0.35],
          lowerarm_l: [0, 0, -0.55 + up * 0.3],
          lowerarm_r: [0, 0, 0.55 - up * 0.3],
          thigh_l: [0.18 + up * 0.12, 0, 0.06],
          thigh_r: [0.18 + up * 0.12, 0, -0.06],
          calf_l: [-0.35, 0, 0],
          calf_r: [-0.35, 0, 0],
        },
      };
    },
  },
  {
    id: 'run',
    name: { fr: 'Course sur piste', en: 'Track run' },
    cycle: 4,
    pose(time) {
      const p = phase(time);
      const stride = Math.sin(p);
      const arm = Math.sin(p + Math.PI);
      return {
        body: { y: 0.02, z: 0, rotX: 0.34, rotZ: stride * 0.06 },
        bones: {
          spine_03: [0.1, stride * 0.12, 0],
          upperarm_l: [0, 0, 0.75 + arm * 0.5],
          upperarm_r: [0, 0, -0.75 - arm * 0.5],
          lowerarm_l: [0, 0, -1.05],
          lowerarm_r: [0, 0, 1.05],
          thigh_l: [stride * 1.25, 0, 0],
          thigh_r: [-stride * 1.25, 0, 0],
          calf_l: [-Math.max(0, stride) * 1.5, 0, 0],
          calf_r: [-Math.max(0, -stride) * 1.5, 0, 0],
        },
      };
    },
  },
  {
    id: 'carry',
    name: { fr: 'Port de pierre', en: 'Stone carry' },
    cycle: 4,
    pose(time) {
      const p = phase(time);
      const step = Math.sin(p);
      return {
        body: { y: -0.02 + Math.abs(step) * 0.015, z: 0, rotX: -0.12, rotZ: step * 0.09 },
        bones: {
          spine_03: [-0.08, 0, 0],
          upperarm_l: [1.18, 0, 0.32],
          upperarm_r: [1.18, 0, -0.32],
          lowerarm_l: [0.35, 0, -0.2],
          lowerarm_r: [0.35, 0, 0.2],
          thigh_l: [step * 0.5, 0, 0],
          thigh_r: [-step * 0.5, 0, 0],
          calf_l: [-Math.max(0, step) * 0.5, 0, 0],
          calf_r: [-Math.max(0, -step) * 0.5, 0, 0],
        },
      };
    },
  },
];

export const EXERCISE_COUNT = EXERCISES.length;

export function exerciseAt(index: number): ExerciseDef {
  return EXERCISES[((Math.round(index) % EXERCISE_COUNT) + EXERCISE_COUNT) % EXERCISE_COUNT];
}

/** Bone offsets in hero heights, measured from the pelvis on a 1 H body. */
const JOINTS: { name: string; parent: string; offset: [number, number, number] }[] = [
  { name: 'pelvis', parent: '', offset: [0, 1.02, 0] },
  { name: 'spine_03', parent: 'pelvis', offset: [0, 0.3, 0] },
  { name: 'Head', parent: 'spine_03', offset: [0, 0.28, 0] },
  { name: 'upperarm_l', parent: 'spine_03', offset: [0.2, 0.18, 0] },
  { name: 'lowerarm_l', parent: 'upperarm_l', offset: [0, 0.3, 0] },
  { name: 'hand_l', parent: 'lowerarm_l', offset: [0, 0.14, 0] },
  { name: 'upperarm_r', parent: 'spine_03', offset: [-0.2, 0.18, 0] },
  { name: 'lowerarm_r', parent: 'upperarm_r', offset: [0, 0.3, 0] },
  { name: 'hand_r', parent: 'lowerarm_r', offset: [0, 0.14, 0] },
  { name: 'thigh_l', parent: 'pelvis', offset: [0.11, 0, 0] },
  { name: 'calf_l', parent: 'thigh_l', offset: [0, -0.46, 0] },
  { name: 'foot_l', parent: 'calf_l', offset: [0, -0.44, 0] },
  { name: 'thigh_r', parent: 'pelvis', offset: [-0.11, 0, 0] },
  { name: 'calf_r', parent: 'thigh_r', offset: [0, -0.46, 0] },
  { name: 'foot_r', parent: 'calf_r', offset: [0, -0.44, 0] },
];

const PARENT_OF = new Map(JOINTS.map((joint) => [joint.name, joint.parent]));
const OFFSET_OF = new Map(JOINTS.map((joint) => [joint.name, joint.offset]));
const BONE_NAMES = JOINTS.map((joint) => joint.name);

type Vec3 = [number, number, number];

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function rotate(v: Vec3, euler: Vec3): Vec3 {
  // XYZ order, matching THREE.Euler's default order.
  const [x, y, z] = v;
  const cx = Math.cos(euler[0]);
  const sx = Math.sin(euler[0]);
  const cy = Math.cos(euler[1]);
  const sy = Math.sin(euler[1]);
  const cz = Math.cos(euler[2]);
  const sz = Math.sin(euler[2]);
  // Rz * Ry * Rx applied to the vector.
  const x1 = x;
  const y1 = y * cx - z * sx;
  const z1 = y * sx + z * cx;
  const x2 = x1 * cy + z1 * sy;
  const y2 = y1;
  const z2 = -x1 * sy + z1 * cy;
  return [x2 * cz - y2 * sz, x2 * sz + y2 * cz, z2];
}

/**
 * Evaluate the authored pose with a small forward-kinematics rig. Returns key
 * bone positions in hero heights, relative to the hero's feet.
 */
export function sampleExercisePose(index: number, time: number): Record<string, Vec3> {
  const def = exerciseAt(index);
  const pose = def.pose(time);
  const local = new Map<string, { pos: Vec3; rot: Vec3 }>();
  for (const joint of JOINTS) {
    const parent = joint.parent ? local.get(joint.parent) : undefined;
    const rot = (pose.bones[joint.name] ?? [0, 0, 0]) as Vec3;
    const offset = rotate([...joint.offset] as Vec3, parent ? parent.rot : [0, 0, 0]);
    const pos = parent ? add(parent.pos, offset) : [...joint.offset] as Vec3;
    local.set(joint.name, { pos, rot: add(parent ? parent.rot : [0, 0, 0], rot) });
  }
  const out: Record<string, Vec3> = {};
  for (const [name, { pos }] of local) {
    out[name] = [pos[0] + pose.body.rotZ * 0.1, pos[1] + pose.body.y, pos[2] + pose.body.z];
  }
  return out;
}

/** Mean Euclidean distance between the key bones of two sampled poses. */
export function poseDistance(a: Record<string, Vec3>, b: Record<string, Vec3>, keys = BONE_NAMES): number {
  let total = 0;
  let n = 0;
  for (const key of keys) {
    const pa = a[key];
    const pb = b[key];
    if (!pa || !pb) continue;
    total += Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
    n += 1;
  }
  return n ? total / n : 0;
}

export { BONE_NAMES };

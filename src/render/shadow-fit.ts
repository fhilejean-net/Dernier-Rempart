import * as THREE from 'three';
import { ELEVATION_DEG, LOOK_DROP } from './camera-frame';

/**
 * Fixed key-light offset (light position minus its look-at target).
 *
 * The old renderer moved the sun *and* its target with the camera every
 * frame. The shadow camera therefore slid by fractions of a texel between
 * frames: every projected shadow edge crawls, and WebKit's compositor turns
 * that crawl into visible flicker. Keeping the light direction constant is
 * what makes the snapping below meaningful.
 */
export const SUN_OFFSET = new THREE.Vector3(-430, 300, 250);

/**
 * World units added around the visible ground quad before fitting the box.
 *
 * The shadow map must contain the *casters*, not only the ground they darken:
 * a three-hero-height building (≈102 units) on the frame edge throws its
 * shadow 102 / tan(32°) ≈ 163 units into the frame, and the keep is taller
 * still. 120 units covers every ordinary building; the keep stands at the
 * centre of the diorama and is always inside the box.
 */
export const SHADOW_MARGIN = 120;

/** Smallest useful box: the pit camera pushes the view down to ~90 units. */
export const SHADOW_HALF_MIN = 320;

/** Box half sizes are multiples of this, so a walking camera never refits. */
export const SHADOW_QUANTUM = 8;

const UP = new THREE.Vector3(0, 1, 0);
const ORIGIN = new THREE.Vector3(0, 0, 0);
/** Light space (shadow camera) to world space. */
const LIGHT_ROTATION = new THREE.Matrix4().lookAt(SUN_OFFSET, ORIGIN, UP);
const WORLD_TO_LIGHT = LIGHT_ROTATION.clone().invert();

/** World ground point → light-space x/y, for the quantisation test. */
export function lightSpacePoint(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(x, 0, z).applyMatrix4(WORLD_TO_LIGHT);
}

/** World units covered by one shadow-map texel. */
export function shadowTexelSize(mapSize: number, half: number): number {
  return (half * 2) / Math.max(1, mapSize);
}

export interface GroundBox {
  /** World-space centroid of the visible ground quad, relative to the camera. */
  centre: THREE.Vector2;
  /** Half size of the light-space square that contains the quad. */
  half: number;
  /** The four ground points, relative to the camera's ground position. */
  points: THREE.Vector3[];
}

const quadCache = new Map<string, GroundBox>();

/**
 * The four ground points seen through the four screen corners (relative to the
 * camera's ground position) and the square that contains them in light space.
 *
 * Pure geometry, cached by (fov, aspect, distance): while the hero walks the
 * camera only translates, so the box keeps exactly the same size and offset
 * and the shadow texels stay pinned to the world.
 */
export function visibleGroundBox(fov: number, aspect: number, distance: number, lookDrop = LOOK_DROP): GroundBox {
  const key = `${fov.toFixed(3)}|${aspect.toFixed(4)}|${distance.toFixed(2)}|${lookDrop}`;
  const cached = quadCache.get(key);
  if (cached) return cached;

  // Plain vector maths, no THREE.PerspectiveCamera: an Object3D assigns a UUID
  // from Math.random, and the balance harness seeds Math.random to compare two
  // runs — a cached camera would make the first run consume the stream and the
  // second one not. This function must stay free of side effects.
  const elevation = THREE.MathUtils.degToRad(ELEVATION_DEG);
  const position = new THREE.Vector3(0, Math.sin(elevation) * distance, Math.cos(elevation) * distance);
  const forward = new THREE.Vector3(0, 0, -lookDrop).sub(position).normalize();
  const right = new THREE.Vector3().crossVectors(forward, UP).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();
  const tan = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
  const points: THREE.Vector3[] = [];
  const lights: THREE.Vector3[] = [];
  for (const [nx, ny] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const dir = forward
      .clone()
      .addScaledVector(right, nx * tan * aspect)
      .addScaledVector(up, ny * tan)
      .normalize();
    if (Math.abs(dir.y) < 1e-6 || position.y / -dir.y < 0) {
      // A camera looking at the horizon sees no ground at a corner: fall back
      // to the largest box this module allows rather than an unbounded one.
      const fallback: GroundBox = { points: [], half: 1600, centre: new THREE.Vector2(0, 0) };
      quadCache.set(key, fallback);
      return fallback;
    }
    const point = position.clone().addScaledVector(dir, position.y / -dir.y);
    point.y = 0;
    points.push(point);
    lights.push(point.clone().applyMatrix4(LIGHT_ROTATION));
  }
  // The light transform is linear, so the centroid of the light-space corners
  // is the light-space centroid: measuring the extents around it gives the
  // smallest square that still covers the whole visible ground.
  const centre = new THREE.Vector3();
  for (const light of lights) centre.add(light);
  centre.multiplyScalar(1 / lights.length);
  let extent = 0;
  for (const light of lights) extent = Math.max(extent, Math.abs(light.x - centre.x), Math.abs(light.y - centre.y));
  const half = Math.max(SHADOW_HALF_MIN, Math.ceil((extent + SHADOW_MARGIN) / SHADOW_QUANTUM) * SHADOW_QUANTUM);
  const worldCentre = new THREE.Vector2();
  for (const point of points) worldCentre.add(new THREE.Vector2(point.x, point.z));
  worldCentre.multiplyScalar(1 / points.length);
  const box: GroundBox = { points, half, centre: worldCentre };
  // A handful of zoom/aspect combinations per session; 64 entries is plenty.
  if (quadCache.size > 64) quadCache.clear();
  quadCache.set(key, box);
  return box;
}

/**
 * Snap a ground point to the shadow map's texel grid, in light space, and
 * write the matching world position into `out`.
 *
 * With a fixed light direction and a square orthographic box centred on the
 * target, a target whose light-space x/y are whole multiples of the texel
 * size keeps every texel pinned to the same world position while the camera
 * follows the hero. Shadow edges then move by whole texels instead of
 * shimmering through sub-texel offsets (the Safari symptom).
 */
export function snapShadowTarget(x: number, z: number, mapSize: number, out: THREE.Vector3, half: number): THREE.Vector3 {
  const texel = shadowTexelSize(mapSize, half);
  // The target must stay on the ground (y = 0) *and* land on the texel grid.
  // Snapping the 3D light-space point and rotating it back would move it off
  // the ground, and forcing y = 0 afterwards would break the grid again: the
  // lattice has to be built in the ground plane. The light-space x/y of a
  // ground point are linear in (x, z), so solve the 2×2 system for the world
  // position whose light-space coordinates are whole texels.
  const e = WORLD_TO_LIGHT.elements;
  const a00 = e[0];
  const a02 = e[8];
  const a10 = e[1];
  const a12 = e[9];
  const u = Math.round((a00 * x + a02 * z) / texel) * texel;
  const v = Math.round((a10 * x + a12 * z) / texel) * texel;
  const det = a00 * a12 - a02 * a10;
  if (Math.abs(det) < 1e-6) return out.set(x, 0, z);
  return out.set((a12 * u - a02 * v) / det, 0, (a00 * v - a10 * u) / det);
}

export interface ShadowBox {
  /** Orthographic half size, in light-space units. */
  half: number;
  /** Snapped world-space centre of the box (write it into sun.target). */
  target: THREE.Vector3;
  /** World units per texel at this box size. */
  texel: number;
}

/**
 * Fit the shadow box to exactly the ground the player can see, snapped to the
 * texel grid.
 *
 * The old fixed ±880 box was chosen by eye: it did not cover portrait phones
 * (a half of ≈1008 at zoom 1) nor an ultra-wide screen at zoom 0.7 (≈1137),
 * so the shadows of the bailey wall and of the frame corners switched off
 * there. Fitting the box to the real frustum fixes both, and it *sharpens* the
 * shadow at the default zoom (half 647 instead of 880).
 */
export function fitShadowBox(
  camX: number,
  camZ: number,
  fov: number,
  aspect: number,
  distance: number,
  mapSize: number,
  out: THREE.Vector3,
  lookDrop = LOOK_DROP,
): ShadowBox {
  const box = visibleGroundBox(fov, aspect, distance, lookDrop);
  snapShadowTarget(camX + box.centre.x, camZ + box.centre.y, mapSize, out, box.half);
  return { half: box.half, target: out, texel: shadowTexelSize(mapSize, box.half) };
}

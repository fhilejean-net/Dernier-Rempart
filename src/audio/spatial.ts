/**
 * G9 — spatial falloff for world sounds.
 *
 * The game camera looks at the hero; a forge, the pit or the training yard is
 * only audible when the camera is near it. This is a pure function so the
 * shape can be tested without a running AudioContext.
 *
 * Inverse-distance inside the reference radius, then a linear taper to a hard
 * zero at `maxDistance` so a source never clicks out at the edge of earshot.
 */

export interface SpatialOptions {
  /** Full volume at or inside this distance (world units). */
  refDistance?: number;
  /** Silence at and beyond this distance (world units). */
  maxDistance?: number;
}

const DEFAULT_REF = 180;
const DEFAULT_MAX = 900;

function finite(value: number): boolean {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * 1 at the source, monotonically decreasing with distance, exactly 0 at and
 * beyond `maxDistance`. Malformed input (NaN, Infinity, a negative radius)
 * yields 0 rather than poison in the gain graph.
 */
export function spatialGain(
  cameraX: number,
  cameraY: number,
  sourceX: number,
  sourceY: number,
  refDistance: number = DEFAULT_REF,
  maxDistance: number = DEFAULT_MAX,
): number {
  if (!finite(cameraX) || !finite(cameraY) || !finite(sourceX) || !finite(sourceY)) return 0;
  if (!finite(refDistance) || !finite(maxDistance)) return 0;
  const max = Math.max(1, maxDistance);
  const ref = Math.min(Math.max(1, refDistance), max - 0.001);
  const distance = Math.hypot(sourceX - cameraX, sourceY - cameraY);
  if (!Number.isFinite(distance)) return 0;
  if (distance <= ref) return 1;
  if (distance >= max) return 0;
  const taper = 1 - (distance - ref) / (max - ref);
  const inverse = ref / distance;
  const gain = inverse * taper;
  return Math.max(0, Math.min(1, Number.isFinite(gain) ? gain : 0));
}

/** Clamp helper shared by the buses and the spatial sources. */
export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

import { fitDistance } from '../render/camera-frame';
import { visibleGroundBox } from '../render/shadow-fit';

/**
 * I2 — where an enemy may appear without ever being seen appearing.
 *
 * The old spawn point was `worldSize × 0.26` beyond the gate, chosen so the
 * walk felt long. On an ultra-wide screen zoomed out the camera sees much
 * further than that: silhouettes popped into existence inside the frame.
 *
 * The rule here is geometric, not a bigger fog:
 *
 *  1. for every supported viewport and every zoom stop, project the camera
 *     frustum on the ground and take the *furthest* visible ground point from
 *     the camera (`visibleGroundRadius`);
 *  2. the spawn ring sits 25 % beyond that radius, measured from the keep,
 *     plus the bailey radius (the hero can stand at the wall, which moves the
 *     camera that far toward the spawn);
 *  3. the terrain is extended to the ring, so an enemy at the ring stands on
 *     grass instead of floating past the map's edge.
 *
 * Nothing here depends on fog, and every number is a pure function the tests
 * can walk through.
 */

export const FOV = 27;

/** Every viewport the game claims to support, phone portrait → ultra-wide. */
export const SUPPORTED_VIEWPORTS: { width: number; height: number }[] = [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 2576, height: 973 },
  { width: 3440, height: 1440 },
];

/** The zoom slider's three stops; 0.7 is the widest field. */
export const SUPPORTED_ZOOMS = [0.7, 1, 1.4];

/** The renderer's framing targets: portrait phones frame a taller box. */
export function frameTargets(aspect: number): { width: number; height: number } {
  return aspect < 0.9 ? { width: 360, height: 700 } : { width: 760, height: 640 };
}

/** Camera distance for a viewport at a zoom stop. */
export function frameDistance(width: number, height: number, zoom: number): number {
  const aspect = width / height;
  const targets = frameTargets(aspect);
  return fitDistance({ fov: FOV, aspect, targetWidth: targets.width, targetHeight: targets.height, zoom });
}

/**
 * Furthest ground point the camera sees, in world units from its own ground
 * position. Taken from the real frustum, so a wider screen really does see
 * further and the ring follows.
 */
export function visibleGroundRadius(width: number, height: number, zoom: number): number {
  const aspect = width / height;
  const distance = frameDistance(width, height, zoom);
  const box = visibleGroundBox(FOV, aspect, distance);
  let radius = 0;
  for (const point of box.points) radius = Math.max(radius, Math.hypot(point.x, point.z));
  return radius;
}

/** Widest visible radius over every supported viewport and zoom. */
export function maxVisibleGroundRadius(): number {
  let radius = 0;
  for (const viewport of SUPPORTED_VIEWPORTS) {
    for (const zoom of SUPPORTED_ZOOMS) {
      radius = Math.max(radius, visibleGroundRadius(viewport.width, viewport.height, zoom));
    }
  }
  return radius;
}

/**
 * 25 % margin, so a spawn is never on the very edge of the frustum and the
 * enemy has room to build up speed before it can be seen. The old 15 % left
 * only a short runway on a phone; the model appeared while it was still
 * starting to move.
 */
export const SPAWN_MARGIN = 1.25;

/**
 * Distance from the keep where every road must start, in world units.
 * `baileyRadius` is passed in by the caller so this module stays free of the
 * lanes ↔ spawn-ring import cycle.
 */
export function spawnRingDistance(baileyRadius: number): number {
  return Math.ceil(maxVisibleGroundRadius() * SPAWN_MARGIN + baileyRadius);
}

/** How far outside its gate a road starts (replaces the old 0.26 × world). */
export function spawnDepthFor(worldSize: number, baileyRadius: number): number {
  return Math.max(Math.round(worldSize * 0.26), spawnRingDistance(baileyRadius) - baileyRadius);
}

/**
 * Inset from the terrain edge inside which an enemy may walk. Exported so the
 * clutter renderer and the simulation share one derivation of the walkable
 * box instead of each keeping its own copy of the number.
 */
export const ENEMY_INSET = 40;

/** Terrain half extent around the keep, so the ring is always on grass. */
export function terrainHalfExtent(baileyRadius: number): number {
  return spawnRingDistance(baileyRadius) + 140;
}

/**
 * How far past the visible edge the 2.5× march begins.
 *
 * Boosting right up to the edge made the walk from the ring 22.7 s on the
 * shortest road — under the 25 s the brief asks for — and a 1× walk instead
 * cost the economy a whole hour of Donjon 5. A 360 u lead keeps the charge
 * going until the enemy is just outside the visible circle: the player sees a
 * monster that is already running, not one that starts to walk when it
 * appears. The walk from the ring stays above 25 s on every road (measured on
 * the 1280×720 reference camera).
 */
export const SPAWN_BOOST_LEAD = 360;

/**
 * Speed multiplier while an enemy is outside the field of view.
 *
 * The approach must feel the same as before even though the enemy starts much
 * further away, so it marches at 2.5× over the long off-screen road and eases
 * back to 1× over 160 units before the edge — a deceleration, never an
 * acceleration, so the player cannot read it as a speed-up. `lead` moves the
 * end of the boost; the game uses 360, so the charge continues until the last
 * 320 units outside the visible circle.
 */
export function offscreenSpeedBoost(distanceToCamera: number, visibleRadius: number, lead = 0): number {
  const start = visibleRadius - 40 + lead;
  const end = visibleRadius + 120 + lead;
  if (distanceToCamera <= start) return 1;
  if (distanceToCamera >= end) return 2.5;
  const t = (distanceToCamera - start) / (end - start);
  // Smoothstep: zero slope at both ends, so neither the start nor the end of
  // the boost can be seen as a jolt.
  return 1 + 1.5 * t * t * (3 - 2 * t);
}

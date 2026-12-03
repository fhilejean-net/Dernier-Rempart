import * as THREE from 'three';

/**
 * The game camera is a fitted diorama shot. This module is the single source
 * of truth for the fit and for the visible ground area, so the "≥ 60 % more
 * field" requirement is measured by a test instead of by eye.
 */
export interface FrameConfig {
  fov: number;
  aspect: number;
  targetWidth: number;
  targetHeight: number;
  zoom?: number;
}

export const ELEVATION_DEG = 52;
/** The camera looks slightly ahead of the hero (old `camY - 26`). */
export const LOOK_DROP = 26;

/** Distance that fits the requested frame in both axes at the current zoom. */
export function fitDistance(config: FrameConfig): number {
  const { fov, aspect, targetWidth, targetHeight } = config;
  const zoom = Math.max(0.7, Math.min(1.4, config.zoom ?? 1));
  const tan = Math.tan((fov * Math.PI) / 360);
  const distH = targetWidth / (2 * tan * aspect);
  const distV = targetHeight / (2 * tan);
  return Math.max(distH, distV) / zoom;
}

/** Area of the ground quad seen through the four screen corners, in units². */
export function groundArea(fov: number, aspect: number, distance: number, lookDrop = LOOK_DROP): number {
  const camera = new THREE.PerspectiveCamera(fov, aspect, 1, 50000);
  const elevation = THREE.MathUtils.degToRad(ELEVATION_DEG);
  camera.position.set(0, Math.sin(elevation) * distance, Math.cos(elevation) * distance);
  camera.lookAt(0, 0, -lookDrop);
  camera.updateMatrixWorld();
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const corners: THREE.Vector2[] = [
    new THREE.Vector2(-1, -1),
    new THREE.Vector2(1, -1),
    new THREE.Vector2(1, 1),
    new THREE.Vector2(-1, 1),
  ];
  const points: THREE.Vector3[] = [];
  for (const corner of corners) {
    raycaster.setFromCamera(corner, camera);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, hit)) return 0;
    points.push(hit);
  }
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.z - b.x * a.z;
  }
  return Math.abs(area) / 2;
}

/** The pre-D2 camera, kept only so the regression test can measure the gain. */
export const LEGACY_FRAME: FrameConfig = { fov: 35, aspect: 16 / 9, targetWidth: 492, targetHeight: 431 };
export const CURRENT_FRAME: FrameConfig = { fov: 27, aspect: 16 / 9, targetWidth: 760, targetHeight: 668 };

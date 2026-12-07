import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { approachLanes, gateRadius } from '../src/data/lanes';
import {
  SUPPORTED_VIEWPORTS,
  SUPPORTED_ZOOMS,
  frameDistance,
  maxVisibleGroundRadius,
  offscreenSpeedBoost,
  spawnDepthFor,
  spawnRingDistance,
  visibleGroundRadius,
} from '../src/data/spawn-visibility';
import { ELEVATION_DEG, LOOK_DROP } from '../src/render/camera-frame';
import { SPAWN_BOOST_LEAD } from '../src/data/spawn-visibility';
import { ENEMIES } from '../src/data/enemies';

const KEEP = { x: 912, y: 912 };

/** The real game camera for a viewport at a zoom stop, over a given ground point. */
function gameCamera(width: number, height: number, zoom: number, camX: number, camZ: number): THREE.PerspectiveCamera {
  const aspect = width / height;
  const distance = frameDistance(width, height, zoom);
  const camera = new THREE.PerspectiveCamera(27, aspect, 20, 6000);
  const elevation = THREE.MathUtils.degToRad(ELEVATION_DEG);
  camera.position.set(camX, Math.sin(elevation) * distance, camZ + Math.cos(elevation) * distance);
  camera.lookAt(camX, 0, camZ - LOOK_DROP);
  camera.updateMatrixWorld();
  return camera;
}

/** Every point an enemy can be created at: each lane's start, edges included. */
function spawnPoints(worldSize: number, dungeon: number): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  for (const lane of approachLanes(worldSize, KEEP.x, KEEP.y, dungeon)) {
    const start = lane.points[0];
    const next = lane.points[1];
    const len = Math.hypot(next.x - start.x, next.y - start.y) || 1;
    const ux = (next.x - start.x) / len;
    const uy = (next.y - start.y) / len;
    const nx = -uy;
    const ny = ux;
    const back = Math.min(60, lane.width * 1.4);
    for (const lateral of [-lane.width * 0.36, 0, lane.width * 0.36]) {
      points.push({ x: start.x - ux * back + nx * lateral, y: start.y - uy * back + ny * lateral });
    }
  }
  return points;
}

describe('I2 — apparition hors du champ de vision', () => {
  it('le rayon visible grandit avec l’écran et le dézoom', () => {
    const phone = visibleGroundRadius(390, 844, 1);
    const desktop = visibleGroundRadius(1280, 720, 1);
    const ultrawide = visibleGroundRadius(2576, 973, 0.7);
    expect(desktop).toBeGreaterThan(phone);
    expect(ultrawide).toBeGreaterThan(desktop);
    // The widest supported combination drives the spawn ring.
    expect(maxVisibleGroundRadius()).toBeGreaterThanOrEqual(ultrawide);
    expect(maxVisibleGroundRadius()).toBeGreaterThan(1600);
  });

  it('chaque route commence au-delà du rayon visible + 15 %', () => {
    const worldSize = 1600;
    const dungeon = 1;
    const ring = spawnRingDistance(gateRadius(worldSize, dungeon));
    const depth = spawnDepthFor(worldSize, gateRadius(worldSize, dungeon));
    expect(ring).toBeGreaterThan(maxVisibleGroundRadius() * 1.15);
    expect(depth).toBe(ring - gateRadius(worldSize, dungeon));
    for (const point of spawnPoints(worldSize, dungeon)) {
      const fromKeep = Math.hypot(point.x - KEEP.x, point.y - KEEP.y);
      expect(fromKeep, `apparition à ${fromKeep.toFixed(0)} u du donjon`).toBeGreaterThanOrEqual(ring * 0.98);
    }
  });

  it('200 apparitions par viewport et par zoom : aucune dans le frustum', () => {
    const worldSize = 1600;
    const dungeon = 1;
    const gate = gateRadius(worldSize, dungeon);
    const points = spawnPoints(worldSize, dungeon);
    for (const viewport of SUPPORTED_VIEWPORTS) {
      for (const zoom of SUPPORTED_ZOOMS) {
        // The camera is at the keep, then walked to the wall on each spawn's
        // bearing: the worst case the player can create.
        for (let i = 0; i < 200; i++) {
          const point = points[i % points.length];
          const bearing = Math.atan2(point.y - KEEP.y, point.x - KEEP.x);
          const camX = KEEP.x + Math.cos(bearing) * gate;
          const camZ = KEEP.y + Math.sin(bearing) * gate;
          const camera = gameCamera(viewport.width, viewport.height, zoom, camX, camZ);
          const ndc = new THREE.Vector3(point.x, 0, point.y).project(camera);
          const inside = Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1 && ndc.z >= -1 && ndc.z <= 1;
          expect(inside, `${viewport.width}×${viewport.height} zoom ${zoom}, apparition ${i}`).toBe(false);
        }
      }
    }
  });

  it('vague 1 : au moins 25 s entre l’apparition et la porte, boost compris', () => {
    // The real walk, not the 1× upper bound: an enemy outside the field marches
    // at 2.5× and eases back 120 u before the edge. Integrating the boost along
    // the road is what the player actually waits.
    const worldSize = 1600;
    const dungeon = 1;
    const radius = visibleGroundRadius(1280, 720, 1);
    for (const lane of approachLanes(worldSize, KEEP.x, KEEP.y, dungeon)) {
      let seconds = 0;
      for (let i = 1; i < lane.points.length; i++) {
        const a = lane.points[i - 1];
        const b = lane.points[i];
        const mid = Math.hypot((a.x + b.x) / 2 - KEEP.x, (a.y + b.y) / 2 - KEEP.y);
        const speed = ENEMIES.bandit.speed * offscreenSpeedBoost(mid, radius, SPAWN_BOOST_LEAD);
        seconds += Math.hypot(b.x - a.x, b.y - a.y) / speed;
      }
      expect(seconds, `${lane.id} : ${seconds.toFixed(1)} s avec boost`).toBeGreaterThanOrEqual(25);
    }
  });

  it('vague 1 : au moins 25 s entre l’apparition et la porte', () => {
    // The opening wave walks at its real speed (no off-screen boost), so the
    // road length divided by the enemy speed is the time the player has.
    const worldSize = 1600;
    const dungeon = 1;
    const lanes = approachLanes(worldSize, KEEP.x, KEEP.y, dungeon);
    const banditSpeed = ENEMIES.bandit.speed;
    for (const lane of lanes) {
      let length = 0;
      for (let i = 1; i < lane.points.length; i++) {
        const a = lane.points[i - 1];
        const b = lane.points[i];
        length += Math.hypot(b.x - a.x, b.y - a.y);
      }
      const seconds = length / banditSpeed;
      expect(seconds, `${lane.id} : ${seconds.toFixed(1)} s`).toBeGreaterThanOrEqual(25);
    }
  });

  it('l’accélération hors champ est continue et plafonne à ×2,5', () => {
    const radius = 900;
    expect(offscreenSpeedBoost(radius - 200, radius)).toBe(1);
    expect(offscreenSpeedBoost(radius - 40, radius)).toBeCloseTo(1, 6);
    expect(offscreenSpeedBoost(radius + 120, radius)).toBeCloseTo(2.5, 6);
    expect(offscreenSpeedBoost(radius + 900, radius)).toBeCloseTo(2.5, 6);
    // Monotonic and continuous: no step the player could read as a jolt.
    let previous = offscreenSpeedBoost(radius - 60, radius);
    for (let d = radius - 59; d <= radius + 121; d += 1) {
      const boost = offscreenSpeedBoost(d, radius);
      expect(boost).toBeGreaterThanOrEqual(previous - 1e-9);
      expect(boost - previous).toBeLessThan(0.06);
      previous = boost;
    }
  });
});

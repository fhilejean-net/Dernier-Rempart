import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ELEVATION_DEG, LOOK_DROP, fitDistance } from '../src/render/camera-frame';
import { SUN_OFFSET, fitShadowBox, shadowTexelSize, visibleGroundBox } from '../src/render/shadow-fit';

const FOV = 27;
/**
 * Every viewport the game claims to support (I2 lists 390×844 … 3440×1440) and
 * the three zoom stops the user can reach (0.7 / 1 / 1.4).
 */
const VIEWPORTS: [number, number][] = [
  [390, 844],
  [844, 390],
  [1024, 768],
  [1280, 720],
  [1920, 1080],
  [2576, 973],
  [3440, 1440],
];
const ZOOMS = [0.7, 1, 1.4];

/** The same construction as the renderer: portrait frames a different target. */
function frameOf(width: number, height: number, zoom: number) {
  const aspect = width / height;
  const portrait = aspect < 0.9;
  const targetWidth = portrait ? 360 : 760;
  const targetHeight = portrait ? 700 : 640;
  const distance = fitDistance({ fov: FOV, aspect, targetWidth, targetHeight, zoom });
  return { aspect, distance };
}

/** Build the shadow camera exactly the way THREE.LightShadow does. */
function shadowCamera(target: THREE.Vector3, half: number): THREE.OrthographicCamera {
  const camera = new THREE.OrthographicCamera(-half, half, half, -half, 1, 1900);
  camera.position.copy(target).add(SUN_OFFSET);
  camera.up.set(0, 1, 0);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return camera;
}

/**
 * Screen pixels per world unit on the ground under the camera: the X axis is
 * not foreshortened, the Z axis is, so the shadow texel's worst case is the X
 * scale.
 */
function pixelsPerUnit(width: number, height: number, zoom: number): number {
  const { aspect, distance } = frameOf(width, height, zoom);
  const camera = new THREE.PerspectiveCamera(FOV, aspect, 20, 6000);
  const elevation = THREE.MathUtils.degToRad(ELEVATION_DEG);
  camera.position.set(0, Math.sin(elevation) * distance, Math.cos(elevation) * distance);
  camera.lookAt(0, 0, -LOOK_DROP);
  camera.updateMatrixWorld();
  const a = new THREE.Vector3(0, 0, 0).project(camera);
  const bx = new THREE.Vector3(1, 0, 0).project(camera);
  const bz = new THREE.Vector3(0, 0, 1).project(camera);
  const pxX = Math.abs(bx.x - a.x) * (width / 2);
  const pxZ = Math.abs(bz.y - a.y) * (height / 2);
  return Math.max(pxX, pxZ);
}

describe('ombre directionnelle — grille stable', () => {
  it('garde la direction de la lumière constante', () => {
    const expected = SUN_OFFSET.clone().normalize();
    for (const [x, z] of [
      [0, 0],
      [-640, 1180],
      [2210, 40],
    ]) {
      const target = new THREE.Vector3(x, 0, z);
      const light = target.clone().add(SUN_OFFSET);
      const dir = light.sub(target).normalize();
      expect(dir.x).toBeCloseTo(expected.x, 6);
      expect(dir.y).toBeCloseTo(expected.y, 6);
      expect(dir.z).toBeCloseTo(expected.z, 6);
    }
  });

  it('cale les texels sur le monde quand la caméra suit le héros', () => {
    const mapSize = 2048;
    const world = new THREE.Vector3(1180, 0, 520);
    const { aspect, distance } = frameOf(1280, 720, 1);
    let firstX = 0;
    let firstY = 0;
    let firstHalf = -1;
    for (let i = 0; i < 90; i++) {
      const heroX = 1100 + Math.sin(i * 0.7) * 260;
      const heroZ = 560 + Math.cos(i * 1.3) * 240;
      const box = fitShadowBox(heroX, heroZ, FOV, aspect, distance, mapSize, new THREE.Vector3());
      if (firstHalf < 0) firstHalf = box.half;
      // A walking camera changes neither the box size nor the grid.
      expect(box.half, `frame ${i}`).toBe(firstHalf);
      const camera = shadowCamera(box.target, box.half);
      const ndc = world.clone().project(camera);
      const texelX = (ndc.x * 0.5 + 0.5) * mapSize;
      const texelY = (ndc.y * 0.5 + 0.5) * mapSize;
      const fx = texelX - Math.floor(texelX);
      const fy = texelY - Math.floor(texelY);
      if (i === 0) {
        firstX = fx;
        firstY = fy;
      }
      // A fixed world point must keep the same sub-texel position: the map may
      // jump by whole texels, never swim by fractions of one.
      expect(fx, `frame ${i}`).toBeCloseTo(firstX, 5);
      expect(fy, `frame ${i}`).toBeCloseTo(firstY, 5);
    }
  });

  it('garde un texel sous 1 px écran au cadrage par défaut', () => {
    const { aspect, distance } = frameOf(1280, 720, 1);
    const box = fitShadowBox(0, 0, FOV, aspect, distance, 2048, new THREE.Vector3());
    const texel = shadowTexelSize(2048, box.half);
    const px = texel * pixelsPerUnit(1280, 720, 1);
    // One texel under one screen pixel: the PCF kernel is ~1.5 texels, so the
    // hero's penumbra stays inside the 2 px budget measured by the e2e test.
    expect(px).toBeLessThan(1);
    expect(px).toBeGreaterThan(0.5);
    // The fitted box is sharper than the old by-eye ±880 box.
    expect(box.half).toBeLessThan(880);
  });

  it('couvre tout le champ visible, bords compris, sur chaque viewport et zoom', () => {
    for (const [width, height] of VIEWPORTS) {
      for (const zoom of ZOOMS) {
        const { aspect, distance } = frameOf(width, height, zoom);
        const box = fitShadowBox(0, 0, FOV, aspect, distance, 2048, new THREE.Vector3());
        const camera = shadowCamera(box.target, box.half);
        const ground = visibleGroundBox(FOV, aspect, distance);
        for (const point of ground.points) {
          const ndc = point.clone().project(camera);
          const label = `${width}×${height} zoom ${zoom}`;
          expect(Math.abs(ndc.x), label).toBeLessThanOrEqual(1);
          expect(Math.abs(ndc.y), label).toBeLessThanOrEqual(1);
        }
        // A caster standing 100 units past the frame edge is still in the map,
        // so its shadow can fall into the picture.
        const beyond = ground.points[0].clone();
        beyond.multiplyScalar(1 + 100 / Math.max(1, beyond.length()));
        const ndc = beyond.clone().project(camera);
        expect(Math.abs(ndc.x), `${width}×${height} zoom ${zoom} marge x`).toBeLessThanOrEqual(1.05);
        expect(Math.abs(ndc.y), `${width}×${height} zoom ${zoom} marge y`).toBeLessThanOrEqual(1.05);
      }
    }
  });

  it("aurait échoué avec la boîte fixe de 880 : portrait et ultra-large", () => {
    // Proof that the old constant was wrong, so nobody puts it back.
    for (const [width, height, zoom] of [
      [844, 390, 0.7],
      [1280, 720, 0.7],
      [2576, 973, 1],
      [3440, 1440, 1],
    ] as [number, number, number][]) {
      const { aspect, distance } = frameOf(width, height, zoom);
      const ground = visibleGroundBox(FOV, aspect, distance);
      expect(ground.half, `${width}×${height} zoom ${zoom}`).toBeGreaterThan(880);
    }
  });
});

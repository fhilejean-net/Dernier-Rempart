import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Enemy } from '../../types';
import { GeoBuilder, MAT } from './materials';

interface EnemyArchetype {
  id: string;
  meshes: THREE.InstancedMesh[];
  capacity: number;
  last: Map<number, { x: number; z: number; scale: number; facing: number }>;
  lastCount: number;
  dying: { x: number; z: number; scale: number; t: number; facing: number }[];
}

const dummy = new THREE.Object3D();

/** Soft contact shadow: one instanced quad grounds every fighter. */
function makeBlobTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,0.62)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.3)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function enemyBuilder(art: string, color: number, accent: number, boss: boolean): GeoBuilder {
  const b = new GeoBuilder();
  const skin = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  const cloth = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).lerp(new THREE.Color(0x403029), 0.42).multiplyScalar(0.52),
    roughness: 0.95,
  });
  const metal = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.45, metalness: 0.55 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xd8d2bc, roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 0.9 });
  const eyes = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 2.2 });
  const skinShade = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.55), roughness: 0.92 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x2d2721, roughness: 0.96 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3726, roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x33383d, roughness: 0.48, metalness: 0.62 });
  /**
   * Cartoon raider: huge head, round body, tiny legs, two bright eyes. The
   * old model was a hunched wall of shoulder spikes that read as a red blob at
   * the game camera; this silhouette is readable at any zoom and cheaper.
   */
  const humanoid = (h = 42, bulky = false, armored = true, hood = false): void => {
    const s = (bulky ? 1.28 : 1) * (h / 42);
    const headR = 9.6 * s;
    const headY = 40 * s;
    const bodyY = 21 * s;
    const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xfff6dc, roughness: 0.5 });
    const pupil = new THREE.MeshStandardMaterial({ color: 0x1d1712, roughness: 0.4 });
    const teeth = new THREE.MeshStandardMaterial({ color: 0xf2e7c8, roughness: 0.7 });

    for (const side of [-1, 1]) {
      // Stubby legs and oversized boots.
      b.add(new THREE.CapsuleGeometry(3 * s, 6 * s, 3, 6), skinShade, [side * 4.4 * s, 9 * s, 0.5]);
      b.box(6.2 * s, 3.4 * s, 8.4 * s, leather, [side * 4.4 * s, 2.6 * s, 2 * s]);
    }
    // Round belly with a heavy leather belt.
    b.add(new THREE.SphereGeometry(9.8 * s, 12, 9), armored ? cloth : skin, [0, bodyY, 0], [1.1, 1.02, 0.92]);
    if (armored) {
      b.sphere(6.4 * s, metal, [0, bodyY + 1.5 * s, 6.6 * s], [1.15, 0.9, 0.45]);
    }
    b.box(17 * s, 2.6 * s, 2.4 * s, leather, [0, bodyY - 7.4 * s, 6.4 * s]);
    b.box(4.4 * s, 3.2 * s, 2, metal, [0, bodyY - 7.4 * s, 7.8 * s]);
    // A clan sash in the accent colour: in a mixed wave the player can tell
    // a wolf from a bandit before they reach the gate.
    b.box(4.6 * s, 16 * s, 1.3 * s, metal, [0, bodyY + 1.4 * s, 8.9 * s], [0, 0, 0.62]);
    b.box(3.4 * s, 6 * s, 1.3 * s, metal, [0, bodyY - 8.4 * s, 8.9 * s], [0, 0, 0.12]);

    // Short arms held out to the sides, chunky hands.
    for (const side of [-1, 1]) {
      b.add(new THREE.CapsuleGeometry(2.8 * s, 6 * s, 3, 6), armored ? cloth : skinShade, [side * 9.8 * s, bodyY + 1 * s, 1], [0.1, 0, side * 0.55]);
      b.sphere(3.1 * s, skin, [side * 12 * s, bodyY - 4.4 * s, 2]);
    }

    // The head is a third of the body: the single most important shape.
    b.add(new THREE.SphereGeometry(headR, 14, 10), skin, [0, headY, 0.8], [1.04, 1, 0.98]);
    b.sphere(5.8 * s, skinShade, [0, headY - 5.4 * s, 6.2 * s], [1.2, 0.62, 0.9]);
    for (const side of [-1, 1]) {
      b.sphere(3.1 * s, eyeWhite, [side * 3.5 * s, headY + 1.6 * s, 8.1 * s], [1, 1.15, 0.7]);
      b.sphere(1.5 * s, pupil, [side * 3.7 * s, headY + 1.5 * s, 9.4 * s]);
      // Angry brow, but still a friendly cartoon face.
      b.box(4.6 * s, 1.2 * s, 1.2 * s, dark, [side * 3.6 * s, headY + 4.3 * s, 8.8 * s], [0, 0, -side * 0.28]);
      b.add(new THREE.ConeGeometry(1.2 * s, 3.6 * s, 4), teeth, [side * 2.8 * s, headY - 3.1 * s, 8.4 * s], [Math.PI, 0, side * 0.1]);
    }
    // Big flat nose.
    b.sphere(2.3 * s, skinShade, [0, headY - 1.2 * s, 9.4 * s], [1, 0.8, 0.8]);

    if (hood) {
      b.cone(11 * s, 14 * s, leather, [0, headY + 5 * s, 0.2], 7);
      b.box(15 * s, 4 * s, 4 * s, leather, [0, headY - 3.6 * s, 5.4 * s]);
      b.box(9 * s, 2.4 * s, 1 * s, dark, [0, headY - 3.4 * s, 7.6 * s]);
    } else {
      b.add(new THREE.SphereGeometry(10.2 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), iron, [0, headY + 2.4 * s, 0.6], [1.03, 1, 1]);
      b.box(3 * s, 7 * s, 1.4 * s, iron, [0, headY - 2 * s, 9.6 * s]);
      b.box(20 * s, 1.6 * s, 2.4 * s, metal, [0, headY + 1.6 * s, 8.4 * s]);
    }
    if (bulky) {
      for (const side of [-1, 1]) {
        b.add(new THREE.ConeGeometry(2.2 * s, 9 * s, 5), bone, [side * 8.4 * s, headY + 7 * s, 0], [0, 0, -side * 0.55]);
      }
      b.box(4 * s, 3 * s, 2 * s, bone, [0, headY + 9 * s, 0.4]);
    }

    // A small axe and a round shield: silhouette, not detail noise.
    b.add(new THREE.CylinderGeometry(1.3 * s, 1.5 * s, 20 * s, 6), wood, [14 * s, bodyY + 2 * s, 2], [0, 0, -0.35]);
    b.box(2 * s, 9 * s, 1.6 * s, iron, [17.6 * s, bodyY + 9 * s, 2], [0, 0, -0.35]);
    b.add(new THREE.ConeGeometry(1.4 * s, 4 * s, 4), iron, [16.4 * s, bodyY + 14.4 * s, 2], [0, 0, 0.2]);
    b.add(new THREE.CylinderGeometry(7 * s, 7 * s, 1.3 * s, 14), leather, [-13.4 * s, bodyY - 1 * s, 3], [Math.PI / 2, 0, 0.1]);
    b.add(new THREE.TorusGeometry(6.8 * s, 0.8 * s, 4, 16), iron, [-13.4 * s, bodyY - 1 * s, 3.8], [0, 0, 0.1]);
    b.sphere(2.4 * s, metal, [-13.4 * s, bodyY - 1 * s, 4.4 * s]);
  };
  switch (art) {
    case 'bandit':
      humanoid(40, false, true, true);
      // A stolen soldier's belt and a loot sack break up the repeated horde.
      b.box(3.2, 7, 4, cloth, [10.8, 18, -7], [0, 0, 0.2]);
      b.add(new THREE.TorusGeometry(5.4, 0.5, 4, 12), metal, [0, 26, 8.3], [0, 0, 0.1]);
      break;
    case 'pillard':
      humanoid(38, false, false, true);
      b.box(4, 5, 3, leather, [-10, 18, 6], [0, 0, -0.2]);
      b.box(3, 4, 2.5, leather, [9, 17, 6], [0, 0, 0.2]);
      break;
    case 'goblin':
      humanoid(34, false, false, true);
      for (const side of [-1, 1]) {
        b.add(new THREE.ConeGeometry(2.6, 11, 5), skinShade, [side * 7.2, 40, 2], [0, 0, -side * 1.25]);
      }
      b.add(new THREE.TorusGeometry(8, 0.7, 4, 14, Math.PI), wood, [0, 32, -6], [0, Math.PI / 2, 0]);
      b.add(new THREE.CylinderGeometry(0.18, 0.18, 15, 3), bone, [0, 32, -6.5]);
      break;
    case 'orc':
      humanoid(44, true, true, false);
      for (const x of [-2.8, 0, 2.8]) b.add(new THREE.ConeGeometry(0.8, 5, 4), iron, [x, 48, 1]);
      b.box(4, 9, 3, leather, [0, 24, -8], [0.1, 0, 0]);
      break;
    case 'wolf':
      b.add(new THREE.CapsuleGeometry(6.5, 14, 5, 10), cloth, [0, 12, 0], [Math.PI / 2, 0, 0]);
      b.add(new THREE.SphereGeometry(6.5, 16, 12), skin, [0, 14, 14], undefined, [1, 1, 1.2]);
      b.add(new THREE.CapsuleGeometry(3.4, 5, 4, 8), skin, [0, 13, 21], [Math.PI / 2, 0, 0]);
      b.add(new THREE.BoxGeometry(2, 2, 1.2), eyes, [-2.2, 15, 25.5]);
      b.add(new THREE.BoxGeometry(2, 2, 1.2), eyes, [2.2, 15, 25.5]);
      b.add(new THREE.BoxGeometry(6, 1.5, 2), bone, [0, 10, 25]);
      for (const x of [-6, 6]) for (const z of [-7, 7]) b.add(new THREE.CapsuleGeometry(1.7, 9, 4, 6), dark, [x, 6, z]);
      b.add(new THREE.CapsuleGeometry(1.8, 12, 4, 6), skin, [0, 17, -18], [0.75, 0, 0]);
      break;
    case 'spider':
      b.add(new THREE.SphereGeometry(8, 16, 10), dark, [0, 11, 0], undefined, [1.1, 0.8, 1.3]);
      b.add(new THREE.SphereGeometry(4.4, 14, 10), skin, [0, 11, 10]);
      for (const x of [-3, 3]) b.add(new THREE.BoxGeometry(1.8, 1.8, 1.2), eyes, [x, 13, 13.5]);
      for (let i = 0; i < 4; i++) for (const side of [-1, 1]) {
        b.add(new THREE.CylinderGeometry(1.1, 1.3, 20, 6), dark, [side * (9 + i * 1.5), 8, -5 + i * 5], [0.7, side * 0.55, side * (0.45 + i * 0.1)]);
      }
      b.add(new THREE.SphereGeometry(4, 12, 8), cloth, [0, 14, -9], undefined, [0.8, 0.8, 1]);
      break;
    case 'toad':
      b.sphere(12, skin, [0, 10, 0], [1.1, 0.85, 1]);
      b.sphere(8, skin, [0, 13, 8], [1, 0.8, 1]);
      b.sphere(2, eyes, [-3, 15, 13]);
      b.sphere(2, eyes, [3, 15, 13]);
      for (const side of [-1, 1]) b.sphere(5, cloth, [side * 11, 5, -1], [0.8, 0.8, 1.3]);
      break;
    case 'catapult':
    case 'ram':
      b.box(30, 5, 17, dark, [0, 9, 0]);
      for (const x of [-11, 11]) for (const z of [-8, 8]) b.add(new THREE.CylinderGeometry(5, 5, 2, 10), dark, [x, 8, z], [Math.PI / 2, 0, 0]);
      b.box(4, 25, 4, metal, [-11, 18, 0]);
      b.box(4, 25, 4, metal, [11, 18, 0]);
      b.box(26, 3, 4, cloth, [0, 27, 0], [0, 0, art === 'catapult' ? -0.5 : 0.1]);
      if (art === 'ram') b.box(28, 8, 8, metal, [0, 18, 0]);
      else b.box(12, 8, 9, cloth, [-15, 23, 0]);
      break;
    case 'griffin':
      b.box(12, 10, 19, skin, [0, 18, 0]);
      b.sphere(5, skin, [0, 22, 12]);
      b.box(7, 2, 4, metal, [0, 21, 17]);
      for (const side of [-1, 1]) {
        b.box(22, 1.5, 9, cloth, [side * 13, 21, 0], [0, 0, side * 0.35]);
      }
      b.box(3, 13, 3, dark, [0, 8, -5]);
      b.box(2, 2, 10, skin, [0, 17, -14], [0.4, 0, 0]);
      break;
    case 'wraith': {
      // A tattered cloak, not a white capsule: the far silhouette needs
      // shoulders, raised sleeves and a ragged hem to read as a ghost.
      const cloak = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
      b.cylinder(8, 2.5, 24, cloak, [0, 18, 0], 8);
      for (const [x, y, h] of [[-4.6, 4, 9], [0, 3, 12], [4.6, 4, 8]]) {
        b.add(new THREE.ConeGeometry(2.6, h, 5), cloak, [x, y, 0], [Math.PI, 0, 0]);
      }
      b.box(15, 3, 7, dark, [0, 29, 0]);
      for (const side of [-1, 1]) b.box(3, 12, 3, dark, [side * 9.5, 23, 1], [0, 0, side * 0.55]);
      b.sphere(5.5, dark, [0, 34, 0]);
      b.add(new THREE.ConeGeometry(7, 9, 7), dark, [0, 37.5, -0.5]);
      b.sphere(1.8, eyes, [-2, 35.2, 5.2]);
      b.sphere(1.8, eyes, [2, 35.2, 5.2]);
      b.box(4, 2, 2, cloth, [0, 31, 3]);
      break;
    }
    case 'dragon':
      b.box(20, 14, 30, skin, [0, 22, 0]);
      b.box(14, 10, 16, skin, [0, 28, 18], [0.25, 0, 0]);
      b.box(9, 6, 13, skin, [0, 30, 28]);
      for (const x of [-3, 3]) b.sphere(2, eyes, [x, 34, 32]);
      for (const side of [-1, 1]) {
        b.box(3, 24, 9, cloth, [side * 18, 31, 0], [0, 0, side * -0.7]);
        b.box(3, 16, 7, cloth, [side * 27, 37, 4], [0, 0, side * -0.4]);
      }
      for (const side of [-1, 1]) for (const z of [-10, 8]) b.box(5, 8, 5, dark, [side * 7, 10, z]);
      b.box(6, 5, 20, skin, [0, 20, -24], [0.2, 0, 0]);
      b.box(8, 3, 4, bone, [0, 40, 30]);
      break;
    case 'chief':
    case 'warlord':
      humanoid(48, true, true, false);
      b.box(3, 10, 3, bone, [-7, 50, 2], [0, 0, 0.42]);
      b.box(3, 10, 3, bone, [7, 50, 2], [0, 0, -0.42]);
      b.box(14, 2.5, 3, MAT.gold, [0, 48, 2]);
      b.box(22, 4, 2, metal, [0, 27, 8]);
      break;
    case 'ogre':
    case 'troll':
    case 'yeti':
      humanoid(46, true, false);
      b.box(3.5, 18, 3.5, wood, [12, 24, 2], [0, 0, 0.15]);
      b.box(5, 5, 5, skin, [12, 34, 2]);
      if (art === 'yeti') {
        // A snowball with a head reads as a boulder. Horns, long furred arms
        // and wide hands make the far yeti a creature at a glance.
        const fur = new THREE.MeshStandardMaterial({ color: 0xe4e6df, roughness: 1 });
        b.sphere(13, fur, [0, 22, 0], [1.15, 1.15, 0.9]);
        for (const side of [-1, 1]) {
          b.add(new THREE.ConeGeometry(2.2, 9, 5), bone, [side * 8, 70, 0], [0, 0, -side * 0.55]);
          b.box(4, 18, 5, fur, [side * 15, 25, 1], [0, 0, side * 0.3]);
          b.sphere(4, fur, [side * 17, 16, 2]);
        }
      }
      break;
    case 'lich':
    case 'necromancer':
      humanoid(40, false, false, true);
      b.cone(6, 13, cloth, [0, 48, -1], 8);
      b.cylinder(1, 1.3, 44, dark, [-10, 20, 3], 5);
      b.sphere(3.4, eyes, [-10, 46, 3]);
      b.add(new THREE.TorusGeometry(7, 0.7, 4, 16), metal, [0, 40, 0], [Math.PI / 2, 0, 0]);
      break;
    case 'skeleton': {
      // No flesh under the bones: the old skeleton drew a complete humanoid
      // first, which made its ribcage look like a torn costume.
      for (const side of [-1, 1]) {
        b.cylinder(1.5, 2.1, 12, bone, [side * 4.4, 7, 0], 5);
        b.box(4.4, 2, 6.4, bone, [side * 4.4, 1.5, 1.2]);
        b.cylinder(1.2, 1.4, 10, bone, [side * 5.4, 17, 1], 5);
        b.add(new THREE.CapsuleGeometry(1.3, 9, 4, 6), bone, [side * 8.7, 25, 3], [-0.3, 0, side * 0.42]);
        b.sphere(2.4, bone, [side * 10, 19, 6]);
        b.box(1.1, 5, 1.1, bone, [side * 10.5, 16, 6.4], [0, 0, side * 0.2]);
      }
      b.box(4, 10, 4, bone, [0, 15, -1]);
      b.box(12, 2.2, 4, bone, [0, 20, -1]);
      for (let i = 0; i < 4; i++) b.box(11 - i * 1.6, 1.5, 7 + (i % 2) * 1.5, bone, [0, 26 - i * 3, 0]);
      b.cylinder(3, 4.4, 5, bone, [0, 31, -0.5], 6);
      b.sphere(6, bone, [0, 41, 1.5]);
      b.box(8, 2.4, 3.2, bone, [0, 36.8, 4.8]);
      b.box(6, 2.8, 3, dark, [0, 39, 6.6]);
      for (const side of [-1, 1]) b.box(1.8, 1.1, 0.7, eyes, [side * 2.2, 41, 7.1]);
      b.add(new THREE.CylinderGeometry(0.8, 1, 24, 5), wood, [10, 25, 5], [0.1, 0, -0.2]);
      b.box(7, 1.4, 1.2, iron, [12, 36, 5], [0, 0, -0.2]);
      break;
    }
    case 'blackknight':
      humanoid(44, false, true, false);
      b.sphere(7.4, iron, [0, 42, 1.6], [1, 1.04, 0.95]);
      b.box(12, 2.2, 2, dark, [0, 43, 6.6]);
      b.box(2.2, 1.2, 1, eyes, [-2.2, 43.3, 7.2]);
      b.box(2.2, 1.2, 1, eyes, [2.2, 43.3, 7.2]);
      b.box(15, 18, 9, iron, [0, 25, 0]);
      b.box(20, 3, 3, metal, [0, 23, 6]);
      break;
    default:
      humanoid(boss ? 48 : 42, !!boss);
      if (boss) {
        b.box(3, 12, 3, bone, [-7, 49, 1], [0, 0, 0.4]);
        b.box(3, 12, 3, bone, [7, 49, 1], [0, 0, -0.4]);
        b.box(16, 3, 3, metal, [0, 30, 7]);
      }
  }
  return b;
}

/**
 * One flat-shaded, vertex-coloured mesh for the distant horde.
 *
 * The old far crowd reused the human body's atlas material on a merged
 * silhouette that had primitive UVs: almost every fragment sampled the empty
 * black corner of the atlas, which is why most enemies arrived as a coarse
 * black shape. Painting each primitive's colour into the vertices removes the
 * texture from the equation. Each archetype keeps its own silhouette (wolves,
 * spiders, toads, winged beasts, siege engines, humanoids), so a far bandit
 * no longer looks like a far troll.
 */
export function enemySilhouette(art: string, color: number, accent: number, boss: boolean): THREE.BufferGeometry {
  const group = enemyBuilder(art, color, accent, boss).build(false, false);
  group.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  group.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const source = child.geometry;
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    geometry.applyMatrix4(child.matrixWorld);
    const vertices = geometry.getAttribute('position').count;
    if (!geometry.getAttribute('uv')) {
      geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vertices * 2), 2));
    }
    const material = (Array.isArray(child.material) ? child.material[0] : child.material) as THREE.MeshStandardMaterial;
    const tint = material.color ?? new THREE.Color(0xffffff);
    const colors = new Float32Array(vertices * 3);
    for (let i = 0; i < vertices; i++) {
      colors[i * 3] = tint.r;
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    // Only the streams the shared material reads may survive the merge.
    for (const name of Object.keys(geometry.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(name)) geometry.deleteAttribute(name);
    }
    parts.push(geometry);
  });
  const merged = mergeGeometries(parts, false);
  const geometry = merged ?? new THREE.BoxGeometry(0.6, 1, 0.4);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (box) {
    const height = Math.max(0.001, box.max.y - box.min.y);
    const k = 1 / height;
    geometry.scale(k, k, k);
    geometry.computeBoundingBox();
    const fitted = geometry.boundingBox!;
    // Feet on y = 0, body centred on the origin: every archetype is then one
    // unit tall and the caller supplies the real world height.
    geometry.translate(-(fitted.min.x + fitted.max.x) / 2, -fitted.min.y, -(fitted.min.z + fitted.max.z) / 2);
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export class EnemyViews {
  scene: THREE.Scene;
  archetypes = new Map<string, EnemyArchetype>();
  private shadows: THREE.InstancedMesh;
  private lastShadowCount = -1;
  private time = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const shadowMat = new THREE.MeshBasicMaterial({
      map: makeBlobTexture(),
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      color: 0x140f0a,
    });
    this.shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), shadowMat, 360);
    this.shadows.frustumCulled = false;
    this.shadows.renderOrder = 3;
    this.shadows.count = 0;
    this.scene.add(this.shadows);
  }

  private getArchetype(enemy: Enemy): EnemyArchetype {
    const id = enemy.def.id;
    let a = this.archetypes.get(id);
    if (a) return a;
    const color = new THREE.Color(enemy.def.color).getHex();
    const accent = new THREE.Color(enemy.def.accent).getHex();
    const builder = enemyBuilder(enemy.def.art, color, accent, !!enemy.def.boss);
    const group = builder.build();
    const capacity = 360;
    const meshes: THREE.InstancedMesh[] = [];
    group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const im = new THREE.InstancedMesh(child.geometry, child.material, capacity);
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.castShadow = true;
        im.receiveShadow = true;
        im.frustumCulled = false;
        im.count = 0;
        this.scene.add(im);
        meshes.push(im);
      }
    });
    a = { id, meshes, capacity, last: new Map(), lastCount: 0, dying: [] };
    this.archetypes.set(id, a);
    return a;
  }

  update(enemies: Enemy[], dt: number): void {
    this.time += dt;
    const byType = new Map<string, Enemy[]>();
    const alive = new Set<number>();
    for (const e of enemies) {
      if (!e.alive) continue;
      alive.add(e.id);
      let list = byType.get(e.def.id);
      if (!list) {
        list = [];
        byType.set(e.def.id, list);
      }
      list.push(e);
    }
    // Create instanced archetypes the first time each enemy type appears.
    for (const [id, list] of byType) {
      if (!this.archetypes.has(id) && list.length) this.getArchetype(list[0]);
    }
    let shadowIndex = 0;
    for (const [id, archetype] of this.archetypes) {
      const list = byType.get(id) ?? [];
      let index = 0;
      for (const e of list) {
        if (index >= archetype.capacity) break;
        const runtimeScale = Number.isFinite(e.scale) ? Math.max(0.7, Math.min(1.25, e.scale)) : 1;
        const scale = e.boss ? 1.45 : (e.def.behavior === 'tank' ? 1.15 : 1) * runtimeScale;
        const anim = Number.isFinite(e.anim) ? e.anim : 0;
        const fly = e.def.flying ? 18 + Math.sin(anim * 2.2 + e.id) * 1.2 : 0;
        // Enemies used to pogo 2.5 units at a time: a low, smooth weight shift
        // reads as marching instead of a cartoon bounce.
        const bob = e.def.flying ? Math.sin(anim * 2.2) * 1.1 : (Math.sin(anim * 6.4 + e.id) * 0.5 + 0.5) * 1.1;
        const hit = e.hitFlash > 0 ? 1 + e.hitFlash * 3 : 1;
        const atk = Number.isFinite(e.attackFlash) ? Math.max(0, Math.min(1, e.attackFlash / 0.28)) : 0;
        const facing = Number.isFinite(e.facing) ? e.facing : ((e.dir ?? 1) > 0 ? Math.PI / 2 : -Math.PI / 2);
        const lunge = atk * 2;
        dummy.position.set(e.x + Math.sin(facing) * lunge, fly + bob, e.y + Math.cos(facing) * lunge);
        dummy.rotation.set(atk * 0.12, facing, (Number.isFinite(e.slowPct) ? e.slowPct : 0) > 0 ? 0.05 : 0);
        dummy.scale.set(scale * hit, scale * (1 - (e.hitFlash > 0 ? e.hitFlash * 0.35 : 0)), scale * hit);
        dummy.updateMatrix();
        for (const im of archetype.meshes) im.setMatrixAt(index, dummy.matrix);
        archetype.last.set(e.id, { x: e.x, z: e.y, scale, facing });
        // Contact shadow: cheap, and it keeps the horde planted on the grass
        // even when the shadow map is disabled for performance.
        if (shadowIndex < 360) {
          const blob = e.boss ? 64 : Math.max(18, e.radius * 2.3) * scale;
          dummy.position.set(e.x, 1.34, e.y);
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          dummy.scale.set(blob, blob, 1);
          dummy.updateMatrix();
          this.shadows.setMatrixAt(shadowIndex, dummy.matrix);
          shadowIndex++;
        }
        index++;
      }
      // Keep short death reactions alive by animating the last known transform.
      for (let d = archetype.dying.length - 1; d >= 0; d--) {
        const dying = archetype.dying[d];
        dying.t -= dt;
        if (dying.t <= 0) {
          archetype.dying.splice(d, 1);
          continue;
        }
        if (index >= archetype.capacity) continue;
        const p = 1 - dying.t / 0.55;
        dummy.position.set(dying.x + p * 4, 1 + Math.sin(p * Math.PI) * 2.2, dying.z);
        dummy.rotation.set(0, dying.facing, Math.PI / 2 * Math.min(1, p * 1.6));
        const s = dying.scale * (1 - p * 0.35);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        for (const im of archetype.meshes) im.setMatrixAt(index, dummy.matrix);
        index++;
      }
      // Any id that disappeared this frame gets the short fall reaction.
      // Doing it per archetype keeps this O(enemies) instead of O(n²).
      for (const [id, last] of archetype.last) {
        if (alive.has(id)) continue;
        archetype.dying.push({ x: last.x, z: last.z, scale: last.scale, t: 0.55, facing: last.facing });
        archetype.last.delete(id);
      }
      if (index > 0 || archetype.lastCount > 0) {
        for (const im of archetype.meshes) {
          im.count = index;
          im.instanceMatrix.needsUpdate = true;
        }
      }
      archetype.lastCount = index;
    }
    if (shadowIndex !== this.lastShadowCount) {
      this.lastShadowCount = shadowIndex;
      this.shadows.count = shadowIndex;
      this.shadows.instanceMatrix.needsUpdate = true;
    } else if (shadowIndex > 0) {
      this.shadows.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.scene.remove(this.shadows);
    this.shadows.dispose();
    for (const a of this.archetypes.values()) {
      for (const im of a.meshes) {
        this.scene.remove(im);
        im.dispose();
      }
    }
    this.archetypes.clear();
  }
}

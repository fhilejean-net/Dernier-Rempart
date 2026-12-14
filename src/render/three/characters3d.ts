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
  /** A tapered bone between two world points: legs, necks, wing arms. */
  const limb = (from: [number, number, number], to: [number, number, number], r: number, material: THREE.Material, taper = 0.72): void => {
    const a = new THREE.Vector3(...from);
    const c = new THREE.Vector3(...to);
    const dir = c.clone().sub(a);
    const len = Math.max(0.01, dir.length());
    const mid = a.clone().add(c).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const e = new THREE.Euler().setFromQuaternion(q);
    b.add(new THREE.CylinderGeometry(r * taper, r, len, 6), material, [mid.x, mid.y, mid.z], [e.x, e.y, e.z]);
  };
  /** One flat triangle, for wings, fins and torn cloth. */
  const panel = (points: [number, number, number][], material: THREE.Material): void => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    // Every primitive in a material group must carry the same attributes, or
    // mergeGeometries drops the whole group: the wing membranes vanished.
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(points.length * 2), 2));
    geometry.computeVertexNormals();
    b.add(geometry, material);
  };
  const humanoid = (h = 42, bulky = false, armored = true, hood = false, headScale = 1): void => {
    const s = (bulky ? 1.28 : 1) * (h / 42);
    const headR = 9.6 * s * headScale;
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
      humanoid(38, false, true, true);
      // A stolen soldier's belt and a loot sack break up the repeated horde.
      b.box(3.2, 7, 4, cloth, [10.8, 18, -7], [0, 0, 0.2]);
      b.add(new THREE.TorusGeometry(5.4, 0.5, 4, 12), metal, [0, 26, 8.3], [0, 0, 0.1]);
      b.box(13, 4, 2, metal, [0, 30, 8.4], [0, 0, 0.08]);
      break;
    case 'pillard':
      humanoid(34, false, false, true);
      b.box(4, 5, 3, leather, [-10, 18, 6], [0, 0, -0.2]);
      b.box(3, 4, 2.5, leather, [9, 17, 6], [0, 0, 0.2]);
      // Two short blades and a light step: a raider, not a bandit.
      for (const side of [-1, 1]) {
        b.box(1.2, 8, 1, iron, [side * 12, 15, 6], [0, 0, side * 0.2]);
      }
      b.box(5, 6, 3, cloth, [0, 24, -8.5], [0.2, 0, 0]);
      break;
    case 'goblin':
      humanoid(30, false, false, true, 1.32);
      for (const side of [-1, 1]) {
        b.add(new THREE.ConeGeometry(3.4, 15, 5), skin, [side * 8.4, 36, 2], [0, 0, -side * 1.3]);
      }
      // Feather crest and a bone necklace.
      for (const [x, tilt] of [[-2.2, 0.5], [0, 0], [2.2, -0.5]]) {
        b.add(new THREE.ConeGeometry(0.9, 7, 4), metal, [x, 46, -1], [0.4, 0, tilt]);
      }
      for (const x of [-4, -1.4, 1.4, 4]) b.add(new THREE.SphereGeometry(0.75, 6, 5), bone, [x, 28.5, 8.6]);
      b.add(new THREE.TorusGeometry(8, 0.7, 4, 14, Math.PI), wood, [0, 30, -7], [0, Math.PI / 2, 0]);
      b.add(new THREE.CylinderGeometry(0.18, 0.18, 15, 3), bone, [0, 30, -7.5]);
      break;
    case 'orc':
      humanoid(46, true, true, false, 1.12);
      for (const x of [-2.8, 0, 2.8]) b.add(new THREE.ConeGeometry(0.8, 5, 4), iron, [x, 50, 1]);
      b.box(4, 9, 3, leather, [0, 24, -8], [0.1, 0, 0]);
      // Topknot, tusks and spiked pauldrons.
      b.add(new THREE.CylinderGeometry(1.6, 1, 10, 5), dark, [0, 55, -3], [0.4, 0, 0]);
      for (const side of [-1, 1]) {
        for (const d of [-0.35, 0.35]) b.add(new THREE.ConeGeometry(0.6, 4.4, 4), bone, [side * 3.2 + d * 5, 40, 8.4], [0, 0, d]);
        b.add(new THREE.ConeGeometry(1.5, 7, 5), iron, [side * 12.6, 34, 0], [0, 0, -side * 0.9]);
      }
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
    case 'spider': {
      const hide = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.4), roughness: 0.92 });
      const mark = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.55, emissive: accent, emissiveIntensity: 0.32 });
      // Two body masses: a fat abdomen behind, a low cephalothorax in front.
      b.add(new THREE.SphereGeometry(8.4, 12, 9), hide, [0, 13, -9], undefined, [1, 0.92, 1.2]);
      b.add(new THREE.SphereGeometry(5.2, 11, 8), hide, [0, 11, 0.5], undefined, [1.05, 0.86, 1]);
      b.add(new THREE.SphereGeometry(3, 9, 7), hide, [0, 10.6, 5.8]);
      // Painted hourglass on the abdomen: two flat triangles, read from above.
      panel([[-3.4, 21.8, -5.5], [3.4, 21.8, -5.5], [0, 21.8, -9.8]], mark);
      panel([[0, 21.8, -9.8], [3.4, 21.8, -14.1], [-3.4, 21.8, -14.1]], mark);
      // Bristles and spinnerets break the round black mass.
      b.add(new THREE.ConeGeometry(1, 3.4, 4), hide, [-4, 20, -14], [0.3, 0, 0.25]);
      b.add(new THREE.ConeGeometry(1, 3.4, 4), hide, [4, 20, -14], [0.3, 0, -0.25]);
      b.add(new THREE.ConeGeometry(0.9, 3, 4), hide, [0, 21.6, -4], [0.4, 0, 0]);
      for (const x of [-1.4, 0, 1.4]) b.add(new THREE.ConeGeometry(0.4, 2.2, 4), skin, [x, 12.4, -19.4], [1.2, 0, 0]);
      // Eight jointed legs: pale knee bands and hairs make the joints legible.
      const row = [5.4, 2.2, -2.2, -6.4];
      for (let i = 0; i < 4; i++) for (const side of [-1, 1]) {
        const base: [number, number, number] = [side * 3.4, 12, row[i]];
        const knee: [number, number, number] = [side * (11.5 + i * 1.1), 19.5 - i * 0.4, row[i] + (i < 2 ? 2.4 : -2)];
        const foot: [number, number, number] = [side * (15 + i * 1.7), 0.8, row[i] + (i < 2 ? 6.6 : -6.6)];
        limb(base, knee, 1.8, hide);
        b.add(new THREE.SphereGeometry(2, 8, 6), skin, knee);
        limb(knee, foot, 1.2, hide, 0.5);
        b.sphere(1.1, hide, [side * (17 + i * 1.5), 0.7, row[i] + (i < 2 ? 8.8 : -8.8)], [1.3, 0.6, 1.5]);
        for (const [dx, dy, dz] of [[1.2, 1.4, 0.6], [-0.8, 1.8, -0.4]]) {
          b.add(new THREE.ConeGeometry(0.26, 2.6, 4), skin, [knee[0] + dx * side, knee[1] + dy, knee[2] + dz], [0.4, 0, side * 0.7]);
        }
      }
      // Eight eyes in two rows, dark mouth, fangs and pedipalps.
      for (const side of [-1, 1]) {
        b.add(new THREE.SphereGeometry(1.4, 8, 6), eyes, [side * 1.5, 12.2, 8.6]);
        b.add(new THREE.SphereGeometry(0.7, 6, 5), eyes, [side * 2.9, 13.8, 7.4]);
        b.add(new THREE.SphereGeometry(0.7, 6, 5), eyes, [side * 2.6, 10.8, 7.8]);
        b.add(new THREE.ConeGeometry(1, 4.2, 5), mark, [side * 1.3, 7.8, 7.2], [Math.PI, 0, 0]);
        limb([side * 2.4, 9.4, 6.4], [side * 4.4, 5, 9.6], 0.8, hide);
        b.add(new THREE.ConeGeometry(0.5, 2.4, 4), skin, [side * 4.6, 4.6, 10.2], [Math.PI / 2, 0, 0]);
      }
      b.sphere(1.8, dark, [0, 9.6, 7.4], [1.3, 0.5, 0.5]);
      break;
    }
    case 'toad': {
      const belly = new THREE.MeshStandardMaterial({
        color: new THREE.Color(color).lerp(new THREE.Color(0xdad2a8), 0.6),
        roughness: 0.95,
      });
      const spot = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.52), roughness: 0.95 });
      const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xefdf9d, roughness: 0.4 });
      // Squat body, wide head and a pale throat.
      b.add(new THREE.SphereGeometry(11.5, 12, 9), skin, [0, 10, -1], undefined, [1.06, 0.8, 1.16]);
      b.sphere(8.6, belly, [0, 8.2, 3.4], [0.94, 0.6, 0.95]);
      b.sphere(9.2, skin, [0, 13.4, 8], [1.16, 0.86, 1]);
      // Wide mouth that curves up at the corners, with a pale lower lip.
      b.box(6.2, 0.9, 1.6, dark, [0, 10.6, 15.4]);
      for (const side of [-1, 1]) b.box(4.8, 0.9, 1.4, dark, [side * 5.2, 11.1, 14.6], [0, side * 0.3, side * 0.1]);
      b.box(12.4, 0.7, 1.2, belly, [0, 9.8, 15.1]);
      for (const side of [-1, 1]) b.sphere(0.6, dark, [side * 2.2, 14.9, 16.3]);
      // Bulging eyes on the top of the head, with pupils and lids.
      for (const side of [-1, 1]) {
        b.add(new THREE.SphereGeometry(3.4, 10, 8), skin, [side * 5, 18.6, 9]);
        b.add(new THREE.SphereGeometry(2.5, 10, 8), eyeWhite, [side * 5, 19, 10.6]);
        b.add(new THREE.SphereGeometry(1.3, 8, 6), dark, [side * 5, 19.2, 13.2]);
        b.sphere(0.45, eyeWhite, [side * 5.45, 19.9, 13.9]);
        b.add(new THREE.SphereGeometry(3.7, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), skin, [side * 5, 19.6, 8.7]);
        b.add(new THREE.SphereGeometry(0.8, 6, 5), spot, [side * 7.6, 11.5, 13.4]);
      }
      // Warts, back bumps and two big parotoid glands behind the eyes.
      for (const [x, y, z, r] of [[-5, 17.8, -1, 0.95], [4.4, 18.2, 2, 0.8], [-2, 17.4, -6, 1.15], [6, 16.4, -4, 0.9], [-7, 15.4, 4, 1.05], [1, 19.2, -4, 0.75], [3, 15.8, -8, 0.7], [-4.4, 14.4, -8, 0.65], [7.8, 13.8, 0, 0.6], [-8, 12.6, -2, 0.55]]) {
        b.add(new THREE.SphereGeometry(r, 6, 5), spot, [x, y, z]);
      }
      for (const side of [-1, 1]) b.sphere(2.7, spot, [side * 7.8, 16.2, 6.2], [1, 0.72, 1.5]);
      for (const side of [-1, 1]) {
        // Powerful folded hind legs and long webbed feet.
        b.add(new THREE.SphereGeometry(5.8, 10, 8), skin, [side * 10.4, 7, -3], [1, 0.95, 1.3]);
        limb([side * 11, 5.8, -5], [side * 14.4, 2.4, 3], 2.6, skin);
        b.add(new THREE.SphereGeometry(2.2, 8, 6), skin, [side * 14.5, 2, 4]);
        for (let i = 0; i < 3; i++) {
          b.add(new THREE.CapsuleGeometry(0.72, 4.6, 3, 5), skin, [side * (13 + i * 1.5), 0.9, 8 + i * 0.4], [Math.PI / 2, side * 0.25, 0]);
          b.sphere(0.5, dark, [side * (13.6 + i * 1.6), 0.8, 10.4 + i * 0.4]);
        }
        // Webbing between the toes.
        b.sphere(1.2, skin, [side * 14.2, 0.7, 9.2], [2.4, 0.22, 1.5]);
        b.sphere(1.2, skin, [side * 15.6, 0.7, 9.6], [2, 0.22, 1.4]);
        limb([side * 7, 8, 7], [side * 9, 3, 12], 2.2, skin);
        b.add(new THREE.SphereGeometry(2, 8, 6), skin, [side * 9, 2, 12.5]);
        for (let i = 0; i < 3; i++) {
          b.add(new THREE.CapsuleGeometry(0.55, 2.8, 3, 5), skin, [side * (8.2 + i * 1.2), 1.4, 13.4], [Math.PI / 2, 0, 0]);
          b.sphere(0.42, dark, [side * (8.2 + i * 1.2), 1.3, 15.1]);
        }
      }
      b.sphere(5, belly, [0, 8, 12.8], [1, 0.7, 0.8]);
      break;
    }
    case 'catapult': {
      const rope = new THREE.MeshStandardMaterial({ color: 0xc8ab72, roughness: 1 });
      const iron = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.55, metalness: 0.4 });
      // Four spoked wheels on two axles.
      const wheel = (x: number, z: number): void => {
        b.add(new THREE.CylinderGeometry(5.4, 5.4, 2.2, 12), dark, [x, 7, z], [0, 0, Math.PI / 2]);
        b.add(new THREE.CylinderGeometry(1.9, 1.9, 2.8, 8), iron, [x, 7, z], [0, 0, Math.PI / 2]);
        for (let i = 0; i < 6; i++) b.box(0.7, 9.4, 0.8, wood, [x, 7, z], [i * Math.PI / 6, 0, 0]);
        b.add(new THREE.TorusGeometry(5.4, 0.45, 4, 14), iron, [x, 7, z], [0, Math.PI / 2, 0]);
      };
      for (const x of [-13.5, 13.5]) for (const z of [-10.5, 10.5]) wheel(x, z);
      b.add(new THREE.CylinderGeometry(1.1, 1.1, 26, 6), iron, [0, 7, -10.5], [0, 0, Math.PI / 2]);
      b.add(new THREE.CylinderGeometry(1.1, 1.1, 26, 6), iron, [0, 7, 10.5], [0, 0, Math.PI / 2]);
      // Long side rails and cross beams.
      for (const side of [-1, 1]) b.box(4, 3.4, 32, wood, [side * 10, 10.4, 0]);
      b.box(24, 3, 4, wood, [0, 10.4, 13]);
      b.box(24, 3, 4, wood, [0, 10.4, -13]);
      // A-frame, torsion bundle and the throwing arm.
      for (const side of [-1, 1]) {
        limb([side * 9, 11, -3], [side * 5, 30, 2], 2.5, wood);
        limb([side * 9, 11, -3], [side * 13, 25, -6], 1.8, wood);
        b.sphere(2, iron, [side * 5, 30, 2]);
      }
      b.box(24, 3, 3, wood, [0, 30, 2]);
      b.add(new THREE.CylinderGeometry(2.4, 2.4, 21, 8), rope, [0, 30, 2], [0, 0, Math.PI / 2]);
      // The arm throws diagonally: seen from the game camera, a centred arm
      // hid behind the frame and the engine read as a cart with a pole.
      limb([0, 29, 0], [13, 47, 10], 2.8, wood);
      b.box(10, 8, 10, dark, [-8, 34, -8]);
      b.box(11, 4, 11, rope, [15, 50, 12], [0.3, 0, 0]);
      limb([15, 50, 12], [0, 30, -2], 0.45, rope, 1);
      b.box(3, 3, 3, iron, [13, 47, 10]);
      // Iron fittings on the rails.
      for (const z of [-10, 0, 10]) b.box(21, 0.9, 1.3, iron, [0, 12.4, z]);
      // Plank seams on the rails.
      for (const side of [-1, 1]) for (const off of [-1.1, 1.1]) b.box(0.8, 0.5, 31, dark, [side * 10 + off, 12.2, 0]);
      // Torsion coils: two rope bundles clamped in iron collars.
      for (const side of [-1, 1]) {
        b.add(new THREE.CylinderGeometry(2.6, 2.6, 3.2, 10), rope, [side * 7, 30, 2], [0, 0, Math.PI / 2]);
        b.add(new THREE.CylinderGeometry(2.9, 2.9, 0.7, 10), iron, [side * 7, 30, 2], [0, 0, Math.PI / 2]);
      }
      // Iron bands on the throwing arm.
      limb([4.4, 35.1, 3.4], [5.3, 36.3, 4.1], 3.15, iron);
      limb([8.8, 41.2, 6.8], [9.7, 42.4, 7.5], 3.1, iron);
      // Sling cup: floor, two walls, a stone, and the release rope.
      b.box(10, 2.2, 10, wood, [15, 51, 12], [0.3, 0, 0]);
      for (const side of [-1, 1]) b.box(2, 5, 9.4, wood, [15 + side * 5, 53.4, 12], [0.3, 0, 0]);
      b.sphere(3.4, iron, [15, 54.2, 11.6]);
      limb([15, 51, 12], [9, 41.6, 7], 0.4, rope, 1);
      // Winch and crank at the rear of the frame.
      b.add(new THREE.CylinderGeometry(2.6, 2.6, 20, 8), wood, [0, 15, -17], [0, 0, Math.PI / 2]);
      for (const side of [-1, 1]) b.add(new THREE.CylinderGeometry(3.1, 3.1, 0.8, 8), iron, [side * 8.4, 15, -17], [0, 0, Math.PI / 2]);
      b.box(1, 6, 1, iron, [11, 17.6, -17]);
      b.box(4, 1, 1, wood, [13, 20, -17]);
      limb([0, 22, -15], [0, 28.4, -4], 0.42, rope, 1);
      break;
    }
    case 'ram': {
      const rope = new THREE.MeshStandardMaterial({ color: 0xc8ab72, roughness: 1 });
      const iron = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.55, metalness: 0.4 });
      // The engine used to be one near-black mass in the sun's rake. Lighter
      // oak and a mid-steel head keep the shelter and the ram's face apart.
      const ramWood = new THREE.MeshStandardMaterial({ color: 0x6b5238, roughness: 0.88 });
      const ramSteel = new THREE.MeshStandardMaterial({ color: 0x8b939c, roughness: 0.5, metalness: 0.35 });
      const ramBanner = new THREE.MeshStandardMaterial({ color: 0x8c2f2a, roughness: 0.95, side: THREE.DoubleSide });
      const wheel = (x: number, z: number): void => {
        b.add(new THREE.CylinderGeometry(5, 5, 2.2, 12), dark, [x, 7, z], [0, 0, Math.PI / 2]);
        b.add(new THREE.CylinderGeometry(1.8, 1.8, 2.8, 8), iron, [x, 7, z], [0, 0, Math.PI / 2]);
        for (let i = 0; i < 6; i++) b.box(0.7, 8.6, 0.8, wood, [x, 7, z], [i * Math.PI / 6, 0, 0]);
        b.add(new THREE.TorusGeometry(5, 0.42, 4, 14), iron, [x, 7, z], [0, Math.PI / 2, 0]);
      };
      for (const x of [-12.5, 12.5]) for (const z of [-10, 10]) wheel(x, z);
      // Chassis and four posts.
      for (const side of [-1, 1]) b.box(4, 3.4, 32, ramWood, [side * 9.5, 10.4, 0]);
      for (const x of [-9.5, 9.5]) for (const z of [-12, 12]) b.box(3, 24, 3, ramWood, [x, 22, z]);
      b.box(23, 2.6, 3, ramWood, [0, 33, -12]);
      b.box(23, 2.6, 3, ramWood, [0, 33, 12]);
      // Shorter pitched roof, so the ram log and its head clearly stick out.
      // Solid slabs with raised battens read as planks without loose boards.
      for (const side of [-1, 1]) {
        b.box(12, 2, 28, ramWood, [side * 6, 38, 0], [0, 0, -side * 0.5]);
        for (const off of [-3.4, 0, 3.4]) {
          b.box(0.7, 0.8, 28, dark, [side * (6 + off * 0.46), 39.1 + off * 0.5, 0], [0, 0, -side * 0.5]);
        }
      }
      // Gable boards close the open ends of the roof.
      for (const z of [-14.1, 14.1]) {
        b.box(3, 1.2, 3, ramWood, [0, 43.4, z], [0, 0, -0.5]);
        b.box(3, 1.2, 3, ramWood, [0, 43.4, z], [0, 0, 0.5]);
      }
      b.box(3, 3.4, 28, ramSteel, [0, 43, 0]);
      b.box(1, 12, 6, cloth, [14, 36, -8]);
      // A hanging war banner under the front gable: a single warm accent so
      // the shelter does not read as a plain shed at game distance.
      b.box(12, 7, 0.5, ramBanner, [0, 40.2, 14.35], [0.1, 0, 0]);
      b.box(12.4, 1.2, 0.7, ramSteel, [0, 43.6, 14.5], [0.1, 0, 0]);
      // Hanging shield and a coil of rope on the frame.
      b.add(new THREE.CylinderGeometry(6.4, 6.4, 1.1, 14), ramWood, [-13, 30, 6], [0, 0, Math.PI / 2 - 0.15]);
      b.add(new THREE.TorusGeometry(6.2, 0.7, 4, 16), ramSteel, [-13.8, 30, 6], [0, Math.PI / 2, 0]);
      b.sphere(2.2, metal, [-13.6, 30, 6]);
      b.add(new THREE.TorusGeometry(4.4, 0.9, 4, 12), rope, [10, 16, -12], [Math.PI / 2, 0, 0]);
      // Suspended ram log: it must stick out past the roof, or the engine reads
      // as a plain shed on wheels.
      b.add(new THREE.CylinderGeometry(4.8, 4.8, 46, 10), ramWood, [0, 18, 8], [Math.PI / 2, 0, 0]);
      b.add(new THREE.CylinderGeometry(5.6, 5.6, 6, 10), ramSteel, [0, 18, 31], [Math.PI / 2, 0, 0]);
      // Blocky steel ram head with curled horns, ears and a wool tuft. Dark
      // sockets behind the glowing eyes give the face a readable outline.
      b.box(9, 9, 10, ramSteel, [0, 18, 37]);
      b.box(9.4, 3, 3.4, dark, [0, 22, 41.4]);
      b.box(9.4, 1.6, 1.4, ramSteel, [0, 24, 41.8]);
      b.box(5, 4, 5, dark, [0, 16, 44]);
      b.sphere(2.7, bone, [0, 23.9, 39], [1.5, 0.55, 1.2]);
      for (const side of [-1, 1]) {
        b.add(new THREE.ConeGeometry(1.8, 10, 5), ramSteel, [side * 4.8, 24, 37], [0, 0, -side * 0.95]);
        b.add(new THREE.ConeGeometry(1.2, 5, 5), ramSteel, [side * 6.4, 21.6, 41], [1.1, 0, side * 0.5]);
        b.add(new THREE.ConeGeometry(2, 4.4, 4), ramSteel, [side * 4.4, 21.4, 34], [0, 0, -side * 1.1]);
        b.add(new THREE.SphereGeometry(1.5, 7, 5), dark, [side * 2.4, 20, 41.8]);
        b.add(new THREE.SphereGeometry(1.3, 7, 5), eyes, [side * 2.4, 20, 42.4]);
      }
      for (const z of [-10, 4, 18]) {
        b.add(new THREE.CylinderGeometry(5.2, 5.2, 1.4, 10), ramSteel, [0, 17, z], [Math.PI / 2, 0, 0]);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.4;
          b.sphere(0.45, ramSteel, [Math.cos(a) * 5.1, 17 + Math.sin(a) * 5.1, z]);
        }
      }
      // Iron chains hold the log; the head still leads past the roof.
      for (const x of [-4.4, 4.4]) {
        for (let i = 0; i < 4; i++) {
          b.add(new THREE.TorusGeometry(0.55, 0.18, 4, 6), iron, [x, 36 - i * 3.4, 8], [Math.PI / 2, 0, 0]);
        }
        limb([x, 17, 8], [x, 33, -10], 0.3, iron, 1);
      }
      break;
    }
    case 'griffin': {
      // Explicit heraldic colours: a brown lion body, a white eagle head and
      // dark brown wings. Tinting the palette made every part the same beige.
      const feather = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.95, side: THREE.DoubleSide });
      const wing = new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.96, side: THREE.DoubleSide });
      const eagle = new THREE.MeshStandardMaterial({ color: 0xe9e3d2, roughness: 0.8 });
      const beak = new THREE.MeshStandardMaterial({ color: 0xe0a23c, roughness: 0.45 });
      // Lion body and haunches.
      b.add(new THREE.SphereGeometry(9, 12, 9), skin, [0, 22, 0], undefined, [1, 0.95, 1.9]);
      b.add(new THREE.SphereGeometry(7.4, 12, 9), skin, [0, 23, 12]);
      b.add(new THREE.SphereGeometry(8.4, 12, 9), skinShade, [0, 22, -10], undefined, [1, 0.92, 1.05]);
      // Pale chest and belly separate the lion body from the eagle head.
      b.sphere(6.2, skinShade, [0, 17, 7], [1.15, 0.7, 1.45]);
      b.sphere(4.8, feather, [0, 32, 14], [1.25, 0.85, 0.7]);
      // Four legs; the front pair ends in eagle talons.
      for (const side of [-1, 1]) for (const z of [-10, 10]) {
        limb([side * 6, 19, z], [side * 6.8, 4, z + (z > 0 ? 2 : -2)], 2.7, skin);
        b.sphere(3, skinShade, [side * 6.8, 3, z + (z > 0 ? 3 : -3)], [1.15, 0.72, 1.35]);
        for (let t = 0; t < 3; t++) {
          b.add(new THREE.ConeGeometry(0.7, 3, 4), z > 0 ? beak : skinShade, [side * (5.3 + t * 1.5), 1.7, z + (z > 0 ? 6.4 : -6.4)], [Math.PI / 2, 0, 0]);
        }
        if (z > 0) b.add(new THREE.ConeGeometry(0.6, 2.6, 4), beak, [side * 6.8, 1.8, z - 1.8], [Math.PI, 0, 0]);
      }
      // Lion mane around the neck, then the white eagle head.
      // Mane ring around the head base, in front of the white ruff.
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        b.add(new THREE.ConeGeometry(2.1, 5.6, 4), feather, [Math.cos(a) * 8.3, 33.5 + Math.sin(a) * 6.1, 13.6], [0.3, 0, a - Math.PI / 2]);
      }
      limb([0, 29, 13], [0, 36, 19], 5.2, eagle);
      b.sphere(7.2, eagle, [0, 40, 21], [0.95, 1.08, 1.25]);
      // Hooked beak angled down: visible from the front and from the side.
      b.sphere(3.6, beak, [0, 39.2, 28.6], [0.95, 1, 1.2]);
      b.add(new THREE.ConeGeometry(3.2, 10, 5), beak, [0, 37.4, 33.6], [Math.PI / 2 + 0.34, 0, 0]);
      b.add(new THREE.ConeGeometry(1.5, 4.4, 5), beak, [0, 33.4, 37.4], [2.7, 0, 0]);
      b.box(5, 1.5, 5.4, beak, [0, 35, 30.4], [0.18, 0, 0]);
      for (const side of [-1, 1]) {
        b.sphere(2.3, dark, [side * 3.4, 42.4, 27.4], [1, 1, 0.5]);
        b.sphere(1.8, eyes, [side * 3.4, 42.4, 28.4]);
        b.sphere(0.7, dark, [side * 3.4, 42.4, 29.6]);
        b.box(4.8, 1.2, 2.4, eagle, [side * 3.4, 44.4, 27.4], [0, 0, side * 0.14]);
        b.add(new THREE.ConeGeometry(1.7, 7.4, 5), eagle, [side * 3.3, 46.6, 20.6], [0.55, 0, side * 0.35]);
        b.add(new THREE.ConeGeometry(1.2, 8, 5), feather, [side * 5.8, 44, 18], [0.9, 0, side * 0.75]);
      }
      // Eagle wings as a fan of broad primaries. The old membrane lay almost
      // flat behind the arm bones, so from the game camera it read as two
      // sticks with paper scraps. The blades now stand nearly upright (a few
      // units of depth for the high view) and overlap at the root: the wing
      // keeps a full surface from the front.
      const featherLight = new THREE.MeshStandardMaterial({ color: 0x96724c, roughness: 0.95, side: THREE.DoubleSide });
      for (const side of [-1, 1]) {
        b.sphere(4.4, feather, [side * 7, 32, 2]);
        const shoulder: [number, number, number] = [side * 7, 34, 3];
        const wrist: [number, number, number] = [side * 26, 47, -1];
        const outer: [number, number, number] = [side * 43, 57, -8];
        limb(shoulder, wrist, 2.4, feather);
        limb(wrist, outer, 1.8, feather);
        b.sphere(2.2, feather, wrist);
        // Solid fan: one root at the shoulder and a scalloped trailing edge.
        // Separate pointed feathers left see-through gaps, which read as
        // splinters; the fan stays a continuous eagle-wing surface.
        const root: [number, number, number] = [side * 10, 36, 2];
        const edge: [number, number, number][] = [
          [side * 43, 57, -8],
          [side * 39, 47, -11],
          [side * 35, 39, -14],
          [side * 30, 32, -16],
          [side * 21, 29, -16],
        ];
        for (let i = 0; i < 4; i++) panel([root, edge[i], edge[i + 1]], i % 2 ? feather : featherLight);
        // Leading edge closes the top of the fan against the shoulder.
        panel([root, shoulder, edge[0]], wing);
        // Short coverts layered over the base of the fan.
        for (let i = 0; i < 3; i++) {
          const t = i / 2;
          const cRoot: [number, number, number] = [side * (7 + t * 3), 35 - t * 3, 4 - t];
          const cTip: [number, number, number] = [side * (17 + t * 6), 46 - t * 6, 1 - t * 2];
          const cLow: [number, number, number] = [side * (12 + t * 5), 36 - t * 7, 2 - t * 2];
          panel([cRoot, cTip, cLow], i % 2 ? featherLight : feather);
        }
        // A hooked thumb-claw at the wrist.
        b.add(new THREE.ConeGeometry(1, 4, 4), beak, [side * 26.6, 47.6, 0.6], [Math.PI / 2, 0, 0]);
      }
      // Tail with a tuft.
      limb([0, 21, -15], [0, 24, -25], 2.2, skin);
      limb([0, 24, -25], [0, 21, -33], 1.5, skin);
      b.add(new THREE.ConeGeometry(2.2, 5.4, 6), feather, [0, 21, -36], [Math.PI / 2, 0, 0]);
      break;
    }
    case 'wraith': {
      // A cold blue-grey robe, not black: on the night grass the old cloak
      // collapsed into one silhouette and only the eyes survived.
      const cloak = new THREE.MeshStandardMaterial({ color: 0x3b465e, roughness: 0.97, side: THREE.DoubleSide });
      const trim = new THREE.MeshStandardMaterial({ color: 0xa6bad6, roughness: 0.8, emissive: 0x3c4f70, emissiveIntensity: 0.45 });
      const voidFace = new THREE.MeshStandardMaterial({ color: 0x080a10, roughness: 1 });
      const deadBone = new THREE.MeshStandardMaterial({ color: 0xd4d0c2, roughness: 0.85 });
      // A long robe with no feet: the hem hangs over the grass.
      b.add(new THREE.ConeGeometry(10.4, 29, 10), cloak, [0, 14.5, 0]);
      b.add(new THREE.CylinderGeometry(7.2, 9.4, 7, 10), cloak, [0, 26, 0]);
      b.sphere(6.4, cloak, [0, 28.6, 0], [1.18, 0.72, 1]);
      // Tattered shoulder mantle, belt and front strips: the robe was a plain
      // cone from the front, saved only by the bone hands.
      b.add(new THREE.CylinderGeometry(8.4, 10, 5, 10), cloak, [0, 27, 0]);
      for (const side of [-1, 1]) {
        panel([[0, 30, 5], [side * 10, 28, 4], [side * 11, 16, -2]], cloak);
        panel([[0, 30, 5], [side * 11, 16, -2], [side * 3, 14, -6]], cloak);
      }
      b.add(new THREE.TorusGeometry(6.6, 0.7, 4, 14), trim, [0, 12.5, 0], [Math.PI / 2, 0, 0]);
      b.box(3.4, 2.6, 1.2, trim, [0, 12.5, 6.5]);
      for (const [x, w] of [[-5, 1.2], [0, 1.4], [5, 1.2]]) {
        panel([[x - w, 17, 4.4], [x + w, 17, 4.4], [x + w * 0.7, 4, 9.4]], trim);
      }
      // Open cowl: a back shell, a forward-facing rim, and a black face.
      b.add(new THREE.SphereGeometry(7.4, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.58), cloak, [0, 38, -2.4], [-0.2, 0, 0]);
      b.add(new THREE.ConeGeometry(2.8, 8, 6), cloak, [0, 44, -5.4], [-0.6, 0, 0]);
      for (const side of [-1, 1]) b.box(3.6, 10, 2.6, cloak, [side * 6.2, 33, 1.8], [0, 0, side * 0.16]);
      b.add(new THREE.SphereGeometry(6.2, 10, 8), voidFace, [0, 36.6, 7.8], [1, 1.08, 0.38]);
      // Pale rim arching over the void face: the black hood swallowed the
      // whole head before, so the face had no outline at all.
      b.add(new THREE.TorusGeometry(6.2, 0.34, 4, 18, Math.PI), trim, [0, 36.6, 8.5]);
      // Two distinct eyes on a wide empty face, split by a dark septum. The
      // pale hood ring sat in front of them and read as a single visor.
      for (const side of [-1, 1]) b.sphere(1.6, eyes, [side * 3.7, 37.4, 12.6]);
      b.box(1.5, 4.6, 1.2, voidFace, [0, 37.2, 13.6]);
      b.box(2.2, 0.4, 0.5, trim, [0, 33.8, 11.9]);
      // A pale rune on the chest.
      for (const [y, w] of [[24, 3.8], [27.2, 2.6]]) b.box(w, 0.8, 0.8, trim, [0, y, 9.5]);
      b.box(0.8, 4.6, 0.8, trim, [0, 25.6, 9.5]);
      // Raised sleeves and long bony fingers.
      for (const side of [-1, 1]) {
        limb([side * 8, 29.4, 1], [side * 13, 22, 4.5], 3.2, cloak);
        b.add(new THREE.SphereGeometry(2.7, 8, 6), cloak, [side * 13, 21.2, 4.5]);
        for (let f = 0; f < 4; f++) {
          const fx = side * (12 + f * 1.2);
          limb([fx, 20.6, 5], [fx + side * 0.4, 14.8 + (f % 2) * 1.2, 7.4], 0.34, deadBone, 0.85);
          b.sphere(0.45, deadBone, [fx + side * 0.4, 14.8 + (f % 2) * 1.2, 7.4]);
        }
      }
      // Ragged hem: cone tatters plus flat strips that hang below the grass line.
      for (const [x, z, long] of [[-7, 3, 8], [-3, -3, 11], [2, 5, 7], [6, -2, 10], [0, 0, 13]]) {
        b.add(new THREE.ConeGeometry(2.2, long, 4), cloak, [x, 3.4 - long / 2, z], [Math.PI, 0, 0]);
      }
      for (const [x, z, len] of [[-8.4, 3, 6], [-5, 6.4, 9], [7.8, 2.4, 7], [3.6, -7, 8]]) {
        panel([[x - 1.5, 9, z], [x + 1.5, 9, z], [x + 0.8, 9 - len, z - 1]], cloak);
        panel([[x - 1.5, 9, z], [x + 0.8, 9 - len, z - 1], [x - 0.8, 9 - len, z - 1]], cloak);
      }
      for (const [x, z, tilt] of [[-5.4, 0, 0.4], [5.4, 0, -0.4], [0, -4.6, 0]]) {
        b.add(new THREE.ConeGeometry(1.7, 6.4, 4), trim, [x, 33, z], [0, 0, tilt]);
      }
      break;
    }
    case 'dragon': {
      const membrane = new THREE.MeshStandardMaterial({ color: 0x2f5f7a, roughness: 0.92, side: THREE.DoubleSide });
      const scaleDark = new THREE.MeshStandardMaterial({ color: 0x3f6a86, roughness: 0.82 });
      const belly = new THREE.MeshStandardMaterial({ color: 0xcfe6ea, roughness: 0.8 });
      const ice = new THREE.MeshStandardMaterial({ color: 0xd9eef2, roughness: 0.5, emissive: 0x2a6a78, emissiveIntensity: 0.25 });
      // Long body, deep chest and a raised neck.
      b.add(new THREE.SphereGeometry(11, 12, 9), skin, [0, 26, -3], undefined, [1.18, 0.95, 1.7]);
      b.add(new THREE.SphereGeometry(8.4, 12, 9), skin, [0, 31, 12]);
      b.sphere(7.4, scaleDark, [0, 22, -2], [1.1, 0.8, 1.4]);
      b.sphere(4.2, belly, [0, 27, 15], [1.2, 1, 0.6]);
      // Shoulder and haunch muscles widen the body behind the wings.
      for (const side of [-1, 1]) {
        b.sphere(5.8, skin, [side * 8.4, 30, 8], [1, 0.92, 1.15]);
        b.sphere(5.4, skin, [side * 8, 24, -12], [1, 1, 1.15]);
        b.add(new THREE.ConeGeometry(1.5, 6, 5), ice, [side * 9, 34, -12], [-0.4, 0, side * 0.5]);
      }
      // Curved neck: three short segments arch forward, then the head.
      limb([0, 32, 15], [0, 37, 22], 6.4, skin, 0.9);
      limb([0, 37, 22], [0, 42, 27], 5.8, skin, 0.88);
      limb([0, 42, 27], [0, 46, 31], 5.2, skin, 0.86);
      b.sphere(6.2, skin, [0, 38, 23]);
      b.sphere(5.4, skin, [0, 43, 27.4]);
      // Pale throat plates and a row of ice spikes along the neck.
      for (let i = 0; i < 3; i++) b.box(6.4 - i, 1, 7, belly, [0, 34 + i * 4.6, 18 + i * 4.2], [0.35, 0, 0]);
      for (let i = 0; i < 3; i++) b.add(new THREE.ConeGeometry(1.2, 5.4, 4), ice, [0, 41 + i * 2.2, 18 - i * 3.2], [-0.5, 0, 0]);
      // Wedge-shaped head, long snout, lower jaw, teeth and swept horns.
      b.add(new THREE.SphereGeometry(10, 10, 8), skin, [0, 50, 34], undefined, [0.92, 0.85, 1.45]);
      b.add(new THREE.SphereGeometry(6.8, 10, 8), skin, [0, 47, 46], undefined, [0.9, 0.8, 2.1]);
      b.box(9, 2.8, 12, scaleDark, [0, 43, 45], [0.12, 0, 0]);
      b.box(8, 3, 12, skin, [0, 41.4, 44.6], [0.36, 0, 0]);
      b.add(new THREE.ConeGeometry(3.6, 8, 6), skin, [0, 48.6, 57], [Math.PI / 2, 0, 0]);
      b.sphere(1.3, dark, [0, 50.4, 58.4], [1, 1, 0.5]);
      for (const side of [-1, 1]) {
        b.sphere(1.1, dark, [side * 2.4, 49.2, 55.4], [1, 1, 0.6]);
        b.box(5.4, 1.6, 3.8, scaleDark, [side * 4.4, 53.4, 43.6], [0, 0, side * 0.22]);
        for (let t = 0; t < 5; t++) {
          b.add(new THREE.ConeGeometry(0.55, 2.8, 4), bone, [side * (1.8 + t * 1.4), 45.4, 54 - t * 2], [Math.PI, 0, 0]);
          b.add(new THREE.ConeGeometry(0.5, 2.4, 4), bone, [side * (2.2 + t * 1.4), 42.4, 53.4 - t * 2], [0, 0, 0]);
        }
        b.add(new THREE.SphereGeometry(1.5, 8, 6), eyes, [side * 4.4, 52.8, 44.2]);
        b.sphere(2.3, dark, [side * 4.5, 52.8, 42.8], [1, 1, 0.45]);
        b.add(new THREE.ConeGeometry(2.1, 18, 5), bone, [side * 4, 56, 28], [1, 0, side * 0.3]);
        b.add(new THREE.ConeGeometry(1.3, 9, 5), bone, [side * 5.6, 52, 26], [1, 0, side * 0.6]);
        b.add(new THREE.ConeGeometry(1.1, 8, 4), scaleDark, [side * 6.8, 47, 36], [1.3, 0, side * 0.9]);
      }
      b.add(new THREE.ConeGeometry(1.2, 5, 5), ice, [0, 60.5, 33], [0.25, 0, 0]);
      // Four thick legs, with knee spikes and four claws per foot.
      for (const side of [-1, 1]) for (const z of [-11, 11]) {
        b.sphere(5.6, skin, [side * 8.4, 21, z], [1.2, 1, 1.2]);
        limb([side * 8.6, 20, z], [side * 11.8, 5.6, z + (z > 0 ? 3 : -3)], 4.1, skin);
        b.add(new THREE.ConeGeometry(1.1, 4, 4), ice, [side * 10.2, 12.4, z + (z > 0 ? 1.6 : -1.6)], [0.3, 0, side * 1.2]);
        b.sphere(4.1, scaleDark, [side * 11.8, 2.6, z + (z > 0 ? 4.4 : -4.4)], [1.15, 0.7, 1.45]);
        for (let t = 0; t < 4; t++) {
          b.add(new THREE.ConeGeometry(0.65, 3.2, 4), ice, [side * (9.6 + t * 1.4), 1.5, z + (z > 0 ? 7.4 : -7.4)], [Math.PI / 2, 0, 0]);
        }
        b.add(new THREE.ConeGeometry(0.7, 3, 4), ice, [side * 12, 3.4, z + (z > 0 ? 1 : -1)], [Math.PI, 0, 0]);
      }
      // Tail with a membrane fin and ice spikes.
      limb([0, 25, -17], [0, 20, -31], 3.4, skin);
      limb([0, 20, -31], [0, 13, -43], 2.2, skin);
      b.add(new THREE.ConeGeometry(2.6, 8, 4), membrane, [0, 11, -48], [Math.PI / 2, 0, 0]);
      panel([[0, 26, -20], [0, 33, -30], [0, 18, -38]], membrane);
      panel([[0, 18, -38], [0, 33, -30], [0, 22, -47]], membrane);
      for (let i = 0; i < 5; i++) {
        b.add(new THREE.ConeGeometry(1.2 - i * 0.1, 5 - i * 0.4, 4), ice, [0, 27 - i * 2.6, -20 - i * 5], [-0.5, 0, 0]);
      }
      // Bat wings held almost level: the membrane top shows from the high
      // camera, and wide finger tips read as wings, not as a thin edge.
      for (const side of [-1, 1]) {
        // Bat wings in a tall V: the membrane sits in the XY plane, so it
        // reads from the front, not just from a top-down camera.
        const shoulder: [number, number, number] = [side * 7, 38, 2];
        const elbow: [number, number, number] = [side * 19, 44, 1];
        const wrist: [number, number, number] = [side * 30, 51, -2];
        limb(shoulder, elbow, 3.6, skin);
        limb(elbow, wrist, 3, skin);
        b.sphere(3.2, skin, elbow);
        b.sphere(2.6, skin, wrist);
        const tip1: [number, number, number] = [side * 48, 58, -8];
        const tip2: [number, number, number] = [side * 46, 48, -12];
        const tip3: [number, number, number] = [side * 38, 38, -16];
        const tip4: [number, number, number] = [side * 26, 32, -18];
        // Lighter finger bones inside the dark membrane: the wing reads as a
        // bat wing instead of a flat paddle.
        limb(wrist, tip1, 1.8, scaleDark, 0.5);
        limb(wrist, tip2, 1.6, scaleDark, 0.5);
        limb(wrist, tip3, 1.5, scaleDark, 0.5);
        limb(wrist, tip4, 1.4, scaleDark, 0.5);
        b.add(new THREE.ConeGeometry(0.9, 4, 4), ice, [side * 30.6, 51.6, -0.6], [Math.PI / 2, 0, 0]);
        panel([shoulder, wrist, tip1], membrane);
        panel([wrist, tip1, tip2], membrane);
        panel([wrist, tip2, tip3], membrane);
        panel([wrist, tip3, tip4], membrane);
        panel([shoulder, tip4, [side * 6, 33, -4] as [number, number, number]], membrane);
        panel([shoulder, wrist, tip4], membrane);
        for (let f = 0; f < 3; f++) {
          b.add(new THREE.ConeGeometry(1, 5.2, 4), ice, [side * (42 - f * 5), 52 - f * 4, -8 - f * 4], [Math.PI, 0, side * 0.5]);
        }
      }
      // Back spikes and belly plates.
      for (let i = 0; i < 7; i++) {
        b.add(new THREE.ConeGeometry(1.5 - i * 0.12, 6 - i * 0.4, 5), ice, [0, 38 - i * 2.6, 2 - i * 5.4], [-0.2, 0, 0]);
      }
      for (let i = 0; i < 5; i++) b.box(9 - i * 1.1, 1.2, 5, belly, [0, 21 + i * 3, 6 - i * 1.2]);
      break;
    }
    case 'chief':
    case 'warlord':
      humanoid(50, true, true, false, 1.05);
      b.box(3, 10, 3, bone, [-7, 52, 2], [0, 0, 0.42]);
      b.box(3, 10, 3, bone, [7, 52, 2], [0, 0, -0.42]);
      b.box(14, 2.5, 3, MAT.gold, [0, 50, 2]);
      b.box(22, 4, 2, metal, [0, 27, 8]);
      // Heavy fur mantle and a long cloak behind the shoulders.
      for (const [x, z] of [[-9, -4], [-4, -7], [0, -8], [4, -7], [9, -4]]) {
        b.sphere(4.2, cloth, [x, 38, z], [1, 0.8, 0.9]);
      }
      b.box(20, 30, 1.5, cloth, [0, 22, -11], [0.12, 0, 0]);
      for (const side of [-1, 1]) b.add(new THREE.ConeGeometry(2.2, 10, 5), bone, [side * 13, 43, 2], [0, 0, -side * 0.7]);
      break;
    case 'ogre':
    case 'troll':
    case 'yeti': {
      const big = art === 'ogre' ? 54 : art === 'troll' ? 52 : 48;
      humanoid(big, true, false, false, art === 'ogre' ? 0.92 : 1);
      b.box(3.5, 18, 3.5, wood, [14, 24, 2], [0, 0, 0.15]);
      b.box(5, 5, 5, skin, [14, 34, 2]);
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
      } else if (art === 'ogre') {
        // Huge gut, horned helm and a skull on the belt.
        b.sphere(11, skin, [0, 22, 8], [1.2, 1.1, 1]);
        for (const side of [-1, 1]) b.add(new THREE.ConeGeometry(1.8, 9, 5), bone, [side * 7, 56, 0], [0, 0, -side * 0.6]);
        b.add(new THREE.SphereGeometry(2.4, 8, 6), bone, [0, 12, 10]);
        b.add(new THREE.ConeGeometry(1.2, 3.2, 4), iron, [0, 60, 1]);
      } else {
        // Hunched back, mossy crest and tusks.
        b.sphere(9, skinShade, [0, 40, -4], [1.2, 0.9, 0.9]);
        for (const [x, y, z] of [[-4, 50, -2], [0, 53, -3], [4, 50, -2], [-6, 45, -1], [6, 45, -1]]) {
          b.add(new THREE.ConeGeometry(1.2, 7, 4), dark, [x, y, z], [0, 0, x * 0.06]);
        }
        for (const side of [-1, 1]) {
          b.add(new THREE.ConeGeometry(1.1, 5, 4), bone, [side * 4, 38, 8], [0, 0, side * 0.3]);
          b.sphere(3.6, skin, [side * 16, 18, 3]);
        }
      }
      break;
    }
    case 'lich':
    case 'necromancer': {
      humanoid(40, false, false, true);
      b.cone(6, 13, cloth, [0, 48, -1], 8);
      // Long robe from the shoulders to the grass: a spell caster, not a
      // hooded soldier with a staff.
      b.add(new THREE.ConeGeometry(11, 34, 9), cloth, [0, 17, 0]);
      b.add(new THREE.CylinderGeometry(8.4, 5.4, 8, 9), cloth, [0, 32, 0]);
      for (const side of [-1, 1]) b.add(new THREE.ConeGeometry(1.6, 6, 4), metal, [side * 6, 34, -3], [0, 0, -side * 0.5]);
      b.cylinder(1, 1.3, 44, dark, [-10, 22, 4], 5);
      b.sphere(3.4, eyes, [-10, 48, 4]);
      b.add(new THREE.TorusGeometry(7, 0.7, 4, 16), metal, [0, 40, 0], [Math.PI / 2, 0, 0]);
      break;
    }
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
      humanoid(46, true, true, false);
      b.sphere(7.4, iron, [0, 44, 1.6], [1, 1.04, 0.95]);
      b.box(12, 2.2, 2, dark, [0, 45, 6.6]);
      b.box(2.2, 1.2, 1, eyes, [-2.2, 45.3, 7.2]);
      b.box(2.2, 1.2, 1, eyes, [2.2, 45.3, 7.2]);
      // Tall great helm horns, a full cuirass and a long cloak.
      for (const side of [-1, 1]) b.add(new THREE.ConeGeometry(1.5, 13, 5), iron, [side * 6.4, 50, 1], [0, 0, -side * 0.75]);
      b.box(15, 20, 9, iron, [0, 25, 0]);
      b.box(20, 3, 3, metal, [0, 23, 6]);
      b.box(20, 30, 1.2, cloth, [0, 22, -9], [0.1, 0, 0]);
      // Tower shield and a two-handed blade.
      b.box(1.4, 20, 12, dark, [-14, 20, 3], [0, 0, 0.08]);
      b.box(1.8, 5, 8, metal, [-14, 21, 3.7], [0, 0, 0.08]);
      b.box(1.6, 30, 0.9, metal, [14, 30, 2], [0, 0, 0.12]);
      break;
    default:
      humanoid(boss ? 52 : 42, !!boss, true, false, boss ? 1.06 : 1);
      if (boss) {
        b.box(3, 12, 3, bone, [-7, 53, 1], [0, 0, 0.4]);
        b.box(3, 12, 3, bone, [7, 53, 1], [0, 0, -0.4]);
        b.box(16, 3, 3, metal, [0, 30, 7]);
        b.box(20, 32, 1.2, cloth, [0, 24, -10], [0.1, 0, 0]);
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

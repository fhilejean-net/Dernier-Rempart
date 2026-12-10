import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const asset = (path: string): string => new URL(path, document.baseURI).href;

function tex(path: string, srgb = false, repeat = 1): THREE.Texture {
  const texture = new THREE.TextureLoader().load(asset(path));
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const grassMap = tex('textures/aerial_grass_rock-diff.webp', true, 12);
const grassNormal = tex('textures/aerial_grass_rock-nor.webp', false, 12);
const grassRough = tex('textures/aerial_grass_rock-rough.webp', false, 12);
const stoneMap = tex('textures/stone_wall-diff.webp', true, 2);
const stoneNormal = tex('textures/stone_wall-nor.webp', false, 2);
const stoneRough = tex('textures/stone_wall-rough.webp', false, 2);
const woodMap = tex('textures/medieval_wood-diff.webp', true, 2);
const woodNormal = tex('textures/medieval_wood-nor.webp', false, 2);
const woodRough = tex('textures/medieval_wood-rough.webp', false, 2);
const tileMap = tex('textures/clay_roof_tiles-diff.webp', true, 2);
const tileNormal = tex('textures/clay_roof_tiles-nor.webp', false, 2);
const tileRough = tex('textures/clay_roof_tiles-rough.webp', false, 2);
const thatchMap = tex('textures/reed_roof_03-diff.webp', true, 2);
const thatchNormal = tex('textures/reed_roof_03-nor.webp', false, 2);
const thatchRough = tex('textures/reed_roof_03-rough.webp', false, 2);
const pathMap = tex('textures/cobblestone_floor_01-diff.webp', true, 3);
const pathNormal = tex('textures/cobblestone_floor_01-nor.webp', false, 3);
const pathRough = tex('textures/cobblestone_floor_01-rough.webp', false, 3);

/**
 * A clean, bright grass tile drawn in code. The photogrammetry grass texture
 * looked like moss at the game's camera distance; small blades on a saturated
 * green read as a stylised meadow instead.
 */
function makeGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#8fc066';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1100; i++) {
    const shade = i % 5;
    ctx.fillStyle = shade === 0 ? '#7fb055' : shade === 1 ? '#9ccb70' : shade === 2 ? '#88b95e' : shade === 3 ? '#a5d47a' : '#75a64c';
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    ctx.fillRect(x, y, 1.6, 2.6 + Math.random() * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(80, 80);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const grassCanvasMap = makeGrassTexture();

/**
 * One clock for every cloth material. The banners, awnings and the hero's
 * cape all read the same uniform, so a single write per frame animates the
 * whole scene at no draw-call cost.
 */
export const windUniform = { value: 0 };

/**
 * Vertex-level wind for cloth. Keeps the geometry merged and instanced (no
 * per-frame CPU work); the sway is driven by the material's world position so
 * neighbouring banners do not flap in lockstep.
 */
export function withWind(
  material: THREE.MeshStandardMaterial,
  opts: { scale?: number; max?: number; drop?: boolean } = {},
): THREE.MeshStandardMaterial {
  const scale = opts.scale ?? 0.055;
  const maxAmp = opts.max ?? 2.2;
  const heightExpr = opts.drop ? 'max(0.0, -transformed.y)' : 'max(0.0, transformed.y - 3.0)';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float windH = ${heightExpr};
        float windAmp = min(windH * ${scale.toFixed(3)}, ${maxAmp.toFixed(2)});
        float windPhase = uWindTime * 2.4 + (modelMatrix[3][0] + modelMatrix[3][2]) * 0.012 + transformed.y * 0.06 + transformed.x * 0.09;
        transformed.x += sin(windPhase) * windAmp;
        transformed.z += cos(windPhase * 0.87) * windAmp * 0.6;`,
      );
  };
  material.customProgramCacheKey = () => `wind:${heightExpr}:${scale}:${maxAmp}`;
  return material;
}

export const MAT = {
  grass: new THREE.MeshStandardMaterial({
    map: grassCanvasMap,
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0,
  }),
  path: new THREE.MeshStandardMaterial({
    map: pathMap,
    normalMap: pathNormal,
    roughnessMap: pathRough,
    roughness: 0.86,
    metalness: 0,
  }),
  dirt: new THREE.MeshStandardMaterial({ color: 0x8a6c49, roughness: 1, metalness: 0 }),
  stone: new THREE.MeshStandardMaterial({
    map: stoneMap,
    normalMap: stoneNormal,
    roughnessMap: stoneRough,
    roughness: 0.84,
    metalness: 0,
  }),
  stoneDark: new THREE.MeshStandardMaterial({ color: 0x5a564e, roughness: 0.9, metalness: 0 }),
  stoneLight: new THREE.MeshStandardMaterial({ color: 0xaaa08e, roughness: 0.9, metalness: 0 }),
  wood: new THREE.MeshStandardMaterial({
    map: woodMap,
    normalMap: woodNormal,
    roughnessMap: woodRough,
    roughness: 0.78,
    metalness: 0,
  }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x3d2b1d, roughness: 0.86, metalness: 0 }),
  plaster: new THREE.MeshStandardMaterial({ color: 0xd8c9a9, roughness: 0.95, metalness: 0 }),
  plasterWarm: new THREE.MeshStandardMaterial({ color: 0xc8ad83, roughness: 0.95, metalness: 0 }),
  thatch: new THREE.MeshStandardMaterial({
    map: thatchMap,
    normalMap: thatchNormal,
    roughnessMap: thatchRough,
    roughness: 0.95,
    metalness: 0,
  }),
  thatchDark: new THREE.MeshStandardMaterial({
    map: thatchMap,
    normalMap: thatchNormal,
    roughnessMap: thatchRough,
    color: 0x8a7448,
    roughness: 0.96,
    metalness: 0,
  }),
  tile: new THREE.MeshStandardMaterial({
    map: tileMap,
    normalMap: tileNormal,
    roughnessMap: tileRough,
    roughness: 0.76,
    metalness: 0,
  }),
  tileBlue: new THREE.MeshStandardMaterial({
    map: tileMap,
    normalMap: tileNormal,
    roughnessMap: tileRough,
    color: 0x6f8fb1,
    roughness: 0.7,
    metalness: 0.05,
  }),
  tileGold: new THREE.MeshStandardMaterial({
    map: tileMap,
    normalMap: tileNormal,
    roughnessMap: tileRough,
    color: 0xd6a743,
    roughness: 0.55,
    metalness: 0.28,
  }),
  // Without an environment map, high metalness turns gold and steel almost
  // black. Lower metalness plus a touch of emissive keeps them readable.
  metal: new THREE.MeshStandardMaterial({ color: 0x8a949e, roughness: 0.45, metalness: 0.4 }),
  ironDark: new THREE.MeshStandardMaterial({ color: 0x3a4147, roughness: 0.55, metalness: 0.35 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xffcf4f, roughness: 0.36, metalness: 0.3, emissive: 0x6b4300, emissiveIntensity: 0.22 }),
  clothRed: withWind(new THREE.MeshStandardMaterial({ color: 0x8e2f2d, roughness: 0.92 })),
  clothBlue: withWind(new THREE.MeshStandardMaterial({ color: 0x294f78, roughness: 0.92 })),
  clothGreen: withWind(new THREE.MeshStandardMaterial({ color: 0x3f6642, roughness: 0.92 })),
  clothCream: withWind(new THREE.MeshStandardMaterial({ color: 0xd7c59a, roughness: 0.95 })),
  clothPurple: withWind(new THREE.MeshStandardMaterial({ color: 0x4d3767, roughness: 0.9 })),
  water: new THREE.MeshStandardMaterial({
    color: 0x285b66,
    roughness: 0.16,
    metalness: 0.12,
    transparent: true,
    opacity: 0.9,
  }),
  window: new THREE.MeshStandardMaterial({
    color: 0xffc766,
    emissive: 0xffa63a,
    emissiveIntensity: 1.15,
    roughness: 0.5,
  }),
  fire: new THREE.MeshStandardMaterial({
    color: 0xff9a3c,
    emissive: 0xff6a18,
    emissiveIntensity: 2,
    roughness: 0.6,
  }),
  leaves: new THREE.MeshStandardMaterial({ color: 0x4d7a3d, roughness: 0.95 }),
  leavesDark: new THREE.MeshStandardMaterial({ color: 0x335a31, roughness: 0.95 }),
  leavesAutumn: new THREE.MeshStandardMaterial({ color: 0xa56a35, roughness: 0.95 }),
  leavesSnow: new THREE.MeshStandardMaterial({ color: 0xa8b6aa, roughness: 1 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x5d4430, roughness: 1 }),
  rock: new THREE.MeshStandardMaterial({ color: 0x88837a, roughness: 0.95 }),
  snow: new THREE.MeshStandardMaterial({ color: 0xc3ced1, roughness: 0.9 }),
  bone: new THREE.MeshStandardMaterial({ color: 0xd8d3bb, roughness: 0.8 }),
  skin: new THREE.MeshStandardMaterial({ color: 0xb98a63, roughness: 0.9 }),
  skinGreen: new THREE.MeshStandardMaterial({ color: 0x6f8a4e, roughness: 0.9 }),
  health: new THREE.MeshStandardMaterial({ color: 0x3c1e1e, roughness: 0.8 }),
  shadow: new THREE.MeshBasicMaterial({ color: 0x140f0b, transparent: true, opacity: 0.18, depthWrite: false }),
  ghost: new THREE.MeshStandardMaterial({
    color: 0xffd98a,
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
    roughness: 0.8,
  }),
  ring: new THREE.MeshBasicMaterial({ color: 0xffdd7a, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }),
  ringSoft: new THREE.MeshBasicMaterial({ color: 0xffdd7a, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }),
} as const;

export function markShadows(object: THREE.Object3D, cast = true, receive = true): void {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

// Merging helpers live in a DOM-free module so they can be unit-tested; see
// merge.ts for why quantized attributes must be denormalized first.
export { floatAttribute, normalizeForMerge } from './merge';

/** Collect primitives by material and merge them to keep draw calls low. */
export class GeoBuilder {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(geometry: THREE.BufferGeometry, material: THREE.Material, position?: [number, number, number], rotation?: [number, number, number], scale?: [number, number, number]): this {
    // ExtrudeGeometry (gables) is non-indexed while boxes/cylinders are indexed.
    // mergeGeometries refuses mixed groups, so normalise every primitive first.
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    const matrix = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    if (rotation) q.setFromEuler(new THREE.Euler(rotation[0], rotation[1], rotation[2]));
    matrix.compose(
      new THREE.Vector3(position?.[0] ?? 0, position?.[1] ?? 0, position?.[2] ?? 0),
      q,
      new THREE.Vector3(scale?.[0] ?? 1, scale?.[1] ?? 1, scale?.[2] ?? 1),
    );
    g.applyMatrix4(matrix);
    const list = this.parts.get(material) ?? [];
    list.push(g);
    this.parts.set(material, list);
    return this;
  }

  box(w: number, h: number, d: number, material: THREE.Material, position?: [number, number, number], rotation?: [number, number, number]): this {
    return this.add(new THREE.BoxGeometry(w, h, d), material, position, rotation);
  }

  cylinder(rTop: number, rBottom: number, h: number, material: THREE.Material, position?: [number, number, number], segments = 12): this {
    return this.add(new THREE.CylinderGeometry(rTop, rBottom, h, segments), material, position);
  }

  cone(r: number, h: number, material: THREE.Material, position?: [number, number, number], segments = 4): this {
    return this.add(new THREE.ConeGeometry(r, h, segments), material, position);
  }

  sphere(r: number, material: THREE.Material, position?: [number, number, number], scale?: [number, number, number]): this {
    return this.add(new THREE.SphereGeometry(r, 12, 8), material, position, undefined, scale);
  }

  pyramid(w: number, h: number, d: number, material: THREE.Material, position?: [number, number, number], rotationY = Math.PI / 4): this {
    return this.add(new THREE.ConeGeometry(1, 1, 4), material, position, [0, rotationY, 0], [w * 0.72, h, d * 0.72]);
  }

  gable(w: number, h: number, d: number, material: THREE.Material, position?: [number, number, number], rotateY = 0): this {
    // A real triangular prism: the ridge runs along Z, the pitch spans X.
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(w / 2, 0);
    shape.lineTo(0, h);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, steps: 1 });
    geometry.translate(0, 0, -d / 2);
    return this.add(geometry, material, position, [0, rotateY, 0]);
  }

  ring(inner: number, outer: number, material: THREE.Material, position?: [number, number, number], rotationX = -Math.PI / 2): this {
    return this.add(new THREE.RingGeometry(inner, outer, 28), material, position, [rotationX, 0, 0]);
  }

  build(cast = true, receive = true): THREE.Group {
    const group = new THREE.Group();
    for (const [material, geometryList] of this.parts) {
      const merged = geometryList.length === 1 ? geometryList[0] : mergeGeometries(geometryList, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      group.add(mesh);
      geometryList.forEach((g) => {
        if (g !== merged) g.dispose();
      });
    }
    return group;
  }
}

export function addFlag(b: GeoBuilder, x: number, z: number, h: number, cloth: THREE.Material, y = 0, orientation = 0): void {
  b.cylinder(0.7, 1, h, MAT.woodDark, [x, y + h / 2, z], 6);
  b.box(17, 10, 0.8, cloth, [x + 8.5, y + h - 7, z], [0, orientation, 0]);
  b.box(3, 3, 1.2, MAT.gold, [x, y + h + 1, z]);
}

export function addTorch(b: GeoBuilder, x: number, z: number, ground = 0): void {
  // A torch is a stake, an iron basket and a bundle of burning pitch. The old
  // version was a stick with one orange egg on top, which read as a lamppost
  // (or a mushroom) from the game camera.
  b.cylinder(1.1, 1.5, 19, MAT.woodDark, [x, ground + 9.5, z], 6);
  b.add(new THREE.TorusGeometry(1.9, 0.35, 4, 9), MAT.ironDark, [x, ground + 15.4, z], [Math.PI / 2, 0, 0]);
  b.cylinder(2.6, 1.7, 3.2, MAT.ironDark, [x, ground + 20.2, z], 8);
  b.add(new THREE.TorusGeometry(2.7, 0.4, 4, 10), MAT.ironDark, [x, ground + 21.7, z], [Math.PI / 2, 0, 0]);
  b.cylinder(2.1, 2.3, 2.2, MAT.woodDark, [x, ground + 22.5, z], 7);
  // Three flame tongues: a wide orange base, a yellow core, a pale tip.
  b.add(new THREE.ConeGeometry(2.2, 7.4, 8), MAT.fire, [x, ground + 27, z], [0, 0, 0.08]);
  b.add(new THREE.ConeGeometry(1.25, 5.2, 7), MAT.window, [x + 0.25, ground + 28.4, z], [0, 0, -0.1]);
  b.add(new THREE.ConeGeometry(0.62, 3.2, 6), MAT.gold, [x - 0.15, ground + 30.1, z]);
}

export function addCrenellations(
  b: GeoBuilder,
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  material = MAT.stone,
  count = 5,
  rotation = 0,
): void {
  const step = width / count;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  for (let i = 0; i < count; i++) {
    const along = -width / 2 + step * (i + 0.5);
    b.box(step * 0.55, 5, depth, material, [x + cos * along, y, z + sin * along], [0, -rotation, 0]);
  }
}

/**
 * Merlons around a round tower top.
 *
 * A straight row of boxes across a cylinder hangs in the air at both ends and
 * reads as loose rectangles from the game camera. This ring follows the wall
 * it crowns.
 */
export function addCrown(b: GeoBuilder, x: number, y: number, z: number, radius: number, material = MAT.stone, count = 9, width = 4.6): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    b.box(3.4, 5, width, material, [x + Math.cos(a) * radius, y, z + Math.sin(a) * radius], [0, -a, 0]);
  }
}

export function addCrate(b: GeoBuilder, x: number, z: number, y = 0, size = 7): void {
  b.box(size, size, size, MAT.wood, [x, y + size / 2, z], [0, 0.18, 0]);
  b.box(size * 0.12, size, size * 0.12, MAT.woodDark, [x + size * 0.35, y + size / 2, z + size * 0.35]);
}

export function addBarrel(b: GeoBuilder, x: number, z: number, y = 0, size = 6): void {
  b.cylinder(size * 0.75, size * 0.85, size * 1.5, MAT.wood, [x, y + size * 0.75, z], 10);
  b.add(new THREE.TorusGeometry(size * 0.78, 0.5, 4, 12), MAT.ironDark, [x, y + size * 0.45, z], [Math.PI / 2, 0, 0]);
  b.add(new THREE.TorusGeometry(size * 0.78, 0.5, 4, 12), MAT.ironDark, [x, y + size * 1.1, z], [Math.PI / 2, 0, 0]);
}

export function addWindow(b: GeoBuilder, x: number, y: number, z: number, w = 4, h = 6): void {
  b.box(w, h, 0.7, MAT.window, [x, y, z]);
  b.box(w + 1.6, 1.2, 1.3, MAT.woodDark, [x, y + h / 2 + 0.8, z]);
  // A stone sill and two shutters give the façade a human scale.
  b.box(w + 2.4, 1.1, 1.6, MAT.stoneLight, [x, y - h / 2 - 1, z]);
  for (const side of [-1, 1]) {
    b.box(w * 0.34, h, 0.6, MAT.wood, [x + side * (w * 0.78), y, z + 0.2]);
  }
}

/** Half-timbered frame: corner posts and rails over a plaster wall. */
export function addTimberFrame(b: GeoBuilder, w: number, h: number, d: number, y: number, ox = 0, oz = 0): void {
  const t = Math.max(1.1, w * 0.022);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.box(t, h, t, MAT.woodDark, [ox + sx * (w / 2), y + h / 2, oz + sz * (d / 2)]);
    }
  }
  for (const sz of [-1, 1]) {
    b.box(w, t, t * 0.8, MAT.woodDark, [ox, y + h * 0.34, oz + sz * (d / 2)]);
    b.box(w, t, t * 0.8, MAT.woodDark, [ox, y + h * 0.68, oz + sz * (d / 2)]);
  }
  for (const sx of [-1, 1]) {
    b.box(t * 0.8, h * 0.42, t, MAT.woodDark, [ox + sx * (w / 2), y + h * 0.34, oz], [0, 0, sx * 0.34]);
  }
  // Diagonal braces at the corners, the detail that reads as a real house.
  for (const sx of [-1, 1]) {
    b.box(t * 0.7, h * 0.3, t * 0.7, MAT.woodDark, [ox + sx * (w * 0.3), y + h * 0.52, oz + d / 2], [0, 0, sx * 0.7]);
  }
}

/** Thin overhanging slab under the roof: eaves cast a readable line. */
export function addEave(b: GeoBuilder, w: number, d: number, y: number, material = MAT.woodDark, ox = 0, oz = 0): void {
  b.box(w + 4.5, 1.5, d + 4.5, material, [ox, y, oz]);
  for (let i = -2; i <= 2; i++) {
    b.box(1.2, 2.6, d + 5, material, [ox + i * (w / 5), y - 2, oz]);
  }
}

export function addRock(b: GeoBuilder, x: number, z: number, size = 6, y = 0): void {
  b.add(new THREE.DodecahedronGeometry(size, 0), MAT.rock, [x, y + size * 0.55, z], [0.2, Math.random() * Math.PI, 0.15], [1.4, 0.75, 1]);
}

export function addPine(b: GeoBuilder, x: number, z: number, size = 1, y = 0): void {
  b.cylinder(1.1 * size, 1.6 * size, 12 * size, MAT.trunk, [x, y + 6 * size, z], 6);
  b.cone(9 * size, 16 * size, MAT.leavesDark, [x, y + 18 * size, z], 8);
  b.cone(7 * size, 12 * size, MAT.leaves, [x, y + 25 * size, z], 8);
}

export function addRoundTree(b: GeoBuilder, x: number, z: number, size = 1, y = 0, material = MAT.leaves): void {
  b.cylinder(1.2 * size, 1.8 * size, 18 * size, MAT.trunk, [x, y + 9 * size, z], 6);
  b.sphere(9 * size, material, [x, y + 25 * size, z], [1.2, 0.85, 1.2]);
  b.sphere(6 * size, material, [x - 5 * size, y + 22 * size, z + 2 * size], [1, 0.8, 1]);
  b.sphere(5 * size, material, [x + 4 * size, y + 28 * size, z - 2 * size], [1, 0.8, 1]);
}

import * as THREE from 'three';

/**
 * Shared water rendering.
 *
 * The old water was a flat, untextured ribbon: one teal colour, one hard edge,
 * no shore. From the game camera it read as a painted stripe. This module
 * gives every water surface a tiling ripple normal map, a shallow-to-deep
 * colour gradient baked into vertex colours, and geometry builders for rivers,
 * ponds and moats. The moat ring follows an arbitrary outline (the bailey wall)
 * instead of a circle, so it can never slide under the masonry.
 */

function hash(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** Deep channel and shallow waterline, shared by every water mesh. */
export const WATER_DEEP = 0x173f49;
export const WATER_SHALLOW = 0x557f78;

let normalTexture: THREE.DataTexture | null = null;
let surfaceMaterial: THREE.MeshStandardMaterial | null = null;

/**
 * Drift the shared ripple map. Still water at this camera distance reads as
 * painted glass; a slow diagonal scroll sells the current without a second
 * texture or a shader clock.
 */
export function animateWater(time: number): void {
  if (!normalTexture) return;
  normalTexture.offset.set(time * 0.03, -time * 0.045);
}

/** Tiling ripple normal map, generated once and shared by every water mesh. */
export function waterNormalTexture(): THREE.DataTexture {
  if (normalTexture) return normalTexture;
  const size = 128;
  const heights = new Float32Array(size * size);
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tau;
      const v = (y / size) * tau;
      // Integer frequencies keep the tile seamless. Two crossed wave trains
      // plus a short chop: reads as slow current, not as a woven fabric.
      heights[y * size + x] =
        Math.sin(u * 3 + Math.sin(v * 2) * 1.4) * 0.55 +
        Math.sin(v * 4 - u * 2 + 1.1) * 0.32 +
        Math.sin((u + v) * 2 + Math.sin(u * 3) * 0.7) * 0.26 +
        Math.sin((u * 2 - v) * 5 + 0.4) * 0.12 +
        Math.sin((v * 3 + u) * 7) * 0.06;
    }
  }
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number): number => heights[((y + size) % size) * size + ((x + size) % size)];
  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1;
      const length = Math.hypot(nx, ny, nz);
      nx /= length;
      ny /= length;
      nz /= length;
      const o = (y * size + x) * 4;
      data[o] = Math.round((nx * 0.5 + 0.5) * 255);
      data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[o + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  normalTexture = texture;
  return texture;
}

/**
 * Water surface material. Colours come from the geometry's vertex colours, so
 * one material can serve a deep river channel, a shallow pond rim and a moat.
 */
export function waterSurface(): THREE.MeshStandardMaterial {
  if (surfaceMaterial) return surfaceMaterial;
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.02,
    normalMap: waterNormalTexture(),
    // Soft ripples: a sharp normal map under one strong light turned the
    // channel into a strip of white sparks at the game camera.
    normalScale: new THREE.Vector2(0.45, 0.45),
    // Water sits 0.04 above the gate's sand disc. That is enough at rest,
    // but the shared depth buffer needs a bias to stop flicker at distance.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  // The quality switch drops normal maps below High. Water is a handful of
  // meshes with one 128 px map: keeping its ripples costs almost nothing and
  // is the only thing that makes it read as water, not blue paint.
  material.userData.keepNormal = true;
  surfaceMaterial = material;
  return material;
}

export interface WaterBandOptions {
  /** Full width of the water, in world units. */
  width: number;
  y: number;
  /** Colour of the deepest part (hex). */
  deep: number;
  /** Colour along both banks (hex). */
  shallow: number;
  /** Lateral subdivisions; 5–8 gives a smooth depth gradient. */
  rows?: number;
  /** World units per normal-map tile. */
  uvScale?: number;
  seed?: number;
}

/**
 * A river channel: a strip with several lateral rows, so the centre can be
 * deep and dark while both edges stay pale and shallow. The width wobbles
 * slowly, which breaks the ribbon look without moving the centreline that the
 * bridge and the collision rely on.
 */
export function waterRibbon(points: { x: number; y: number }[], options: WaterBandOptions): THREE.BufferGeometry {
  const rows = Math.max(3, options.rows ?? 7);
  const uvScale = options.uvScale ?? 52;
  const rand = hash(options.seed ?? 7);
  const phase = rand() * Math.PI * 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const deep = new THREE.Color(options.deep);
  const shallow = new THREE.Color(options.shallow);
  const colour = new THREE.Color();
  let distance = 0;
  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    let dx = next.x - prev.x;
    let dz = next.y - prev.y;
    const length = Math.hypot(dx, dz) || 1;
    dx /= length;
    dz /= length;
    const nx = -dz;
    const nz = dx;
    if (i > 0) distance += Math.hypot(point.x - prev.x, point.y - prev.y);
    const half = (options.width / 2) * (0.94 + Math.sin(i * 0.41 + phase) * 0.045 + Math.sin(i * 0.13 + 1.7) * 0.03);
    for (let j = 0; j < rows; j++) {
      const t = (j / (rows - 1)) * 2 - 1;
      const x = point.x + nx * half * t;
      const z = point.y + nz * half * t;
      positions.push(x, options.y, z);
      uvs.push((t * half) / uvScale, distance / uvScale);
      // Shallow at both banks, dark in the channel. A little sinusoidal noise
      // stops the gradient reading as an airbrushed stripe.
      // Deep channel almost to the banks, with a thin pale waterline: a wide
      // shallow gradient read as a neon stripe from above.
      const edge = Math.pow(Math.abs(t), 3) * 0.92;
      const wobble = 0.03 * Math.sin(distance * 0.045 + i * 0.7);
      colour.copy(deep).lerp(shallow, Math.min(1, edge + wobble));
      colors.push(colour.r, colour.g, colour.b);
    }
    if (i < points.length - 1) {
      for (let j = 0; j < rows - 1; j++) {
        const a = i * rows + j;
        const b = (i + 1) * rows + j;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export interface WaterDiscOptions {
  y: number;
  deep: number;
  shallow: number;
  seed?: number;
  segments?: number;
  rings?: number;
  /** 0 = perfect circle, 0.1 = visibly organic shore. */
  irregular?: number;
  /** Horizontal stretch, for ponds that sit in an oval hollow. */
  scaleX?: number;
  scaleZ?: number;
}

/** An irregular pond: concentric rows, pale rim and deep middle. */
export function waterDisc(cx: number, cz: number, radius: number, options: WaterDiscOptions): THREE.BufferGeometry {
  const segments = Math.max(12, options.segments ?? 40);
  const rings = Math.max(2, options.rings ?? 6);
  const irregular = Math.max(0, options.irregular ?? 0.1);
  const phase = (options.seed ?? 3) * 1.7;
  const jitter = 0.045;
  const scaleX = options.scaleX ?? 1;
  const scaleZ = options.scaleZ ?? 1;
  const shape = (a: number): number =>
    radius * (1 + Math.sin(a * 3 + phase) * irregular + Math.sin(a * 5 - phase * 0.6) * irregular * 0.55 + Math.sin(a * 2 + 2.1) * irregular * 0.4);
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const deep = new THREE.Color(options.deep);
  const shallow = new THREE.Color(options.shallow);
  const colour = new THREE.Color();
  const uvScale = 46;
  for (let r = 0; r < rings; r++) {
    const t = r / (rings - 1);
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const rad = shape(a) * t;
      const x = cx + Math.cos(a) * rad * scaleX;
      const z = cz + Math.sin(a) * rad * scaleZ;
      positions.push(x, options.y, z);
      uvs.push(x / uvScale, z / uvScale);
      colour.copy(deep).lerp(shallow, Math.min(1, Math.pow(t, 3) * 0.92 + jitter * Math.sin(a * 7 + phase)));
      colors.push(colour.r, colour.g, colour.b);
    }
    if (r < rings - 1) {
      for (let s = 0; s < segments; s++) {
        const next = (s + 1) % segments;
        const a = r * segments + s;
        const b = r * segments + next;
        const c = (r + 1) * segments + s;
        const d = (r + 1) * segments + next;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export interface WaterRingOptions {
  y: number;
  deep: number;
  shallow: number;
  segments?: number;
  rings?: number;
  /** Segment midpoints where `skip` returns true are left dry (gate causeways). */
  skip?: (angle: number) => boolean;
}

/**
 * A closed moat: inner and outer edges are functions of the bearing, so the
 * ring can follow the bailey wall exactly. The shallow band sits on both
 * banks and the middle of the channel is deep.
 */
export function waterRing(
  cx: number,
  cz: number,
  inner: (angle: number) => number,
  outer: (angle: number) => number,
  options: WaterRingOptions,
): THREE.BufferGeometry {
  const segments = Math.max(24, options.segments ?? 192);
  const rings = Math.max(2, options.rings ?? 6);
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const deep = new THREE.Color(options.deep);
  const shallow = new THREE.Color(options.shallow);
  const colour = new THREE.Color();
  const uvScale = 46;
  for (let s = 0; s < segments; s++) {
    const a = (s / segments) * Math.PI * 2;
    const rIn = inner(a);
    const rOut = outer(a);
    const mid = (rIn + rOut) / 2;
    for (let j = 0; j < rings; j++) {
      const t = j / (rings - 1);
      const r = rIn + (rOut - rIn) * t;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      positions.push(x, options.y, z);
      uvs.push((a * mid) / uvScale, (r - rIn) / uvScale);
      colour.copy(shallow).lerp(deep, Math.pow(Math.sin(Math.PI * t), 1.5));
      colors.push(colour.r, colour.g, colour.b);
    }
    const next = (s + 1) % segments;
    if (options.skip?.(a + Math.PI / segments)) continue;
    for (let j = 0; j < rings - 1; j++) {
      const a0 = s * rings + j;
      const b0 = next * rings + j;
      indices.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

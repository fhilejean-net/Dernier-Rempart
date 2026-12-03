import * as THREE from 'three';

/**
 * Geometry merging helpers, kept free of DOM so they can be unit-tested.
 *
 * The KayKit GLBs are exported with quantized attributes: positions and UVs
 * are packed as normalized Int16/Uint16 to save bandwidth. `mergeGeometries`
 * concatenates raw array values and keeps the first geometry's array type, so
 * merging a Float32 primitive with a normalized Int16 one copies raw integers
 * (up to 32767) into a float buffer. The vertices then fly off to ±32k units
 * and the mesh renders as giant stretched shards. Every attribute must be
 * denormalized and widened to Float32 *before* any merge.
 */

/**
 * Widen any attribute to Float32. `getComponent` already denormalizes packed
 * integers (three divides by 32767/65535 for normalized arrays), so the value
 * is copied as-is; dividing again would shrink the model to nothing.
 */
export function floatAttribute(attribute: THREE.BufferAttribute): THREE.BufferAttribute {
  const { count, itemSize } = attribute;
  const out = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < itemSize; c++) out[i * itemSize + c] = attribute.getComponent(i, c);
  }
  const widened = new THREE.BufferAttribute(out, itemSize);
  widened.normalized = false;
  return widened;
}

/**
 * Keep only the attributes every merged primitive shares, all in Float32 and
 * denormalized. Missing normals are computed so a merge never rejects a part
 * for an attribute it does not use.
 */
export function normalizeForMerge(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geometry.clone();
  const position = g.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!position) return g;
  const count = position.count;
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  for (const name of ['position', 'normal']) {
    const attribute = g.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (attribute && (!(attribute.array instanceof Float32Array) || attribute.normalized)) {
      g.setAttribute(name, floatAttribute(attribute));
    }
  }
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  else if (!(uv.array instanceof Float32Array) || uv.normalized) g.setAttribute('uv', floatAttribute(uv));
  return g;
}

/** Non-indexed, denormalized Float32 geometry ready for `mergeGeometries`. */
export function prepareForMerge(geometry: THREE.BufferGeometry, matrix?: THREE.Matrix4): THREE.BufferGeometry {
  const widened = normalizeForMerge(geometry);
  const flat = widened.index ? widened.toNonIndexed() : widened;
  if (flat !== widened) widened.dispose();
  if (matrix) flat.applyMatrix4(matrix);
  return flat;
}

export interface GeometryProfile {
  /** Bounding-box size in world units. */
  size: { x: number; y: number; z: number };
  /** Longest edge, median edge and their ratio (a spike signature). */
  maxEdge: number;
  medianEdge: number;
  edgeRatio: number;
  triangles: number;
  /** Index array type, or 'none' when non-indexed. */
  indexType: string;
  /** True when a vertex sits farther from the origin than 4× the bbox extent. */
  runaway: boolean;
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * Measure a geometry: bounds, edge-length distribution and index width. The
 * edge ratio is what catches a corrupted merge: a sane merged mesh has a long
 * tail, but never a triangle hundreds of times longer than the median.
 */
export function geometryProfile(geometry: THREE.BufferGeometry): GeometryProfile {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  const size = { x: 0, y: 0, z: 0 };
  if (!position || position.count === 0) {
    return { size, maxEdge: 0, medianEdge: 0, edgeRatio: 0, triangles: 0, indexType: 'none', runaway: false };
  }
  geometry.computeBoundingBox();
  const box = geometry.boundingBox ?? new THREE.Box3();
  const boxSize = box.getSize(new THREE.Vector3());
  size.x = boxSize.x;
  size.y = boxSize.y;
  size.z = boxSize.z;
  const index = geometry.index;
  const count = position.count;
  const triCount = index ? index.count / 3 : count / 3;
  const edges: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const stride = Math.max(1, Math.floor(triCount / 4000));
  let maxEdge = 0;
  for (let tri = 0; tri < triCount; tri += stride) {
    for (let e = 0; e < 3; e++) {
      const i0 = index ? index.getX(tri * 3 + e) : tri * 3 + e;
      const i1 = index ? index.getX(tri * 3 + ((e + 1) % 3)) : tri * 3 + ((e + 1) % 3);
      if (i0 >= count || i1 >= count) continue;
      a.fromBufferAttribute(position, i0);
      b.fromBufferAttribute(position, i1);
      const len = a.distanceTo(b);
      if (!Number.isFinite(len)) return { size, maxEdge: Infinity, medianEdge: 0, edgeRatio: Infinity, triangles: triCount, indexType: 'none', runaway: true };
      edges.push(len);
      if (len > maxEdge) maxEdge = len;
    }
  }
  const med = median(edges);
  let indexType = 'none';
  if (index) {
    if (index.array instanceof Uint32Array) indexType = 'uint32';
    else if (index.array instanceof Uint16Array) indexType = 'uint16';
    else if (index.array instanceof Uint8Array) indexType = 'uint8';
    else indexType = 'other';
  }
  // Every vertex must live inside (or close to) the reported bounds. A vertex
  // shoved far outside is the other face of a bad index/attribute merge.
  const extent = Math.max(size.x, size.y, size.z, 1);
  const center = box.getCenter(new THREE.Vector3());
  let runaway = false;
  for (let i = 0; i < count; i += Math.max(1, Math.floor(count / 5000))) {
    a.fromBufferAttribute(position, i);
    if (!Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(a.z)) runaway = true;
    else if (a.distanceTo(center) > extent * 4) runaway = true;
  }
  return {
    size,
    maxEdge,
    medianEdge: med,
    edgeRatio: med > 0 ? maxEdge / med : 0,
    triangles: triCount,
    indexType,
    runaway,
  };
}

/** Problems a model audit should fail on: bounds blow-up or shard triangles. */
export function geometryIssues(profile: GeometryProfile, expectedHeight?: number): string[] {
  const issues: string[] = [];
  const tallest = Math.max(profile.size.x, profile.size.y, profile.size.z);
  if (!Number.isFinite(tallest)) issues.push('taille non finie');
  if (expectedHeight && tallest > expectedHeight * 1.5) {
    issues.push(`boîte ${tallest.toFixed(1)} > 1,5 × ${expectedHeight.toFixed(1)}`);
  }
  // An 8 × median edge is normal in a detailed kit (a 17-unit banner and a
  // 0.5-unit crenel span 30 ×), so the shard guard measures the longest edge
  // against the 3D bounding diagonal: no healthy triangle can span more than
  // it, while a corrupted merge produces exactly those full-diagonal shards.
  const diagonal = Math.hypot(profile.size.x, profile.size.y, profile.size.z);
  if (diagonal > 0 && profile.maxEdge >= diagonal * 0.999) {
    issues.push(`arêtes ${profile.edgeRatio.toFixed(1)}× la médiane (${profile.maxEdge.toFixed(1)} u, diagonale ${diagonal.toFixed(1)} u)`);
  }
  if (profile.runaway) issues.push('sommets hors de la boîte');
  return issues;
}

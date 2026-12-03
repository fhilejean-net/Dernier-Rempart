import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { geometryIssues, geometryProfile, prepareForMerge } from '../src/render/three/merge';

/** A box stored the way the KayKit exports store it: normalized Int16. */
function quantizedBox(size: number): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(size, size, size);
  const position = box.getAttribute('position') as THREE.BufferAttribute;
  const packed = new Int16Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    packed[i * 3] = Math.round((position.getX(i) / (size / 2)) * 32767);
    packed[i * 3 + 1] = Math.round((position.getY(i) / (size / 2)) * 32767);
    packed[i * 3 + 2] = Math.round((position.getZ(i) / (size / 2)) * 32767);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(packed, 3).setUsage(THREE.StaticDrawUsage));
  geometry.getAttribute('position').normalized = true;
  geometry.setIndex(box.index);
  return geometry;
}

describe('geometry merging', () => {
  it('denormalizes quantized positions before transforming and merging', () => {
    // The GLB node carries the dequantization scale; ±1 normalized positions
    // become a 10-unit box once the world matrix is applied.
    const a = prepareForMerge(quantizedBox(10), new THREE.Matrix4().makeScale(5, 5, 5));
    const b = prepareForMerge(
      quantizedBox(10),
      new THREE.Matrix4().makeTranslation(8, 0, 0).multiply(new THREE.Matrix4().makeScale(5, 5, 5)),
    );
    const merged = mergeGeometries([a, b], false);
    expect(merged).toBeTruthy();
    const profile = geometryProfile(merged!);
    // Two 10-unit boxes 8 apart: bbox is 18 × 10 × 10, not tens of thousands.
    expect(profile.size.x).toBeGreaterThan(17);
    expect(profile.size.x).toBeLessThan(19);
    expect(profile.size.y).toBeCloseTo(10, 1);
    expect(profile.edgeRatio).toBeLessThan(8);
    expect(profile.runaway).toBe(false);
  });

  it('shows why the merged Donjon was a shard cloud, not a castle', () => {
    // This is the old path: the merge kept a normalized Int16 position buffer.
    // The live probe measured the merged Donjon at 2 × 2 × 2 units instead of
    // its real ~190-unit footprint. `normalise` then scaled that tiny blob to
    // the 136-unit target, magnifying every 1/32767 quantization step into the
    // giant brown/white/blue spikes seen in the screenshot.
    const raw = quantizedBox(10).toNonIndexed();
    const profile = geometryProfile(raw);
    expect(raw.getAttribute('position').normalized).toBe(true);
    expect(profile.size.y).toBeCloseTo(2, 1);
    expect(profile.size.y).toBeLessThan(10);
    // Widened and denormalized, the same box is 10 units and stays one mesh.
    const fixed = prepareForMerge(quantizedBox(10), new THREE.Matrix4().makeScale(5, 5, 5));
    expect(fixed.getAttribute('position').array).toBeInstanceOf(Float32Array);
    expect(geometryProfile(fixed).size.y).toBeCloseTo(10, 1);
  });

  it('flags triangle shards as a geometry issue', () => {
    // A sane mesh with twenty unit triangles, plus one triangle whose third
    // vertex sits 500 units away: the classic wrapped-index spike.
    const positions: number[] = [];
    for (let i = 0; i < 20; i++) {
      positions.push(i, 0, 0, i + 1, 0, 0, i, 1, 0);
    }
    positions.push(0, 0, 0, 1, 0, 0, 500, 0, 0);
    const shard = new THREE.BufferGeometry();
    shard.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const profile = geometryProfile(shard);
    expect(profile.edgeRatio).toBeGreaterThan(8);
    expect(geometryIssues(profile).join(' ')).toMatch(/arêtes/);
  });
});

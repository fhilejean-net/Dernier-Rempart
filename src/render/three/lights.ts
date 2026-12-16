import * as THREE from 'three';

/**
 * A source of warm light: a torch, a forge, a brazier or the hero's lantern.
 * `x / y / z` is the flame position; the halo is centred there while the
 * ground pool sits at `groundY` below it.
 */
export interface LightAnchor {
  key: string;
  x: number;
  y: number;
  z: number;
  /** Radius of the soft halo around the flame, world units. */
  halo: number;
  /** Radius of the warm pool on the ground, world units. */
  pool: number;
  alpha?: number;
  /** 0 = amber orange, 1 = pale gold. */
  warmth?: number;
  /** Bigger anchors receive the real PointLights first. */
  priority?: number;
  groundY?: number;
}

/** Enough for every torch, brazier, gate, zone, forge and the hero at once. */
export const MAX_WARM_LIGHTS = 32;

function makeQuad(): { geometry: THREE.InstancedBufferGeometry; pos: THREE.InstancedBufferAttribute; data: THREE.InstancedBufferAttribute } {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index?.clone() ?? null;
  geometry.setAttribute('position', quad.getAttribute('position').clone());
  geometry.setAttribute('uv', quad.getAttribute('uv').clone());
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(MAX_WARM_LIGHTS * 3), 3);
  const data = new THREE.InstancedBufferAttribute(new Float32Array(MAX_WARM_LIGHTS * 4), 4);
  pos.setUsage(THREE.DynamicDrawUsage);
  data.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('iPos', pos);
  geometry.setAttribute('iData', data);
  geometry.instanceCount = 0;
  quad.dispose();
  return { geometry, pos, data };
}

/**
 * Two additive instanced draws: billboard halos in the air and elliptical
 * pools on the ground. Both flicker per anchor, so a camp full of torches
 * breathes without a single extra draw call per flame.
 */
export class WarmLights {
  readonly group: THREE.Group;
  private readonly air: { geometry: THREE.InstancedBufferGeometry; pos: THREE.InstancedBufferAttribute; data: THREE.InstancedBufferAttribute; mesh: THREE.Mesh; material: THREE.ShaderMaterial };
  private readonly pools: { geometry: THREE.InstancedBufferGeometry; pos: THREE.InstancedBufferAttribute; data: THREE.InstancedBufferAttribute; mesh: THREE.Mesh; material: THREE.ShaderMaterial };
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'warm-lights';
    const airGeo = makeQuad();
    const airMat = new THREE.ShaderMaterial({
      vertexShader: `precision highp float;
uniform float uTime;
uniform float uGlobal;
attribute vec3 iPos;
attribute vec4 iData;
varying vec2 vUv;
varying float vAlpha;
varying float vWarm;
void main() {
  vUv = uv;
  vWarm = iData.w;
  float phase = iData.y;
  float flick = 0.84 + 0.10 * sin(uTime * 7.3 + phase * 6.1) + 0.06 * sin(uTime * 13.1 + phase * 11.7);
  float pulse = 0.93 + 0.07 * sin(uTime * 2.1 + phase * 4.3);
  vec4 mv = viewMatrix * vec4(iPos, 1.0);
  mv.xy += position.xy * (iData.x * 2.0 * pulse);
  gl_Position = projectionMatrix * mv;
  vAlpha = iData.z * uGlobal * max(0.55, flick);
}`,
      fragmentShader: `precision highp float;
varying vec2 vUv;
varying float vAlpha;
varying float vWarm;
void main() {
  vec2 d = vUv - 0.5;
  float r = length(d) * 2.0;
  if (r >= 1.0) discard;
  float halo = pow(1.0 - r, 2.2);
  float core = pow(1.0 - r, 8.0);
  vec3 outer = mix(vec3(1.0, 0.40, 0.11), vec3(1.0, 0.55, 0.20), vWarm);
  vec3 inner = mix(vec3(1.0, 0.76, 0.38), vec3(1.0, 0.91, 0.68), vWarm);
  vec3 col = mix(outer, inner, clamp(core * 2.2, 0.0, 1.0));
  float a = (halo * 0.58 + core * 0.85) * vAlpha;
  gl_FragColor = vec4(col, a);
}`,
      uniforms: { uTime: { value: 0 }, uGlobal: { value: 0.5 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const airMesh = new THREE.Mesh(airGeo.geometry, airMat);
    airMesh.frustumCulled = false;
    airMesh.renderOrder = 4;
    airMesh.name = 'warm-halos';
    this.group.add(airMesh);
    this.air = { ...airGeo, mesh: airMesh, material: airMat };

    const poolGeo = makeQuad();
    const poolMat = new THREE.ShaderMaterial({
      vertexShader: `precision highp float;
uniform float uTime;
uniform float uGlobal;
attribute vec3 iPos;
attribute vec4 iData;
varying vec2 vUv;
varying float vAlpha;
varying float vWarm;
void main() {
  vUv = uv;
  vWarm = iData.w;
  float phase = iData.y;
  float flick = 0.86 + 0.09 * sin(uTime * 6.7 + phase * 5.3) + 0.05 * sin(uTime * 12.3 + phase * 9.1);
  float pulse = 0.94 + 0.06 * sin(uTime * 1.9 + phase * 3.7);
  vec3 world = iPos + vec3(position.x, 0.0, -position.y) * (iData.x * 2.0 * pulse);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  vAlpha = iData.z * uGlobal * max(0.6, flick);
}`,
      fragmentShader: `precision highp float;
varying vec2 vUv;
varying float vAlpha;
varying float vWarm;
void main() {
  vec2 d = vUv - 0.5;
  float r = length(d) * 2.0;
  if (r >= 1.0) discard;
  float glow = pow(1.0 - r, 1.85);
  float ring = smoothstep(0.04, 0.34, r) * (1.0 - smoothstep(0.34, 1.0, r));
  vec3 col = mix(vec3(1.0, 0.40, 0.13), vec3(1.0, 0.56, 0.23), vWarm);
  float a = (glow * 0.52 + ring * 0.08) * vAlpha;
  gl_FragColor = vec4(col, a);
}`,
      uniforms: { uTime: { value: 0 }, uGlobal: { value: 0.5 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const poolMesh = new THREE.Mesh(poolGeo.geometry, poolMat);
    poolMesh.frustumCulled = false;
    poolMesh.renderOrder = 3;
    poolMesh.name = 'warm-pools';
    this.group.add(poolMesh);
    this.pools = { ...poolGeo, mesh: poolMesh, material: poolMat };
  }

  /** Rebuilds both instance buffers from the current anchors. */
  update(anchors: readonly LightAnchor[], time: number, global: number, groundFallback = 2.6): void {
    const n = Math.min(MAX_WARM_LIGHTS, anchors.length);
    const airPos = this.air.pos.array as Float32Array;
    const airData = this.air.data.array as Float32Array;
    const poolPos = this.pools.pos.array as Float32Array;
    const poolData = this.pools.data.array as Float32Array;
    for (let i = 0; i < n; i++) {
      const a = anchors[i];
      const phase = (i * 0.6180339 + (a.x * 0.013 + a.z * 0.017)) % 1;
      // Deterministic phase in 0..1 keeps flicker in sync with the anchor, not the slot order.
      airPos[i * 3] = a.x;
      airPos[i * 3 + 1] = a.y;
      airPos[i * 3 + 2] = a.z;
      airData[i * 4] = Math.max(4, a.halo);
      airData[i * 4 + 1] = phase;
      airData[i * 4 + 2] = a.alpha ?? 0.85;
      airData[i * 4 + 3] = a.warmth ?? 0.4;
      poolPos[i * 3] = a.x;
      poolPos[i * 3 + 1] = a.groundY ?? groundFallback;
      poolPos[i * 3 + 2] = a.z;
      poolData[i * 4] = Math.max(4, a.pool);
      poolData[i * 4 + 1] = phase;
      poolData[i * 4 + 2] = a.alpha ?? 0.85;
      poolData[i * 4 + 3] = a.warmth ?? 0.4;
    }
    this.air.geometry.instanceCount = n;
    this.pools.geometry.instanceCount = n;
    this.air.pos.needsUpdate = true;
    this.air.data.needsUpdate = true;
    this.pools.pos.needsUpdate = true;
    this.pools.data.needsUpdate = true;
    this.air.material.uniforms.uTime.value = time;
    this.air.material.uniforms.uGlobal.value = global;
    this.pools.material.uniforms.uTime.value = time;
    this.pools.material.uniforms.uGlobal.value = global;
    this.group.visible = n > 0 && global > 0.005;
  }
}

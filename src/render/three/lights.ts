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

/** Ground ring under the hero (radius, inner ratio, colour, opacity). */
export interface GroundRing {
  x: number;
  y: number;
  z: number;
  radius: number;
  inner: number;
  color: THREE.Color;
  opacity: number;
}

/** Enough for every torch, brazier, gate, zone, forge and the hero at once. */
export const MAX_WARM_LIGHTS = 32;

function makeAtmosphereGeometry(): {
  geometry: THREE.InstancedBufferGeometry;
  pos: THREE.InstancedBufferAttribute;
  data: THREE.InstancedBufferAttribute;
  flat: THREE.InstancedBufferAttribute;
  color: THREE.InstancedBufferAttribute;
} {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index?.clone() ?? null;
  geometry.setAttribute('position', quad.getAttribute('position').clone());
  geometry.setAttribute('uv', quad.getAttribute('uv').clone());
  const cap = MAX_WARM_LIGHTS * 2 + 1;
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
  const data = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  const flat = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
  const color = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
  pos.setUsage(THREE.DynamicDrawUsage);
  data.setUsage(THREE.DynamicDrawUsage);
  flat.setUsage(THREE.DynamicDrawUsage);
  color.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('iPos', pos);
  geometry.setAttribute('iData', data);
  geometry.setAttribute('iFlat', flat);
  geometry.setAttribute('iColor', color);
  geometry.instanceCount = 0;
  quad.dispose();
  return { geometry, pos, data, flat, color };
}

/**
 * One additive instanced draw for every warm light on the map: camera-facing
 * halos in the air, elliptical pools on the ground and the hero's ground ring
 * share the same quad and shader (`iFlat` picks the orientation and falloff).
 * Every anchor flickers, so a camp full of torches breathes without a single
 * extra draw call per flame.
 */
export class WarmLights {
  readonly group: THREE.Group;
  private readonly geometry: THREE.InstancedBufferGeometry;
  private readonly pos: THREE.InstancedBufferAttribute;
  private readonly data: THREE.InstancedBufferAttribute;
  private readonly flat: THREE.InstancedBufferAttribute;
  private readonly color: THREE.InstancedBufferAttribute;
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'warm-lights';
    const built = makeAtmosphereGeometry();
    this.geometry = built.geometry;
    this.pos = built.pos;
    this.data = built.data;
    this.flat = built.flat;
    this.color = built.color;
    this.material = new THREE.ShaderMaterial({
      vertexShader: `precision highp float;
uniform float uTime;
uniform float uGlobal;
attribute vec3 iPos;
attribute vec4 iData;
attribute float iFlat;
attribute vec3 iColor;
varying vec2 vUv;
varying float vAlpha;
varying float vWarm;
varying float vFlat;
varying vec3 vColor;
void main() {
  vUv = uv;
  vWarm = iData.w;
  vFlat = iFlat;
  vColor = iColor;
  float phase = iData.y;
  float pulse;
  if (iFlat > 1.5) {
    vec3 world = iPos + vec3(position.x, 0.0, -position.y) * (iData.x * 2.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    vAlpha = iData.z;
  } else if (iFlat > 0.5) {
    float flick = 0.86 + 0.09 * sin(uTime * 6.7 + phase * 5.3) + 0.05 * sin(uTime * 12.3 + phase * 9.1);
    pulse = 0.94 + 0.06 * sin(uTime * 1.9 + phase * 3.7);
    vec3 world = iPos + vec3(position.x, 0.0, -position.y) * (iData.x * 2.0 * pulse);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    vAlpha = iData.z * uGlobal * max(0.6, flick);
  } else {
    float flick = 0.84 + 0.10 * sin(uTime * 7.3 + phase * 6.1) + 0.06 * sin(uTime * 13.1 + phase * 11.7);
    pulse = 0.93 + 0.07 * sin(uTime *2.1 + phase * 4.3);
    vec4 mv = viewMatrix * vec4(iPos, 1.0);
    mv.xy += position.xy * (iData.x * 2.0 * pulse);
    gl_Position = projectionMatrix * mv;
    vAlpha = iData.z * uGlobal * max(0.55, flick);
  }
}`,
      fragmentShader: `precision highp float;
varying vec2 vUv;
varying float vAlpha;
varying float vWarm;
varying float vFlat;
varying vec3 vColor;
void main() {
  vec2 d = vUv - 0.5;
  float r = length(d) * 2.0;
  if (r >= 1.0) discard;
  if (vFlat > 1.5) {
    // Hero ground ring: vWarm carries the inner radius ratio.
    float band = smoothstep(vWarm - 0.022, vWarm + 0.008, r) * (1.0 - smoothstep(0.972, 0.996, r));
    gl_FragColor = vec4(vColor, band * vAlpha);
  } else if (vFlat > 0.5) {
    float glow = pow(1.0 - r, 1.85);
    float ring = smoothstep(0.04, 0.34, r) * (1.0 - smoothstep(0.34, 1.0, r));
    vec3 col = mix(vec3(1.0, 0.40, 0.13), vec3(1.0, 0.56, 0.23), vWarm);
    float a = (glow * 0.52 + ring * 0.08) * vAlpha;
    gl_FragColor = vec4(col, a);
  } else {
    float halo = pow(1.0 - r, 2.2);
    float core = pow(1.0 - r, 8.0);
    vec3 outer = mix(vec3(1.0, 0.40, 0.11), vec3(1.0, 0.55, 0.20), vWarm);
    vec3 inner = mix(vec3(1.0, 0.76, 0.38), vec3(1.0, 0.91, 0.68), vWarm);
    vec3 col = mix(outer, inner, clamp(core * 2.2, 0.0, 1.0));
    float a = (halo * 0.58 + core * 0.85) * vAlpha;
    gl_FragColor = vec4(col, a);
  }
}`,
      uniforms: { uTime: { value: 0 }, uGlobal: { value: 0.5 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    mesh.name = 'warm-lights-mesh';
    this.group.add(mesh);
  }

  /** Rebuilds the instance buffers from the current anchors (halos, pools, then the hero ring). */
  update(anchors: readonly LightAnchor[], time: number, global: number, groundFallback = 2.6, ring?: GroundRing): void {
    const n = Math.min(MAX_WARM_LIGHTS, anchors.length);
    const pos = this.pos.array as Float32Array;
    const data = this.data.array as Float32Array;
    const flat = this.flat.array as Float32Array;
    const colors = this.color.array as Float32Array;
    for (let i = 0; i < n; i++) {
      const a = anchors[i];
      const phase = (i * 0.6180339 + (a.x * 0.013 + a.z * 0.017)) % 1;
      // Deterministic phase in 0..1 keeps flicker in sync with the anchor, not the slot order.
      const air = i * 3;
      const airData = i * 4;
      pos[air] = a.x;
      pos[air + 1] = a.y;
      pos[air + 2] = a.z;
      data[airData] = Math.max(4, a.halo);
      data[airData + 1] = phase;
      data[airData + 2] = a.alpha ?? 0.85;
      data[airData + 3] = a.warmth ?? 0.4;
      flat[i] = 0;
      const airColor = i * 3;
      colors[airColor] = 0;
      colors[airColor + 1] = 0;
      colors[airColor + 2] = 0;
      const pool = (n + i) * 3;
      const poolData = (n + i) * 4;
      pos[pool] = a.x;
      pos[pool + 1] = a.groundY ?? groundFallback;
      pos[pool + 2] = a.z;
      data[poolData] = Math.max(4, a.pool);
      data[poolData + 1] = phase;
      data[poolData + 2] = a.alpha ?? 0.85;
      data[poolData + 3] = a.warmth ?? 0.4;
      flat[n + i] = 1;
      const poolColor = (n + i) * 3;
      colors[poolColor] = 0;
      colors[poolColor + 1] = 0;
      colors[poolColor + 2] = 0;
    }
    let count = n * 2;
    if (ring) {
      const idx = count;
      const p = idx * 3;
      const d = idx * 4;
      pos[p] = ring.x;
      pos[p + 1] = ring.y;
      pos[p + 2] = ring.z;
      data[d] = ring.radius;
      data[d + 1] = 0;
      data[d + 2] = ring.opacity;
      data[d + 3] = ring.inner;
      flat[idx] = 2;
      colors[p] = ring.color.r;
      colors[p + 1] = ring.color.g;
      colors[p + 2] = ring.color.b;
      count++;
    }
    this.geometry.instanceCount = count;
    this.pos.needsUpdate = true;
    this.data.needsUpdate = true;
    this.flat.needsUpdate = true;
    this.color.needsUpdate = true;
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uGlobal.value = global;
    this.group.visible = count > 0 && ((n > 0 && global > 0.005) || !!ring);
  }
}

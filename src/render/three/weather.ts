import * as THREE from 'three';
import type { WeatherKind } from '../environment';

interface WeatherConfig {
  fall: number;
  sway: number;
  wind: number;
  size: number;
  opacity: number;
  colorA: number;
  colorB: number;
  additive: boolean;
  twinkle: number;
}

/**
 * One config per season. Petals drift down in spring, golden pollen and
 * fireflies float in summer, leaves tumble in autumn and snow falls in winter.
 */
const CONFIG: Record<WeatherKind, WeatherConfig> = {
  petals: { fall: 17, sway: 36, wind: 9, size: 10, opacity: 0.82, colorA: 0xffc7d9, colorB: 0xfff1f4, additive: false, twinkle: 0 },
  pollen: { fall: -4, sway: 26, wind: 2.5, size: 8, opacity: 0.85, colorA: 0xffe27a, colorB: 0xd6ff9c, additive: true, twinkle: 1 },
  leaves: { fall: 25, sway: 46, wind: 16, size: 16, opacity: 0.86, colorA: 0xffa63c, colorB: 0xc9582c, additive: false, twinkle: 0 },
  snow: { fall: 33, sway: 28, wind: 6, size: 10, opacity: 0.82, colorA: 0xffffff, colorB: 0xdceeff, additive: false, twinkle: 0 },
};

const MAX_COUNT = 260;
const SPAN_XZ = 1600;
const SPAN_Y = 300;

function buildGeometry(): THREE.BufferGeometry {
  const positions = new Float32Array(MAX_COUNT * 3);
  const seeds = new Float32Array(MAX_COUNT * 3);
  let seed = 0x51f15e;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < MAX_COUNT; i++) {
    positions[i * 3] = (rand() - 0.5) * SPAN_XZ;
    positions[i * 3 + 1] = rand() * SPAN_Y;
    positions[i * 3 + 2] = (rand() - 0.5) * SPAN_XZ;
    seeds[i * 3] = rand();
    seeds[i * 3 + 1] = rand();
    seeds[i * 3 + 2] = rand();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  return geometry;
}

export interface WeatherFrame {
  x: number;
  z: number;
  time: number;
  pixelRatio: number;
  night: number;
  quality: number;
  reduced: boolean;
}

/**
 * Seasonal air particles in a single draw call. The box recentres on the
 * camera's ground target every frame, so the sky stays alive wherever the
 * player walks.
 */
export class Weather {
  readonly points: THREE.Points;
  private readonly material: THREE.ShaderMaterial;
  private kind: WeatherKind | null = null;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      vertexShader: `precision highp float;
uniform float uTime;
uniform float uPixelRatio;
uniform float uFall;
uniform float uSway;
uniform float uWind;
uniform float uSize;
uniform float uTwinkle;
uniform float uNight;
uniform vec3 uColorA;
uniform vec3 uColorB;
attribute vec3 aSeed;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec3 p = position;
  float speed = 0.65 + aSeed.y * 0.7;
  p.y = mod(position.y - uTime * uFall * speed, 300.0) - 8.0;
  float drift = uSway * (0.4 + aSeed.y * 0.9);
  p.x += sin(uTime * (0.35 + aSeed.z * 0.4) + aSeed.x * 6.2831) * drift + uTime * uWind * speed;
  p.x = mod(p.x + 800.0, 1600.0) - 800.0;
  p.z += cos(uTime * (0.3 + aSeed.y * 0.35) + aSeed.z * 4.1) * drift * 0.7;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float far = max(180.0, -mv.z);
  gl_PointSize = uSize * (0.55 + aSeed.y * 0.85) * uPixelRatio * (520.0 / far);
  gl_Position = projectionMatrix * mv;
  float sparkle = 0.25 + 0.75 * pow(max(0.0, sin(uTime * 2.3 + aSeed.x * 31.0)), 2.0);
  float twinkle = mix(1.0, sparkle, uTwinkle);
  float light = mix(1.0 - 0.3 * uNight, 0.35 + 0.65 * uNight, uTwinkle);
  vAlpha = (0.55 + aSeed.z * 0.45) * twinkle * light;
  vColor = mix(uColorA, uColorB, aSeed.z) * mix(1.0 - 0.22 * uNight, 1.0, uTwinkle);
}`,
      fragmentShader: `precision highp float;
uniform float uOpacity;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  float a = smoothstep(1.0, 0.2, r);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a * vAlpha * uOpacity);
}`,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uFall: { value: 17 },
        uSway: { value: 36 },
        uWind: { value: 9 },
        uSize: { value: 10 },
        uTwinkle: { value: 0 },
        uNight: { value: 0 },
        uOpacity: { value: 0.82 },
        uColorA: { value: new THREE.Color(0xffc7d9) },
        uColorB: { value: new THREE.Color(0xfff1f4) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.points = new THREE.Points(buildGeometry(), this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    this.points.name = 'weather';
    this.setKind('petals');
  }

  setKind(kind: WeatherKind): void {
    if (kind === this.kind) return;
    this.kind = kind;
    const cfg = CONFIG[kind];
    const u = this.material.uniforms;
    u.uFall.value = cfg.fall;
    u.uSway.value = cfg.sway;
    u.uWind.value = cfg.wind;
    u.uSize.value = cfg.size;
    u.uOpacity.value = cfg.opacity;
    u.uTwinkle.value = cfg.twinkle;
    (u.uColorA.value as THREE.Color).setHex(cfg.colorA);
    (u.uColorB.value as THREE.Color).setHex(cfg.colorB);
    const blending = cfg.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    if (this.material.blending !== blending) {
      this.material.blending = blending;
      this.material.needsUpdate = true;
    }
  }

  update(frame: WeatherFrame): void {
    const visible = frame.quality >= 0.55;
    this.points.visible = visible;
    if (!visible) return;
    const u = this.material.uniforms;
    u.uTime.value = frame.time;
    u.uPixelRatio.value = Math.min(2, frame.pixelRatio);
    u.uNight.value = frame.night;
    const count = frame.reduced || frame.quality < 0.85 ? 140 : 230;
    this.points.geometry.setDrawRange(0, count);
    this.points.position.set(frame.x, 0, frame.z);
  }
}

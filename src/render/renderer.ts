import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Game } from '../game/game';
import type { Enemy, SlotRuntime } from '../types';
import { BUILDINGS } from '../data/buildings';
import { BALANCE, HERO_HEIGHT, damageState, donjonFootprint, type DamageState } from '../data/balance';
import { CHAPTERS, chapterOf } from '../data/chapters';
import { fmt } from '../data/balance';
import { costForBuild } from '../game/progress';
import { pick, t } from '../data/i18n';
import { GeoBuilder, MAT, windUniform } from './three/materials';
import { FLAME_MAT, GROWTH, KIT_FOOT, KIT_HEIGHT, gearAngle, kitBuilding, kitDonjon, kitGhost, campProp, collapse, kitMaterial } from './three/kit';
import { dayPartOf, formatClock, hourAt, lightingAt, mixHex, seasonDef, seasonOf, type DayPart, type SeasonId } from './environment';
import { WarmLights, type LightAnchor } from './three/lights';
import { Weather } from './three/weather';
import { buildPit, buildTrainingGround, pitTorchSpots, trainingTorchSpots } from './three/zones';
import { TRAINING_STATIONS } from '../data/training-circuit';
import { PIT_BURN_SECONDS, PIT_TRAP_COUNT, pitTrapSpots } from '../data/pit';
import { trainingUnlocked, pitUnlocked, trainingUpgradePoint, pitUpgradePoint, trainingUpgradeCost, pitUpgradeCost, upgradeTraining, upgradePit, trainingRooms } from '../game/field-zones';
import { defenseRangeAt } from '../game/defense-range';
import { geometryIssues, geometryProfile } from './three/merge';
import { auditIssues, auditScene, framingIssues, type AuditReport } from './scene-audit';
import { fitDistance } from './camera-frame';
import type { BuildingType } from '../types';
import { EnemyViews, HeroView } from './three/actors';
import { iconFor } from '../ui/icons';
import { Scenery } from './three/scenery';
import { gateTorchSpots, rampartModel, rampartYardModel, type FortState } from './three/ramparts';
import { rampartDescription, rampartName } from '../data/rampart';
import { approachLanes, gateAngles, gateRadius } from '../data/lanes';
import { baileyGates } from '../data/bailey';
import { animateWater } from './three/water';
import { SUN_OFFSET, fitShadowBox, lightSpacePoint, shadowTexelSize, visibleGroundBox } from './shadow-fit';
import { planCanvas, samePlan, type CanvasPlan } from './canvas-size';

/** Billboard text used by the scale gallery. */
function labelSprite(text: string, height = 34): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(12,18,24,0.78)';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#f3ead6';
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(80, 20, 1);
  sprite.position.y = height;
  return sprite;
}

/** White dashed build ring, straight out of the reference ads. */
let dashedRingTex: THREE.CanvasTexture | null = null;
function dashedRingTexture(): THREE.CanvasTexture {
  if (dashedRingTex) return dashedRingTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  // The soft fill used to be a second disc mesh per plot, which cost one draw
  // call for every upgrade circle in a full village (~30). Baking it into the
  // same texture keeps the look and halves the cost.
  const radius = size / 2 - 22;
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 9;
  ctx.setLineDash([22, 15]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  dashedRingTex = tex;
  return tex;
}

/** Bold white dashed ring for the zone ground markers (ember tile, lit workshop). */
let zoneRingTex: THREE.CanvasTexture | null = null;
function zoneRingTexture(): THREE.CanvasTexture {
  if (zoneRingTex) return zoneRingTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const radius = size / 2 - 24;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 17;
  ctx.setLineDash([30, 15]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  zoneRingTex = tex;
  return tex;
}

/**
 * A ring of 18 solid arcs (12° drawn, 8° gap) in unit coordinates. It reads as
 * dashed at any distance, unlike a 1 px WebGL line, which disappears on a
 * phone. Scaled to the wanted radius by the mesh transform.
 */
function dashedRingGeometry(): THREE.BufferGeometry {
  const arcs = 18;
  const fill = (Math.PI * 2 * 12) / 360;
  const gap = (Math.PI * 2) / arcs;
  const inner = 0.972;
  const outer = 1;
  const positions: number[] = [];
  for (let i = 0; i < arcs; i++) {
    const a0 = i * gap;
    const a1 = a0 + fill;
    const quad = [
      [inner * Math.cos(a0), inner * Math.sin(a0)],
      [outer * Math.cos(a0), outer * Math.sin(a0)],
      [outer * Math.cos(a1), outer * Math.sin(a1)],
      [inner * Math.cos(a0), inner * Math.sin(a0)],
      [outer * Math.cos(a1), outer * Math.sin(a1)],
      [inner * Math.cos(a1), inner * Math.sin(a1)],
    ];
    for (const [x, y] of quad) positions.push(x, 0, y);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export class Renderer {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  cssW = 1;
  cssH = 1;
  dpr = 1;
  camX = 450;
  camY = 450;
  /** A3 — slow orbit around the keep while the title screen is up. */
  titleMode = false;
  private titleAngle = 0.7;
  zoom = 1;
  /** User zoom: 0.7 (far) … 1.4 (close), remembered between sessions. */
  zoomFactor = 1;
  private zoomTarget = 1;
  private occludables: { group: THREE.Group; materials: THREE.Material[] }[] = [];
  private occludedNow = new Set<THREE.Group>();
  private occlusionClock = 0;
  private occluderRay = new THREE.Raycaster();
  time = 0;
  /** Used by the capture script to frame a clean lineup of models. */
  freezeCamera = false;
  /** Proof captures hide the tutorial arrow so it cannot cover the subject. */
  hideGuide = false;
  /** G3 — red ground telegraph for the boss' two announced attacks. */
  private telegraphGroup: THREE.Group | null = null;
  private telegraphRing: THREE.Mesh | null = null;
  private telegraphCone: THREE.Mesh | null = null;
  /** G2 — 3 s survey of the Donjon after an upgrade, skippable. */
  private cinematicT = 0;
  private cinematicActive = false;
  private cinematicDone: (() => void) | null = null;
  /** F2.1 — watermill wheels and windmill fans found in the built world. */
  private machines: THREE.Object3D[] = [];
  private machineWorld = -1;
  // B4 — gears, bellows and ballistae, one instanced mesh per family so the
  // whole village adds three draw calls, not one per building.
  private mechGears?: THREE.InstancedMesh;
  private mechBellows?: THREE.InstancedMesh;
  private mechBallistae?: THREE.InstancedMesh;
  private mechSpecs: { kind: 0 | 1 | 2; x: number; z: number; y: number; phase: number; scale: number }[] = [];
  private mechKey = '';
  private mechTime = 0;
  private mechDummy = new THREE.Object3D();
  private mechGearAngle = 0;
  private mechBellowsScale = 1;
  private mechBallistaYaw = 0;
  /** F0.3 — deterministic captures: no idle mixer, no camera easing. */
  visualFrozen = false;
  /** G8 — automatic power saving (low battery or hidden tab). */
  powerSave = false;
  /** G1 — one instanced silhouette for the hero, bosses, elites and crowd. */
  private markers: THREE.InstancedMesh | null = null;
  private markerTargets: { x: number; y: number }[] = [];
  private markerRay = new THREE.Raycaster();
  private markerColor = new THREE.Color();
  /** F1c — visible damage on the gatehouses and the bridge. */
  private fortState: FortState = 'intact';
  private fortBase = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  private fortDebris: THREE.Group | null = null;

  private sun: THREE.DirectionalLight;
  private fill: THREE.DirectionalLight;
  private rim: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private ambient: THREE.AmbientLight;
  private sunDisc: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private torchLights: THREE.PointLight[] = [];
  private heroLight: THREE.PointLight;
  private warmLights: WarmLights;
  private weather: Weather;
  private gateLights: LightAnchor[] = [];
  private zoneLights: LightAnchor[] = [];
  private lightAnchors: LightAnchor[] = [];
  private rankedLights: LightAnchor[] = [];
  private ringAnchor = { x: 0, y: 0.4, z: 0, radius: 17, inner: 13 / 17, color: new THREE.Color(0xdcb56a), opacity: 0.42 };
  private warmLightsHidden = false;
  private envLook = lightingAt(16);
  private torchVec = new THREE.Vector3();
  private envOverride: { season?: SeasonId; hour?: number } | null = null;
  private env: { season: SeasonId; hour: number; clock: string; part: DayPart; dark: number; night: boolean } = {
    season: 'spring',
    hour: 16,
    clock: '16:00',
    part: 'afternoon',
    dark: 0.04,
    night: false,
  };
  private scenery: Scenery;
  private heroView = new HeroView();

  /** Hero anatomy/animation readings, exposed for the B2 regression test. */
  /** I1 — reference pose for the shadow-penumbra diagnostic. */
  canonicalHeroPose(): void {
    this.heroView.canonicalPose();
  }

  heroMetrics(): ReturnType<HeroView['metrics']> {
    return this.heroView.metrics();
  }

  /** D4 hero sheet as a PNG data URL. */
  heroSheet(armorOnly = false): string {
    return this.heroView.sheet(armorOnly);
  }
  private enemies: EnemyViews;
  private donjonGroup: THREE.Group | null = null;
  private donjonLevel = 0;
  private donjonKeepX = 0;
  private donjonKeepY = 0;
  private ramparts: THREE.Group | null = null;
  private trainingGroup: THREE.Group | null = null;
  private trainingLevel = 0;
  private trainingRoomCount = -1;
  /** G — firing radius of the defence plot whose circle holds the hero. */
  private rangeRing: THREE.Mesh | null = null;
  /** Dashed ring of the reach the NEXT tier would give, same plot. */
  private nextRangeRing: THREE.Mesh | null = null;
  /** "12 → 15" label pinned above the plot while the range rings show. */
  private rangeLabel: HTMLElement | null = null;
  private trainingAnimated: THREE.Object3D[] = [];
  private pitGroup: THREE.Group | null = null;
  private pitLevel = 0;
  private pitAnimated: THREE.Object3D[] = [];
  private upgradeRings: THREE.Mesh[] = [];
  /** Ground markers for the active ember tile and the lit training workshop. */
  private zoneMarkers: THREE.InstancedMesh | null = null;
  private zoneMarkerDummy = new THREE.Object3D();
  private zoneMarkerHot = new THREE.Color(0xffe8a0);
  private zoneMarkerTmp = new THREE.Color();
  private trainingZoom = 1;
  /** Current shadow box half size, fitted to the visible ground on every frame. */
  private shadowHalf = 640;
  /** Camera distance of the last frame, for the spawn-visibility ring. */
  private cameraDistance = 1391;
  /** Last canvas plan that was actually applied, and the reallocation count. */
  private canvasPlan: CanvasPlan | null = null;
  private resizeAllocations = 0;
  private resizeSkips = 0;
  private galleryKey = '';
  readonly gallery = typeof location !== 'undefined' && new URLSearchParams(location.search).get('debug') === 'gallery';
  private rampartKey = '';
  private slotViews = new Map<string, { group: THREE.Group | null; ring: THREE.Mesh | null; ghost: THREE.Group | null; key: string }>();
  private coinMesh: THREE.InstancedMesh;
  private soldierMeshes: THREE.InstancedMesh[] = [];
  private projectileMeshes: THREE.InstancedMesh[] = [];
  private projectileKinds: string[] = [];
  private particleGeometry: THREE.BufferGeometry;
  private particleMat: THREE.ShaderMaterial;
  private particlePoints: THREE.Points;
  private particleCapacity = 900;
  private firePoints: THREE.Points;
  private fireGeometry: THREE.BufferGeometry;
  private shockMeshes: THREE.Mesh[] = [];
  private labelsRoot: HTMLElement;
  private arrowsRoot: HTMLElement;
  private vignette: HTMLElement | null;
  private slotLabels = new Map<string, HTMLElement>();
  private damageAlerts = new Map<string, HTMLElement>();
  readonly damageGallery = typeof location !== 'undefined' && new URLSearchParams(location.search).get('view') === 'damage';
  /** E3: one building, one tier, neutral studio background, fixed camera. */
  readonly tierGallery = typeof location !== 'undefined' && new URLSearchParams(location.search).get('debug') === 'tiers';
  private tierScene: THREE.Scene | null = null;
  private tierCamera: THREE.PerspectiveCamera | null = null;
  private tierType: BuildingType = 'archers';
  private tierNumber = 1;
  private damageCells: { label: string; group: THREE.Group }[] = [];
  private sootLight?: THREE.MeshStandardMaterial;
  private sootHeavy?: THREE.MeshStandardMaterial;
  private rubbleGeo?: THREE.BufferGeometry;
  private floatLabels: HTMLElement[] = [];
  private bossHud: HTMLElement | null;
  private bossHudName: HTMLElement | null;
  private bossHudFill: HTMLElement | null;
  private bossHudHp: HTMLElement | null;
  private bossHudKey = '';
  private hpBars: THREE.InstancedMesh;
  private hpFills: THREE.InstancedMesh;
  private hpRight = new THREE.Vector3();
  private slotLabelKeys = new Map<string, string>();
  private coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  private tmpColor = new THREE.Color();
  private lastCoinCount = -1;
  private lastSoldierCount = -1;
  private lastProjectileCount = -1;
  private lastParticleCount = -1;
  private arrowEls: HTMLElement[] = [];
  private guide: THREE.Group | null = null;
  private guideThread: THREE.Line | null = null;
  private guideRing: THREE.Mesh | null = null;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private sky: THREE.Mesh;
  private quality = -1;
  private materialMaps = new Map<THREE.MeshStandardMaterial, { normal: THREE.Texture | null; roughness: THREE.Texture | null }>();
  private chapter = 0;
  private worldSize = 0;
  private lastHudWave = -1;
  private tmpObject = new THREE.Object3D();

  constructor(canvas: HTMLCanvasElement, antialias = true) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // The meadow used to clip to a neon green under a 1.18 exposure + 2.6 sun.
    // The ad-bright 1.06 then pushed the painted greens into a toy palette;
    // a slightly underexposed key lets the ground keep its depth.
    // Golden hour: a slightly underexposed key keeps the olive grass deep and
    // lets the warm sun and the cool fill do the contrast work.
    this.renderer.toneMappingExposure = 1.42;
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.enabled = true;
    // I1.3 — PCF with a one-texel kernel instead of PCFSoft: at the fitted box
    // size (0.5–0.8 world units per texel) the soft variant spread the edge
    // over four texels, a 4–5 px penumbra the player reads as "blurry".
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // near = 20 instead of 1: the diorama is never closer than ~400 units, and
    // the extra depth precision is what stops the flat ground decals z-fighting.
    // 27°: long-lens diorama framing. The old 35° lens plus a 424-unit frame
    // put the camera on top of the keep, which is why every prop looked huge.
    this.camera = new THREE.PerspectiveCamera(27, 1, 20, 6000);
    this.camera.position.set(450, 1200, 1600);
    try {
      const stored = Number(localStorage.getItem('dr-zoom') ?? '1');
      if (Number.isFinite(stored)) this.zoomTarget = Math.max(0.7, Math.min(1.4, stored));
    } catch {
      this.zoomTarget = 1;
    }

    // Golden-hour haze: warm at the horizon, cool olive in the far hills.
    this.scene.background = new THREE.Color(0x6d7f80);
    this.scene.fog = new THREE.Fog(0xc2b294, 620, 2600);

    // A cool sky fill against a warm key is what gives the reference art its
    // blue shadow sides; the old neutral hemisphere flattened everything.
    this.hemi = new THREE.HemisphereLight(0x9db4cf, 0x584d3a, 0.9);
    this.scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0x4c5666, 0.26);
    this.scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight(0xffc48c, 2.45);
    this.sun.castShadow = true;
    // Long, soft shadows: the key sits low, and the fill keeps them blue
    // instead of black. A 2048 map over the bailey is enough at this angle.
    this.sun.shadow.intensity = 0.72;
    this.sun.shadow.mapSize.set(4096, 4096);
    // The bounds are refitted to the visible ground on the first frame
    // (fitShadowBox); this is a sane box for the frames before that.
    this.sun.shadow.camera.left = -this.shadowHalf;
    this.sun.shadow.camera.right = this.shadowHalf;
    this.sun.shadow.camera.top = this.shadowHalf;
    this.sun.shadow.camera.bottom = -this.shadowHalf;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 1900;
    this.sun.shadow.camera.updateProjectionMatrix();
    // I1.3 — recalibrated for the fitted box (texel 0.5–0.8 world units): a
    // 1.5-texel soft kernel keeps the hero's penumbra under two screen pixels
    // instead of the 4–5 px a radius of 3 produced, and the small bias pair
    // removes acne without lifting the contact shadow off the ground.
    this.sun.shadow.radius = 1;
    this.sun.shadow.bias = -0.00008;
    this.sun.shadow.normalBias = 0.9;
    // Sane light until the first updateCamera(): captures may freeze the view.
    this.sun.target.position.set(450, 0, 450);
    this.sun.position.copy(this.sun.target.position).add(SUN_OFFSET);
    this.scene.add(this.sun, this.sun.target);
    this.fill = new THREE.DirectionalLight(0x6f93c4, 0.5);
    this.fill.position.set(-420, 210, -280);
    this.scene.add(this.fill);
    // Cool counter-key from behind the subject. No shadows: it only separates
    // silhouettes from the grass, which is what makes the reference stills read.
    this.rim = new THREE.DirectionalLight(0x9db9dd, 0.8);
    this.rim.castShadow = false;
    this.scene.add(this.rim);
    this.scene.add(this.rim.target);
    this.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(36, 16, 10), new THREE.MeshBasicMaterial({ color: 0xffd6a0, fog: false }));
    this.scene.add(this.sunDisc);

    // A real gradient sky instead of a flat clear colour. It costs one draw
    // call and fills the band above the diorama with warm haze.
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x314f63) },
        uHorizon: { value: new THREE.Color(0xe2b183) },
        uWarm: { value: new THREE.Color(0xffd39b) },
      },
      // `precision highp float` is explicit in every hand-written shader: the
      // default in WebGL is mediump in the fragment stage, which on some
      // mobile GPUs bands the sky gradient and makes the ground shader step.
      vertexShader: `precision highp float;\nvarying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `precision highp float;\nuniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uWarm; varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uHorizon, uTop, smoothstep(0.42, 0.86, h));
          float sun = pow(max(0.0, dot(normalize(vDir), normalize(vec3(0.45, 0.4, -0.8)))), 7.0);
          col += uWarm * sun * 0.28;
          // 8-bit dithering against the gradient banding the old sky showed.
          float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
          gl_FragColor = vec4(col + dither / 255.0, 1.0);
        }`,
    });
    this.skyMat = skyMat;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(4200, 24, 14), skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);

    // The old golden dust motes are gone: the seasonal weather points now
    // carry the air of the scene, for one draw call instead of two.
    for (let i = 0; i < 4; i++) {
      const light = new THREE.PointLight(0xff9f42, 0, 330, 1.6);
      light.castShadow = false;
      this.torchLights.push(light);
      this.scene.add(light);
    }
    // The king's own torch gets its own warm point light, so night never
    // swallows the hero even far from the camp.
    this.heroLight = new THREE.PointLight(0xffb259, 0, 250, 1.5);
    this.heroLight.castShadow = false;
    this.scene.add(this.heroLight);
    // Seasonal air particles and the warm halos are one draw call each.
    this.weather = new Weather();
    this.scene.add(this.weather.points);
    this.warmLights = new WarmLights();
    this.scene.add(this.warmLights.group);

    this.scenery = new Scenery(this.scene);
    if (this.tierGallery) this.buildTierStudio();
    // HeroView tags its visual child; the group also carries the ground ring.
    this.scene.add(this.heroView.group);

    // Wheel / pinch zoom between 0.7 and 1.4, remembered.
    this.canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        this.setZoomTarget(this.zoomTarget * (event.deltaY < 0 ? 1.07 : 0.93));
      },
      { passive: false },
    );
    let pinch = 0;
    this.canvas.addEventListener('touchstart', (event) => {
      if (event.touches.length === 2) pinch = Math.hypot(event.touches[0].clientX - event.touches[1].clientX, event.touches[0].clientY - event.touches[1].clientY);
    }, { passive: true });
    this.canvas.addEventListener('touchmove', (event) => {
      if (event.touches.length !== 2 || pinch <= 0) return;
      const now = Math.hypot(event.touches[0].clientX - event.touches[1].clientX, event.touches[0].clientY - event.touches[1].clientY);
      if (now > 0) this.setZoomTarget(this.zoomTarget * (now / pinch));
      pinch = now;
    }, { passive: true });
    this.canvas.addEventListener('touchend', () => { pinch = 0; }, { passive: true });
    this.enemies = new EnemyViews(this.scene);

    // 0.12 H across: a pickup the hero can see, not a dinner plate that hides
    // the enemies behind it.
    const coinGeo = new THREE.CylinderGeometry(2.0, 2.0, 0.7, 14);
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xe8b64a, metalness: 0.92, roughness: 0.22, emissive: 0x5a3900, emissiveIntensity: 0.38 });
    this.coinMesh = new THREE.InstancedMesh(coinGeo, coinMat, 260);
    this.coinMesh.castShadow = true;
    this.coinMesh.frustumCulled = false;
    this.coinMesh.userData.scaleAudit = 'coin';
    this.coinMesh.userData.auditMeasure = 'width';
    this.scene.add(this.coinMesh);

    // Little blue soldiers with a spear and shield, built once and instanced.
    const soldierBuilder = new GeoBuilder();
    soldierBuilder.cylinder(3.6, 4.4, 10, new THREE.MeshStandardMaterial({ color: 0x355b82, roughness: 0.7 }), [0, 8, 0], 8);
    soldierBuilder.sphere(4.4, new THREE.MeshStandardMaterial({ color: 0xe8c9a0, roughness: 0.85 }), [0, 16.5, 0]);
    soldierBuilder.add(new THREE.SphereGeometry(4.8, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), MAT.metal, [0, 18, 0]);
    soldierBuilder.cylinder(0.75, 0.85, 18, MAT.woodDark, [4.2, 13, 1.6], 5);
    soldierBuilder.add(new THREE.ConeGeometry(1.2, 4, 4), MAT.metal, [4.2, 23, 1.6]);
    soldierBuilder.box(1.2, 8, 7, MAT.clothRed, [-4.2, 10, 2]);
    const soldierGroup = soldierBuilder.build();
    soldierGroup.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const im = new THREE.InstancedMesh(child.geometry, child.material, 60);
      im.castShadow = true;
      im.frustumCulled = false;
      im.count = 0;
      this.soldierMeshes.push(im);
      this.scene.add(im);
    });

    const projectileDefs: { kind: string; geo: THREE.BufferGeometry; mat: THREE.Material }[] = [
      { kind: 'arrow', geo: new THREE.CylinderGeometry(0.5, 0.65, 9.5, 4), mat: new THREE.MeshStandardMaterial({ color: 0xe5d7b0, roughness: 0.7 }) },
      { kind: 'magic', geo: new THREE.OctahedronGeometry(3.2, 0), mat: new THREE.MeshStandardMaterial({ color: 0x9fe3ff, emissive: 0x3cb4ff, emissiveIntensity: 2.5 }) },
      { kind: 'fire', geo: new THREE.SphereGeometry(3.4, 8, 6), mat: new THREE.MeshStandardMaterial({ color: 0xff9c42, emissive: 0xd84a0e, emissiveIntensity: 2 }) },
      { kind: 'stone', geo: new THREE.DodecahedronGeometry(4, 0), mat: new THREE.MeshStandardMaterial({ color: 0x7d776d, roughness: 0.9 }) },
    ];
    for (const def of projectileDefs) {
      const im = new THREE.InstancedMesh(def.geo, def.mat, 100);
      im.frustumCulled = false;
      im.castShadow = false;
      im.userData.scaleAudit = 'projectile';
      this.projectileMeshes.push(im);
      this.projectileKinds.push(def.kind);
      this.scene.add(im);
    }

    this.particleGeometry = this.makeParticleBuffer();
    this.particleMat = this.makeParticleMaterial(false);
    this.particlePoints = new THREE.Points(this.particleGeometry, this.particleMat);
    this.particlePoints.frustumCulled = false;
    this.scene.add(this.particlePoints);
    this.fireGeometry = this.makeParticleBuffer();
    const fireMat = this.makeParticleMaterial(true);
    this.firePoints = new THREE.Points(this.fireGeometry, fireMat);
    this.firePoints.frustumCulled = false;
    this.scene.add(this.firePoints);

    for (let i = 0; i < 18; i++) {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockMeshes.push(mesh);
    }

    this.labelsRoot = document.getElementById('world-labels') as HTMLElement;
    this.arrowsRoot = document.getElementById('wave-arrows') as HTMLElement;
    this.bossHud = document.getElementById('boss-hud');
    this.bossHudName = document.getElementById('boss-name');
    this.bossHudFill = document.getElementById('boss-fill');
    this.bossHudHp = document.getElementById('boss-hp');

    // Small floating health bars, instanced: only damaged enemies near the
    // hero get one, so a 200-enemy wave stays readable and cheap.
    // 0.8 H wide, 4.2 units tall, sitting right above the skull. The old
    // 20×3.4 bar floated 22 units over a 27-unit raider.
    const barGeo = new THREE.PlaneGeometry(27.2, 4.2);
    const fillGeo = new THREE.PlaneGeometry(25.4, 2.6);
    fillGeo.translate(12.7, 0, 0);
    const bgMat = new THREE.MeshBasicMaterial({ color: 0x0b0805, transparent: true, opacity: 0.9, depthWrite: false });
    const fillMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false });
    this.hpBars = new THREE.InstancedMesh(barGeo, bgMat, 44);
    this.hpFills = new THREE.InstancedMesh(fillGeo, fillMat, 44);
    for (const mesh of [this.hpBars, this.hpFills]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.renderOrder = 6;
      this.scene.add(mesh);
    }
    const barWhite = new THREE.Color(0xffffff);
    for (let i = 0; i < 44; i++) this.hpFills.setColorAt(i, barWhite);

    for (let i = 0; i < 4; i++) {
      const arrow = document.createElement('div');
      arrow.className = 'wave-arrow';
      this.arrowsRoot?.appendChild(arrow);
      this.arrowEls.push(arrow);
    }
    // A big painted arrow on the grass, pointing at the first build circle.
    const guide = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(0, 34);
    shape.lineTo(22, 4);
    shape.lineTo(9, 4);
    shape.lineTo(9, -30);
    shape.lineTo(-9, -30);
    shape.lineTo(-9, 4);
    shape.lineTo(-22, 4);
    shape.closePath();
    const guideMesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0xd8b26a, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
    guideMesh.rotation.x = -Math.PI / 2;
    guideMesh.position.y = 0.8;
    guide.add(guideMesh);
    guide.visible = false;
    this.scene.add(guide);
    this.guide = guide;
    // A luminous thread on the grass, always pointing at the next circle the
    // player can actually pay for. It is the ad's "follow me" cue and removes
    // every "what do I do now" pause between two purchases.
    const threadGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 1.4, 0), new THREE.Vector3(0, 1.4, 0)]);
    this.guideThread = new THREE.Line(
      threadGeo,
      new THREE.LineBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }),
    );
    this.guideThread.visible = false;
    this.guideThread.renderOrder = 6;
    this.scene.add(this.guideThread);
    this.guideRing = new THREE.Mesh(
      new THREE.RingGeometry(15, 22, 36),
      new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
    );
    this.guideRing.rotation.x = -Math.PI / 2;
    this.guideRing.position.y = 1.1;
    this.guideRing.visible = false;
    this.scene.add(this.guideRing);
    // G — the tower range ring: one mesh, scaled to the building's real
    // firing radius whenever the hero stands in that building's circle.
    this.rangeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.955, 1, 96),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
    );
    this.rangeRing.rotation.x = -Math.PI / 2;
    this.rangeRing.position.y = 1.25;
    this.rangeRing.visible = false;
    this.rangeRing.userData.scaleAudit = null;
    this.scene.add(this.rangeRing);
    // The next tier's reach: 18 arcs, so the shape reads as dashed even on a
    // phone where a 1 px WebGL line would vanish. Same colour family, the
    // difference is the shape, not the hue.
    this.nextRangeRing = new THREE.Mesh(
      dashedRingGeometry(),
      new THREE.MeshBasicMaterial({ color: 0xffe9b0, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
    );
    this.nextRangeRing.rotation.x = -Math.PI / 2;
    this.nextRangeRing.position.y = 1.28;
    this.nextRangeRing.visible = false;
    this.scene.add(this.nextRangeRing);
    this.rangeLabel = document.createElement('div');
    this.rangeLabel.className = 'range-next-label';
    this.rangeLabel.style.opacity = '0';
    this.arrowsRoot?.appendChild(this.rangeLabel);
    this.vignette = document.getElementById('vignette');
    this.resize();
    this.scenery.whenReady(() => {
      this.scenery.rebuild(this.worldSize || 900, 1, this.chapter || 1, (this.worldSize || 900) / 2, (this.worldSize || 900) / 2, this.env.season);
    });
  }

  private makeParticleBuffer(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(this.particleCapacity * 3);
    const colors = new Float32Array(this.particleCapacity * 3);
    const sizes = new Float32Array(this.particleCapacity);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geo.setDrawRange(0, 0);
    return geo;
  }

  private makeParticleMaterial(additive: boolean): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { uPixelRatio: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `precision highp float;
        attribute float size;
        varying vec3 vColor;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * uPixelRatio * (260.0 / max(30.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `precision highp float;
        varying vec3 vColor;
        void main() {
          vec2 d = gl_PointCoord - vec2(0.5);
          float a = smoothstep(0.5, 0.08, length(d));
          gl_FragColor = vec4(vColor, a * 0.78);
        }`,
      vertexColors: true,
    });
  }

  /**
   * Resize the drawing buffer, but only when the device-pixel size changed.
   * `force` is for the WebGL-context-restored path, where the canvas may have
   * been cleared behind our back.
   */
  resize(force = false): void {
    const rect = this.canvas.getBoundingClientRect();
    this.cssW = Math.max(320, rect.width || window.innerWidth);
    this.cssH = Math.max(320, rect.height || window.innerHeight);
    const dprCap = this.coarse
      ? this.quality >= 0.9
        ? 1.5
        : this.quality >= 0.65
          ? 1.25
          : 1
      : this.quality >= 0.9
        ? 1.75
        : this.quality >= 0.65
          ? 1.35
          : 1;
    this.dpr = Math.min(dprCap, window.devicePixelRatio || 1);
    const renderScale = (this.quality >= 0 && this.quality < 0.6 ? 0.75 : 1) * (this.powerSave ? 0.72 : 1);
    // Rounding happens once, on the device-pixel size: a 1 CSS px toolbar
    // move at DPR 2 does not reallocate anything.
    const plan = planCanvas(this.cssW, this.cssH, this.dpr, renderScale);
    this.cssW = plan.cssWidth;
    this.cssH = plan.cssHeight;
    if (!force && samePlan(this.canvasPlan, plan)) {
      this.resizeSkips += 1;
      return;
    }
    this.canvasPlan = plan;
    this.resizeAllocations += 1;
    this.renderer.setPixelRatio(plan.pixelRatio);
    this.renderer.setSize(plan.cssWidth, plan.cssHeight, false);
    this.camera.aspect = this.cssW / this.cssH;
    this.camera.updateProjectionMatrix();
    if (this.tierCamera) {
      this.tierCamera.aspect = this.cssW / this.cssH;
      this.tierCamera.updateProjectionMatrix();
    }
    this.composer?.setSize(this.cssW, this.cssH);
    this.composer?.setPixelRatio(this.dpr * renderScale);
    this.particleMat.uniforms.uPixelRatio.value = this.dpr * renderScale;
    const fireMaterial = this.firePoints.material as THREE.ShaderMaterial;
    fireMaterial.uniforms.uPixelRatio.value = this.dpr * renderScale;
  }

  private setQuality(g: Game): void {
    const q = g.quality;
    if (q === this.quality) return;
    this.quality = q;
    const high = q >= 0.9;
    const medium = q >= 0.7;
    this.renderer.shadowMap.enabled = medium;
    this.sun.castShadow = medium;
    // High tier doubles the map: the penumbra is ~5 texels wide, and at 2048
    // over a ~1 280 u box it measured 5.4 px on the WebKit runner — over the
    // 5 px ceiling. 4096 halves the texel, lands ~2.4 px and costs 64 MB of
    // depth only on the high tier (mobile/coarse stays at 1024).
    // WebKit draws the same 4096 map with its own depth comparison and
    // measured 5.9 px on the penumbra gate where Chromium reads 3.0. 6144
    // brings WebKit under 5 px and Chromium near 2; mobile stays at 1024.
    const shadowSize = this.coarse ? (medium ? 1024 : 512) : high ? 6144 : medium ? 1536 : 512;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    // three only allocates the shadow map once: without dropping it here a
    // quality change would keep the old resolution while the texel-size maths
    // (and therefore the snapping) used the new one.
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.scenery.setQuality(high);
    if (this.vignette) this.vignette.style.display = q > 0.6 ? 'block' : 'none';
    this.setMaterialDetail(medium);
    if (high && !this.coarse && !this.composer) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(this.cssW, this.cssH), 0.16, 0.4, 0.9);
      this.composer.addPass(this.bloom);
    }
    if (!high && this.composer) {
      this.bloom?.dispose();
      this.composer.dispose();
      this.composer = null;
      this.bloom = null;
    }
    this.resize();
  }

  private setMaterialDetail(detail: boolean): void {
    const materials = new Set<THREE.MeshStandardMaterial>();
    this.scene.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const list = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of list) {
        if (material instanceof THREE.MeshStandardMaterial && (material.normalMap || material.roughnessMap)) materials.add(material);
      }
    });
    for (const material of materials) {
      // Water keeps its 128 px ripple map at every quality: it is the only
      // thing that reads as water at the game camera, and it costs almost
      // nothing next to the terrain's maps.
      if (!detail && material.userData.keepNormal) continue;
      if (!this.materialMaps.has(material)) {
        this.materialMaps.set(material, { normal: material.normalMap ?? null, roughness: material.roughnessMap ?? null });
      }
      const stored = this.materialMaps.get(material)!;
      material.normalMap = detail ? stored.normal : null;
      material.roughnessMap = detail ? stored.roughness : null;
      material.needsUpdate = true;
    }
  }

  updateCamera(g: Game, dt: number): void {
    if (this.freezeCamera) return;
    if (!Number.isFinite(g.hero.x) || !Number.isFinite(g.hero.y) || !Number.isFinite(g.worldSize)) {
      g.hero.x = 450;
      g.hero.y = 524;
    }
    const aspect = this.cssW / this.cssH;
    const portrait = aspect < 0.9;
    // A diorama shot: hero, keep, build circle and incoming road all fit, and
    // the tallest building stays under 45 % of the frame. The old 424×492
    // frame at 35° filled the screen with two houses; these numbers roughly
    // double the visible ground (verified by test/camera.test.ts).
    // E1 — contain framing. The vertical target is fixed (640 units) on every
    // landscape screen, so an ultra-wide monitor reveals more ground instead
    // of enlarging the hero. The Donjon no longer inflates the target with its
    // level: a taller keep must stay inside the same diorama.
    const targetWidth = portrait ? 360 : 760;
    const targetHeight = portrait ? 700 : 640;
    // User zoom 0.7–1.4 multiplies the fitted distance.
    this.zoomFactor += (this.zoomTarget - this.zoomFactor) * (this.visualFrozen ? 1 : Math.min(1, dt * 9));
    let distance = fitDistance({ fov: this.camera.fov, aspect, targetWidth, targetHeight, zoom: this.zoomFactor });
    // E6.2/F1b — a light push-in while the king trains, and a tighter pit
    // camera so every fighter reads at more than 4 % of the screen height.
    const nearPit = !!g.zones && Math.hypot(g.hero.x - g.zones.pit.x, g.hero.y - g.zones.pit.y) < g.zones.pit.rx * 1.35;
    const wantZoom = g.zones?.training.active ? 1.18 : nearPit ? 1.7 : 1;
    this.trainingZoom += (wantZoom - this.trainingZoom) * (this.visualFrozen ? 1 : Math.min(1, dt * 3));
    distance /= this.trainingZoom;
    // G2 — after a Donjon upgrade the camera steps back over the keep for
    // three seconds, then hands control back. A tap anywhere skips it.
    if (this.cinematicActive) {
      this.cinematicT += dt;
      const t = this.cinematicT;
      const ramp = t < 0.55 ? t / 0.55 : t > 2.35 ? Math.max(0, 1 - (t - 2.35) / 0.65) : 1;
      distance *= 1 + 1.15 * Math.max(0, Math.min(1, ramp));
      this.camX += (g.keepX - this.camX) * Math.min(1, dt * 2.2);
      this.camY += (g.keepY - this.camY) * Math.min(1, dt * 2.2);
      if (t >= 3) {
        this.cinematicActive = false;
        const done = this.cinematicDone;
        this.cinematicDone = null;
        done?.();
      }
    }
    // A3 — a slow camera orbit around the base, behind the title screen. It
    // uses the same world and shadows as the game, so the title is a real
    // view of the keep, not a painted backdrop.
    if (this.titleMode) {
      this.titleAngle += dt * 0.07;
      distance *= 1.18;
    }
    this.zoom = 720 / distance;
    this.cameraDistance = distance;
    const follow = this.visualFrozen ? 1 : Math.min(1, dt * 4.2);
    if (this.titleMode) {
      this.camX = g.keepX + Math.cos(this.titleAngle) * 940;
      this.camY = g.keepY + Math.sin(this.titleAngle) * 940;
    } else {
      this.camX += (g.hero.x - this.camX) * follow;
      this.camY += (g.hero.y - this.camY) * follow;
    }
    if (!Number.isFinite(this.camX)) this.camX = g.hero.x;
    if (!Number.isFinite(this.camY)) this.camY = g.hero.y;
    const elevation = THREE.MathUtils.degToRad(52);
    const offsetZ = Math.cos(elevation) * distance;
    const offsetY = Math.sin(elevation) * distance;
    const shakeX = g.shakeX * 0.6;
    const shakeY = g.shakeY * 0.6;
    this.camera.position.set(this.camX + shakeX, offsetY, this.camY + offsetZ + shakeY);
    this.camera.lookAt(this.camX + shakeX * 0.3, 0, this.camY - 26);
    this.camera.updateMatrixWorld();
    const fog = this.scene.fog as THREE.Fog;
    if (fog) {
      // Keep the whole playfield clear; fog is only a horizon dissolve.
      fog.near = distance * 1.7;
      fog.far = distance * 4.4;
    }
    // Low key from the left: long shadows across the grass, warm rim on the
    // west faces and blue shadow sides. The direction is fixed and only the
    // map centre follows the camera, snapped to whole texels: a light that
    // drifts by fractions of a texel makes every shadow edge shimmer (worst
    // on Safari). The box is fitted to the ground actually on screen, so it
    // stays as small (sharp) as the viewport allows and still contains every
    // caster at the frame edge.
    const box = fitShadowBox(this.camX, this.camY, this.camera.fov, aspect, distance, this.sun.shadow.mapSize.x, this.sun.target.position);
    if (Math.abs(box.half - this.shadowHalf) > 1e-6) {
      this.shadowHalf = box.half;
      this.sun.shadow.camera.left = -box.half;
      this.sun.shadow.camera.right = box.half;
      this.sun.shadow.camera.top = box.half;
      this.sun.shadow.camera.bottom = -box.half;
      this.sun.shadow.camera.updateProjectionMatrix();
    }
    this.sun.position.copy(this.sun.target.position).add(SUN_OFFSET);
  }

  /**
   * I2 — the furthest ground the current camera sees, in world units from the
   * camera. The horde accelerates while it is beyond this radius and eases
   * back to its real speed as it crosses it.
   */
  visibleRadiusNow(): number {
    const aspect = this.cssW / this.cssH;
    const box = visibleGroundBox(this.camera.fov, aspect, this.cameraDistance);
    let radius = 0;
    for (const point of box.points) radius = Math.max(radius, Math.hypot(point.x, point.z));
    return radius;
  }

  /** I2 — the four ground points the current camera sees through the corners. */
  visibleGroundFootprint(): { x: number; y: number }[] {
    const aspect = this.cssW / this.cssH;
    const box = visibleGroundBox(this.camera.fov, aspect, this.cameraDistance);
    return box.points.map((point) => ({ x: this.camX + point.x, y: this.camY + point.z }));
  }

  /** Project a world point to drawing-buffer pixels (test hooks read this). */
  projectPoint(x: number, y: number, z: number): { x: number; y: number; width: number; height: number } {
    const point = new THREE.Vector3(x, y, z).project(this.camera);
    const { width, height } = this.pixelSize();
    return { x: (point.x * 0.5 + 0.5) * width, y: (point.y * 0.5 + 0.5) * height, width, height };
  }

  /** Drawing-buffer size in device pixels (test hooks read this). */
  pixelSize(): { width: number; height: number } {
    const gl = this.renderer.getContext();
    return { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight };
  }

  /**
   * Read the current drawing buffer (test-only). Must be called in the same
   * task as the draw that filled it: the browser may clear it on composite.
   */
  readPixels(out: Uint8Array): void {
    const gl = this.renderer.getContext();
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, out);
  }

  /**
   * I1d — turn the sun's shadow pass on or off without changing anything else
   * in the image. The e2e penumbra test diffs two frames to isolate the shadow
   * mask exactly, instead of guessing at a luminance threshold on grass.
   */
  debugShadows(enabled: boolean): void {
    // Only the light changes: switching `shadowMap.enabled` makes three drop the
    // light's shadow map, and re-enabling it does not always rebuild the depth
    // material, which silently freezes the mask used by the I1 measurements.
    this.sun.castShadow = enabled;
    this.scene.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const list = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of list) material.needsUpdate = true;
    });
  }

  /**
   * I1 — hide the additive warm-light batch (halos, pools, hero ring) while the
   * penumbra probe reads the sun shadow: additive overlays change luminance and
   * are not part of the shadow edge. Restore with `debugWarmLights(true)`.
   */
  debugWarmLights(enabled: boolean): void {
    this.warmLightsHidden = !enabled;
    if (!enabled) this.warmLights.group.visible = false;
  }

  /** I1 — the shadow target the next frame will use, for the quantisation test. */
  shadowState(): { x: number; z: number; lx: number; ly: number; half: number; texel: number } {
    const light = lightSpacePoint(this.sun.target.position.x, this.sun.target.position.z, new THREE.Vector3());
    return {
      x: this.sun.target.position.x,
      z: this.sun.target.position.z,
      lx: light.x,
      ly: light.y,
      half: this.shadowHalf,
      texel: shadowTexelSize(this.sun.shadow.mapSize.x, this.shadowHalf),
    };
  }

  /**
   * I1a proof: how many times the drawing buffer was actually reallocated,
   * and how many resize requests were recognised as no-ops. The e2e test
   * fires a burst of resize events and reads this.
   */
  resizeAudit(): { allocations: number; skips: number; width: number; height: number; ratio: number } {
    return {
      allocations: this.resizeAllocations,
      skips: this.resizeSkips,
      width: this.canvasPlan?.pixelWidth ?? 0,
      height: this.canvasPlan?.pixelHeight ?? 0,
      ratio: this.canvasPlan?.pixelRatio ?? 0,
    };
  }

  /** F2.1/B4 test hook: retained machines and their live animation state. */
  machineState(): {
    count: number;
    angle: number;
    gears: number;
    bellows: number;
    ballistae: number;
    gearAngle: number;
    bellowsScale: number;
    ballistaYaw: number;
    ballistaX: number;
    ballistaZ: number;
  } {
    return {
      count: this.machines.length,
      angle: this.machines[0]?.rotation.z ?? 0,
      gears: this.mechSpecs.filter((spec) => spec.kind === 0).length,
      bellows: this.mechSpecs.filter((spec) => spec.kind === 1).length,
      ballistae: this.mechSpecs.filter((spec) => spec.kind === 2).length,
      gearAngle: this.mechGearAngle,
      bellowsScale: this.mechBellowsScale,
      ballistaYaw: this.mechBallistaYaw,
      ballistaX: this.mechSpecs.find((spec) => spec.kind === 2)?.x ?? 0,
      ballistaZ: this.mechSpecs.find((spec) => spec.kind === 2)?.z ?? 0,
    };
  }

  playDonjonCinematic(done?: () => void): void {
    this.cinematicActive = true;
    this.cinematicT = 0;
    this.cinematicDone = done ?? null;
  }

  skipCinematic(): void {
    this.cinematicActive = false;
    const done = this.cinematicDone;
    this.cinematicDone = null;
    done?.();
  }

  cinematicRunning(): boolean {
    return this.cinematicActive;
  }

  /** Clamp, remember and animate the user zoom (0.7–1.4). */
  setZoomTarget(value: number): void {
    this.zoomTarget = Math.max(0.7, Math.min(1.4, value));
    try {
      localStorage.setItem('dr-zoom', this.zoomTarget.toFixed(3));
    } catch {
      // Private mode: the zoom still works for this session.
    }
  }

  /**
   * Buildings that can hide the hero get their own material instances so
   * their opacity can change without touching the rest of the village.
   */
  private makeOccludable(group: THREE.Group): void {
    const materials: THREE.Material[] = [];
    group.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const list = Array.isArray(child.material) ? child.material : [child.material];
      const copies = list.map((material) => {
        const copy = material.clone();
        copy.alphaHash = true;
        copy.transparent = false;
        copy.opacity = 1;
        copy.depthWrite = true;
        copy.needsUpdate = true;
        return copy;
      });
      child.material = Array.isArray(child.material) ? copies : copies[0];
      materials.push(...copies);
    });
    this.occludables.push({ group, materials });
  }

  /**
   * Dither-fade any building between the camera and the hero. Tested by
   * `window.__drOccluders()`; re-evaluated at 8 Hz so it never costs a frame.
   */
  private updateOcclusion(g: Game, dt: number): void {
    this.occlusionClock += dt;
    if (this.occlusionClock < 0.12) return;
    this.occlusionClock = 0;
    const origin = this.camera.position;
    const target = new THREE.Vector3(g.hero.x, HERO_HEIGHT * 0.55, g.hero.y);
    const direction = target.clone().sub(origin);
    const length = direction.length();
    if (length < 1) return;
    direction.divideScalar(length);
    this.occluderRay.set(origin, direction);
    this.occluderRay.far = Math.max(1, length - HERO_HEIGHT * 0.4);
    const seen = new Set<THREE.Group>();
    for (const entry of this.occludables) {
      if (!entry.group.visible) continue;
      if (!entry.group.parent) continue;
      const hits = this.occluderRay.intersectObject(entry.group, true);
      if (hits.length) seen.add(entry.group);
    }
    for (const entry of this.occludables) {
      const hide = seen.has(entry.group);
      const wasHidden = this.occludedNow.has(entry.group);
      if (hide) this.occludedNow.add(entry.group);
      else this.occludedNow.delete(entry.group);
      // Only touch materials whose state actually changed.
      if (hide === wasHidden) continue;
      for (const material of entry.materials) {
        const standard = material as THREE.MeshStandardMaterial;
        standard.opacity = hide ? 0.34 : 1;
        standard.needsUpdate = true;
      }
    }
  }

  /** Debug/QA hooks for the occlusion and scale audits. */
  occluders(): { total: number; hidden: number; names: string[] } {
    return {
      total: this.occludables.length,
      hidden: this.occludedNow.size,
      names: [...this.occludedNow].map((group) => String(group.userData.scaleAudit ?? 'building')),
    };
  }

  /** Projected screen box of an object, in CSS pixels. */
  private projectedBox(object: THREE.Object3D): { width: number; height: number; pctH: number; pctW: number } | null {
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return null;
    const corners: THREE.Vector3[] = [];
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z).project(this.camera));
      }
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const corner of corners) {
      if (corner.z > 1) continue;
      minX = Math.min(minX, (corner.x * 0.5 + 0.5) * this.cssW);
      maxX = Math.max(maxX, (corner.x * 0.5 + 0.5) * this.cssW);
      minY = Math.min(minY, (-corner.y * 0.5 + 0.5) * this.cssH);
      maxY = Math.max(maxY, (-corner.y * 0.5 + 0.5) * this.cssH);
    }
    if (!Number.isFinite(minX)) return null;
    const width = maxX - minX;
    const height = maxY - minY;
    return { width, height, pctH: (height / this.cssH) * 100, pctW: (width / this.cssW) * 100 };
  }

  /** Screen height of a vertical segment through the object's centre. */
  private projectedHeight(object: THREE.Object3D): { width: number; height: number; pctH: number; pctW: number } | null {
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return null;
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;
    const bottom = new THREE.Vector3(cx, box.min.y, cz).project(this.camera);
    const top = new THREE.Vector3(cx, box.max.y, cz).project(this.camera);
    if (bottom.z > 1 || top.z > 1) return null;
    const height = Math.abs((-top.y * 0.5 + 0.5) - (-bottom.y * 0.5 + 0.5)) * this.cssH;
    return { width: height, height, pctH: (height / this.cssH) * 100, pctW: (height / this.cssW) * 100 };
  }

  /** Every category in the real scene, in hero heights, with per-instance scales. */
  sceneAudit(): AuditReport & { issues: string[]; framing: string[]; aspect: number } {
    this.scene.updateMatrixWorld(true);
    const report = auditScene(this.scene, HERO_HEIGHT);
    let hero: THREE.Object3D | undefined;
    this.scene.traverse((object) => {
      if (!hero && object.userData?.scaleAudit === 'hero') hero = object;
    });
    if (hero) report.heroScreen = this.projectedBox(hero) ?? undefined;
    // The keep is judged by its silhouette height at its centre (a vertical
    // segment), not by the depth of its whole box: at a 52° camera the roof
    // offset of a deep castle otherwise reads as a second building's height.
    if (this.donjonGroup) report.donjonScreen = this.projectedHeight(this.donjonGroup) ?? undefined;
    const aspect = this.cssW / this.cssH;
    return {
      ...report,
      issues: auditIssues(report),
      framing: framingIssues(report, aspect, report.donjonScreen),
      aspect,
    };
  }

  /**
   * D1 guard: every Donjon level and every building tier/palier is measured
   * for bounding-box blow-up and shard-length edges. A merged geometry that
   * overflows returns a box hundreds of times its intended size.
   */
  modelAudit(): { label: string; size: number[]; edgeRatio: number; issues: string[] }[] {
    const out: { label: string; size: number[]; edgeRatio: number; issues: string[] }[] = [];
    const check = (label: string, group: THREE.Group, expected: number): void => {
      let ratio = 0;
      let runaway = false;
      group.updateMatrixWorld(true);
      group.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const profile = geometryProfile(child.geometry);
        ratio = Math.max(ratio, profile.edgeRatio);
        runaway = runaway || profile.runaway;
      });
      const box = new THREE.Box3().setFromObject(group);
      const size = box.getSize(new THREE.Vector3());
      const issues = geometryIssues({ size: { x: size.x, y: size.y, z: size.z }, maxEdge: 0, medianEdge: 0, edgeRatio: ratio, triangles: 0, indexType: 'none', runaway }, expected);
      out.push({ label, size: [Math.round(size.x), Math.round(size.y), Math.round(size.z)], edgeRatio: Math.round(ratio * 10) / 10, issues });
    };
    for (let level = 1; level <= 10; level++) {
      check(`donjon:${level}`, kitDonjon(level), Math.max(HERO_HEIGHT * 7, 190));
    }
    const types = Object.keys(KIT_HEIGHT) as (keyof typeof KIT_HEIGHT)[];
    for (const type of types) {
      for (let tier = 1; tier <= 5; tier++) {
        const expected = Math.max(KIT_HEIGHT[type] * GROWTH[tier - 1], KIT_FOOT[type]);
        check(`building:${type}:${tier}`, kitBuilding(type, tier, 0), expected);
      }
    }
    return out;
  }

  /** Projected bounding boxes with labels, for docs/screenshots/scale-audit-*.png. */
  scaleOverlay(): { label: string; x: number; y: number; w: number; h: number; height: number }[] {
    const out: { label: string; x: number; y: number; w: number; h: number; height: number }[] = [];
    const width = this.cssW;
    const height = this.cssH;
    this.scene.updateMatrixWorld(true);
    this.scene.traverse((object) => {
      const category = object.userData?.scaleAudit as string | undefined;
      if (!category) return;
      if (object.parent?.userData?.scaleAudit) return;
      const targets: THREE.Object3D[] = [];
      if (object instanceof THREE.InstancedMesh) {
        // Sample a handful of instances; one union box would cover the field.
        const matrix = new THREE.Matrix4();
        const world = new THREE.Matrix4();
        for (let i = 0; i < Math.min(3, object.count); i++) {
          object.getMatrixAt(i, matrix);
          world.multiplyMatrices(object.matrixWorld, matrix);
          const proxy = new THREE.Object3D();
          proxy.matrixAutoUpdate = false;
          proxy.matrix.copy(world);
          proxy.matrixWorld.copy(world);
          proxy.add(new THREE.Mesh(object.geometry));
          targets.push(proxy);
        }
      } else {
        targets.push(object);
      }
      for (const target of targets) {
        const box = new THREE.Box3().setFromObject(target);
        if (box.isEmpty()) continue;
        const corners: THREE.Vector3[] = [];
        for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z).project(this.camera));
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const corner of corners) {
          if (corner.z > 1) continue;
          minX = Math.min(minX, (corner.x * 0.5 + 0.5) * width);
          maxX = Math.max(maxX, (corner.x * 0.5 + 0.5) * width);
          minY = Math.min(minY, (-corner.y * 0.5 + 0.5) * height);
          maxY = Math.max(maxY, (-corner.y * 0.5 + 0.5) * height);
        }
        if (!Number.isFinite(minX) || maxX - minX < 3) continue;
        out.push({
          label: `${category} ${(box.getSize(new THREE.Vector3()).y / HERO_HEIGHT).toFixed(2)}H`,
          x: Math.round(minX),
          y: Math.round(minY),
          w: Math.round(maxX - minX),
          h: Math.round(maxY - minY),
          height: Math.round((box.getSize(new THREE.Vector3()).y / HERO_HEIGHT) * 100) / 100,
        });
      }
    });
    return out;
  }

  /** Capture/test hook: freeze season and/or hour; both null restores live time. */
  setEnvOverride(season: SeasonId | null = null, hour: number | null = null): void {
    if (season === null && hour === null) {
      this.envOverride = null;
      return;
    }
    this.envOverride = {
      ...(season !== null ? { season } : {}),
      ...(hour !== null && Number.isFinite(hour) ? { hour: ((hour % 24) + 24) % 24 } : {}),
    };
  }

  environmentState(): { season: SeasonId; hour: number; clock: string; part: DayPart; dark: number; night: boolean } {
    return this.env;
  }

  /** Per-frame audio check without allocating a state object. */
  environmentNight(): boolean {
    return this.env.night;
  }

  private sampleEnvironment(g: Game): void {
    // Staged captures are deterministic: frozen at the warm afternoon.
    const frozen = this.visualFrozen && !this.envOverride;
    const hour = this.envOverride?.hour ?? (frozen ? 16 : hourAt(g.envClock));
    const season = this.envOverride?.season ?? seasonOf(g.wave);
    const look = lightingAt(hour);
    this.envLook = look;
    const env = this.env;
    env.season = season;
    env.hour = hour;
    env.clock = formatClock(hour);
    env.part = dayPartOf(hour);
    env.dark = look.dark;
    env.night = look.dark > 0.5;
  }

  /**
   * One clock for light, sky, fog, torches and windows. 16:00 reproduces the
   * shipped golden hour; the keyframes carry the scene into dusk and a cool
   * moonlit night, and the season tints the sky and fog a little further.
   */
  private updateEnvironmentLighting(_g: Game): void {
    const look = this.envLook;
    const def = seasonDef(this.env.season, this.chapter);
    const skyMix = def.light.skyMix;
    this.sun.intensity = look.sun * def.light.sun;
    this.sun.color.setHSL(look.sunH, look.sunS, look.sunL);
    this.hemi.intensity = look.hemi * def.light.hemi;
    this.hemi.color.setHex(mixHex(look.hemiSky, def.light.skyTint, skyMix));
    this.hemi.groundColor.setHex(mixHex(look.hemiGround, def.light.fogTint, skyMix * 0.45));
    this.ambient.intensity = look.ambient * def.light.ambient;
    this.ambient.color.setHex(look.ambientColor);
    this.fill.intensity = look.fill;
    this.fill.color.setHex(mixHex(look.fillColor, def.light.skyTint, skyMix * 0.5));
    this.rim.position.set(this.camX + 240, 260, this.camY - 430);
    this.rim.target.position.set(this.camX, 18, this.camY);
    this.rim.intensity = look.rim;
    this.rim.color.setHex(look.rimColor);
    this.skyMat.uniforms.uTop.value.setHex(mixHex(look.skyTop, def.light.skyTint, skyMix));
    this.skyMat.uniforms.uHorizon.value.setHex(look.skyHorizon);
    this.skyMat.uniforms.uWarm.value.setHex(look.skyWarm);
    (this.scene.fog as THREE.Fog).color.setHex(mixHex(look.fog, def.light.fogTint, def.light.fogMix));
    (this.scene.background as THREE.Color).setHex(mixHex(look.background, def.light.fogTint, def.light.fogMix * 0.45));
    this.renderer.toneMappingExposure = look.exposure;
    // Sun by day, moon by night: the disc rides an arc across the sky band.
    const h = this.env.hour;
    if (h >= 6 && h <= 19) {
      const a = Math.PI * ((h - 6) / 13);
      this.sunDisc.position.set(this.camX + Math.cos(a) * 1500, 230 + Math.sin(a) * 620, this.camY + 900);
      this.sunDisc.scale.setScalar(1);
    } else {
      const nh = h > 19 ? h - 19 : h + 5;
      const a = Math.PI * Math.max(0, Math.min(1, nh / 11));
      this.sunDisc.position.set(this.camX + Math.cos(a) * 1100, 340 + Math.sin(a) * 420, this.camY - 1050);
      this.sunDisc.scale.setScalar(0.72);
    }
    (this.sunDisc.material as THREE.MeshBasicMaterial).color.setHex(look.disc);
    const glow = Math.max(0, Math.min(1, look.dark));
    const flicker = 0.86 + Math.sin(this.time * 9.1) * 0.08 + Math.sin(this.time * 23.7) * 0.05;
    this.torchLights.forEach((light) => {
      light.intensity = (38 + 292 * glow) * flicker;
    });
    this.heroLight.intensity = (34 + 256 * glow) * flicker;
    // Windows, fires and the torch buildings glow harder as the night deepens.
    MAT.window.emissiveIntensity = 0.9 + glow * 1.55 + Math.sin(this.time * 2.1) * 0.08 + Math.sin(this.time * 5.3) * 0.04;
    MAT.fire.emissiveIntensity = 1.65 + glow * 0.95 + Math.sin(this.time * 7.3) * 0.18;
    FLAME_MAT.emissiveIntensity = 1.45 + glow * 1.25 + Math.sin(this.time * 6.1) * 0.12;
    this.heroView.setTorchGlow(glow);
    // No vignette: on the saturated mint field the 8-bit falloff showed as a
    // brown horizontal band across the HUD line, and the ads have clean edges.
    if (this.vignette) this.vignette.style.opacity = '0';
  }

  /** Four great braziers flank the keep, just outside the terrace. */
  private keepBrazierSpots(half: number): [number, number][] {
    return [
      [-(half + 13), 0],
      [half + 13, 0],
      [-(half * 0.42), half + 11],
      [half * 0.42, half + 11],
    ];
  }

  /**
   * Every flame that deserves a halo: the hero's torch, built torches and
   * forges, the four keep braziers, the gate torches and the zone torches.
   */
  private collectLightAnchors(g: Game): LightAnchor[] {
    const out = this.lightAnchors;
    out.length = 0;
    this.heroView.torchWorld(this.torchVec);
    out.push({ key: 'hero', x: this.torchVec.x, y: this.torchVec.y, z: this.torchVec.z, halo: 52, pool: 74, alpha: 0.95, warmth: 0.55, priority: 1, groundY: 2.4 });
    for (const slot of g.slots) {
      const building = slot.building;
      if (!building) continue;
      if (building.type === 'torch') {
        const tier = Math.max(1, Math.min(5, building.tier));
        out.push({
          key: `torch:${slot.id}`,
          x: slot.x,
          y: 36.5 + tier * 0.7,
          z: slot.y,
          halo: 72 + tier * 10,
          pool: 122 + tier * 16,
          alpha: 0.9,
          warmth: 0.35,
          priority: 10 + tier,
        });
      } else if (building.type === 'forge') {
        out.push({ key: `forge:${slot.id}`, x: slot.x, y: 36, z: slot.y, halo: 68, pool: 114, alpha: 0.88, warmth: 0.25, priority: 9 });
      }
    }
    const half = donjonFootprint(g.save.dungeon) / 2;
    const c = Math.cos(-0.1);
    const s = Math.sin(-0.1);
    for (const [lx, lz] of this.keepBrazierSpots(half)) {
      out.push({
        key: 'brazier',
        x: g.keepX + lx * c + lz * s,
        y: 26.4,
        z: g.keepY - lx * s + lz * c,
        halo: 62,
        pool: 106,
        alpha: 0.92,
        warmth: 0.32,
        priority: 4,
      });
    }
    for (const anchor of this.gateLights) out.push(anchor);
    for (const anchor of this.zoneLights) out.push(anchor);
    return out;
  }

  private updateWarmLights(g: Game): void {
    const anchors = this.collectLightAnchors(g);
    const glow = Math.max(0, Math.min(1, this.env.dark));
    const ring = this.ringAnchor;
    ring.x = g.hero.x;
    ring.z = g.hero.y;
    ring.radius = this.heroView.ringRadius;
    ring.inner = this.heroView.ringInner;
    ring.color.copy(this.heroView.ringColor);
    ring.opacity = this.heroView.ringOpacity;
    // Halo strength: faint in full afternoon so the sun shadow keeps its
    // contrast (the penumbra probe reads it), full at dusk and night.
    this.warmLights.update(anchors, this.time, 0.12 + 0.88 * glow, 2.6, ring);
    if (this.warmLightsHidden) this.warmLights.group.visible = false;
    // Big flames get the four real point lights; the rest rely on halo + pool.
    const ranked = this.rankedLights;
    ranked.length = 0;
    for (const anchor of anchors) if (anchor.key !== 'hero') ranked.push(anchor);
    ranked.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
    this.torchLights.forEach((light, i) => {
      const anchor = ranked[i];
      if (anchor) light.position.set(anchor.x, anchor.y, anchor.z);
    });
    const hero = anchors[0];
    if (hero) this.heroLight.position.set(hero.x, hero.y + 2, hero.z);
  }

  private syncDonjon(g: Game): void {
    // Follow the keep as well as the level: changing the Donjon level grows
    // the realm and moves its centre, and a keep left behind on the old
    // centre sat outside the bailey it is supposed to rule.
    if (
      this.donjonLevel === g.save.dungeon &&
      this.donjonKeepX === g.keepX &&
      this.donjonKeepY === g.keepY &&
      this.donjonGroup
    ) {
      return;
    }
    if (this.donjonGroup) {
      this.scene.remove(this.donjonGroup);
      this.donjonGroup = null;
    }
    const keep = kitDonjon(g.save.dungeon);
    // Tag the keep mesh only, before the courtyard props are added: the tents
    // and the new terrace are not part of the Donjon's height or footprint.
    let keepTagged = false;
    keep.traverse((child) => {
      if (!keepTagged && child instanceof THREE.Mesh) {
        child.userData.scaleAudit = 'donjon';
        keepTagged = true;
      }
    });
    // A wide stone terrace with four corner turrets seats the keep in the
    // village instead of leaving a narrow castle floating on the lawn. The
    // terrace is built in world units and lives outside the keep's own scale,
    // so enlarging the base never squeezes the central body. At high levels
    // the keep grows to fill the terrace; `donjonBase` then leaves the corner
    // turrets out instead of embedding them in the keep's walls.
    keep.updateMatrixWorld(true);
    let keepBody: THREE.Mesh | undefined;
    keep.traverse((child) => {
      if (!keepBody && child instanceof THREE.Mesh) keepBody = child;
    });
    const keepBox = new THREE.Box3().setFromObject(keepBody ?? keep);
    const keepHalf = Math.max(keepBox.max.x, -keepBox.min.x, keepBox.max.z, -keepBox.min.z);
    const base = this.donjonBase(g.save.dungeon, keepHalf);
    const group = new THREE.Group();
    group.add(base);
    group.add(keep);
    keep.position.y = 7.7;
    group.position.set(g.keepX, 0, g.keepY);
    group.rotation.y = -0.1;
    group.userData.baseScale = new THREE.Vector3(1, 1, 1);
    group.userData.donjon = keep.userData.donjon;
    // Real kit props packed around the keep: pavilions, stores and a well fill
    // the courtyard the way the reference ads do instead of leaving a lawn.
    // Two modest pavilions and a barrel: the courtyard used to be a car boot
    // sale of 22-unit wells and floating planks that read as a giant spoon at
    // the game camera. Everything here stays below one hero height.
    const court = donjonFootprint(g.save.dungeon) * 0.5 + 20;
    const campSpots: [string, number, number, number, number][] = [
      ['tent', 24, -court * 0.92, court * 0.72, 0.5],
      ['tent', 22, court * 0.96, court * 0.86, -0.4],
      ['barrel', 6, court * 0.58, court * 0.66, 0],
      ['crate_A_big', 7, court * 0.72, court * 0.56, 0.4],
    ];
    // The courtyard props are merged on their own holder, never with the
    // already-merged keep: a second collapse over an existing merged mesh
    // scattered its triangles into confetti. One extra draw call keeps the
    // keep solid.
    const courtyard = new THREE.Group();
    for (const [name, height, dx, dz, rot] of campSpots) {
      const prop = campProp(name, height, dx, dz, rot);
      if (prop) courtyard.add(prop);
    }
    collapse(courtyard);
    group.add(courtyard);
    this.makeOccludable(group);
    this.scene.add(group);
    this.donjonGroup = group;
    this.donjonLevel = g.save.dungeon;
    this.donjonKeepX = g.keepX;
    this.donjonKeepY = g.keepY;
  }

  /**
   * Stone terrace under the Donjon: an octagonal platform, a stair facing the
   * village, four crenellated corner turrets and their banners. Measured in
   * world units so the central keep stays a keep, but the whole complex reads
   * as the biggest thing in the village.
   */
  private donjonBase(level: number, keepHalf: number): THREE.Group {
    const b = new GeoBuilder();
    const half = donjonFootprint(level) / 2;
    const platform = 7;
    b.cylinder(half * 0.94, half, platform, MAT.stone, [0, platform / 2, 0], 8);
    // A paved terrace, not a white slab: a light rim with a dark cobble top
    // (the old 2.4-unit solid cap read as a blank disc around the keep).
    b.cylinder(half * 0.97, half * 0.95, 0.5, MAT.stoneLight, [0, platform + 0.25, 0], 8);
    b.cylinder(half * 0.9, half * 0.88, 0.24, MAT.stoneDark, [0, platform + 0.6, 0], 8);
    // A turret needs its whole footprint clear of the keep's walls, otherwise
    // the tower rises out of the middle of the keep's facade at level 10.
    const turretHalf = half * 0.84;
    if (turretHalf - 12 > keepHalf + 3) {
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        // Terrace corners, flanking the stair instead of standing in front of
        // the keep's gate. Lower than the keep so the hierarchy still reads.
        const tx = sx * turretHalf;
        const tz = sz * turretHalf;
        const th = 38 + Math.min(10, level) * 1.4;
        b.cylinder(9.5, 12, th, MAT.stone, [tx, platform + th / 2, tz], 10);
        b.cylinder(13.5, 10.5, 4, MAT.stoneLight, [tx, platform + th + 2, tz], 10);
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          b.box(4.2, 4.6, 4.2, MAT.stoneLight, [tx + Math.cos(a) * 9.5, platform + th + 6.3, tz + Math.sin(a) * 9.5], [0, -a, 0]);
        }
        b.cylinder(0.6, 0.8, 16, MAT.woodDark, [tx, platform + th + 14, tz], 5);
        b.box(9, 6, 0.5, level >= 8 ? MAT.clothBlue : MAT.clothRed, [tx + 4.5, platform + th + 24, tz]);
      }
    }
    // Three broad steps toward the south gate: the keep is entered, not glued
    // to the grass.
    for (let i = 0; i < 3; i++) {
      const h = 2.6 + i * 2.2;
      b.box(half * 0.44, h, 9, MAT.stoneLight, [0, h / 2, half + 4 - i * 3.1]);
    }
    // Four great braziers ring the terrace: stone plinth, column and a dark
    // stone bowl with logs. They reuse materials the keep already draws, so
    // they add no material batch; their warm halo, ground pool and point light
    // turn the keep into the warm heart of the village at dusk and at night.
    for (const [bx, bz] of this.keepBrazierSpots(half)) {
      b.cylinder(5, 6.4, 3, MAT.stoneDark, [bx, 1.5, bz], 8);
      b.cylinder(1.7, 2.5, 12, MAT.stone, [bx, 9.5, bz], 6);
      b.cylinder(5.6, 3.2, 4.2, MAT.stoneDark, [bx, 17.6, bz], 8);
      b.add(new THREE.TorusGeometry(5.7, 0.5, 4, 10), MAT.stoneDark, [bx, 19.6, bz], [Math.PI / 2, 0, 0]);
      b.cylinder(2.2, 2.6, 1.6, MAT.stoneDark, [bx, 20.4, bz], 7);
    }
    return b.build();
  }

  private syncRamparts(g: Game): void {
    const fort = this.fortStateFor(g);
    // The bought rampart level is part of the key: a wall upgrade must rebuild
    // the stone on the same frame, not at the next Donjon level.
    const key = `${g.save.dungeon}|${g.save.rampart}|${g.worldSize}|${g.keepX.toFixed(1)}|${g.keepY.toFixed(1)}|${fort}`;
    if (key === this.rampartKey && this.ramparts) return;
    if (this.ramparts) {
      this.scene.remove(this.ramparts);
      this.ramparts = null;
    }
    this.rampartKey = key;
    const gateBearings = baileyGates({ worldSize: g.worldSize, keepX: g.keepX, keepY: g.keepY, dungeon: g.save.dungeon });
    const group = rampartModel(g.save.dungeon, g.worldSize, g.keepX, g.keepY, gateBearings, fort, g.save.rampart);
    // The model plants a torch beside each gate from Donjon 3 on; mirror the
    // same positions here so each one gets a halo and a light pool.
    this.gateLights.length = 0;
    if (g.save.dungeon >= 3) {
      for (const spot of gateTorchSpots(g.keepX, g.keepY, g.worldSize, g.save.dungeon, gateBearings)) {
        this.gateLights.push({
          key: 'gate',
          x: spot.x,
          y: spot.ground + 29,
          z: spot.z,
          halo: 60,
          pool: 94,
          alpha: 0.9,
          warmth: 0.3,
          priority: 6,
          groundY: spot.ground + 0.8,
        });
      }
    }
    // Enemy camps sit at the mouth of every invasion road, so the player can
    // read where a wave comes from before the first banner appears.
    const lanes = approachLanes(g.worldSize, g.keepX, g.keepY, g.save.dungeon);
    for (const lane of lanes) {
      const a = lane.points[0];
      const b = lane.points[Math.min(10, lane.points.length - 1)];
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const px = Math.max(45, Math.min(g.worldSize - 45, a.x + Math.cos(ang) * 26));
      const pz = Math.max(45, Math.min(g.worldSize - 45, a.y + Math.sin(ang) * 26));
      const nx = Math.cos(ang + Math.PI / 2);
      const nz = Math.sin(ang + Math.PI / 2);
      const spots: [string, number, number, number, number][] = [
        ['tent', 36, px, pz, ang],
        ['tent', 27, px + nx * 46 - Math.cos(ang) * 10, pz + nz * 46 - Math.sin(ang) * 10, ang + 0.5],
        ['flag_red', 34, px - nx * 34, pz - nz * 34, ang],
        ['barrel', 6, px + nx * 14, pz + nz * 14, 0],
        ['crate_A_big', 8, px + nx * 20 + Math.cos(ang) * 16, pz + nz * 20 + Math.sin(ang) * 16, 0.4],
      ];
      for (const [name, height, x, z, rot] of spots) {
        const prop = campProp(name, height, x, z, rot);
        if (prop) group.add(prop);
      }
    }
    group.userData.scaleAudit = 'wall';
    this.scene.add(group);
    this.ramparts = group;
  }

  /**
   * F1c — the châtelets and the bridge show the siege: darkened masonry at
   * mid health, collapsed rubble at low health, and a broken deck on the
   * bridge. Driven by the keep's HP, so the damage is real in a wave, not a
   * capture-only toggle.
   */
  /** C1 — four states, the very same function every building uses. */
  private fortStateFor(g: Game): FortState {
    return damageState(g.donjonHp, g.donjonMax);
  }

  private syncFortDamage(g: Game): void {
    const state = this.fortStateFor(g);
    if (state === this.fortState) return;
    const previous = this.fortState;
    this.fortState = state;
    // The state changed: the ramparts are rebuilt without the fallen towers.
    if (previous !== state) this.rampartKey = '';
    if (this.ramparts) {
      this.ramparts.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const material = child.material as THREE.MeshStandardMaterial;
        if (!material?.color) return;
        if (!this.fortBase.has(material)) this.fortBase.set(material, material.color.clone());
        const base = this.fortBase.get(material)!;
        const factor = state === 'ruin' ? 0.6 : state === 'critical' ? 0.82 : state === 'damaged' ? 0.9 : 1;
        material.color.copy(base).multiplyScalar(factor);
      });
      if (!this.fortDebris && state !== 'intact') {
        const lanes = approachLanes(g.worldSize, g.keepX, g.keepY, g.save.dungeon);
        const gate = gateRadius(g.worldSize, g.save.dungeon);
        const b = new GeoBuilder();
        for (const angle of gateAngles(lanes)) {
          const cx = g.keepX + Math.cos(angle) * gate;
          const cz = g.keepY + Math.sin(angle) * gate;
          b.box(34, 7, 20, MAT.stoneDark, [cx - Math.cos(angle) * 8, 3.5, cz - Math.sin(angle) * 8], [0, -angle, 0]);
          b.box(16, 5, 12, MAT.stoneDark, [cx + 14, 2.5, cz + 6], [0.2, -angle + 0.4, 0.1]);
          b.box(9, 3, 7, MAT.woodDark, [cx - 16, 1.5, cz + 10], [0, -angle + 0.2, 0.25]);
        }
        this.fortDebris = b.build(false, true);
        this.fortDebris.userData.scaleAudit = 'debris';
        this.ramparts.add(this.fortDebris);
      }
      if (this.fortDebris) this.fortDebris.visible = state !== 'intact';
    }
    this.scenery.setBridgeDamage(state === 'critical' ? 'damaged' : state);
  }

  /**
   * `?debug=gallery&view=damage`: the four damage states, three building types.
   * Used by `tests/e2e/damage.spec.ts` and by the documentation capture.
   */
  private syncDamageGallery(): void {
    if (!this.damageGallery || this.damageCells.length) return;
    const states: DamageState[] = ['intact', 'damaged', 'critical', 'ruin'];
    const types: BuildingType[] = ['archers', 'farm', 'tavern'];
    const BASE = 820;
    this.scene.fog = null;
    types.forEach((type, row) => {
      states.forEach((state, col) => {
        // Tier 4 so every state has annexes to lose (banners, wing, walls).
        const group = kitBuilding(type, 4);
        group.position.set(-1110 + col * 220, BASE, -90 + row * 240);
        group.rotation.y = 0.4;
        this.applyDamageState(group, state);
        this.scene.add(group);
        const sprite = labelSprite(`${type} · ${state}`, 18);
        sprite.position.set(group.position.x, BASE + 195, group.position.z);
        this.scene.add(sprite);
        this.damageCells.push({ label: `${type}:${state}`, group });
      });
    });
  }

  /** Test hook: rebuild the plots synchronously instead of on the next frame. */
  forceSync(g: Game): void {
    this.syncSlots(g);
  }

  /** Metrics of the damage gallery and of a live plot, for the e2e test. */
  damageInfo(slotId?: string): { label: string; triangles: number; scaleY: number; tilt: number; detail: boolean; color: string }[] {
    const cells = slotId
      ? (() => {
          const view = this.slotViews.get(slotId);
          if (!view?.group) return [];
          const b = view.group.userData.damage as { detail?: THREE.Group } | undefined;
          return [{ label: slotId, group: view.group, detail: b?.detail }];
        })()
      : this.damageCells.map((cell) => ({
          ...cell,
          detail: (cell.group.userData.damage as { detail?: THREE.Group } | undefined)?.detail,
        }));
    return cells.map((cell) => {
      let triangles = 0;
      let color = '';
      // Only what is actually drawn: a hidden annex holder contributes nothing.
      const walk = (object: THREE.Object3D): void => {
        if (!object.visible) return;
        if (object instanceof THREE.Mesh) {
          const geo = object.geometry as THREE.BufferGeometry;
          triangles += geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
          const material = object.material as THREE.MeshStandardMaterial;
          if (!color && material?.color) color = material.color.getHexString();
        }
        for (const child of object.children) walk(child);
      };
      walk(cell.group);
      return {
        label: cell.label,
        triangles: Math.round(triangles),
        scaleY: Number(cell.group.scale.y.toFixed(3)),
        tilt: Number(cell.group.rotation.z.toFixed(3)),
        detail: (cell as { detail?: THREE.Group }).detail ? (cell as { detail?: THREE.Group }).detail!.visible : true,
        color,
      };
    });
  }

  /** `?debug=gallery&view=scale`: buildings, hero and props on one line. */
  private syncGallery(g: Game): void {
    if (!this.gallery) return;
    const key = `${g.worldSize}`;
    if (key === this.galleryKey) return;
    this.galleryKey = key;
    const types: BuildingType[] = ['archers', 'farm', 'barracks', 'chapel', 'tavern', 'mine', 'market', 'forge', 'stable', 'mage', 'siege'];
    // A clean field well outside the playable island: the living village
    // behind must not overlap the reference line-up.
    const BASE = 820;
    const y = 0;
    this.scene.fog = null;
    const step = 150;
    const perRow = 6;
    const startX = -1045;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(2400, 900),
      new THREE.MeshStandardMaterial({ color: 0x6f8d4d, roughness: 1 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(-700, BASE - 0.6, 260);
    floor.receiveShadow = true;
    this.scene.add(floor);
    types.forEach((type, i) => {
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      const px = startX + col * step;
      const pz = y + row * 250;
      const b = kitBuilding(type, i === 10 ? 2 : 1);
      b.position.set(px, BASE, pz);
      b.rotation.y = 0.35;
      this.scene.add(b);
      const sprite = labelSprite(type, 20);
      sprite.position.set(px, BASE + 175, pz);
      this.scene.add(sprite);
    });
    // 1 H reference: a 34-unit pole, the hero's exact height.
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 34, 8), new THREE.MeshStandardMaterial({ color: 0xd94b3a, roughness: 0.8 }));
    pole.position.set(startX - 75, BASE + 17, y);
    this.scene.add(pole);
    const hero = labelSprite('héros 1 H', 20);
    hero.position.set(startX - 75, BASE + 55, y);
    this.scene.add(hero);
  }

  private slotKey(slot: SlotRuntime): string {
    const b = slot.building;
    // The damage state is part of the key: a building is rebuilt when it moves
    // from intact to damaged to critical to ruin.
    return b ? `${b.type}|${b.tier}|${b.branch}|${damageState(b.hp, b.maxHp)}` : `empty|${slot.kind}|${slot.unlock}`;
  }

  /** Sooted kit material: the atlas is kept, only the light it returns drops. */
  private damageMaterial(state: DamageState): THREE.Material | null {
    const base = kitMaterial();
    if (!base) return null;
    if (state === 'damaged') {
      if (!this.sootLight) {
        this.sootLight = (base as THREE.MeshStandardMaterial).clone();
        this.sootLight.color.setHex(0xa9a294);
        this.sootLight.roughness = 1;
      }
      return this.sootLight;
    }
    if (!this.sootHeavy) {
      this.sootHeavy = (base as THREE.MeshStandardMaterial).clone();
      this.sootHeavy.color.setHex(0x6a6156);
      this.sootHeavy.roughness = 1;
    }
    return this.sootHeavy;
  }

  /**
   * C2 — the four states, built from real geometry changes, not a tint:
   * attachments disappear, the silhouette leans and drops, the material soots
   * and a ruin keeps only a flat blackened plinth of rubble.
   */
  private applyDamageState(group: THREE.Group, state: DamageState): void {
    const damage = group.userData.damage as { detail?: THREE.Group } | undefined;
    if (damage?.detail) damage.detail.visible = state === 'intact' || state === 'damaged';
    group.rotation.z = state === 'ruin' ? 0.17 : state === 'critical' ? 0.085 : state === 'damaged' ? 0.03 : 0;
    if (state === 'ruin') group.scale.y *= 0.42;
    else if (state === 'critical') group.scale.y *= 0.9;
    if (state === 'intact') return;
    const material = this.damageMaterial(state);
    if (material) {
      group.traverse((child) => {
        if (child instanceof THREE.Mesh) child.material = material;
      });
    }
    if (state === 'ruin') {
      if (!this.rubbleGeo) this.rubbleGeo = new THREE.CylinderGeometry(34, 42, 7, 9);
      const rubble = new THREE.Mesh(this.rubbleGeo, material ?? undefined);
      rubble.position.y = 3;
      rubble.receiveShadow = true;
      group.add(rubble);
    }
  }

  /**
   * E6/E7 — the two field zones. Static geometry is one collapsed mesh per
   * material; the few moving pieces are driven by userData.spin/bob. The two
   * upgrade rings reuse the build-ring texture, so the whole addition costs
   * no new texture.
   */
  /**
   * B4 — mechanical life in the village.
   *
   * Gears on the mill and the minoterie (farm/market at P3+), two pulsing
   * bellows on every forge, and a ballista on each siege plot (plus the royal
   * watchtower) that turns toward the nearest enemy. Every family is one
   * InstancedMesh, so ten mills still cost three draw calls total.
   */
  private syncMechanisms(g: Game, dt: number): void {
    const specs: { kind: 0 | 1 | 2; x: number; z: number; y: number; phase: number; scale: number }[] = [];
    for (const slot of g.slots) {
      const building = slot.building;
      if (!building || building.hp <= 0) continue;
      if ((building.type === 'farm' || building.type === 'market') && building.tier >= 3) {
        specs.push({ kind: 0, x: slot.x + 16, z: slot.y + 10, y: 22, phase: 0, scale: 1 });
        specs.push({ kind: 0, x: slot.x + 16, z: slot.y - 4, y: 22, phase: Math.PI, scale: 0.7 });
      }
      if (building.type === 'forge') {
        specs.push({ kind: 1, x: slot.x + 14, z: slot.y + 10, y: 6, phase: 0, scale: 1 });
        specs.push({ kind: 1, x: slot.x - 14, z: slot.y + 10, y: 6, phase: 1.9, scale: 1 });
      }
      if (building.type === 'siege') {
        specs.push({ kind: 2, x: slot.x, z: slot.y - 6, y: 40, phase: 0, scale: 1 });
      } else if (building.type === 'archers' && building.tier >= 3) {
        specs.push({ kind: 2, x: slot.x, z: slot.y - 6, y: 48, phase: 0, scale: 0.85 });
      }
    }
    const key = specs.map((spec) => `${spec.kind}:${spec.x.toFixed(1)}:${spec.z.toFixed(1)}:${spec.y}:${spec.scale}`).join('|');
    if (key !== this.mechKey) {
      this.mechKey = key;
      this.mechSpecs = specs;
      for (const mesh of [this.mechGears, this.mechBellows, this.mechBallistae]) {
        if (!mesh) continue;
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      const make = (kind: 0 | 1 | 2, geometry: THREE.BufferGeometry, color: number): THREE.InstancedMesh | undefined => {
        const count = specs.filter((spec) => spec.kind === kind).length;
        if (!count) return undefined;
        const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.25 }), count);
        mesh.count = count;
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.scaleAuditIgnore = true;
        this.scene.add(mesh);
        return mesh;
      };
      this.mechGears = make(0, new THREE.TorusGeometry(7, 1.7, 6, 16), 0x9a7440);
      this.mechBellows = make(1, new THREE.BoxGeometry(12, 7, 9), 0x6d4a2c);
      this.mechBallistae = make(2, new THREE.BoxGeometry(4, 5, 26), 0x4b4f56);
    }

    this.mechTime += dt;
    const dummy = this.mechDummy;
    let gear = 0;
    let bellows = 0;
    let ballista = 0;
    for (const spec of this.mechSpecs) {
      dummy.position.set(spec.x, spec.y, spec.z);
      if (spec.kind === 0) {
        const angle = this.mechTime * (spec.scale < 1 ? -2.1 : 1.4) + spec.phase;
        dummy.rotation.set(0, 0, angle);
        dummy.scale.setScalar(spec.scale);
        dummy.updateMatrix();
        this.mechGears?.setMatrixAt(gear, dummy.matrix);
        if (gear === 0) this.mechGearAngle = angle;
        gear += 1;
      } else if (spec.kind === 1) {
        const pulse = 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(this.mechTime * 3.2 + spec.phase));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(pulse, 1, 1);
        dummy.updateMatrix();
        this.mechBellows?.setMatrixAt(bellows, dummy.matrix);
        if (bellows === 0) this.mechBellowsScale = pulse;
        bellows += 1;
      } else {
        let target: { x: number; y: number } | null = null;
        let best = Infinity;
        for (const enemy of g.enemies) {
          if (!enemy.alive) continue;
          const d = (enemy.x - spec.x) ** 2 + (enemy.y - spec.z) ** 2;
          if (d < best) {
            best = d;
            target = enemy;
          }
        }
        const yaw = target ? Math.atan2(target.x - spec.x, target.y - spec.z) : this.mechTime * 0.35;
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(spec.scale);
        dummy.updateMatrix();
        this.mechBallistae?.setMatrixAt(ballista, dummy.matrix);
        if (ballista === 0) this.mechBallistaYaw = yaw;
        ballista += 1;
      }
    }
    if (this.mechGears) this.mechGears.instanceMatrix.needsUpdate = true;
    if (this.mechBellows) this.mechBellows.instanceMatrix.needsUpdate = true;
    if (this.mechBallistae) this.mechBallistae.instanceMatrix.needsUpdate = true;
  }

  /** G — the real firing radius of the defence plot the hero is standing in. */
  private syncDefenseRange(g: Game): void {
    const ring = this.rangeRing;
    if (!ring) return;
    const view = defenseRangeAt(g, g.hero.x, g.hero.y);
    if (!view) {
      ring.visible = false;
      if (this.nextRangeRing) this.nextRangeRing.visible = false;
      if (this.rangeLabel) this.rangeLabel.style.opacity = '0';
      return;
    }
    ring.visible = true;
    ring.position.set(view.x, 1.25, view.y);
    ring.scale.setScalar(view.range * (1 + Math.sin(this.time * 2.4) * 0.006));
    const material = ring.material as THREE.MeshBasicMaterial;
    material.color.set(view.color);
    material.opacity = 0.5 + Math.sin(this.time * 3.2) * 0.1;
    const next = this.nextRangeRing;
    if (next) {
      next.visible = view.nextRange !== null;
      if (view.nextRange !== null) {
        next.position.set(view.x, 1.28, view.y);
        next.scale.setScalar(view.nextRange);
        (next.material as THREE.MeshBasicMaterial).color.set(view.color);
      }
    }
    const label = this.rangeLabel;
    if (label) {
      if (view.nextRange === null) {
        label.style.opacity = '0';
      } else {
        const p = this.project(view.x, view.y, 150);
        label.textContent = `${Math.round(view.range)} → ${Math.round(view.nextRange)}`;
        label.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
        label.style.opacity = p.visible ? '1' : '0';
      }
    }
  }

  private syncZones(g: Game, dt: number): void {
    this.zoneLights.length = 0;
    if (!g.zones) return;
    const training = g.zones.training;
    const pit = g.zones.pit;
    const trainingVisible = trainingUnlocked(g);
    const pitVisible = pitUnlocked(g);
    const rooms = trainingRooms(g);
    // H — both camps turn their gate (local +Z) toward the keep, so the exit
    // reads from the castle and the squad's muster line matches the doorway.
    const keepFacing = (x: number, y: number): number => Math.atan2(g.keepX - x, g.keepY - y);
    if (trainingVisible && (!this.trainingGroup || this.trainingLevel !== training.level || this.trainingRoomCount !== rooms)) {
      if (this.trainingGroup) this.scene.remove(this.trainingGroup);
      const art = buildTrainingGround(training.level, rooms);
      art.group.position.set(training.x, 0, training.y);
      art.group.rotation.y = keepFacing(training.x, training.y);
      art.group.userData.scaleAudit = 'zone:training';
      this.scene.add(art.group);
      this.trainingGroup = art.group;
      this.trainingAnimated = art.animated;
      this.trainingLevel = training.level;
      this.trainingRoomCount = rooms;
    }
    if (this.trainingGroup) {
      this.trainingGroup.visible = trainingVisible;
      this.trainingGroup.position.set(training.x, 0, training.y);
      this.trainingGroup.rotation.y = keepFacing(training.x, training.y);
      for (const piece of this.trainingAnimated) {
        const spin = Number(piece.userData.spin ?? 0);
        if (spin) piece.rotation.y += spin * dt;
        const bob = Number(piece.userData.bob ?? 0);
        if (bob) piece.position.y = Math.sin(this.time * 1.7) * bob;
      }
    }
    if (pitVisible && (!this.pitGroup || this.pitLevel !== pit.level)) {
      if (this.pitGroup) this.scene.remove(this.pitGroup);
      const art = buildPit(pit.level);
      art.group.position.set(pit.x, 0, pit.y);
      art.group.rotation.y = keepFacing(pit.x, pit.y);
      art.group.userData.scaleAudit = 'zone:pit';
      this.scene.add(art.group);
      this.pitGroup = art.group;
      this.pitAnimated = art.animated;
      this.pitLevel = pit.level;
    }
    if (this.pitGroup) {
      this.pitGroup.visible = pitVisible;
      this.pitGroup.position.set(pit.x, 0, pit.y);
      this.pitGroup.rotation.y = keepFacing(pit.x, pit.y);
      for (const piece of this.pitAnimated) {
        const spin = Number(piece.userData.spin ?? 0);
        if (spin) piece.rotation.y += spin * dt;
      }
    }
    // Torches baked into the zone art (training from level 4, pit gate always).
    const addZoneTorch = (x: number, y: number, angle: number, spot: { x: number; z: number; y: number }): void => {
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      this.zoneLights.push({
        key: 'zone',
        x: x + spot.x * c + spot.z * s,
        y: spot.y + 2,
        z: y - spot.x * s + spot.z * c,
        halo: 54,
        pool: 86,
        alpha: 0.88,
        warmth: 0.32,
        priority: 5,
      });
    };
    if (trainingVisible && training.level >= 4) {
      const angle = keepFacing(training.x, training.y);
      for (const spot of trainingTorchSpots()) addZoneTorch(training.x, training.y, angle, spot);
    }
    if (pitVisible) {
      const angle = keepFacing(pit.x, pit.y);
      for (const spot of pitTorchSpots()) addZoneTorch(pit.x, pit.y, angle, spot);
    }
    // Ground markers: one InstancedMesh carries the lit workshop ring, the
    // active ember tile ring (which shrinks as it arms) and the eruption
    // flash. Additive blending lets the colour brightness act as fade.
    if (!this.zoneMarkers) {
      const mesh = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({
          map: zoneRingTexture(),
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          side: THREE.DoubleSide,
        }),
        6,
      );
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(mesh);
      this.zoneMarkers = mesh;
    }
    const markers = this.zoneMarkers;
    let markerCount = 0;
    const addMarker = (x: number, z: number, size: number, color: THREE.Color): void => {
      if (!markers || markerCount >= 6) return;
      const dummy = this.zoneMarkerDummy;
      dummy.position.set(x, 0.55, z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(size, size, 1);
      dummy.updateMatrix();
      markers.setMatrixAt(markerCount, dummy.matrix);
      markers.setColorAt(markerCount, color);
      markerCount += 1;
    };
    const localToWorld = (angle: number, ox: number, oz: number, lx: number, lz: number): { x: number; z: number } => {
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      return { x: ox + lx * c + lz * s, z: oz - lx * s + lz * c };
    };
    if (trainingVisible && training.active) {
      const station = TRAINING_STATIONS[Math.max(0, Math.min(TRAINING_STATIONS.length - 1, training.station))];
      const angle = keepFacing(training.x, training.y);
      const p = localToWorld(angle, training.x, training.y, station.localX, station.localY);
      const hex = station.id === 'force' ? 0xff6b4a : station.id === 'endurance' ? 0x5fe07c : 0x4fa8ff;
      const pulse = 1 + Math.sin(this.time * 3.4) * 0.035;
      const progress = Math.max(0, Math.min(1, training.stationTime / Math.max(0.1, BALANCE.trainingStationSeconds)));
      this.zoneMarkerTmp.setHex(hex).multiplyScalar(0.82 + progress * 0.18);
      addMarker(p.x, p.z, 104 * pulse, this.zoneMarkerTmp);
      this.zoneLights.push({ key: 'zone', x: p.x, y: 26, z: p.z, halo: 62, pool: 96, alpha: 0.85, warmth: 0.22, priority: 6 });
      // The next workshop glows faintly so the runner reads the sequence
      // before the current drill ends.
      const nextDef = TRAINING_STATIONS[(training.station + 1) % TRAINING_STATIONS.length];
      const np = localToWorld(angle, training.x, training.y, nextDef.localX, nextDef.localY);
      const nextHex = nextDef.id === 'force' ? 0xff6b4a : nextDef.id === 'endurance' ? 0x5fe07c : 0x4fa8ff;
      this.zoneMarkerTmp.setHex(nextHex).multiplyScalar(0.36 + Math.sin(this.time * 2.2) * 0.06);
      addMarker(np.x, np.z, 78, this.zoneMarkerTmp);
    }
    if (pitVisible && pit.active) {
      const angle = keepFacing(pit.x, pit.y);
      const tiles = pitTrapSpots();
      const tileAt = (index: number): { x: number; z: number } => {
        const local = tiles[((index % PIT_TRAP_COUNT) + PIT_TRAP_COUNT) % PIT_TRAP_COUNT];
        return localToWorld(angle, pit.x, pit.y, local.x, local.y);
      };
      const arm = Math.max(0, Math.min(1, pit.trapArmed));
      const tile = tileAt(pit.activeTrap);
      const size = 100 * (1 - 0.5 * arm) * (1 + Math.sin(this.time * 4.6) * 0.03);
      const cool = pit.trapCooldown > 0 ? 0.55 : 1;
      this.zoneMarkerTmp.setHex(0xff6424).lerp(this.zoneMarkerHot, arm).multiplyScalar(cool * (0.88 + 0.12 * arm));
      addMarker(tile.x, tile.z, size, this.zoneMarkerTmp);
      // The armed tile is the brightest fire anchor of the arena.
      this.zoneLights.push({
        key: 'zone',
        x: tile.x,
        y: 20,
        z: tile.z,
        halo: 54 + arm * 26,
        pool: 86 + arm * 22,
        alpha: 0.78 + arm * 0.2,
        warmth: 0.42,
        priority: 7,
      });
      if (pit.trapFlash > 0) {
        // The erupted tile keeps burning for PIT_BURN_SECONDS: the ring marks
        // the actual damage zone (PIT_BURN_RADIUS) while the burn lasts.
        const flashTile = tileAt(pit.trapFlashTile);
        const k = Math.max(0, Math.min(1, pit.trapFlash / PIT_BURN_SECONDS));
        this.zoneMarkerTmp.setHex(0xffd166).lerp(this.zoneMarkerHot, 1 - k).multiplyScalar(0.5 + 0.4 * k);
        addMarker(flashTile.x, flashTile.z, 128 + Math.sin(this.time * 9) * 5, this.zoneMarkerTmp);
      }
    }
    markers.visible = markerCount > 0;
    markers.count = markerCount;
    if (markerCount > 0) {
      markers.instanceMatrix.needsUpdate = true;
      if (markers.instanceColor) markers.instanceColor.needsUpdate = true;
    }
    // Upgrade circles beside each zone: stand still to pay and improve.
    const spots = [
      { visible: trainingVisible && training.level < 5, point: trainingUpgradePoint(g), color: 0xffd166 },
      { visible: pitVisible && pit.level < 5, point: pitUpgradePoint(g), color: 0xff9d7a },
    ];
    spots.forEach((spot, i) => {
      let ring = this.upgradeRings[i];
      if (!ring) {
        ring = new THREE.Mesh(
          new THREE.PlaneGeometry(1, 1),
          new THREE.MeshBasicMaterial({ map: dashedRingTexture(), transparent: true, depthWrite: false, toneMapped: false }),
        );
        ring.rotation.x = -Math.PI / 2;
        this.scene.add(ring);
        this.upgradeRings[i] = ring;
      }
      ring.visible = spot.visible;
      ring.position.set(spot.point.x, 0.4, spot.point.y);
      const s = 150 * (1 + Math.sin(this.time * 2.4 + i) * 0.03);
      ring.scale.set(s, s, 1);
      (ring.material as THREE.MeshBasicMaterial).color.setHex(spot.color);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.8;
    });
  }

  private syncSlots(g: Game): void {
    const seen = new Set<string>();
    for (const slot of g.slots) {
      seen.add(slot.id);
      let view = this.slotViews.get(slot.id);
      // The yard shows the current wall material, so its own level is in the
      // key: buying stone replaces the scaffold pile on the next frame.
      const key = slot.rampart ? `rampart|${g.save.rampart}` : this.slotKey(slot);
      if (!view) {
        view = { group: null, ring: null, ghost: null, key: '' };
        this.slotViews.set(slot.id, view);
      }
        if (view.key !== key) {
        if (view.group) {
          this.scene.remove(view.group);
          this.occludables = this.occludables.filter((entry) => entry.group !== view.group);
        }
        if (view.ghost) this.scene.remove(view.ghost);
        view.group = null;
        view.ghost = null;
        view.key = key;
        if (slot.rampart) {
          const group = rampartYardModel(g.save.rampart);
          group.position.set(slot.x, 0, slot.y);
          group.rotation.y = 0.08;
          group.userData.scaleAudit = 'rampart-yard';
          this.makeOccludable(group);
          this.scene.add(group);
          view.group = group;
        } else if (slot.building) {
          const state = damageState(slot.building.hp, slot.building.maxHp);
          const group = kitBuilding(slot.building.type, slot.building.tier, slot.building.branch, state === 'intact');
          group.position.set(slot.x, 0, slot.y);
          group.rotation.y = 0.08;
          group.userData.scaleAudit = `building:${slot.building.type}`;
          this.applyDamageState(group, state);
          this.makeOccludable(group);
          this.scene.add(group);
          view.group = group;
        } else if (g.isSlotUnlocked(slot) && !slot.rampart) {
          if (slot.kind !== 'free') {
            const ghost = kitGhost(slot.kind);
            ghost.position.set(slot.x, 0, slot.y);
            this.scene.add(ghost);
            view.ghost = ghost;
          }
        }
      }
      if (!view.ring) {
        // E2.7: one unit plane, scaled to the plot's own footprint each frame.
        // The ring used to be a fixed 54-unit hoop for every building type.
        const ring = new THREE.Mesh(
          new THREE.PlaneGeometry(1, 1),
          new THREE.MeshBasicMaterial({ map: dashedRingTexture(), transparent: true, depthWrite: false, toneMapped: false }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(slot.x, 0.35, slot.y);
        this.scene.add(ring);
        view.ring = ring;
      }
      const ringRadius = g.slotRadius(slot) * 2.34;
      view.ring.position.set(slot.x, 0.35, slot.y);
      const unlocked = g.isSlotUnlocked(slot);
      const empty = !slot.building && unlocked;
      const dist = Math.hypot(slot.x - g.hero.x, slot.y - g.hero.y);
      const nearby = dist < 300;
      const pulse = 1 + Math.sin(this.time * 2.6 + slot.pulse) * 0.035;
      const action = unlocked ? g.circleAction(slot) : null;
      const affordable = !action || g.save.coins >= action.cost;
      // White = build/upgrade affordable, mint = construction running, pale
      // blue = owned with an upgrade, coral = too expensive.
      const building = !!slot.building;
      const color = slot.task ? 0x9dffbf : !affordable ? 0xff8f7d : building ? 0xc6e8ff : 0xffffff;
      if (view.ring) {
        // Owned buildings keep a small blue upgrade hoop; finished plots with
        // nothing left to buy lose the big circle entirely.
        const showRing = unlocked && (!slot.building || !!action || !!slot.task);
        view.ring.visible = showRing;
        view.ring.scale.set(ringRadius * pulse * (nearby ? 1 : 0.94), ringRadius * pulse * (nearby ? 1 : 0.94), 1);
        const active = !!slot.task;
        (view.ring.material as THREE.MeshBasicMaterial).opacity = active ? 0.98 : nearby ? 0.9 : 0.66;
        (view.ring.material as THREE.MeshBasicMaterial).color.setHex(color);
      }
      if (view.ghost) {
        // Standing in the circle means the banner already names the building:
        // the translucent tower must not swallow the hero. A gate ghost only
        // appears on approach: three towers floating at the far gates cost
        // draws and clutter without telling the player anything yet.
        const heroInside = dist < g.slotRadius(slot) + 30;
        view.ghost.visible = empty && !heroInside && (!slot.guard || nearby);
        view.ghost.position.y = 0.2 + (nearby ? Math.sin(this.time * 2.2) * 1.2 : 0);
      }
      if (view.group) {
        view.group.position.set(slot.x, 0, slot.y);
        // Preserve the fitted height/footprint scale; only the build flash
        // adds a temporary pulse on top of it.
        const base = (view.group.userData.baseScale as THREE.Vector3 | undefined) ?? new THREE.Vector3(1, 1, 1);
        const s = slot.building && slot.building.flash > 0 ? 1 + Math.min(0.08, slot.building.flash * 0.1) : 1;
        view.group.scale.copy(base).multiplyScalar(s);
      }
      if (slot.task) {
        // The ring walks towards the next tier as the circle fills.
        const p = Math.max(0.02, slot.buildProgress);
        const s = ringRadius * (0.9 + p * 0.12);
        view.ring!.scale.set(s, s, 1);
      }
    }
    for (const [id, view] of this.slotViews) {
      if (seen.has(id)) continue;
      if (view.group) this.scene.remove(view.group);
      if (view.ghost) this.scene.remove(view.ghost);
      if (view.ring) this.scene.remove(view.ring);
      this.slotViews.delete(id);
      this.slotLabels.get(id)?.remove();
      this.slotLabels.delete(id);
    }
  }

  private updateCoins(g: Game): void {
    let count = 0;
    for (const coin of g.coins) {
      if (!coin.alive || count >= 260) continue;
      const s = coin.big ? 1.15 : 1;
      this.tmpObject.position.set(coin.x, 6 + Math.sin(coin.spin) * 5 + (coin.grounded ? 0 : 4), coin.y);
      this.tmpObject.rotation.set(Math.PI / 2, coin.spin, 0);
      this.tmpObject.scale.setScalar(s);
      this.tmpObject.updateMatrix();
      this.coinMesh.setMatrixAt(count++, this.tmpObject.matrix);
    }
    if (count === 0 && this.lastCoinCount === 0) return;
    this.lastCoinCount = count;
    this.coinMesh.count = count;
    this.coinMesh.instanceMatrix.needsUpdate = true;
  }

  private updateSoldiers(g: Game): void {
    let count = 0;
    for (const s of g.soldiers) {
      if (!s.alive || count >= 60) continue;
      this.tmpObject.position.set(s.x, 0, s.y);
      this.tmpObject.rotation.set(0, s.anim * 0.6, 0);
      this.tmpObject.scale.setScalar(0.9);
      this.tmpObject.updateMatrix();
      for (const mesh of this.soldierMeshes) mesh.setMatrixAt(count, this.tmpObject.matrix);
      count++;
    }
    if (count === 0 && this.lastSoldierCount === 0) return;
    this.lastSoldierCount = count;
    for (const mesh of this.soldierMeshes) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateProjectiles(g: Game): void {
    const counts = new Map<string, number>();
    for (const kind of this.projectileKinds) counts.set(kind, 0);
    for (const p of g.projectiles) {
      if (!p.alive) continue;
      let kind = this.projectileKinds.indexOf(p.kind);
      if (kind < 0) kind = 0;
      const idx = counts.get(this.projectileKinds[kind]) ?? 0;
      if (idx >= 100) continue;
      const mesh = this.projectileMeshes[kind];
      this.tmpObject.position.set(p.x, 18, p.y);
      const angle = Math.atan2(p.vy, p.vx);
      this.tmpObject.rotation.set(Math.PI / 2, -angle, 0);
      this.tmpObject.scale.setScalar(p.kind === 'magic' ? 1.3 : 1);
      this.tmpObject.updateMatrix();
      mesh.setMatrixAt(idx, this.tmpObject.matrix);
      counts.set(this.projectileKinds[kind], idx + 1);
    }
    const total = [...counts.values()].reduce((sum, n) => sum + n, 0);
    if (total === 0 && this.lastProjectileCount === 0) return;
    this.lastProjectileCount = total;
    this.projectileMeshes.forEach((mesh, i) => {
      mesh.count = counts.get(this.projectileKinds[i]) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  private updateParticles(g: Game): void {
    const normalPos = this.particleGeometry.getAttribute('position') as THREE.BufferAttribute;
    const normalColor = this.particleGeometry.getAttribute('color') as THREE.BufferAttribute;
    const normalSize = this.particleGeometry.getAttribute('size') as THREE.BufferAttribute;
    const firePos = this.fireGeometry.getAttribute('position') as THREE.BufferAttribute;
    const fireColor = this.fireGeometry.getAttribute('color') as THREE.BufferAttribute;
    const fireSize = this.fireGeometry.getAttribute('size') as THREE.BufferAttribute;
    let n = 0;
    let f = 0;
    const color = this.tmpColor;
    for (const p of g.particles) {
      if (!p.alive) continue;
      const fire = p.kind === 'spark' || p.kind === 'star';
      if (fire ? f >= this.particleCapacity : n >= this.particleCapacity) continue;
      color.set(p.color);
      const life = Math.max(0, Math.min(1, p.life / Math.max(0.01, p.maxLife)));
      const size = Math.max(1, p.size * (fire ? 1.2 : 1.4)) * (0.5 + life * 0.5);
      if (fire) {
        firePos.setXYZ(f, p.x, 8 + (p.y - 8) * 0.1, p.y);
        fireColor.setXYZ(f, color.r, color.g, color.b);
        fireSize.setX(f, size);
        f++;
      } else {
        normalPos.setXYZ(n, p.x, 8 + (p.y - 8) * 0.1, p.y);
        normalColor.setXYZ(n, color.r, color.g, color.b);
        normalSize.setX(n, size);
        n++;
      }
    }
    // Empty point clouds still cost a draw call: keep them hidden until a
    // live particle needs them.
    this.particlePoints.visible = n > 0;
    this.firePoints.visible = f > 0;
    if (n === 0 && f === 0 && this.lastParticleCount === 0) return;
    this.lastParticleCount = n + f;
    this.particleGeometry.setDrawRange(0, n);
    normalPos.needsUpdate = true;
    normalColor.needsUpdate = true;
    normalSize.needsUpdate = true;
    this.fireGeometry.setDrawRange(0, f);
    firePos.needsUpdate = true;
    fireColor.needsUpdate = true;
    fireSize.needsUpdate = true;
  }

  private updateShocks(g: Game): void {
    let i = 0;
    for (const s of g.shocks) {
      if (!s.alive || i >= this.shockMeshes.length) continue;
      const mesh = this.shockMeshes[i++];
      mesh.visible = true;
      mesh.position.set(s.x, 1.5, s.y);
      const p = 1 - s.life / Math.max(0.01, s.maxLife);
      mesh.scale.setScalar(6 + p * s.maxR);
      (mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.65;
      (mesh.material as THREE.MeshBasicMaterial).color.set(s.color);
    }
    for (; i < this.shockMeshes.length; i++) this.shockMeshes[i].visible = false;
  }

  private project(x: number, z: number, height = 0): { x: number; y: number; visible: boolean } {
    const v = new THREE.Vector3(x, height, z).project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * this.cssW,
      y: (-v.y * 0.5 + 0.5) * this.cssH,
      visible: v.z < 1 && v.x > -1.1 && v.x < 1.1 && v.y > -1.1 && v.y < 1.1,
    };
  }

  private updateLabels(g: Game): void {
    const seen = new Set<string>();
    for (const slot of g.slots) {
      if (!g.isSlotUnlocked(slot)) continue;
      seen.add(slot.id);
      let label = this.slotLabels.get(slot.id);
      if (!label) {
        label = document.createElement('div');
        label.className = 'world-label slot-label';
        this.labelsRoot?.appendChild(label);
        this.slotLabels.set(slot.id, label);
      }
      const action = g.circleAction(slot);
      const affordable = !action || g.save.coins >= action.cost;
      let html = '';
      let title = '';
      if (slot.task) {
        const percent = Math.round(slot.task.progress * 100);
        html = `<strong>${percent}%</strong><i class="slot-progress"><b style="width:${percent}%"></b></i>`;
      } else if (slot.rampart) {
        const level = g.save.rampart;
        const name = pick(rampartName(level));
        const cost = action ? `<i class="coin-ico">◉</i> ${esc(fmt(action.cost))}` : esc(t('common.max'));
        html = `<strong>${iconFor('🧱')} ${esc(name)}</strong><span class="slot-cost">${cost}</span>`;
        title = pick(rampartDescription(level));
      } else if (slot.building) {
        const b = slot.building;
        const def = BUILDINGS[b.type];
        const name = pick({ fr: def.names.fr[Math.min(def.names.fr.length - 1, b.tier - 1)], en: def.names.en[Math.min(def.names.en.length - 1, b.tier - 1)] });
        const cost = action ? `<i class="coin-ico">◉</i> ${esc(fmt(action.cost))}` : esc(t('common.max'));
        // C2: a floating health bar, only while the building is hurt, heated
        // green → orange → red exactly like the state it stands for.
        const state = damageState(b.hp, b.maxHp);
        const bar = state === 'intact'
          ? ''
          : `<i class="slot-hp ${state}"><b style="width:${Math.max(3, Math.min(100, (b.hp / Math.max(1, b.maxHp)) * 100)).toFixed(0)}%"></b></i>`;
        const rebuild = action?.repair ? `<span class="slot-rebuild">${esc(t('slot.rebuild'))}</span>` : '';
        html = `${bar}<strong>${iconFor(def.icon)} ${esc(name)}</strong><span class="slot-cost">${cost}</span>${rebuild}`;
        title = `${name} — ${pick(def.desc)}`;
      } else if (slot.kind !== 'free') {
        const def = BUILDINGS[slot.kind];
        const name = pick({ fr: def.names.fr[0], en: def.names.en[0] });
        const cost = costForBuild(slot.kind, g.save.dungeon);
        html = `<strong>${iconFor(def.icon)} ${esc(name)}</strong><span class="slot-cost"><i class="coin-ico">◉</i> ${esc(fmt(cost))}</span>`;
        title = pick(def.desc);
      } else {
        html = `<strong>${esc(t('slot.choose'))}</strong>`;
      }
      // innerHTML is expensive; only rewrite when the card actually changes.
      const signature = `${html}|${action && !affordable ? 'poor' : ''}|${slot.task ? 'task' : ''}|${slot.building ? 'owned' : ''}`;
      const hpSignature = slot.building ? `${Math.round((slot.building.hp / Math.max(1, slot.building.maxHp)) * 100)}` : '';
      if (this.slotLabelKeys.get(slot.id) !== signature + hpSignature) {
        this.slotLabelKeys.set(slot.id, signature + hpSignature);
        label.className = `world-label slot-label${action && !affordable ? ' poor' : ''}${slot.task ? ' building' : ''}${slot.building ? ' owned' : ''}`;
        label.innerHTML = html;
        label.title = title;
      }
      const p = this.project(slot.x, slot.y, 54);
      const dist = Math.hypot(slot.x - g.hero.x, slot.y - g.hero.y);
      // The build banner already names this circle: hide the duplicate card.
      const inRing = dist < 84 && !!(slot.task || action);
      const near = dist < 320;
      label.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
      label.style.opacity = p.visible && near && !inRing ? '1' : '0';
      label.style.pointerEvents = 'none';

      // C2 — a hit building shakes, and a burning one keeps trembling so the
      // eye finds it across a 200-enemy field.
      const view = this.slotViews.get(slot.id);
      const body = slot.building;
      const state = body ? damageState(body.hp, body.maxHp) : 'intact';
      if (view?.group) {
        const flash = body?.flash ?? 0;
        const burning = state === 'critical' || state === 'ruin';
        const amp = flash * 9 + (burning ? 0.9 : 0);
        if (flash > 0.01 || burning) {
          view.group.position.x = slot.x + Math.sin(this.time * 46 + slot.pulse) * amp;
          view.group.position.z = slot.y + Math.cos(this.time * 39 + slot.pulse) * amp;
        } else {
          view.group.position.x = slot.x;
          view.group.position.z = slot.y;
        }
        // C4 — the capstans of P4+ keep turning. They live outside the merged
        // detail mesh for exactly this reason: one small mesh, one draw call.
        const spinners = view.group.userData.animated?.userData.spinners as THREE.Object3D[] | undefined;
        if (spinners) for (const gear of spinners) gear.rotation.y = gearAngle(gear, this.time);
      }
      // Off-screen `!` marker, pinned to the border in the building's direction.
      let alert = this.damageAlerts.get(slot.id);
      if (state !== 'intact' && body) {
        if (!alert) {
          alert = document.createElement('div');
          alert.className = 'damage-alert';
          alert.textContent = '!';
          alert.style.opacity = '0';
          this.arrowsRoot?.appendChild(alert);
          this.damageAlerts.set(slot.id, alert);
        }
        const onScreen = p.visible && p.x > 26 && p.x < this.cssW - 26 && p.y > 26 && p.y < this.cssH - 26;
        alert.classList.toggle('critical', state === 'critical' || state === 'ruin');
        if (onScreen) {
          alert.style.opacity = '0';
        } else {
          const cx = this.cssW / 2;
          const cy = this.cssH / 2;
          const dx = p.x - cx;
          const dy = p.y - cy;
          const edge = Math.min((cx - 30) / Math.max(1, Math.abs(dx)), (cy - 30) / Math.max(1, Math.abs(dy)));
          alert.style.opacity = '1';
          alert.style.transform = `translate(${cx + dx * edge}px, ${cy + dy * edge}px) translate(-50%, -50%)`;
        }
      } else if (alert) {
        alert.remove();
        this.damageAlerts.delete(slot.id);
      }
    }
    for (const [id, label] of this.slotLabels) {
      if (!seen.has(id)) {
        label.remove();
        this.slotLabels.delete(id);
        this.slotLabelKeys.delete(id);
        this.damageAlerts.get(id)?.remove();
        this.damageAlerts.delete(id);
      }
    }

    const texts = g.texts.filter((x) => x.alive).slice(-28);
    while (this.floatLabels.length < texts.length) {
      const el = document.createElement('div');
      el.className = 'world-label float-label';
      this.labelsRoot?.appendChild(el);
      this.floatLabels.push(el);
    }
    this.floatLabels.forEach((el, i) => {
      const text = texts[i];
      if (!text) {
        el.style.display = 'none';
        return;
      }
      const p = this.project(text.x, text.y, 42);
      el.style.display = p.visible ? 'block' : 'none';
      if (el.textContent !== text.text) el.textContent = text.text;
      el.style.color = text.color;
      el.style.fontSize = `${Math.max(10, Math.min(18, text.size * 0.8))}px`;
      el.style.opacity = `${Math.max(0, Math.min(1, text.life / text.maxLife))}`;
      el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
    });

    const prep = g.phase === 'prep';
    const directions = prep && g.plan ? g.plan.directions : [];
    const directionNames = ['hud.north', 'hud.east', 'hud.south', 'hud.west'];
    this.arrowEls.forEach((el, i) => {
      const active = directions.includes(i);
      el.style.display = active ? 'flex' : 'none';
      if (!active) return;
      el.className = `wave-arrow dir-${i}`;
      const count = g.plan?.groups.filter((group) => group.direction === i).reduce((sum, group) => sum + group.count, 0) ?? 0;
      const glyph = ['↑', '→', '↓', '←'][i];
      el.innerHTML = `<span class="arrow-glyph">${glyph}</span><span>${count} ${iconFor('⚔️')}</span>`;
      el.title = t(directionNames[i]);
    });
  }

  /** Dedicated boss bar under the top bar; the floating label is gone. */
  private updateBossHud(g: Game): void {
    const hud = this.bossHud;
    if (!hud) return;
    const boss = g.enemies.find((e) => e.alive && e.boss);
    if (!boss) {
      if (this.bossHudKey !== '') {
        hud.hidden = true;
        this.bossHudKey = '';
      }
      return;
    }
    hud.hidden = false;
    const pct = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
    const key = `${boss.id}|${Math.round(pct * 100)}`;
    if (key === this.bossHudKey) return;
    this.bossHudKey = key;
    if (this.bossHudName) this.bossHudName.textContent = pick(boss.def.name);
    if (this.bossHudFill) this.bossHudFill.style.width = `${pct * 100}%`;
    if (this.bossHudHp) this.bossHudHp.textContent = `${Math.ceil(pct * 100)} %`;
  }

  /** G3 — paint the 0.8 s wind-up on the ground before it resolves. */
  private updateTelegraph(g: Game): void {
    if (!this.telegraphGroup) {
      const flatRing = new THREE.RingGeometry(0, 132, 44);
      flatRing.rotateX(Math.PI / 2);
      const flatCone = new THREE.CircleGeometry(300, 20, -0.62, 1.24);
      flatCone.rotateX(Math.PI / 2);
      this.telegraphRing = new THREE.Mesh(
        flatRing,
        new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }),
      );
      this.telegraphCone = new THREE.Mesh(
        flatCone,
        new THREE.MeshBasicMaterial({ color: 0xffa04a, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide }),
      );
      for (const mesh of [this.telegraphRing, this.telegraphCone]) {
        mesh.position.y = 1.6;
        mesh.renderOrder = 12;
        mesh.visible = false;
      }
      this.telegraphGroup = new THREE.Group();
      this.telegraphGroup.add(this.telegraphRing, this.telegraphCone);
      this.telegraphGroup.visible = false;
      this.scene.add(this.telegraphGroup);
    }
    const boss = g.bossEnemy?.alive ? g.bossEnemy : null;
    const active = !!boss && (boss.telegraph ?? 0) > 0;
    this.telegraphGroup.visible = active;
    if (!boss || !active) return;
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.02) ** 2;
    const kind = boss.telegraphKind ?? 'circle';
    if (this.telegraphRing) {
      this.telegraphRing.visible = kind === 'circle';
      if (kind === 'circle') {
        this.telegraphRing.position.set(boss.telegraphX ?? boss.x, 1.6, boss.telegraphY ?? boss.y);
        (this.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0.16 + 0.2 * pulse;
      }
    }
    if (this.telegraphCone) {
      this.telegraphCone.visible = kind === 'cone';
      if (kind === 'cone') {
        this.telegraphCone.position.set(boss.x, 1.6, boss.y);
        this.telegraphCone.rotation.y = -(boss.telegraphAngle ?? 0);
        (this.telegraphCone.material as THREE.MeshBasicMaterial).opacity = 0.14 + 0.18 * pulse;
      }
    }
  }

  /** G8 — halve the pixel cost without changing the world. */
  setPowerSave(on: boolean): void {
    if (this.powerSave === on) return;
    this.powerSave = on;
    document.body.classList.toggle('power-save', on);
    this.resize();
  }

  /**
   * G1 — an X-ray silhouette for whoever the scenery hides. One instanced
   * open cylinder (a single draw call) carries a sober 40 % outline for the
   * hero, bosses, elites, and for ordinary fighters only when they close on a
   * building. Occlusion is a ray from the camera against the real building
   * and rampart groups, so the marker appears exactly when something blocks
   * the view, and disappears on the next frame otherwise.
   */
  private updateMarkers(g: Game): void {
    if (!this.markers) {
      const geometry = new THREE.CylinderGeometry(14, 14, 36, 10, 1, true);
      const material = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.4,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.markers = new THREE.InstancedMesh(geometry, material, 32);
      this.markers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.markers.frustumCulled = false;
      this.markers.renderOrder = 900;
      this.markers.count = 0;
      this.scene.add(this.markers);
    }
    const occluders: THREE.Object3D[] = [];
    if (this.ramparts) occluders.push(this.ramparts);
    if (this.donjonGroup) occluders.push(this.donjonGroup);
    for (const entry of this.occludables) occluders.push(entry.group);
    if (!occluders.length) return;
    const targets: { x: number; y: number; height: number; color: number }[] = [
      { x: g.hero.x, y: g.hero.y, height: HERO_HEIGHT, color: 0xffe08a },
    ];
    for (const e of g.enemies) {
      if (!e.alive) continue;
      if (!e.boss && !e.elite) continue;
      targets.push({ x: e.x, y: e.y, height: HERO_HEIGHT * (e.boss ? 1.8 : 1.25), color: e.boss ? 0xff6b5b : 0xffa04a });
    }
    // Ordinary fighters: only those who came close to a building, and only if
    // that building actually hides them. Capped so the crowd never glows.
    let crowd = 0;
    for (const e of g.enemies) {
      if (!e.alive || e.boss || e.elite || crowd >= 24) continue;
      let near = false;
      for (const entry of this.occludables) {
        if (Math.hypot(e.x - entry.group.position.x, e.y - entry.group.position.z) < 120) {
          near = true;
          break;
        }
      }
      if (!near) continue;
      targets.push({ x: e.x, y: e.y, height: HERO_HEIGHT, color: 0xd8e6ff });
      crowd++;
    }
    const camera = this.camera.position;
    let count = 0;
    this.markerTargets.length = 0;
    for (const target of targets) {
      if (count >= 32) break;
      const center = new THREE.Vector3(target.x, target.height * 0.5, target.y);
      const distance = camera.distanceTo(center);
      this.markerRay.set(camera, center.clone().sub(camera).normalize());
      this.markerRay.far = distance - 4;
      const hits = this.markerRay.intersectObjects(occluders, true);
      if (!hits.length) continue;
      this.tmpObject.position.set(target.x, target.height * 0.5, target.y);
      this.tmpObject.quaternion.identity();
      this.tmpObject.scale.set(target.height / 36, target.height / 36, target.height / 36);
      this.tmpObject.updateMatrix();
      this.markers.setMatrixAt(count, this.tmpObject.matrix);
      this.markerColor.setHex(target.color);
      this.markers.setColorAt(count, this.markerColor);
      this.markerTargets.push({ x: target.x, y: target.y });
      count++;
    }
    this.markers.count = count;
    this.markers.instanceMatrix.needsUpdate = true;
    if (this.markers.instanceColor) this.markers.instanceColor.needsUpdate = true;
  }

  /**
   * G1 test hook: twenty positions around the hero. A position counts as
   * visible when no building or wall occludes it, or when a marker is drawn
   * for it. Returns the ratio the e2e gate asserts on.
   */
  visibilityAudit(): {
    total: number;
    visible: number;
    ratio: number;
    heroOccluded: boolean;
    heroMarked: boolean;
    marked: number;
  } {
    const g = (window as unknown as { __drGame?: Game }).__drGame;
    if (!g) return { total: 0, visible: 0, ratio: 0, heroOccluded: false, heroMarked: false, marked: 0 };
    const occluders: THREE.Object3D[] = [];
    if (this.ramparts) occluders.push(this.ramparts);
    if (this.donjonGroup) occluders.push(this.donjonGroup);
    for (const entry of this.occludables) occluders.push(entry.group);
    const camera = this.camera.position;
    const targets: { x: number; y: number; hero: boolean }[] = [{ x: g.hero.x, y: g.hero.y, hero: true }];
    for (const e of g.enemies) if (e.alive) targets.push({ x: e.x, y: e.y, hero: false });
    let visible = 0;
    let marked = 0;
    let heroOccluded = false;
    let heroMarked = false;
    for (const target of targets) {
      const center = new THREE.Vector3(target.x, HERO_HEIGHT * 0.5, target.y);
      this.markerRay.set(camera, center.clone().sub(camera).normalize());
      this.markerRay.far = camera.distanceTo(center) - 4;
      const hidden = this.markerRay.intersectObjects(occluders, true).length > 0;
      if (target.hero) heroOccluded = hidden;
      const silhouette = this.markerTargets.some((m) => Math.hypot(m.x - target.x, m.y - target.y) < 24);
      if (silhouette) marked++;
      if (target.hero) heroMarked = silhouette;
      if (!hidden || silhouette) visible++;
    }
    return {
      total: targets.length,
      visible,
      ratio: targets.length ? visible / targets.length : 0,
      heroOccluded,
      heroMarked,
      marked,
    };
  }

  /** Health pips only on damaged enemies near the hero: max 44 instances. */
  private updateEnemyBars(g: Game): void {
    this.hpRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    let count = 0;
    const color = this.tmpColor;
    for (const e of g.enemies) {
      if (!e.alive || e.boss) continue;
      const pct = e.hp / Math.max(1, e.maxHp);
      if (pct >= 0.999) continue;
      if (count >= 44) break;
      const dx = e.x - g.hero.x;
      const dz = e.y - g.hero.y;
      if (dx * dx + dz * dz > 560 * 560) continue;
      // The bar sits just above the skull of the actual silhouette: 0.55 H
      // for a wolf, 1.8 H for a boss, 1 H for every humanoid.
      const head = e.def.art === 'wolf' ? HERO_HEIGHT * 0.55 : e.def.boss ? HERO_HEIGHT * 1.8 : HERO_HEIGHT * 1.02;
      const y = head + (e.def.flying ? 12 : 7);
      this.tmpObject.position.set(e.x, y, e.y);
      this.tmpObject.quaternion.copy(this.camera.quaternion);
      this.tmpObject.scale.set(1, 1, 1);
      this.tmpObject.updateMatrix();
      this.hpBars.setMatrixAt(count, this.tmpObject.matrix);
      // Left-anchored fill: scaling empties the bar from the right.
      this.tmpObject.position.set(e.x - this.hpRight.x * 12.7, y - this.hpRight.y * 12.7, e.y - this.hpRight.z * 12.7);
      this.tmpObject.scale.set(pct, 1, 1);
      this.tmpObject.updateMatrix();
      this.hpFills.setMatrixAt(count, this.tmpObject.matrix);
      color.setHex(pct > 0.55 ? 0x7ee89a : pct > 0.28 ? 0xffd166 : 0xff6b5b);
      this.hpFills.setColorAt(count, color);
      count++;
    }
    this.hpBars.count = count;
    this.hpFills.count = count;
    this.hpBars.instanceMatrix.needsUpdate = true;
    this.hpFills.instanceMatrix.needsUpdate = true;
    if (this.hpFills.instanceColor) this.hpFills.instanceColor.needsUpdate = true;
  }

  /** Neutral, fixed-camera studio for the tier contact sheets (E3). */
  private buildTierStudio(): void {
    const params = new URLSearchParams(location.search);
    this.tierType = (params.get('type') as BuildingType) || 'archers';
    this.tierNumber = Math.max(1, Math.min(10, Number(params.get('tier') ?? 1)));
    // H — a five-tier line-up in one frame proves the upgrade curve: P1…P5 of
    // a type side by side, with a 1 H pole for reference.
    const lineup = params.get('lineup') === '1';
    const scene = new THREE.Scene();
    // Flat magenta key: the tier gate segments the building by this exact
    // colour, so the contact sheets measure a real silhouette and not the
    // studio floor. The line-up is a human proof and gets a sky instead.
    scene.background = new THREE.Color(lineup ? 0x93adc2 : 0xff00ff);
    scene.add(new THREE.HemisphereLight(0xdfe7ff, 0x2a241c, 1.1));
    const key = new THREE.DirectionalLight(0xfff1d6, 2.2);
    key.position.set(-160, 260, 180);
    key.castShadow = false;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x7fa4d8, 0.9);
    rim.position.set(180, 120, -200);
    scene.add(rim);
    if (lineup) {
      const tiers = [1, 2, 3, 4, 5];
      const spacing = 118;
      for (let i = 0; i < tiers.length; i++) {
        const building = kitBuilding(this.tierType, tiers[i], 0, false);
        building.position.set((i - 2) * spacing, 0, 0);
        building.rotation.y = 0.3;
        scene.add(building);
        const label = labelSprite(`P${tiers[i]}`, 18);
        label.position.set((i - 2) * spacing, 142, 24);
        scene.add(label);
      }
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(1500, 900),
        new THREE.MeshStandardMaterial({ color: 0x6f8d4d, roughness: 1 }),
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.6;
      ground.receiveShadow = true;
      scene.add(ground);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(3, 3, 34, 8),
        new THREE.MeshStandardMaterial({ color: 0xd94b3a, roughness: 0.8 }),
      );
      pole.position.set(-2 * spacing - 88, 17, 30);
      scene.add(pole);
      const poleLabel = labelSprite('1 H', 16);
      poleLabel.position.set(-2 * spacing - 88, 76, 30);
      scene.add(poleLabel);
      this.tierScene = scene;
      this.tierCamera = new THREE.PerspectiveCamera(30, 16 / 9, 1, 4000);
      this.tierCamera.position.set(0, 122, 680);
      this.tierCamera.lookAt(0, 60, 0);
      this.tierCamera.updateMatrixWorld();
      document.body.classList.add('tier-studio');
      return;
    }
    const building =
      (this.tierType as string) === 'donjon'
        ? kitDonjon(this.tierNumber)
        : kitBuilding(this.tierType, Math.min(5, this.tierNumber), 0, false);
    scene.add(building);
    this.tierScene = scene;
    this.tierCamera = new THREE.PerspectiveCamera(30, 1, 1, 4000);
    const keep = (this.tierType as string) === 'donjon';
    this.tierCamera.position.set(0, keep ? 190 : 105, keep ? 430 : 250);
    this.tierCamera.lookAt(0, keep ? 78 : 42, 0);
    this.tierCamera.updateMatrixWorld();
    document.body.classList.add('tier-studio');
  }

  draw(g: Game, dt: number): void {
    if (this.tierGallery) {
      this.time += dt;
      if (this.tierScene && this.tierCamera) this.renderer.render(this.tierScene, this.tierCamera);
      return;
    }
    this.time += dt;
    animateWater(this.time);
    this.setQuality(g);
    this.chapter = chapterOf(g.wave);
    this.worldSize = g.worldSize;
    this.sampleEnvironment(g);
    this.scenery.rebuild(g.worldSize, g.save.dungeon, this.chapter, g.keepX, g.keepY, this.env.season);
    // Villageois désactivés : la pose bakée du pack se déforme à cette échelle
    // (silhouette en tonneau). Les tentes, caisses et clôtures portent le camp
    // tant qu'un personnage de village propre n'est pas intégré.
    this.scenery.hideVillagers();
    this.syncDonjon(g);
    this.syncRamparts(g);
    this.syncFortDamage(g);
    this.syncGallery(g);
    this.syncDamageGallery();
    this.syncSlots(g);
    this.syncMechanisms(g, dt);
    this.syncZones(g, dt);
    this.syncDefenseRange(g);
    // F2.1 — the mechanical pieces turn with the world, not a shader clock:
    // watermill wheels and windmill fans are real animated nodes.
    if (this.machineWorld !== g.worldSize) {
      this.machineWorld = g.worldSize;
      this.machines.length = 0;
      this.scene.traverse((node) => {
        if (/watermill_wheel|windmill_top_fan/.test(node.name)) this.machines.push(node);
      });
    }
    for (const machine of this.machines) {
      machine.rotation.z += dt * (machine.name.includes('fan') ? 1.65 : 1.05);
    }
    // F1a — pass the current drill so the six exercises are visible on the
    // actual rig, not only in the test rig. Only while the hero is holding a
    // workshop pose (stationTime > 0): running between pads must not play a
    // punch or a squat.
    const drill =
      g.zones?.training.active && g.zones.training.stationTime > 0
        ? { index: g.zones.training.exercise, time: g.zones.training.time }
        : undefined;
    this.heroView.update(g.hero, g.save, this.visualFrozen ? 0 : dt, g.frenzy, drill);
    this.updateGuide(g);
    this.enemies.update(g.enemies, dt, g.hero);
    this.updateCoins(g);
    this.updateSoldiers(g);
    this.updateProjectiles(g);
    this.updateParticles(g);
    this.updateShocks(g);
    this.updateCamera(g, dt);
    this.updateOcclusion(g, dt);
    this.updateMarkers(g);
    this.updateTelegraph(g);
    this.updateEnemyBars(g);
    this.updateBossHud(g);
    this.updateEnvironmentLighting(g);
    this.updateWarmLights(g);
    // Seasonal weather follows the camera's ground target.
    this.weather.setKind(seasonDef(this.env.season, this.chapter).weather);
    this.weather.update({
      x: this.camX,
      z: this.camY,
      time: this.time,
      pixelRatio: this.dpr,
      night: this.env.dark,
      quality: this.quality,
      reduced: g.reducedFx,
    });
    // One clock drives every cloth material and the sky.
    windUniform.value = this.time;
    this.sky.position.set(this.camX, 0, this.camY);
    this.updateLabels(g);
    if (this.composer && this.quality >= 0.9) {
      this.renderer.info.reset();
      this.composer.render(dt);
    } else {
      this.renderer.info.reset();
      this.renderer.render(this.scene, this.camera);
    }
    this.canvas.style.opacity = '1';
  }

  /** Ground arrow for the first build, plus a living thread to the next buy. */
  private updateGuide(g: Game): void {
    if (this.hideGuide) {
      if (this.guide) this.guide.visible = false;
      return;
    }
    const guide = this.guide;
    const target: SlotRuntime | null = g.guideTarget();
    if (this.guideThread && this.guideRing) {
      if (target) {
        const pos = (this.guideThread.geometry.getAttribute('position') as THREE.BufferAttribute);
        pos.setXYZ(0, g.hero.x, 1.4, g.hero.y);
        pos.setXYZ(1, target.x, 1.4, target.y);
        pos.needsUpdate = true;
        this.guideThread.visible = true;
        (this.guideThread.material as THREE.LineBasicMaterial).opacity = 0.35 + Math.sin(this.time * 6) * 0.2;
        this.guideRing.visible = true;
        this.guideRing.position.set(target.x, 1.1, target.y);
        this.guideRing.scale.setScalar(1 + Math.sin(this.time * 4) * 0.12);
        (this.guideRing.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(this.time * 4) * 0.18;
      } else {
        this.guideThread.visible = false;
        this.guideRing.visible = false;
      }
    }
    if (!guide) return;
    if (g.tutorialStep >= 5 || g.save.flags.firstBuild) {
      guide.visible = false;
      return;
    }
    if (!target) {
      guide.visible = false;
      return;
    }
    const dx = target.x - g.hero.x;
    const dy = target.y - g.hero.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const place = Math.min(len - 70, 110);
    guide.visible = true;
    guide.position.set(g.hero.x + (dx / len) * place, 0, g.hero.y + (dy / len) * place);
    guide.rotation.y = Math.atan2(-dx, -dy);
    const pulse = 1 + Math.sin(this.time * 4) * 0.08;
    guide.scale.setScalar(pulse);
    ((guide.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(this.time * 4) * 0.25;
  }

  /** World-space pick for taps: the plot under the finger, if any. */
  pickSlot(g: Game, clientX: number, clientY: number): SlotRuntime | null {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, this.camera);
    const point = new THREE.Vector3();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    if (!raycaster.ray.intersectPlane(plane, point)) return null;
    let best: SlotRuntime | null = null;
    let bestDist = Infinity;
    for (const slot of g.slots) {
      if (slot.unlock > g.save.dungeon) continue;
      const reach = g.slotRadius(slot) * 1.2;
      const d = Math.hypot(slot.x - point.x, slot.y - point.z);
      if (d < reach && d < bestDist) {
        bestDist = d;
        best = slot;
      }
    }
    return best;
  }

  /** Real renderer counters, for the ?debug=1 overlay and the perf budget test. */
  stats(): { calls: number; triangles: number; textures: number; geometries: number; programs: number } {
    const info = this.renderer.info;
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      textures: info.memory.textures,
      geometries: info.memory.geometries,
      programs: info.programs?.length ?? 0,
    };
  }

  /**
   * Scene-pass counters only: no shadow map, no post quad. This is what
   * "on screen" budgets mean, and it stays stable whatever quality the device
   * negotiated. Draws one extra unbuffered frame, so call it from tests only.
   */
  measure(): { calls: number; triangles: number; textures: number; geometries: number; programs: number } {
    const shadow = this.renderer.shadowMap.enabled;
    this.renderer.shadowMap.enabled = false;
    this.renderer.info.autoReset = true;
    this.renderer.render(this.scene, this.camera);
    const stats = this.stats();
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.enabled = shadow;
    return stats;
  }

  worldToScreen(x: number, y: number): { x: number; y: number } {
    const p = this.project(x, y, 0);
    return { x: p.x, y: p.y };
  }
}

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));
}

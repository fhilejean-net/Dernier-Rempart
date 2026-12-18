import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Enemy, RuntimeHero, SaveData } from '../../types';
import { BALANCE } from '../../data/balance';
import { ENEMIES } from '../../data/enemies';
import { attackNeedsRestart } from '../../data/hero-anim';
import { groupSize } from '../scene-audit';
import { ASSETS, tintedMaterial } from './assets';
import { floatAttribute } from './merge';
import { GeoBuilder, MAT, markShadows } from './materials';
import { enemySilhouette } from './characters3d';
import { buildCuirass, buildPauldron } from './armor';
import { exerciseAt } from './training-poses';

/**
 * The playable cast.
 *
 * The old cast was a KayKit Adventurers chibi (~3.5 heads) whose face overlay
 * was hidden by name matching, which is why the king looked assembled from
 * spare parts. The adult body (Quaternius Universal Base Characters, CC0) is a
 * single skinned mesh at 6.5 heads with a clean bind pose, and the Universal
 * Animation Library shares its bone names, so walk, run, attack and death are
 * real skeletal clips rather than hand-rolled transforms.
 *
 * Armour, helmet, cape and weapons are authored here and parented to the
 * character's own bones, so they follow the animation exactly instead of
 * floating beside the body.
 */

const HERO_HEIGHT = 34;
/** One raider is exactly one hero height. */
const ENEMY_HEIGHT = HERO_HEIGHT;
/** Per-archetype silhouette, in hero heights. */
const ART_HEIGHT: Record<string, number> = {
  wolf: 0.55,
  loup: 0.55,
  spider: 0.62,
  toad: 0.58,
  wraith: 1.05,
  griffin: 1.0,
  brute: 1.3,
  ogre: 1.3,
  troll: 1.3,
  yeti: 1.2,
  golem: 1.4,
  ram: 1.05,
  catapult: 1.12,
  chief: 1.8,
  king: 1.8,
  dragon: 2.1,
  // Humanoids read by size before any gear: a goblin is knee-high to an
  // ogre, and an orc is a head taller than a bandit.
  goblin: 0.75,
  pillard: 0.94,
  skeleton: 0.98,
  necromancer: 1.0,
  orc: 1.06,
  blackknight: 1.06,
};
/** Shoulder width multiplier for the brutes, so mass is not only height. */
const ART_BULK: Record<string, number> = {
  troll: 1.2,
  ogre: 1.24,
  yeti: 1.3,
  orc: 1.08,
  chief: 1.12,
  warlord: 1.12,
};

/** Arts with no humanoid rig: drawn as a detailed low-poly creature instead. */
const BEAST_ART = new Set(['spider', 'toad', 'wraith', 'griffin', 'dragon', 'ram', 'catapult']);

/**
 * Enemy definition by ART name. `ENEMIES` is keyed by id (`gobelin`, `araignee`,
 * `spectre`, …), while every silhouette is keyed by art (`goblin`, `spider`,
 * `wraith`, …). Looking a definition up with the art name used to miss for 13
 * of the 20 archetypes, so far goblins were red bandits and far bosses lost
 * their crown and size.
 */
const ART_DEF = new Map(Object.values(ENEMIES).map((def) => [def.art, def]));
const SKINNED_BUDGET = 18;

const CLIP = {
  idle: 'Idle_Loop',
  walk: 'Walk_Loop',
  run: 'Jog_Fwd_Loop',
  attack: 'Sword_Attack',
  hit: 'Hit_Chest',
  death: 'Death01',
  roll: 'Roll',
} as const;
type ClipKey = keyof typeof CLIP;

const clipCache = new Map<ClipKey, THREE.AnimationClip | null>();
function clipOf(key: ClipKey): THREE.AnimationClip | null {
  if (clipCache.has(key)) return clipCache.get(key) ?? null;
  const clips = ASSETS.human?.clips ?? [];
  const clip = clips.find((c) => c.name === CLIP[key]) ?? null;
  clipCache.set(key, clip);
  return clip;
}

// ——— materials (shared, never per fighter) ———
const STEEL = new THREE.MeshStandardMaterial({ color: 0xc3ccd6, metalness: 0.16, roughness: 0.52 });
const STEEL_DARK = new THREE.MeshStandardMaterial({ color: 0x8b95a0, metalness: 0.14, roughness: 0.56 });
const GOLD = new THREE.MeshStandardMaterial({ color: 0xe0bd68, metalness: 0.22, roughness: 0.4 });
const LEATHER = new THREE.MeshStandardMaterial({ color: 0x5a3d28, roughness: 0.92 });
const CLOTH_BLUE = new THREE.MeshStandardMaterial({ color: 0x2c4f86, roughness: 0.95, side: THREE.DoubleSide });
const CLOTH_RED = new THREE.MeshStandardMaterial({ color: 0x9c2f33, roughness: 0.95, side: THREE.DoubleSide });
const DARK = new THREE.MeshStandardMaterial({ color: 0x1d1c22, roughness: 0.9 });
const BONE = new THREE.MeshStandardMaterial({ color: 0xd8cdb4, roughness: 0.85 });
const WOOD = new THREE.MeshStandardMaterial({ color: 0x4a3726, roughness: 0.9 });
const CLOTH_PURPLE = new THREE.MeshStandardMaterial({ color: 0x4d3767, roughness: 0.92, side: THREE.DoubleSide });
const SKIN_GOBLIN = new THREE.MeshStandardMaterial({ color: 0x8fae6a, roughness: 0.85 });
const FROST = new THREE.MeshStandardMaterial({ color: 0x9ff0e0, emissive: 0x2f9c8a, emissiveIntensity: 0.9, roughness: 0.35 });
const NECRO = new THREE.MeshStandardMaterial({ color: 0x8ef7cf, emissive: 0x2c6b54, emissiveIntensity: 0.9, roughness: 0.4 });
/**
 * One material for every distant silhouette and every low-poly beast: the
 * colour lives in the vertices, so no fragment samples the human atlas with a
 * primitive UV (the cause of the black far crowd).
 */
// Double-sided: wing membranes, torn cloth and painted marks are flat panels,
// and the baked crowd mesh merges them into one material. FrontSide made a
// dragon's wings vanish from the game camera.
const CROWD_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.88,
  metalness: 0.04,
  side: THREE.DoubleSide,
  // Keep the shadow pass one-sided: flat panels cast twice otherwise.
  shadowSide: THREE.FrontSide,
});

const HERO_CAPE = new THREE.MeshStandardMaterial({ color: 0x9c2f33, roughness: 0.95, side: THREE.DoubleSide });
const capeMaterials = new Map<number, THREE.MeshStandardMaterial>();
function capeMaterial(color: number): THREE.MeshStandardMaterial {
  let material = capeMaterials.get(color);
  if (!material) {
    material = HERO_CAPE.clone();
    material.color.setHex(color);
    capeMaterials.set(color, material);
  }
  return material;
}

const trimmedBody = new Map<number, THREE.MeshStandardMaterial>();
function bodyMaterial(tint: number): THREE.MeshStandardMaterial {
  let material = trimmedBody.get(tint);
  if (material) return material;
  let source: THREE.MeshStandardMaterial | null = null;
  ASSETS.human?.scene.traverse((child) => {
    if (!source && child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial && child.material.map) {
      source = child.material;
    }
  });
  material = source
    ? (source as THREE.MeshStandardMaterial).clone()
    : new THREE.MeshStandardMaterial({ color: 0xc99d7c, roughness: 0.78 });
  if (source) material.color.multiply(new THREE.Color(tint));
  material.roughness = 0.82;
  material.metalness = 0.02;
  trimmedBody.set(tint, material);
  return material;
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Attach a model-space object to a bone without moving it in the world. */
function attachToBone(
  root: THREE.Object3D,
  boneName: string,
  object: THREE.Object3D,
  offset: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
): THREE.Bone | null {
  const bone = root.getObjectByName(boneName) as THREE.Bone | null;
  if (!bone) return null;
  root.updateMatrixWorld(true);
  const point = new THREE.Vector3();
  bone.getWorldPosition(point);
  root.worldToLocal(point);
  object.position.copy(point).add(new THREE.Vector3(...offset));
  object.rotation.set(rot[0], rot[1], rot[2]);
  root.add(object);
  root.updateMatrixWorld(true);
  bone.attach(object);
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = false;
    }
  });
  return bone;
}

/**
 * Point a held object along a world direction after it has been parented to a
 * bone. Bone local axes are not anatomical, so aiming in world space is the
 * only way to make a sword leave the hand instead of the hip. Props posed on
 * the skeleton (the staff and the bow) are aimed after the idle pose is mixed
 * in, once, so they stay put instead of snapping to the bind pose.
 */
function aimInBone(bone: THREE.Bone, object: THREE.Object3D, axis: THREE.Vector3, worldDir: THREE.Vector3): void {
  bone.updateWorldMatrix(true, false);
  const boneQ = new THREE.Quaternion();
  bone.getWorldQuaternion(boneQ);
  const localDir = worldDir.clone().normalize().applyQuaternion(boneQ.invert());
  object.quaternion.setFromUnitVectors(axis.clone().normalize(), localDir);
}

function roleHeight(root: THREE.Object3D): number {
  return ASSETS.human?.height ?? 1.81;
}

// ——— dressing ———

function helmet(helmTier: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hero-helmet';
  // Closed great helm: dome, gorget, visor with two eye slits. The face is
  // fully covered, so no cartoon eyes can peek through the armour.
  const dome = mesh(new THREE.SphereGeometry(0.128, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.66), STEEL);
  dome.position.y = 0.1;
  g.add(dome);
  const skirt = mesh(new THREE.CylinderGeometry(0.128, 0.145, 0.19, 14, 1, true), STEEL);
  skirt.position.y = -0.01;
  g.add(skirt);
  const gorget = mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.05, 12, 1, true), STEEL_DARK);
  gorget.position.y = -0.11;
  g.add(gorget);
  const visor = mesh(new THREE.BoxGeometry(0.2, 0.1, 0.04), STEEL_DARK);
  visor.position.set(0, 0.075, 0.115);
  g.add(visor);
  for (const side of [-1, 1]) {
    const slit = mesh(new THREE.BoxGeometry(0.065, 0.014, 0.012), DARK);
    slit.position.set(side * 0.047, 0.09, 0.137);
    g.add(slit);
  }
  const nose = mesh(new THREE.BoxGeometry(0.018, 0.13, 0.02), STEEL_DARK);
  nose.position.set(0, 0.075, 0.135);
  g.add(nose);
  const ridge = mesh(new THREE.BoxGeometry(0.022, 0.22, 0.26), STEEL_DARK);
  ridge.position.set(0, 0.13, 0);
  g.add(ridge);
  const crown = mesh(new THREE.CylinderGeometry(0.145, 0.142, 0.032, 16, 1, true), GOLD);
  crown.position.y = 0.13;
  g.add(crown);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const point = mesh(new THREE.ConeGeometry(0.026, 0.07, 4), GOLD);
    point.position.set(Math.cos(a) * 0.134, 0.19, Math.sin(a) * 0.134);
    g.add(point);
  }
  if (helmTier >= 5) {
    for (const side of [-1, 1]) {
      const horn = mesh(new THREE.ConeGeometry(0.02, 0.17, 5), BONE);
      horn.position.set(side * 0.13, 0.2, 0);
      horn.rotation.z = side * -0.55;
      g.add(horn);
    }
  }
  if (helmTier >= 8) {
    const crest = mesh(new THREE.TorusGeometry(0.12, 0.016, 5, 14, Math.PI), GOLD);
    crest.position.y = 0.16;
    crest.rotation.y = Math.PI / 2;
    g.add(crest);
  }
  return g;
}

function armPlate(): THREE.Group {
  const g = new THREE.Group();
  const upper = mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.24, 8), STEEL_DARK);
  upper.position.y = -0.08;
  g.add(upper);
  return g;
}

function bracer(): THREE.Group {
  const g = new THREE.Group();
  const lower = mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.21, 8), STEEL);
  lower.position.y = -0.08;
  g.add(lower);
  return g;
}

function legPlate(): THREE.Group {
  const g = new THREE.Group();
  const thigh = mesh(new THREE.CylinderGeometry(0.125, 0.105, 0.3, 10), STEEL_DARK);
  thigh.position.y = -0.07;
  g.add(thigh);
  return g;
}

function greave(): THREE.Group {
  const g = new THREE.Group();
  const calf = mesh(new THREE.CylinderGeometry(0.088, 0.07, 0.3, 8), STEEL);
  calf.position.y = -0.08;
  g.add(calf);
  return g;
}

function sabaton(): THREE.Group {
  const g = new THREE.Group();
  const foot = mesh(new THREE.BoxGeometry(0.105, 0.07, 0.24), STEEL_DARK);
  foot.position.set(0, -0.02, 0.055);
  g.add(foot);
  const toe = mesh(new THREE.BoxGeometry(0.09, 0.05, 0.07), STEEL);
  toe.position.set(0, -0.02, 0.19);
  g.add(toe);
  return g;
}

function sword(tier: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hero-sword';
  const bladeMat = tier >= 7 ? GOLD : STEEL;
  const blade = mesh(new THREE.BoxGeometry(0.055, 0.72, 0.012), bladeMat);
  blade.position.y = 0.47;
  g.add(blade);
  const tip = mesh(new THREE.ConeGeometry(0.026, 0.08, 4), bladeMat);
  tip.position.y = 0.87;
  g.add(tip);
  const guard = mesh(new THREE.BoxGeometry(0.19, 0.022, 0.032), GOLD);
  guard.position.y = 0.1;
  g.add(guard);
  const grip = mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.13, 6), LEATHER);
  grip.name = 'sword-grip';
  grip.position.y = 0.03;
  g.add(grip);
  const pommel = mesh(new THREE.SphereGeometry(0.026, 8, 6), GOLD);
  pommel.position.y = -0.045;
  g.add(pommel);
  return g;
}

function shield(): THREE.Group {
  const g = new THREE.Group();
  const disc = mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.03, 16), CLOTH_BLUE);
  disc.rotation.x = Math.PI / 2;
  g.add(disc);
  const rim = mesh(new THREE.TorusGeometry(0.23, 0.016, 5, 18), GOLD);
  g.add(rim);
  const boss = mesh(new THREE.SphereGeometry(0.05, 10, 8), GOLD);
  boss.position.z = 0.03;
  g.add(boss);
  return g;
}

function cape(width: number, length: number, material: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hero-cape';
  // A tapered, curved cloth: the old rectangle was wider than the shoulders
  // and read as a red door from behind.
  const geometry = new THREE.PlaneGeometry(width, length, 8, 12);
  const position = geometry.getAttribute('position');
  const half = width / 2;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const across = x / half;
    const down = (length / 2 - y) / length;
    position.setX(i, x * (0.78 + 0.22 * (1 - down)));
    position.setZ(i, -0.1 * down * down - 0.05 * across * across * (1 - down));
  }
  geometry.computeVertexNormals();
  const panel = new THREE.Mesh(geometry, material);
  panel.position.y = -length / 2;
  panel.castShadow = true;
  g.add(panel);
  return g;
}

function metalFor(tier: number): THREE.Material {
  return tier >= 4 ? STEEL : STEEL_DARK;
}

// ——— class outfits ———
// The three heroes share one adult body but never one silhouette: plate and
// great helm for the knight, hood, leathers, quiver and bow for the archer,
// pointed hat, beard, long robe and glowing staff for the mage.
const ARCHER_GREEN = new THREE.MeshStandardMaterial({ color: 0x3f6b3e, roughness: 0.96, side: THREE.DoubleSide });
const ARCHER_DARK = new THREE.MeshStandardMaterial({ color: 0x27452b, roughness: 0.94 });
const BOW_WOOD = new THREE.MeshStandardMaterial({ color: 0x6a4726, roughness: 0.9 });
const MAGE_ROBE = new THREE.MeshStandardMaterial({ color: 0x4b3d8f, roughness: 0.94, side: THREE.DoubleSide });
const MAGE_DARK = new THREE.MeshStandardMaterial({ color: 0x2d2560, roughness: 0.9 });
const MAGE_TRIM = new THREE.MeshStandardMaterial({ color: 0xd9c07a, metalness: 0.25, roughness: 0.45 });
const BEARD = new THREE.MeshStandardMaterial({ color: 0xd9d3c4, roughness: 0.95, flatShading: true });
const ORB = new THREE.MeshStandardMaterial({ color: 0xa8e8ff, emissive: 0x3f9fd0, emissiveIntensity: 2.4, roughness: 0.22 });

const SKIN_CAPES: Record<string, number> = { azure: 0x2e6f9e, crimson: 0xa8383a, gold: 0x9c6a22, jade: 0x3d7b5a, obsidian: 0x33343b, ivory: 0xd6c9ac };
function skinCape(save: SaveData, fallback: number): number {
  const skin = save.prestige.activeSkin;
  return (skin ? SKIN_CAPES[skin] : undefined) ?? fallback;
}

type GearTag = <T extends THREE.Object3D | null>(part: T) => T;

function archerHood(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hero-hood';
  const cap = mesh(new THREE.SphereGeometry(0.145, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.62), ARCHER_GREEN);
  cap.position.y = 0.055;
  g.add(cap);
  // Cloth draped down the neck: the silhouette stays hooded at 3/4 back.
  const drape = mesh(new THREE.ConeGeometry(0.175, 0.34, 10, 1, true), ARCHER_GREEN);
  drape.position.set(0, -0.06, -0.055);
  drape.rotation.x = -0.35;
  g.add(drape);
  // A leather half-mask and a red feather: read as an archer from the game
  // camera, not a knight with a green helmet.
  const mask = mesh(new THREE.BoxGeometry(0.17, 0.09, 0.09), ARCHER_DARK);
  mask.position.set(0, -0.015, 0.075);
  g.add(mask);
  const feather = mesh(new THREE.ConeGeometry(0.02, 0.2, 4), CLOTH_RED);
  feather.position.set(0.12, 0.15, -0.03);
  feather.rotation.z = -0.55;
  g.add(feather);
  return g;
}

function bow(tier = 1): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hero-bow';
  const wood = tier >= 6 ? GOLD : BOW_WOOD;
  // Grip at the origin, limbs along Y, belly toward +Z.
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.36, -0.09),
    new THREE.Vector3(0, -0.18, -0.01),
    new THREE.Vector3(0, 0, 0.005),
    new THREE.Vector3(0, 0.18, -0.01),
    new THREE.Vector3(0, 0.36, -0.09),
  ]);
  g.add(mesh(new THREE.TubeGeometry(curve, 14, 0.014, 4, false), wood));
  const string = mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.72, 4), BONE);
  string.position.z = -0.09;
  g.add(string);
  const grip = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 6), tier >= 4 ? GOLD : LEATHER);
  g.add(grip);
  for (const y of [-0.36, 0.36]) {
    const nock = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 5), tier >= 8 ? GOLD : BONE);
    nock.position.set(0, y, -0.09);
    g.add(nock);
  }
  return g;
}

function quiver(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hero-quiver';
  const tube = mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.44, 8), LEATHER);
  g.add(tube);
  const rim = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 8, 1, true), GOLD);
  rim.position.y = 0.21;
  g.add(rim);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.032;
    const z = (i % 2) * 0.02;
    const shaft = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 4), BOW_WOOD);
    shaft.position.set(x, 0.33, z);
    g.add(shaft);
    const fletch = mesh(new THREE.ConeGeometry(0.03, 0.09, 4), i === 1 ? CLOTH_RED : BONE);
    fletch.position.set(x, 0.51, z);
    g.add(fletch);
  }
  return g;
}

function pointedHat(tier = 1): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hero-hat';
  const bandMat = tier >= 5 ? GOLD : MAGE_TRIM;
  const brim = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.022, 16), MAGE_DARK);
  g.add(brim);
  const cone = mesh(new THREE.ConeGeometry(0.17, 0.52, 12), MAGE_ROBE);
  cone.position.y = 0.27;
  cone.rotation.z = 0.08;
  g.add(cone);
  const band = mesh(new THREE.CylinderGeometry(0.176, 0.19, 0.055, 12), bandMat);
  band.position.y = 0.055;
  g.add(band);
  const tip = mesh(new THREE.SphereGeometry(0.022, 6, 5), bandMat);
  tip.position.set(-0.035, 0.535, 0);
  g.add(tip);
  if (tier >= 8) {
    const gem = mesh(new THREE.OctahedronGeometry(0.03), ORB);
    gem.position.set(0, 0.07, 0.2);
    g.add(gem);
  }
  return g;
}

function beard(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hero-beard';
  const chin = mesh(new THREE.ConeGeometry(0.1, 0.28, 8), BEARD);
  chin.rotation.x = Math.PI;
  chin.position.y = -0.12;
  g.add(chin);
  for (const side of [-1, 1]) {
    const moustache = mesh(new THREE.BoxGeometry(0.055, 0.02, 0.03), BEARD);
    moustache.position.set(side * 0.035, 0.0, 0.1);
    moustache.rotation.z = side * 0.35;
    g.add(moustache);
  }
  return g;
}

function staff(tier = 1): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hero-staff';
  const trim = tier >= 6 ? GOLD : MAGE_TRIM;
  const shaft = mesh(new THREE.CylinderGeometry(0.018, 0.023, 1.32, 6), BOW_WOOD);
  shaft.position.y = 0.2;
  g.add(shaft);
  for (const y of [-0.08, 0.7]) {
    const ring = mesh(new THREE.TorusGeometry(0.035, 0.008, 4, 10), trim);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    g.add(ring);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const prong = mesh(new THREE.ConeGeometry(0.014, 0.17, 4), trim);
    prong.position.set(Math.cos(a) * 0.045, 0.94, Math.sin(a) * 0.045);
    prong.rotation.z = -Math.cos(a) * 0.45;
    prong.rotation.x = Math.sin(a) * 0.45;
    g.add(prong);
  }
  const orb = mesh(new THREE.SphereGeometry(0.06 + Math.min(0.02, tier * 0.0025), 12, 10), ORB);
  orb.position.y = 0.96;
  g.add(orb);
  if (tier >= 8) {
    const halo = mesh(new THREE.TorusGeometry(0.095, 0.008, 4, 16), trim);
    halo.position.y = 0.96;
    halo.rotation.x = Math.PI / 2;
    g.add(halo);
  }
  return g;
}

function archerBracer(gold: boolean): THREE.Group {
  const g = new THREE.Group();
  const cuff = mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.21, 8), LEATHER);
  cuff.position.y = -0.08;
  g.add(cuff);
  if (gold) {
    const ring = mesh(new THREE.TorusGeometry(0.058, 0.006, 4, 10), GOLD);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.02;
    g.add(ring);
  }
  return g;
}

function archerTorso(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hero-leathers';
  const tunic = mesh(new THREE.CylinderGeometry(0.205, 0.18, 0.46, 10, 1, true), ARCHER_GREEN);
  tunic.scale.z = 0.74;
  g.add(tunic);
  const vest = mesh(new THREE.CylinderGeometry(0.215, 0.2, 0.3, 10, 1, true), LEATHER);
  vest.scale.z = 0.76;
  vest.position.y = 0.05;
  g.add(vest);
  const belt = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.055, 10), LEATHER);
  belt.scale.z = 0.78;
  belt.position.y = -0.22;
  g.add(belt);
  const buckle = mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), GOLD);
  buckle.position.set(0, -0.22, 0.17);
  g.add(buckle);
  return g;
}

function mageTorso(gold = false): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hero-mantle';
  const mantle = mesh(new THREE.CylinderGeometry(0.3, 0.21, 0.2, 12, 1, true), MAGE_ROBE);
  g.add(mantle);
  const trim = mesh(new THREE.TorusGeometry(0.285, 0.014, 4, 20), gold ? GOLD : MAGE_TRIM);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = -0.09;
  g.add(trim);
  return g;
}

function dressKnight(root: THREE.Group, save: SaveData, gear: GearTag): void {
  const eq = save.hero.equipment;
  const helmTier = Math.max(1, eq.helm ?? 1);
  const armorTier = Math.max(1, eq.armor ?? 1);
  const weaponTier = Math.max(1, eq.weapon ?? 1);
  const capeColor = skinCape(save, 0x9c2f33);
  // `build` already fitted the measured body box; recomputing the scale from
  // the nominal 1.81 m height here undid that fit (1.08 H hero).
  const crown = gear(attachToBone(root, 'Head', helmet(helmTier), [0, 0.1, 0.008]));
  crown?.scale.multiplyScalar(0.85);
  // Lofted plate: elliptical sections, central keel, gorgerin, tassettes.
  const palette = { steel: metalFor(armorTier), dark: STEEL_DARK, gold: GOLD, leather: LEATHER, cloth: CLOTH_BLUE };
  gear(attachToBone(root, 'spine_03', buildCuirass(palette), [0, 0.02, 0.005]));
  gear(attachToBone(root, 'upperarm_l', buildPauldron(palette), [0.05, 0.04, 0]));
  gear(attachToBone(root, 'upperarm_r', buildPauldron(palette), [0.05, 0.04, 0]));
  // Steel sleeves under the pauldrons: no bare biceps between plate and bracer.
  gear(attachToBone(root, 'upperarm_l', armPlate(), [0.02, 0, 0]));
  gear(attachToBone(root, 'upperarm_r', armPlate(), [0.02, 0, 0]));
  gear(attachToBone(root, 'lowerarm_l', bracer(), [0.1, 0, 0], [0, 0, Math.PI / 2]));
  gear(attachToBone(root, 'lowerarm_r', bracer(), [0.1, 0, 0], [0, 0, Math.PI / 2]));
  gear(attachToBone(root, 'thigh_l', legPlate(), [0, -0.12, 0]));
  gear(attachToBone(root, 'thigh_r', legPlate(), [0, -0.12, 0]));
  gear(attachToBone(root, 'calf_l', greave(), [0, -0.17, 0.01]));
  gear(attachToBone(root, 'calf_r', greave(), [0, -0.17, 0.01]));
  gear(attachToBone(root, 'foot_l', sabaton(), [0, 0.045, 0]));
  gear(attachToBone(root, 'foot_r', sabaton(), [0, 0.045, 0]));
  const cloth = cape(0.8, 1.22, capeMaterial(capeColor));
  gear(attachToBone(root, 'spine_03', cloth, [0, 0.2, -0.12], [0.1, Math.PI, 0]));
  const blade = sword(weaponTier);
  gear(attachToBone(root, 'lowerarm_r', blade, [0.16, -0.02, 0.02], [0, 0, Math.PI / 2]));
  if ((eq.offhand ?? 0) >= 2) {
    const board = shield();
    const handL = gear(attachToBone(root, 'hand_l', board, [0.05, 0.04, 0.03]));
    if (handL) aimInBone(handL, board, new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0.15));
  }
}

function dressArcher(root: THREE.Group, save: SaveData, gear: GearTag): void {
  const eq = save.hero.equipment;
  const weaponTier = Math.max(1, eq.weapon ?? 1);
  const armorTier = Math.max(1, eq.armor ?? 1);
  gear(attachToBone(root, 'Head', archerHood(), [0, 0.1, 0.005]));
  gear(attachToBone(root, 'spine_03', archerTorso(), [0, 0.04, 0.005]));
  const skirt = mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.34, 10, 1, true), ARCHER_GREEN);
  skirt.scale.z = 0.86;
  gear(attachToBone(root, 'pelvis', skirt, [0, -0.1, 0]));
  for (const side of ['l', 'r']) {
    const pad = mesh(new THREE.SphereGeometry(0.095, 8, 6), LEATHER);
    pad.scale.y = 0.7;
    gear(attachToBone(root, `upperarm_${side}`, pad, [0.03, 0.03, 0]));
    gear(attachToBone(root, `lowerarm_${side}`, archerBracer(armorTier >= 4), [0.1, 0, 0], [0, 0, Math.PI / 2]));
    // Leather leggings under the tunic skirt: the base body's bare legs read
    // as a barbarian, not a ranger, at the game camera.
    const thigh = mesh(new THREE.CylinderGeometry(0.082, 0.066, 0.34, 8), ARCHER_DARK);
    gear(attachToBone(root, `thigh_${side}`, thigh, [0, -0.1, 0]));
    const calf = mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.26, 8), LEATHER);
    gear(attachToBone(root, `calf_${side}`, calf, [0, -0.14, 0]));
    const boot = mesh(new THREE.BoxGeometry(0.115, 0.1, 0.26), LEATHER);
    boot.position.z = 0.055;
    gear(attachToBone(root, `foot_${side}`, boot, [0, 0.03, 0]));
  }
  const arrows = quiver();
  gear(attachToBone(root, 'spine_03', arrows, [0.11, 0.1, -0.15], [0.22, 0, -0.42]));
  // Bow in the left hand. The grip is aimed after the idle pose is applied
  // (see `build`), so it hangs upright at rest and swings with the attack clip
  // instead of leaving an empty-handed sword swing.
  const bowModel = bow(weaponTier);
  gear(attachToBone(root, 'hand_l', bowModel, [0.04, 0.02, 0.015]));
}

function dressMage(root: THREE.Group, save: SaveData, gear: GearTag): void {
  const eq = save.hero.equipment;
  const helmTier = Math.max(1, eq.helm ?? 1);
  const armorTier = Math.max(1, eq.armor ?? 1);
  const weaponTier = Math.max(1, eq.weapon ?? 1);
  const capeColor = skinCape(save, 0x4b3d8f);
  gear(attachToBone(root, 'Head', pointedHat(helmTier), [0, 0.1, 0]));
  gear(attachToBone(root, 'Head', beard(), [0, 0.0, 0.055]));
  const robe = new THREE.Group();
  robe.name = 'hero-robe';
  const body = mesh(new THREE.CylinderGeometry(0.23, 0.4, 1.55, 12, 1, true), MAGE_ROBE);
  robe.add(body);
  const hem = mesh(new THREE.TorusGeometry(0.39, 0.016, 4, 24), armorTier >= 5 ? GOLD : MAGE_TRIM);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = -0.75;
  robe.add(hem);
  gear(attachToBone(root, 'pelvis', robe, [0, 0.02, 0]));
  gear(attachToBone(root, 'spine_03', mageTorso(armorTier >= 5), [0, 0.04, 0]));
  const belt = mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.06, 12), MAGE_DARK);
  belt.scale.z = 0.8;
  gear(attachToBone(root, 'pelvis', belt, [0, 0.06, 0]));
  const clasp = mesh(new THREE.BoxGeometry(0.07, 0.06, 0.03), MAGE_TRIM);
  clasp.position.z = 0.18;
  gear(attachToBone(root, 'pelvis', clasp, [0, 0.06, 0]));
  for (const side of ['l', 'r']) {
    const sleeve = mesh(new THREE.CylinderGeometry(0.07, 0.115, 0.3, 8, 1, true), MAGE_ROBE);
    gear(attachToBone(root, `lowerarm_${side}`, sleeve, [0.1, 0, 0], [0, 0, Math.PI / 2]));
    const boot = mesh(new THREE.BoxGeometry(0.11, 0.1, 0.24), MAGE_DARK);
    boot.position.z = 0.05;
    gear(attachToBone(root, `foot_${side}`, boot, [0, 0.03, 0]));
  }
  const cloth = cape(0.82, 1.3, capeMaterial(capeColor));
  gear(attachToBone(root, 'spine_03', cloth, [0, 0.19, -0.12], [0.1, Math.PI, 0]));
  const rod = staff(weaponTier);
  gear(attachToBone(root, 'hand_r', rod, [0.02, 0.02, 0.02]));
}

function dressHero(root: THREE.Group, save: SaveData): void {
  // Everything attached to a bone is gear: it may sit above the head (crown,
  // pointed hat) or below the feet (cape). The real-scene audit measures the
  // fitted body, not these branches.
  const gear: GearTag = (part) => {
    if (part) part.userData.scaleAuditIgnore = true;
    return part;
  };
  if (save.hero.id === 'archer') dressArcher(root, save, gear);
  else if (save.hero.id === 'mage') dressMage(root, save, gear);
  else dressKnight(root, save, gear);
}

const HOOD = new THREE.MeshStandardMaterial({ color: 0x3e3327, roughness: 0.95 });
const BANDIT = new THREE.MeshStandardMaterial({ color: 0x5b4a34, roughness: 0.9 });
const TUNIC = new THREE.MeshStandardMaterial({ color: 0x6b5740, roughness: 0.94 });
/** Cloth colour per archetype: a dark jerkin on a pale body, not a second skin. */
const CLOTH_OF: Record<string, number> = {
  bandit: 0x4a3a2a,
  pillard: 0x3f3428,
  goblin: 0x3f5a2e,
  orc: 0x3a3f2a,
  troll: 0x4a3a2a,
  ogre: 0x5a4630,
  chief: 0x5a2a24,
  warlord: 0x5a2a24,
  blackknight: 0x2a2e33,
  skeleton: 0xded5bf,
  yeti: 0xe9edec,
};
const tunicMaterials = new Map<string, THREE.MeshStandardMaterial>();
function tunicFor(art: string): THREE.MeshStandardMaterial {
  const key = `${art}`;
  let material = tunicMaterials.get(key);
  if (!material) {
    material = TUNIC.clone();
    material.color.setHex(CLOTH_OF[art] ?? TINT_OF[art] ?? 0x6b5740);
    tunicMaterials.set(key, material);
  }
  return material;
}

function enemyGear(art: string, boss: boolean): { hood: THREE.Group; weapon: THREE.Group; body: THREE.Group } {
  const hood = new THREE.Group();
  const skeletal = art === 'skeleton' || art === 'lich' || art === 'necromancer' || art === 'wraith';
  if (skeletal) {
    const skull = mesh(new THREE.SphereGeometry(0.115, 10, 8), BONE);
    hood.add(skull);
    const jaw = mesh(new THREE.BoxGeometry(0.12, 0.05, 0.1), BONE);
    jaw.position.set(0, -0.08, 0.03);
    hood.add(jaw);
    for (const side of [-1, 1]) {
      const socket = mesh(new THREE.SphereGeometry(0.028, 7, 6), DARK);
      socket.position.set(side * 0.045, 0.01, 0.095);
      hood.add(socket);
    }
    if (art === 'lich') {
      // A crown of frost shards: the lich must not read as the necromancer.
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = mesh(new THREE.ConeGeometry(0.022, 0.11, 4), GOLD);
        spike.position.set(Math.cos(a) * 0.1, 0.12, Math.sin(a) * 0.1);
        hood.add(spike);
      }
    } else if (art === 'necromancer') {
      const hat = mesh(new THREE.ConeGeometry(0.15, 0.3, 8), CLOTH_PURPLE);
      hat.position.y = 0.2;
      hood.add(hat);
      const brim = mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.018, 12), DARK);
      brim.position.y = 0.07;
      hood.add(brim);
    }
  } else if (art === 'goblin') {
    // Huge sideways ears, the one silhouette that says "goblin" at a glance.
    for (const side of [-1, 1]) {
      const ear = mesh(new THREE.ConeGeometry(0.05, 0.33, 5), SKIN_GOBLIN);
      ear.position.set(side * 0.14, 0.05, -0.01);
      ear.rotation.z = side * -1.2;
      hood.add(ear);
    }
    const nose = mesh(new THREE.ConeGeometry(0.032, 0.12, 6), SKIN_GOBLIN);
    nose.position.set(0, -0.015, 0.12);
    nose.rotation.x = Math.PI / 2;
    hood.add(nose);
    // Pointed leather cap with a feather: a scout, not a small bandit.
    const cap = mesh(new THREE.ConeGeometry(0.13, 0.23, 8), LEATHER);
    cap.position.set(0, 0.12, -0.02);
    cap.rotation.x = -0.25;
    hood.add(cap);
    const feather = mesh(new THREE.ConeGeometry(0.016, 0.15, 4), CLOTH_RED);
    feather.position.set(0.08, 0.2, -0.02);
    feather.rotation.z = -0.7;
    hood.add(feather);
    for (const side of [-1, 1]) {
      const fang = mesh(new THREE.ConeGeometry(0.012, 0.04, 4), BONE);
      fang.position.set(side * 0.032, -0.07, 0.095);
      hood.add(fang);
    }
  } else if (art === 'orc' || art === 'troll' || art === 'ogre' || art === 'yeti') {
    // Tusks and a heavy brow separate the brutes from the hooded bandits.
    for (const side of [-1, 1]) {
      const tusk = mesh(new THREE.ConeGeometry(0.018, 0.09, 5), BONE);
      tusk.position.set(side * 0.05, -0.075, 0.075);
      tusk.rotation.z = side * 0.22;
      hood.add(tusk);
    }
    const brow = mesh(new THREE.BoxGeometry(0.15, 0.025, 0.045), DARK);
    brow.position.set(0, 0.045, 0.085);
    hood.add(brow);
    if (art === 'orc') {
      const helm = mesh(new THREE.SphereGeometry(0.125, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), STEEL_DARK);
      helm.position.y = 0.045;
      hood.add(helm);
      const spike = mesh(new THREE.ConeGeometry(0.022, 0.1, 5), STEEL);
      spike.position.y = 0.17;
      hood.add(spike);
      const knot = mesh(new THREE.ConeGeometry(0.035, 0.18, 5), DARK);
      knot.position.set(0, 0.24, -0.02);
      knot.rotation.x = 0.45;
      hood.add(knot);
      for (const side of [-1, 1]) {
        const tusk = mesh(new THREE.ConeGeometry(0.022, 0.1, 5), BONE);
        tusk.position.set(side * 0.06, -0.075, 0.085);
        tusk.rotation.z = side * 0.3;
        hood.add(tusk);
      }
    } else if (art === 'troll') {
      // Mossy crest along the skull and a flat nose.
      for (const [x, y, z, tilt] of [[-0.06, 0.16, -0.02, 0.5], [0, 0.2, -0.03, 0], [0.06, 0.16, -0.02, -0.5]]) {
        const tuft = mesh(new THREE.ConeGeometry(0.03, 0.16, 4), MAT.leavesDark);
        tuft.position.set(x, y, z);
        tuft.rotation.z = tilt;
        hood.add(tuft);
      }
      const nose = mesh(new THREE.SphereGeometry(0.04, 8, 6), SKIN_GOBLIN);
      nose.position.set(0, -0.02, 0.12);
      hood.add(nose);
    } else if (art === 'ogre') {
      // Two heavy horns on a bare skull, and a small dark brow.
      for (const side of [-1, 1]) {
        const horn = mesh(new THREE.ConeGeometry(0.04, 0.26, 5), BONE);
        horn.position.set(side * 0.11, 0.11, 0);
        horn.rotation.z = side * -0.65;
        hood.add(horn);
      }
    } else if (art === 'yeti') {
      // A white mane around the face, horns and frozen eyes.
      const fur = new THREE.MeshStandardMaterial({ color: 0xe9edec, roughness: 1 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const tuft = mesh(new THREE.ConeGeometry(0.05, 0.18, 4), fur);
        tuft.position.set(Math.cos(a) * 0.12, -0.02 + Math.sin(a) * 0.02, Math.sin(a) * 0.1);
        tuft.rotation.z = Math.cos(a) * 0.9;
        tuft.rotation.x = Math.sin(a) * 0.9;
        hood.add(tuft);
      }
      for (const side of [-1, 1]) {
        const horn = mesh(new THREE.ConeGeometry(0.032, 0.2, 5), BONE);
        horn.position.set(side * 0.1, 0.12, -0.01);
        horn.rotation.z = side * -0.6;
        hood.add(horn);
        const eye = mesh(new THREE.SphereGeometry(0.018, 6, 5), FROST);
        eye.position.set(side * 0.045, 0.01, 0.1);
        hood.add(eye);
      }
    }
  } else if (art === 'blackknight') {
    const helm = mesh(new THREE.SphereGeometry(0.13, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.62), STEEL_DARK);
    helm.position.y = 0.035;
    hood.add(helm);
    const visor = mesh(new THREE.BoxGeometry(0.16, 0.075, 0.03), DARK);
    visor.position.set(0, -0.025, 0.11);
    hood.add(visor);
    const crest = mesh(new THREE.BoxGeometry(0.02, 0.075, 0.18), CLOTH_RED);
    crest.position.y = 0.14;
    hood.add(crest);
    for (const side of [-1, 1]) {
      const horn = mesh(new THREE.ConeGeometry(0.03, 0.2, 5), STEEL_DARK);
      horn.position.set(side * 0.1, 0.14, 0);
      horn.rotation.z = side * -0.7;
      hood.add(horn);
    }
  } else {
    const cap = mesh(new THREE.SphereGeometry(0.125, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), HOOD);
    cap.position.y = 0.05;
    hood.add(cap);
    const brim = mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.03, 12), BANDIT);
    brim.position.y = 0.015;
    hood.add(brim);
  }
  if (boss) {
    const crown = mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.045, 12, 1, true), GOLD);
    crown.position.y = 0.115;
    hood.add(crown);
    for (const side of [-1, 1]) {
      const horn = mesh(new THREE.ConeGeometry(0.02, 0.19, 5), BONE);
      horn.position.set(side * 0.11, 0.15, 0);
      horn.rotation.z = side * -0.5;
      hood.add(horn);
    }
  }
  const body = new THREE.Group();
  if (skeletal) {
    const ribs = mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.42, 9), BONE);
    ribs.scale.z = 0.66;
    ribs.position.y = -0.02;
    body.add(ribs);
    for (let i = 0; i < 3; i++) {
      const rib = mesh(new THREE.TorusGeometry(0.16, 0.012, 4, 10), BONE);
      rib.rotation.x = Math.PI / 2;
      rib.scale.z = 0.68;
      rib.position.y = 0.12 - i * 0.08;
      body.add(rib);
    }
  } else {
    const tunic = mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.46, 9), tunicFor(art));
    tunic.scale.z = 0.72;
    tunic.position.y = -0.02;
    body.add(tunic);
    const belt = mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.045, 9), LEATHER);
    belt.scale.z = 0.76;
    belt.position.y = -0.24;
    body.add(belt);
  }
  if (art === 'lich' || art === 'necromancer') {
    // A long robe from the chest to the grass: a caster silhouette instead of
    // a hooded soldier with bare legs.
    const robeMat = art === 'lich' ? FROST : CLOTH_PURPLE;
    const robe = mesh(new THREE.ConeGeometry(0.3, 0.92, 9), robeMat);
    robe.position.y = -0.5;
    body.add(robe);
    const mantle = mesh(new THREE.CylinderGeometry(0.15, 0.27, 0.16, 9), robeMat);
    mantle.position.y = 0.08;
    body.add(mantle);
    for (const side of [-1, 1]) {
      const spike = mesh(new THREE.ConeGeometry(0.032, 0.14, 4), art === 'lich' ? FROST : CLOTH_PURPLE);
      spike.position.set(side * 0.19, 0.12, -0.03);
      spike.rotation.z = side * -0.6;
      body.add(spike);
    }
  }
  if (art === 'yeti') {
    const fur = new THREE.MeshStandardMaterial({ color: 0xe9edec, roughness: 1 });
    for (const [x, y, z] of [[-0.2, 0.06, 0], [-0.12, 0.13, -0.04], [0, 0.15, -0.05], [0.12, 0.13, -0.04], [0.2, 0.06, 0]]) {
      const tuft = mesh(new THREE.SphereGeometry(0.11, 8, 6), fur);
      tuft.position.set(x, y, z);
      body.add(tuft);
    }
    const chest = mesh(new THREE.SphereGeometry(0.17, 9, 7), fur);
    chest.position.set(0, -0.02, 0.06);
    chest.scale.set(1.15, 1.05, 0.8);
    body.add(chest);
  } else if (art === 'orc' || art === 'blackknight' || art === 'chief' || art === 'warlord' || art === 'troll' || art === 'ogre') {
    // Heavy pauldrons widen every brute and armoured soldier.
    for (const side of [-1, 1]) {
      const pad = mesh(new THREE.SphereGeometry(0.115, 9, 7), art === 'troll' || art === 'ogre' ? LEATHER : STEEL_DARK);
      pad.position.set(side * 0.21, 0.03, 0);
      pad.scale.set(1.15, 0.72, 1.05);
      body.add(pad);
    }
  }
  if (art === 'chief' || art === 'warlord') {
    const cloak = mesh(new THREE.PlaneGeometry(0.42, 0.78), CLOTH_RED);
    cloak.position.set(0, -0.28, -0.17);
    cloak.rotation.y = Math.PI;
    body.add(cloak);
  }
  if (art === 'blackknight') {
    const cloak = mesh(new THREE.PlaneGeometry(0.36, 0.72), DARK);
    cloak.position.set(0, -0.26, -0.16);
    cloak.rotation.y = Math.PI;
    body.add(cloak);
  }
  if (boss) {
    const cape = mesh(new THREE.PlaneGeometry(0.38, 0.66), art === 'lich' ? CLOTH_PURPLE : CLOTH_RED);
    cape.position.set(0, -0.24, -0.16);
    cape.rotation.y = Math.PI;
    body.add(cape);
  }
  const weapon = new THREE.Group();
  if (art === 'pillard' || art === 'goblin') {
    // Reach weapon: the raider and the goblin archer both poke from farther
    // out than the bandit's dagger.
    const shaft = mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.66, 6), LEATHER);
    shaft.position.y = 0.26;
    weapon.add(shaft);
    const tip = mesh(new THREE.ConeGeometry(0.035, 0.11, 4), STEEL);
    tip.position.y = 0.62;
    weapon.add(tip);
    if (art === 'goblin') {
      const bow = mesh(new THREE.TorusGeometry(0.18, 0.012, 4, 14, Math.PI), WOOD);
      bow.position.set(-0.04, 0.22, -0.03);
      bow.rotation.z = Math.PI / 2;
      weapon.add(bow);
    }
  } else if (art === 'orc' || art === 'chief' || art === 'warlord') {
    const shaft = mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.7, 6), LEATHER);
    shaft.position.y = 0.28;
    weapon.add(shaft);
    const head = mesh(new THREE.BoxGeometry(0.2, 0.16, 0.03), STEEL_DARK);
    head.position.set(0.07, 0.6, 0);
    weapon.add(head);
  } else if (art === 'troll' || art === 'ogre' || art === 'yeti') {
    const shaft = mesh(new THREE.CylinderGeometry(0.026, 0.034, 0.62, 6), WOOD);
    shaft.position.y = 0.24;
    weapon.add(shaft);
    const club = mesh(new THREE.SphereGeometry(0.095, 8, 6), WOOD);
    club.position.y = 0.58;
    weapon.add(club);
    for (const side of [-1, 1]) {
      const spike = mesh(new THREE.ConeGeometry(0.02, 0.07, 4), STEEL_DARK);
      spike.position.set(side * 0.08, 0.6, 0);
      spike.rotation.z = side * -0.8;
      weapon.add(spike);
    }
  } else if (art === 'necromancer' || art === 'lich') {
    const staff = mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.72, 6), WOOD);
    staff.position.y = 0.3;
    weapon.add(staff);
    const orb = mesh(new THREE.SphereGeometry(0.055, 10, 8), art === 'lich' ? FROST : NECRO);
    orb.position.y = 0.7;
    weapon.add(orb);
  } else {
    const big = art === 'blackknight';
    const blade = mesh(new THREE.BoxGeometry(big ? 0.055 : 0.03, big ? 0.64 : 0.45, 0.012), STEEL_DARK);
    blade.position.y = big ? 0.4 : 0.3;
    weapon.add(blade);
    const guard = mesh(new THREE.BoxGeometry(big ? 0.18 : 0.12, 0.018, 0.03), STEEL);
    guard.position.y = big ? 0.12 : 0.1;
    weapon.add(guard);
    if (big) {
      const pommel = mesh(new THREE.SphereGeometry(0.028, 7, 6), STEEL);
      pommel.position.y = -0.02;
      weapon.add(pommel);
    }
  }
  return { hood, weapon, body };
}

/** Tint of an archetype on the shared adult body. */
const TINT_OF: Record<string, number> = {
  bandit: 0xd2a77c,
  pillard: 0xb98d63,
  wolf: 0x8a7f72,
  chief: 0xc08a5e,
  goblin: 0x6f9e4a,
  troll: 0x5f7f5c,
  spider: 0x7a7480,
  ogre: 0x8f7a4f,
  skeleton: 0xded5bf,
  necromancer: 0x8f7ab0,
  toad: 0x8fae6a,
  lich: 0x9fd8c8,
  orc: 0x6f8f45,
  ram: 0xa89a86,
  griffin: 0xc6b696,
  catapult: 0xb09a80,
  warlord: 0xb8673c,
  blackknight: 0x77828f,
  wraith: 0xb6c8e4,
  yeti: 0xeef2f2,
  dragon: 0x8fa9bd,
};

const flatBodies = new Map<string, THREE.MeshStandardMaterial>();
function flatBody(art: string, color: number): THREE.MeshStandardMaterial {
  let material = flatBodies.get(art);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: 0.96 });
    flatBodies.set(art, material);
  }
  return material;
}

function dressEnemy(root: THREE.Group, art: string, boss: boolean): void {
  const tint = TINT_OF[art] ?? 0xd9c3a2;
  // Fur and bone must not keep the human skin texture: a white tint on a
  // textured body still reads as a naked man, which is what the yeti was.
  const material = art === 'yeti' ? flatBody(art, 0xe9edec) : art === 'skeleton' ? flatBody(art, 0xded5bf) : bodyMaterial(tint);
  root.traverse((child) => {
    if (child instanceof THREE.SkinnedMesh || child instanceof THREE.Mesh) {
      const current = Array.isArray(child.material) ? child.material[0] : child.material;
      if ((current as THREE.MeshStandardMaterial)?.map) child.material = material;
    }
  });
  const gear = enemyGear(art, boss);
  for (const part of [gear.hood, gear.body, gear.weapon]) part.userData.scaleAuditIgnore = true;
  attachToBone(root, 'Head', gear.hood, [0, 0.105, 0.005]);
  attachToBone(root, 'spine_03', gear.body, [0, 0.06, 0.005]);
  const hand = attachToBone(root, 'hand_r', gear.weapon, [0, -0.01, 0.01]);
  if (hand) aimInBone(hand, gear.weapon, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.15, -0.7, 0.7));
  const target = ENEMY_HEIGHT * (boss ? Math.max(1.8, ART_HEIGHT[art] ?? 1) : (ART_HEIGHT[art] ?? 1));
  root.scale.setScalar(target / roleHeight(root));
  const bulk = ART_BULK[art] ?? 1;
  if (bulk !== 1) {
    root.scale.x *= bulk;
    root.scale.z *= bulk;
  }
  // Scale audit: measure the body, not the gear. The hood horns and the
  // spear are attached to bones and reach above the head; the root carries
  // the fitted body height and `groupSize` skips the ignored gear branches.
  root.userData.scaleAudit = boss ? 'enemy:boss' : `enemy:${art}`;
}

// ——— animation ———

interface ClipSet {
  actions: Partial<Record<ClipKey, THREE.AnimationAction>>;
}

function buildClips(mixer: THREE.AnimationMixer): ClipSet {
  const actions: Partial<Record<ClipKey, THREE.AnimationAction>> = {};
  for (const key of Object.keys(CLIP) as ClipKey[]) {
    const clip = clipOf(key);
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    if (key === 'attack' || key === 'hit' || key === 'death' || key === 'roll') {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    actions[key] = action;
  }
  return { actions };
}

function play(actions: ClipSet, current: { key: ClipKey | null; action: THREE.AnimationAction | null }, key: ClipKey, fade = 0.16, restart = false): void {
  if (current.key === key && !restart) return;
  const next = actions.actions[key];
  if (!next) return;
  if (current.action && current.action !== next) current.action.fadeOut(fade);
  next.reset().setEffectiveWeight(1).fadeIn(fade).play();
  current.key = key;
  current.action = next;
}

// ——— baked pose (far crowd and villagers) ———

function bakePose(model: 'male', clipName: string, time: number): THREE.BufferGeometry | null {
  const asset = ASSETS.human;
  if (!asset) return null;
  const root = SkeletonUtils.clone(asset.scene) as THREE.Group;
  const clip = asset.clips.find((c) => c.name === clipName);
  if (clip) {
    const mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(clip).play();
    mixer.setTime(time);
  }
  root.updateMatrixWorld(true);
  let skinned: THREE.SkinnedMesh | null = null;
  root.traverse((child) => {
    if (!skinned && child instanceof THREE.SkinnedMesh) skinned = child;
  });
  if (!skinned) return null;
  const source = skinned as THREE.SkinnedMesh;
  source.skeleton.update();
  const geometry = source.geometry.clone();
  // Quantized GLB skinning: a normalized Uint16 skinIndex makes getX() divide
  // the bone index by 65535, so every vertex follows bone 0 and the baked mesh
  // explodes into coloured shards (the "castle exploded" report). Bone indices
  // are integers: clear the flag before three reads them.
  const skinIndex = geometry.getAttribute('skinIndex');
  if (skinIndex) skinIndex.normalized = false;
  const skinWeight = geometry.getAttribute('skinWeight');
  if (skinWeight && skinWeight.array instanceof Uint16Array) skinWeight.normalized = true;
  // The human GLB also ships quantized positions. Writing world-space vertex
  // positions back into a normalized Uint16 buffer truncates them to integers
  // and divides by 65535: the baked crowd came out 0.02 H tall (invisible).
  geometry.setAttribute('position', floatAttribute(geometry.getAttribute('position') as THREE.BufferAttribute));
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const vertex = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i);
    source.applyBoneTransform(i, vertex);
    vertex.applyMatrix4(source.matrixWorld);
    position.setXYZ(i, vertex.x, vertex.y, vertex.z);
  }
  geometry.deleteAttribute('skinIndex');
  geometry.deleteAttribute('skinWeight');
  geometry.computeVertexNormals();
  // The rig bakes in its own unit (the shipped model is ~0.03 tall once bone
  // space is applied), so normalise the baked mesh to the real character
  // height: the far crowd then measures 1 H instead of a 0.02 H speck.
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const baked = box ? box.max.y - box.min.y : 0;
  const target = ASSETS.human?.height ?? 1.81;
  if (baked > 1e-6) {
    const k = target / baked;
    geometry.scale(k, k, k);
    geometry.translate(0, -(box!.min.y * k), 0);
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  void model;
  return geometry;
}

let crowdGeometry: THREE.BufferGeometry | null = null;
export function bakeCrowd(_model: string): { geometry: THREE.BufferGeometry; material: THREE.Material; height: number } | null {
  crowdGeometry ??= bakePose('male', CLIP.walk, 0.5);
  if (!crowdGeometry) return null;
  return { geometry: crowdGeometry, material: bodyMaterial(0xd9c3a2), height: roleHeight(ASSETS.human!.scene) };
}

// ——— enemies ———

interface Fighter {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: ClipSet;
  current: { key: ClipKey | null; action: THREE.AnimationAction | null };
  pos: THREE.Vector3;
  lastX: number;
  lastZ: number;
  speed: number;
  attackUntil: number;
  hitUntil: number;
  dying: number;
  enemyId: number;
  released: boolean;
  wolf: boolean;
  /** No humanoid rig: the whole model bobs instead of playing skeletal clips. */
  simple: boolean;
  /** Scale of the rig at creation, before the mist emergence ramp. */
  baseScale: number;
}

interface FarEntry {
  mesh: THREE.InstancedMesh;
  capacity: number;
}

export class EnemyViews {
  private scene: THREE.Scene;
  private fighters: Fighter[] = [];
  private far = new Map<string, FarEntry>();
  private dummy = new THREE.Object3D();
  private time = 0;
  private modelsReady = false;
  private wolfGeometry: THREE.BufferGeometry | null = null;
  private wolfMaterial: THREE.Material | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.modelsReady = !!ASSETS.human;
    if (!this.modelsReady) return;
    // Far silhouettes are built on first use, one per archetype present in
    // the wave. Building all twenty at boot cost 19 draw calls even with no
    // enemy on the field; the mechanisms budget gate measured 159 calls.
    // Wolves keep their own quad-ruped mesh: a humanoid body cannot pass for a
    // wolf, and the pack already ships one CC0 wolf.
    const wolf = ASSETS.actors.get('wolf');
    if (wolf) {
      let source: THREE.Mesh | null = null;
      let material: THREE.Material | null = null;
      wolf.scene.updateMatrixWorld(true);
      wolf.scene.traverse((child) => {
        if (!source && child instanceof THREE.Mesh) {
          source = child;
          material = Array.isArray(child.material) ? child.material[0] : child.material;
        }
      });
      if (source) {
        const geometry = (source as THREE.Mesh).geometry.clone();
        geometry.applyMatrix4((source as THREE.Mesh).matrixWorld);
        // The wolf GLB is authored at its own scale: normalise it to 0.55 H
        // once, then the instanced pack needs no per-instance correction.
        const box = new THREE.Box3().setFromBufferAttribute(geometry.getAttribute('position') as THREE.BufferAttribute);
        const native = Math.max(0.001, box.max.y - box.min.y);
        const scale = (HERO_HEIGHT * ART_HEIGHT.wolf) / native;
        geometry.scale(scale, scale, scale);
        geometry.translate(0, -box.min.y * scale, 0);
        this.wolfGeometry = geometry;
        this.wolfMaterial = material ?? STEEL_DARK;
      }
    }
  }

  /** One instanced mesh per archetype, created when that art first appears. */
  private farFor(art: string): FarEntry | null {
    const existing = this.far.get(art);
    if (existing) return existing;
    let geometry: THREE.BufferGeometry;
    let material: THREE.Material = CROWD_MATERIAL;
    let capacity = 180;
    if (art === 'wolf') {
      if (!this.wolfGeometry) return null;
      geometry = this.wolfGeometry;
      material = this.wolfMaterial ?? STEEL_DARK;
      capacity = 60;
    } else {
      const def = ART_DEF.get(art);
      if (!def) return null;
      geometry = enemySilhouette(
        art,
        new THREE.Color(def.color).getHex(),
        new THREE.Color(def.accent).getHex(),
        !!def.boss,
      );
    }
    const im = new THREE.InstancedMesh(geometry, material, capacity);
    im.count = 0;
    // Zero-scale every slot: an unwritten slot must never render (or be
    // measured) as a 1 m ghost at the origin for one frame.
    const hide = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let slot = 0; slot < capacity; slot++) im.setMatrixAt(slot, hide);
    im.frustumCulled = false;
    im.castShadow = false;
    im.receiveShadow = true;
    im.userData.scaleAudit = `enemy:${art}`;
    this.scene.add(im);
    const entry: FarEntry = { mesh: im, capacity };
    this.far.set(art, entry);
    return entry;
  }

  private fighterFor(enemy: Enemy): Fighter | null {
    if (!ASSETS.human) return null;
    if (enemy.def.art === 'wolf') return null; // wolves stay in the instanced pack
    const art = enemy.def.art;
    const simple = BEAST_ART.has(art);
    let root: THREE.Group;
    if (simple) {
      // A spider that walks on two legs, or a catapult with a hood, was the
      // old far crowd and the old near crowd alike. These arts get their real
      // body: one vertex-coloured low-poly mesh with the archetype's shape.
      root = new THREE.Group();
      const def = enemy.def;
      const geometry = enemySilhouette(art, new THREE.Color(def.color).getHex(), new THREE.Color(def.accent).getHex(), !!def.boss);
      const body = new THREE.Mesh(geometry, CROWD_MATERIAL);
      body.castShadow = true;
      body.receiveShadow = true;
      body.frustumCulled = false;
      root.add(body);
      const height = ART_HEIGHT[art] ?? 1;
      root.scale.setScalar(ENEMY_HEIGHT * (enemy.boss ? Math.max(1.8, height) : height));
      root.userData.scaleAudit = `enemy:${art}`;
    } else {
      root = SkeletonUtils.clone(ASSETS.human.scene) as THREE.Group;
      dressEnemy(root, art, !!enemy.def.boss);
    }
    // Elite waves are slightly bigger; a pit champion carries its own scale
    // (1.25 in the arena) and reads clearly larger than the rest of the squad.
    if (enemy.elite) root.scale.multiplyScalar(1.12 * Math.max(1, Number(enemy.scale) || 1));
    const mixer = new THREE.AnimationMixer(root);
    const fighter: Fighter = {
      root,
      mixer,
      actions: simple ? { actions: {} } : buildClips(mixer),
      current: { key: null, action: null },
      pos: new THREE.Vector3(),
      lastX: Number.NaN,
      lastZ: Number.NaN,
      speed: 0,
      attackUntil: 0,
      hitUntil: 0,
      dying: 0,
      enemyId: -1,
      released: false,
      wolf: false,
      simple,
      baseScale: root.scale.x,
    };
    play(fighter.actions, fighter.current, 'idle', 0.001);
    this.scene.add(root);
    this.fighters.push(fighter);
    return fighter;
  }

  private chooseClip(fighter: Fighter, enemy: Enemy, now: number): void {
    if (!enemy.alive) return;
    if (enemy.attackFlash > 0.05) {
      if (now > fighter.attackUntil) {
        fighter.attackUntil = now + 0.5;
        play(fighter.actions, fighter.current, 'attack', 0.08, true);
      }
      return;
    }
    if (enemy.hitFlash > 0.55) {
      fighter.hitUntil = now + 0.3;
      play(fighter.actions, fighter.current, 'hit', 0.06, true);
      return;
    }
    if (now < fighter.attackUntil || now < fighter.hitUntil) return;
    const moving = fighter.speed > 4;
    play(fighter.actions, fighter.current, moving ? (fighter.speed > 80 ? 'run' : 'walk') : 'idle', 0.2);
    // Keep the stride locked to the ground speed: no ice-skating.
    const action = fighter.current.action;
    if (action && (fighter.current.key === 'walk' || fighter.current.key === 'run')) {
      const reference = fighter.current.key === 'walk' ? 26 : 62;
      action.timeScale = THREE.MathUtils.clamp(fighter.speed / reference, 0.6, 1.7);
    }
  }

  update(enemies: Enemy[], dt: number, focus: { x: number; y: number }): void {
    this.time += dt;
    if (!this.modelsReady) return;
    const now = this.time;
    const alive = enemies.filter((enemy) => enemy.alive);
    // Nearest first: the skinned budget follows the hero, not the map origin.
    // Sorting against (0, 0) put the detailed rigs in the far corner of the
    // bailey while the monsters in front of the player stayed silhouettes.
    alive.sort(
      (a, b) => (a.x - focus.x) ** 2 + (a.y - focus.y) ** 2 - ((b.x - focus.x) ** 2 + (b.y - focus.y) ** 2),
    );
    const near = new Set<Enemy>(alive.filter((e) => e.def.art !== 'wolf').slice(0, SKINNED_BUDGET));
    const assigned = new Set<Fighter>();

    for (const enemy of alive) {
      if (!near.has(enemy)) continue;
      let fighter = this.fighters.find((candidate) => candidate.enemyId === enemy.id && !candidate.released);
      if (!fighter) {
        fighter = this.fighterFor(enemy) ?? undefined;
        if (!fighter) continue;
        fighter.enemyId = enemy.id;
        fighter.lastX = enemy.x;
        fighter.lastZ = enemy.y;
      }
      assigned.add(fighter);
      const dx = enemy.x - fighter.lastX;
      const dz = enemy.y - fighter.lastZ;
      fighter.speed = Math.hypot(dx, dz) / Math.max(0.001, dt);
      fighter.lastX = enemy.x;
      fighter.lastZ = enemy.y;
      fighter.root.visible = true;
      fighter.root.position.set(enemy.x, 0, enemy.y);
      fighter.root.rotation.y = enemy.facing;
      fighter.root.rotation.z = 0;
      if (fighter.simple) {
        // No skeleton: a low gait bob and a wing sway keep the creature alive.
        const gait = Math.sin(now * 7 + enemy.id);
        if (enemy.def.flying) {
          fighter.root.position.y = 18 + gait * 1.2;
          fighter.root.rotation.z = Math.sin(now * 2.1 + enemy.id) * 0.06;
        } else {
          fighter.root.position.y = Math.abs(gait) * 1.6;
        }
      } else {
        this.chooseClip(fighter, enemy, now);
      }
      fighter.mixer.update(dt);
      // G — spawn emergence: the body grows out of the camp mist instead of
      // appearing at full height in a single frame.
      const spawn = enemy.spawnT && enemy.spawnT > 0 ? 0.05 + 0.95 * (1 - Math.min(1, enemy.spawnT / BALANCE.spawnEmergeSeconds)) : 1;
      if (fighter.simple) {
        fighter.root.scale.setScalar(fighter.baseScale * spawn);
      } else if (enemy.boss) {
        // A boss reads at a glance: 1.8 H, never the 2.9 H mountain of the
        // old 1.45 multiplier applied on top of an already scaled rig.
        const art = enemy.def.art;
        const target = ENEMY_HEIGHT * Math.max(1.8, ART_HEIGHT[art] ?? 1);
        const scale = (target / roleHeight(fighter.root)) * spawn;
        const bulk = ART_BULK[art] ?? 1;
        fighter.root.scale.set(scale * bulk, scale, scale * bulk);
      } else {
        // baseScale is the X scale, which already carries the bulk factor.
        const art = enemy.def.art;
        const bulk = ART_BULK[art] ?? 1;
        const base = (fighter.baseScale / bulk) * spawn;
        fighter.root.scale.set(base * bulk, base, base * bulk);
      }
    }

    for (const fighter of this.fighters) {
      if (assigned.has(fighter) || fighter.released) continue;
      const stillAlive = alive.some((enemy) => enemy.id === fighter.enemyId);
      if (stillAlive) {
        fighter.root.visible = false;
        continue;
      }
      if (fighter.dying === 0) {
        fighter.dying = now;
        play(fighter.actions, fighter.current, 'death', 0.1, true);
      }
      if (fighter.simple) {
        // No skeleton to play Death01: tip the whole creature over instead of
        // letting it stand for 1.4 s and vanish.
        const p = Math.min(1, (now - fighter.dying) / 0.55);
        fighter.root.rotation.z = p * Math.PI * 0.5;
      }
      fighter.mixer.update(dt);
      if (now - fighter.dying > 1.4) {
        fighter.released = true;
        this.scene.remove(fighter.root);
      }
    }
    this.fighters = this.fighters.filter((fighter) => !fighter.released);

    // The rest of the horde, one instanced mesh per archetype.
    const counts = new Map<string, number>();
    for (const art of this.far.keys()) counts.set(art, 0);
    for (const enemy of alive) {
      if (near.has(enemy)) continue;
      const art = enemy.def.art === 'wolf' ? 'wolf' : enemy.def.art;
      const crowd = this.farFor(art);
      if (!crowd) continue;
      const index = counts.get(art) ?? 0;
      if (index >= crowd.capacity) continue;
      // Flyers keep the same altitude band as their detailed rig, or a far
      // griffin/wraith walks on the grass until it enters the near set.
      const fly = enemy.def.flying ? 18 : 0;
      if (art === 'wolf' && this.wolfGeometry) {
        // The wolf has no humanoid rig: bake its mesh once, bob it in place.
        this.dummy.position.set(enemy.x, Math.abs(Math.sin(now * 8 + enemy.id)) * 1.2, enemy.y);
      } else {
        this.dummy.position.set(enemy.x, fly + Math.abs(Math.sin(now * 8 + enemy.id)) * 0.8, enemy.y);
      }
      this.dummy.rotation.set(0, enemy.facing, 0);
      // The wolf geometry was baked to 0.55 H above; humans are baked at their
      // native 1.81 m and need the hero-height conversion.
      const spawn = enemy.spawnT && enemy.spawnT > 0 ? 0.05 + 0.95 * (1 - Math.min(1, enemy.spawnT / BALANCE.spawnEmergeSeconds)) : 1;
      const artHeight = ART_HEIGHT[art] ?? 1;
      const height = art === 'wolf' ? 1 : ENEMY_HEIGHT * (enemy.boss ? Math.max(1.8, artHeight) : artHeight);
      this.dummy.scale.setScalar(height * spawn);
      this.dummy.updateMatrix();
      crowd.mesh.setMatrixAt(index, this.dummy.matrix);
      counts.set(art, index + 1);
    }
    for (const [art, crowd] of this.far) {
      const count = counts.get(art) ?? 0;
      crowd.mesh.count = count;
      // A zero-count InstancedMesh still reaches the draw path on some
      // browsers; hide it until its art is back on the field.
      crowd.mesh.visible = count > 0;
      crowd.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

// ——— hero ———

export class HeroView {
  group = new THREE.Group();
  private visual = new THREE.Group();
  private model: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private bones = new Map<string, THREE.Bone>();
  private drillIndex = -1;
  private actions: ClipSet = { actions: {} };
  private current: { key: ClipKey | null; action: THREE.AnimationAction | null } = { key: null, action: null };
  /** Ground ring look, drawn with the warm-light batch so the hero adds no extra draw. */
  readonly ringRadius = 17;
  readonly ringInner = 13 / 17;
  ringOpacity = 0.42;
  readonly ringColor = new THREE.Color(0xdcb56a);
  private slash: THREE.Mesh;
  private aura: THREE.Mesh;
  private torchRig = new THREE.Group();
  private torchAnchor = new THREE.Object3D();
  private torchMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.18,
    flatShading: true,
    emissive: 0xff741e,
    emissiveIntensity: 2.4,
  });
  private torchTime: { value: number } | null = null;
  private time = 0;
  private gearKey = '';
  private attackHold = 0;
  /** Last swing seen: a new attack must restart the clip, not hold its last frame. */
  private lastSwing = 0;

  /**
   * I1 — put the figure in its reference pose: the first frame of the clip it
   * is playing. A diagnostic (the shadow penumbra) must not read whichever
   * frame of the walk cycle the game had reached; the swinging arms moved the
   * measured edge by half between two runs of the same build.
   */
  canonicalPose(): void {
    this.time = 0;
    // Idle, not whichever clip the game was in: a walk clip's first frame is
    // a mid-stride pose, and the stride itself widened the measured edge.
    play(this.actions, this.current, 'idle', 0.001);
    this.mixer?.setTime(0);
  }

  constructor() {
    // The scale audit measures the body, never the ground ring, the slash arc
    // or the gear: a crown and a cape reach half a hero above the head and
    // reported the king as 1.55 H. `build` tags the human model itself.
    this.group.add(this.visual);
    const slashMat = new THREE.MeshBasicMaterial({
      color: 0xffe0b0,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.slash = new THREE.Mesh(new THREE.RingGeometry(18, 30, 28, 1, Math.PI * 0.2, Math.PI * 0.62), slashMat);
    this.slash.rotation.x = -Math.PI / 2;
    this.slash.position.y = 16;
    this.slash.visible = false;
    this.group.add(this.slash);
    this.aura = new THREE.Mesh(
      new THREE.RingGeometry(20, 34, 40),
      new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.aura.rotation.x = -Math.PI / 2;
    this.aura.position.y = 0.5;
    this.group.add(this.aura);

    // The king's brand: a tall torch carried at his left side. It lives on the
    // root group (not in `visual` / `model`), so the scale audit, the hero
    // metrics and the studio sheet keep measuring the body alone.
    this.torchRig.name = 'hero-torch';
    // One draw for the whole brand: body and flame tongues share one material.
    // Per-vertex colour paints the wood/iron brown and the flame orange, while
    // the `aTorchGlow` attribute scales the emissive term (0 on the wood and
    // iron, >0 on the flame) and lets the vertex shader breathe the flame
    // without a second mesh. It casts no shadow so the king's own shadow
    // measurement stays clean.
    const torch = new GeoBuilder();
    const paint = (geo: THREE.BufferGeometry, rgb: [number, number, number], glow: number): THREE.BufferGeometry => {
      const flatGeo = geo.index ? geo.toNonIndexed() : geo;
      const count = flatGeo.getAttribute('position').count;
      const colors = new Float32Array(count * 3);
      const glows = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        colors[i * 3] = rgb[0];
        colors[i * 3 + 1] = rgb[1];
        colors[i * 3 + 2] = rgb[2];
        glows[i] = glow;
      }
      flatGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      flatGeo.setAttribute('aTorchGlow', new THREE.BufferAttribute(glows, 1));
      return flatGeo;
    };
    const wood: [number, number, number] = [0.047, 0.03, 0.02];
    const ember: [number, number, number] = [1.0, 0.43, 0.07];
    const core: [number, number, number] = [1.0, 0.76, 0.3];
    const add = (
      geo: THREE.BufferGeometry,
      rgb: [number, number, number],
      glow: number,
      position: [number, number, number],
      rotation?: [number, number, number],
    ): void => {
      torch.add(paint(geo, rgb, glow), this.torchMat, position, rotation);
    };
    add(new THREE.CylinderGeometry(0.5, 0.72, 31.3, 6), wood, 0, [-9.5, 17.5, 0.7], [0, 0, 0.071]);
    add(new THREE.CylinderGeometry(1.8, 1.0, 2.8, 8), wood, 0, [-10.65, 34.0, 0.5]);
    add(new THREE.TorusGeometry(1.9, 0.26, 4, 9), wood, 0, [-10.65, 35.3, 0.5], [Math.PI / 2, 0, 0]);
    add(new THREE.CylinderGeometry(1.3, 1.4, 1.3, 7), wood, 0, [-10.65, 35.5, 0.5]);
    add(new THREE.ConeGeometry(1.75, 5.8, 7), ember, 1.0, [-10.7, 39.2, 0.5], [0, 0, 0.06]);
    add(new THREE.ConeGeometry(0.95, 3.9, 6), core, 1.35, [-10.62, 40.0, 0.5]);
    this.torchMat.onBeforeCompile = (shader) => {
      const uTorchTime = { value: 0 };
      shader.uniforms.uTorchTime = uTorchTime;
      this.torchTime = uTorchTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aTorchGlow;\nvarying float vTorchGlow;\nuniform float uTorchTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vTorchGlow = aTorchGlow;
          if (aTorchGlow > 0.5) {
            float ft = 1.0 + sin(uTorchTime * 11.3) * 0.07 + sin(uTorchTime * 17.9) * 0.04;
            transformed.xz *= ft;
            transformed.y = 36.4 + (transformed.y - 36.4) * (1.0 + (ft - 1.0) * 1.6);
          }`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vTorchGlow;')
        .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vTorchGlow;');
    };
    this.torchMat.customProgramCacheKey = () => 'hero-torch';
    this.torchRig.add(torch.build(false, false));
    this.torchAnchor.position.set(-10.7, 39.6, 0.5);
    this.torchRig.add(this.torchAnchor);
    this.group.add(this.torchRig);
  }

  /** World position of the hero's flame, for the warm halo and point light. */
  torchWorld(out: THREE.Vector3): THREE.Vector3 {
    return this.torchAnchor.getWorldPosition(out);
  }

  /** The flame and its core burn brighter as the night deepens. */
  setTorchGlow(dark: number): void {
    this.torchMat.emissiveIntensity = 2.0 + dark * 1.5;
  }

  private build(save: SaveData): void {
    if (!ASSETS.human) return;
    if (this.model) {
      this.visual.remove(this.model);
      this.mixer = null;
      this.actions = { actions: {} };
      this.current = { key: null, action: null };
    }
    const root = SkeletonUtils.clone(ASSETS.human.scene) as THREE.Group;
    // `ASSETS.human.height` is the nominal eye height (1.81 m), but the mesh
    // box is the full silhouette and measures ~10 % taller; scaling by the
    // metadata drew the king at 1.10 H. Fit the measured body instead.
    const rawHeight = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()).y;
    const baseScale = HERO_HEIGHT / (rawHeight > 0.01 ? rawHeight : roleHeight(root));
    root.scale.setScalar(baseScale);
    dressHero(root, save);
    // The ground ring and the melee arc carry the class colour, so a switch is
    // readable even through the crowd at the game camera's distance.
    const tone =
      save.hero.id === 'archer'
        ? { ring: 0x8fd88a, slash: 0xd6ffb4 }
        : save.hero.id === 'mage'
          ? { ring: 0x8fc8ff, slash: 0xd8ecff }
          : { ring: 0xdcb56a, slash: 0xffe0b0 };
    this.ringColor.setHex(tone.ring);
    (this.slash.material as THREE.MeshBasicMaterial).color.setHex(tone.slash);
    // `Box3.setFromObject` before the skeleton is bound under-reports the
    // body by ~7 %; fit once more against the same geometric box the scene
    // audit uses, ignoring the gear branches. The king is then 1.00 H.
    const fitted = groupSize(root);
    if (fitted && fitted.height > 0.01) root.scale.multiplyScalar(HERO_HEIGHT / fitted.height);
    root.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    // The model root carries the fitted body height; the crown, cape, sword
    // and shield are ignored by the audit because they reach above the head.
    root.userData.scaleAudit = 'hero';
    this.model = root;
    this.visual.add(root);
    this.bones.clear();
    root.traverse((child) => {
      if (child instanceof THREE.Bone) this.bones.set(child.name, child);
    });
    this.drillIndex = -1;
    this.mixer = new THREE.AnimationMixer(root);
    this.actions = buildClips(this.mixer);
    this.current = { key: null, action: null };
    play(this.actions, this.current, 'idle', 0.001);
    // Aim the mage's staff against the posed idle, not the bind pose: the idle
    // forearm is horizontal, so a bind-pose aim left the staff sticking out
    // sideways like a lance. One posed frame fixes the local rotation that the
    // animation then carries naturally.
    this.mixer.update(0.35);
    const staffBone = root.getObjectByName('hand_r');
    const staffObject = root.getObjectByName('hero-staff');
    if (staffBone instanceof THREE.Bone && staffObject) {
      aimInBone(staffBone, staffObject, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.08, 1, 0.12));
    }
    const bowBone = root.getObjectByName('hand_l');
    const bowObject = root.getObjectByName('hero-bow');
    if (bowBone instanceof THREE.Bone && bowObject) {
      aimInBone(bowBone, bowObject, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.06, 1, 0.14));
    }
    this.gearKey = `${save.hero.id}|${save.hero.equipment.armor}|${save.hero.equipment.helm}|${save.hero.equipment.weapon}|${save.hero.equipment.offhand}|${save.hero.equipment.mount}|${save.prestige.activeSkin ?? ''}`;
    markShadows(this.visual);
    void root;
  }

  /**
   * Raw geometry readings used by the hero regression tests: adult proportions,
   * upright spine, feet on the ground, sword in hand, animation/speed match.
   */
  metrics(): {
    height: number;
    heads: number;
    uprightDeg: number;
    feetY: number;
    swordHand: number;
    symmetry: number;
    clip: string;
    runTimeScale: number;
  } {
    const box = new THREE.Box3().setFromObject(this.visual);
    const model = this.model;
    const head = model?.getObjectByName('Head');
    const pelvis = model?.getObjectByName('pelvis');
    const sword = model?.getObjectByName('sword-grip') ?? model?.getObjectByName('hero-sword');
    const hand = model?.getObjectByName('hand_r');
    const v = new THREE.Vector3();
    let heads = 0;
    let uprightDeg = 0;
    let swordHand = 0;
    let symmetry = 0;
    if (head && pelvis) {
      const h = head.getWorldPosition(new THREE.Vector3());
      const p = pelvis.getWorldPosition(new THREE.Vector3());
      const top = box.max.y;
      const span = Math.max(0.001, top - h.y);
      heads = (top - box.min.y) / span;
      uprightDeg = (Math.atan2(Math.abs(h.x - p.x), Math.max(0.001, h.y - p.y)) * 180) / Math.PI;
    }
    if (sword && hand) swordHand = sword.getWorldPosition(v).distanceTo(hand.getWorldPosition(new THREE.Vector3()));
    const lh = model?.getObjectByName('hand_l');
    const rh = hand;
    if (lh && rh && model) {
      const c = model.getWorldPosition(new THREE.Vector3());
      const a = lh.getWorldPosition(new THREE.Vector3()).sub(c);
      const b = rh.getWorldPosition(new THREE.Vector3()).sub(c);
      symmetry = Math.abs(a.x + b.x) + Math.abs(a.y - b.y) * 0.25;
    }
    const run = this.actions.actions.run;
    return {
      height: box.getSize(new THREE.Vector3()).y,
      heads,
      uprightDeg,
      feetY: box.min.y,
      swordHand,
      symmetry,
      clip: this.current.key ?? 'none',
      runTimeScale: run?.getEffectiveTimeScale() ?? 1,
    };
  }

  /**
   * D4 proof sheet: nine studio views (face, profile, back, 3/4, top, idle,
   * walk, attack, 3/4 back) of the dressed hero, rendered into one PNG.
   */
  sheet(armorOnly = false): string {
    const model = this.model;
    if (!model) return '';
    const W = 340;
    const H = 400;
    const cols = 3;
    const canvas = document.createElement('canvas');
    canvas.width = W * cols;
    canvas.height = H * 3;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#15120e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff2dc, 0x2a2620, 2.1));
    const sun = new THREE.DirectionalLight(0xfff0cc, 2.6);
    sun.position.set(3, 6, 4);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x9dc0ff, 1.4);
    rim.position.set(-4, 3, -3);
    scene.add(rim);

    const clone = SkeletonUtils.clone(model);
    if (armorOnly) clone.traverse((child) => { if ((child as THREE.SkinnedMesh).isSkinnedMesh) child.visible = false; });
    scene.add(clone);
    const box = new THREE.Box3().setFromObject(clone);
    const size = box.getSize(new THREE.Vector3());
    clone.position.y -= box.min.y;
    const target = new THREE.Vector3(0, size.y * 0.52, 0);
    const cam = new THREE.PerspectiveCamera(28, W / H, 1, 4000);
    const dist = size.y * 2.2;
    const mixer = new THREE.AnimationMixer(clone);
    const clips = ASSETS.human?.clips ?? [];
    const actionFor = (name: string) => {
      const clip = clips.find((c) => c.name === name);
      return clip ? mixer.clipAction(clip) : null;
    };
    const actions = { idle: actionFor('Idle_Loop'), walk: actionFor('Walk_Loop'), attack: actionFor('Sword_Attack') };

    const tiles: { label: string; angle: number; elev: number; pose: 'idle' | 'walk' | 'attack' }[] = [
      { label: 'face', angle: 0, elev: 4, pose: 'idle' },
      { label: 'profil', angle: 90, elev: 4, pose: 'idle' },
      { label: 'dos', angle: 180, elev: 4, pose: 'idle' },
      { label: 'trois-quarts', angle: 38, elev: 6, pose: 'idle' },
      { label: 'dessus', angle: 0, elev: 78, pose: 'idle' },
      { label: 'repos', angle: 20, elev: 10, pose: 'idle' },
      { label: 'marche', angle: 20, elev: 8, pose: 'walk' },
      { label: 'attaque', angle: 20, elev: 8, pose: 'attack' },
      { label: 'trois-quarts dos', angle: 215, elev: 8, pose: 'idle' },
    ];
    const poseTime = { idle: 0.35, walk: 0.42, attack: 0.28 };
    for (const [i, tile] of tiles.entries()) {
      for (const action of Object.values(actions)) action?.stop();
      const action = actions[tile.pose];
      if (action) {
        action.reset().play();
        mixer.setTime(poseTime[tile.pose]);
      }
      const a = (tile.angle * Math.PI) / 180;
      const el = (tile.elev * Math.PI) / 180;
      cam.position.set(
        Math.sin(a) * dist * Math.cos(el),
        target.y + Math.sin(el) * dist,
        Math.cos(a) * dist * Math.cos(el),
      );
      cam.lookAt(target);
      renderer.render(scene, cam);
      const x = (i % cols) * W;
      const y = Math.floor(i / cols) * H;
      ctx.drawImage(renderer.domElement, x, y);
      ctx.fillStyle = 'rgba(21,18,14,0.72)';
      ctx.fillRect(x + 10, y + H - 34, Math.min(W - 20, ctx.measureText(tile.label).width + 22), 24);
      ctx.fillStyle = '#e8d6a8';
      ctx.font = '14px monospace';
      ctx.fillText(tile.label, x + 16, y + H - 17);
      ctx.strokeStyle = 'rgba(217,179,106,0.28)';
      ctx.strokeRect(x + 0.5, y + 0.5, W - 1, H - 1);
    }
    renderer.dispose();
    return canvas.toDataURL('image/png');
  }

  update(hero: RuntimeHero, save: SaveData, dt: number, frenzy = 0, drill?: { index: number; time: number }): void {
    const key = `${save.hero.id}|${save.hero.equipment.armor}|${save.hero.equipment.helm}|${save.hero.equipment.weapon}|${save.hero.equipment.offhand}|${save.hero.equipment.mount}|${save.prestige.activeSkin ?? ''}`;
    if (!this.model || key !== this.gearKey) this.build(save);
    if (!this.model || !this.mixer) return;
    this.time += dt;
    this.group.position.set(hero.x, 0, hero.y);
    this.group.rotation.y = hero.facing;
    const ko = hero.hp <= 0;
    this.attackHold = Math.max(0, this.attackHold - dt);
    // Each auto-attack increments `swing`. The clip used to restart only when
    // the key changed: in a long fight, every attack after the first landed
    // while the key was already 'attack', so the finished clip was held and
    // the king froze on his last frame (worst in the pit, where each fighter
    // takes 4–6 hits in a row). A new swing now always replays the clip.
    const restartAttack = attackNeedsRestart(this.current.key, this.lastSwing, hero.swing);
    this.lastSwing = hero.swing;
    if (hero.anim > 0.02) this.attackHold = 0.42;
    if (ko) {
      play(this.actions, this.current, 'death', 0.12);
    } else if (this.attackHold > 0) {
      play(this.actions, this.current, 'attack', 0.06, restartAttack);
    } else if (hero.hitFlash > 0.55) {
      play(this.actions, this.current, 'hit', 0.06, true);
    } else if (hero.moving) {
      play(this.actions, this.current, 'run', 0.18);
      // Stride calibration: limbs cycle faster as the king runs, so the feet
      // plant on the ground instead of gliding under him.
      const run = this.actions.actions.run;
      if (run) run.setEffectiveTimeScale(Math.max(1, Math.min(2.2, hero.speed / 78)));
    } else {
      play(this.actions, this.current, 'idle', 0.22);
    }
    this.mixer.update(dt);
    // The brand sways with the gait and its flame breathes independently of the clip.
    if (this.torchTime) this.torchTime.value = this.time;
    this.torchRig.rotation.z = Math.sin(this.time * 1.6) * 0.016 + (hero.moving ? Math.sin(this.time * 8.5) * 0.02 : 0);
    // F1a — the six authored drills ride on top of the skeletal mixer. The
    // body transform is reset first so a fighter who leaves the ring stands
    // upright again on the same frame.
    this.visual.position.set(0, 0, 0);
    this.visual.rotation.set(0, 0, 0);
    if (drill) {
      const def = exerciseAt(drill.index);
      const pose = def.pose(drill.time);
      this.visual.position.set(0, pose.body.y * HERO_HEIGHT, pose.body.z * HERO_HEIGHT);
      this.visual.rotation.set(pose.body.rotX, 0, pose.body.rotZ);
      for (const [name, euler] of Object.entries(pose.bones)) {
        const bone = this.bones.get(name);
        if (!bone) continue;
        bone.rotation.x += euler[0];
        bone.rotation.y += euler[1];
        bone.rotation.z += euler[2];
      }
    }
    if (this.drillIndex !== (drill?.index ?? -1)) this.drillIndex = drill?.index ?? -1;
    const attack = Math.max(0, Math.min(0.22, hero.anim)) / 0.22;
    this.slash.visible = attack > 0 && !ko;
    if (attack > 0) {
      (this.slash.material as THREE.MeshBasicMaterial).opacity = 0.5 * attack;
      this.slash.scale.setScalar(0.7 + attack * 0.5);
      this.slash.rotation.z = -0.6 + attack * 1.4;
    }
    const auraMat = this.aura.material as THREE.MeshBasicMaterial;
    auraMat.opacity = frenzy > 0 ? 0.22 + Math.sin(this.time * 9) * 0.1 : 0;
    this.aura.visible = frenzy > 0;
    if (frenzy > 0) this.aura.rotation.z = this.time * 0.8;
    this.ringOpacity = 0.28 + Math.sin(this.time * 2.4) * 0.06;
    void MAT;
  }
}

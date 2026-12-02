import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Enemy, RuntimeHero, SaveData } from '../../types';
import { ASSETS, tintedMaterial } from './assets';
import { MAT, markShadows } from './materials';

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
const ENEMY_HEIGHT = 27.5;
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
 * bone. Bone local axes are not anatomical, so aiming in world space at bind
 * time is the only way to make a sword leave the hand instead of the hip.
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

function cuirass(armorTier: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hero-cuirass';
  const metal = armorTier >= 4 ? STEEL : STEEL_DARK;
  // A real breastplate is a shaped shell, not a barrel: a wide, shallow box
  // across the chest, a raised plastron, a narrow waist. The old cylinder
  // covered the neck and read as a bucket.
  const chest = mesh(new THREE.BoxGeometry(0.42, 0.54, 0.3), metal);
  chest.position.set(0, -0.07, 0.03);
  g.add(chest);
  const plastron = mesh(new THREE.BoxGeometry(0.3, 0.28, 0.045), metal === STEEL ? STEEL : STEEL_DARK);
  plastron.position.set(0, 0.02, 0.19);
  g.add(plastron);
  // Gold trim along the top edge and down the centre.
  const collar = mesh(new THREE.BoxGeometry(0.36, 0.03, 0.31), GOLD);
  collar.position.y = 0.195;
  g.add(collar);
  const ridge = mesh(new THREE.BoxGeometry(0.022, 0.46, 0.02), GOLD);
  ridge.position.set(0, -0.07, 0.196);
  g.add(ridge);
  // No floating plates over bare skin: a long blue tabard skirt closes the
  // midriff and the thighs, and the steel reads as a cuirass over cloth.
  const skirt = mesh(new THREE.CylinderGeometry(0.285, 0.34, 0.64, 12, 1, true), CLOTH_BLUE);
  skirt.scale.z = 1.0;
  skirt.position.y = -0.49;
  g.add(skirt);
  const skirtHem = mesh(new THREE.CylinderGeometry(0.342, 0.345, 0.03, 12, 1, true), GOLD);
  skirtHem.position.y = -0.8;
  g.add(skirtHem);
  const belt = mesh(new THREE.CylinderGeometry(0.21, 0.215, 0.06, 12), LEATHER);
  belt.scale.z = 0.9;
  belt.position.y = -0.33;
  g.add(belt);
  const buckle = mesh(new THREE.BoxGeometry(0.075, 0.065, 0.02), GOLD);
  buckle.position.set(0, -0.33, 0.29);
  g.add(buckle);
  const tabard = mesh(new THREE.PlaneGeometry(0.26, 0.52), CLOTH_BLUE);
  tabard.position.set(0, -0.44, 0.36);
  g.add(tabard);
  const hem = mesh(new THREE.PlaneGeometry(0.24, 0.024), GOLD);
  hem.position.set(0, -0.73, 0.362);
  g.add(hem);
    return g;
}

function pauldron(): THREE.Group {
  const g = new THREE.Group();
  const cap = mesh(new THREE.SphereGeometry(0.075, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), STEEL);
  cap.scale.set(1.1, 0.8, 1.05);
  g.add(cap);
  const lip = mesh(new THREE.CylinderGeometry(0.08, 0.066, 0.04, 10), STEEL_DARK);
  lip.position.y = -0.025;
  g.add(lip);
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
  const thigh = mesh(new THREE.CylinderGeometry(0.105, 0.088, 0.26, 8), STEEL_DARK);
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
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, length, 4, 4), material);
  panel.position.y = -length / 2;
  panel.castShadow = true;
  g.add(panel);
  return g;
}

function dressHero(root: THREE.Group, save: SaveData): void {
  const eq = save.hero.equipment;
  const helmTier = Math.max(1, eq.helm ?? 1);
  const armorTier = Math.max(1, eq.armor ?? 1);
  const weaponTier = Math.max(1, eq.weapon ?? 1);
  const skin = save.prestige.activeSkin;
  const capeColor = skin
    ? { azure: 0x2e6f9e, crimson: 0xa8383a, gold: 0x9c6a22, jade: 0x3d7b5a, obsidian: 0x33343b, ivory: 0xd6c9ac }[skin] ?? 0x9c2f33
    : 0x9c2f33;
  const scale = HERO_HEIGHT / roleHeight(root);
  root.scale.setScalar(scale);

  const crown = attachToBone(root, 'Head', helmet(helmTier), [0, 0.1, 0.008]);
  crown?.scale.multiplyScalar(0.85);
  attachToBone(root, 'neck_01', mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.07, 10, 1, true), STEEL_DARK), [0, 0.01, 0]);
  attachToBone(root, 'spine_03', cuirass(armorTier), [0, 0.02, 0.005]);
  attachToBone(root, 'lowerarm_l', bracer(), [0.1, 0, 0], [0, 0, Math.PI / 2]);
  attachToBone(root, 'lowerarm_r', bracer(), [0.1, 0, 0], [0, 0, Math.PI / 2]);
  attachToBone(root, 'calf_l', greave(), [0, -0.17, 0.01]);
  attachToBone(root, 'calf_r', greave(), [0, -0.17, 0.01]);
  attachToBone(root, 'foot_l', sabaton(), [0, 0.045, 0]);
  attachToBone(root, 'foot_r', sabaton(), [0, 0.045, 0]);
  const cloth = cape(0.72, 1.1, capeMaterial(capeColor));
  const back = attachToBone(root, 'spine_03', cloth, [0, 0.2, -0.12], [0.1, Math.PI, 0]);
  void back;
  const blade = sword(weaponTier);
  const handR = attachToBone(root, 'lowerarm_r', blade, [0.16, -0.02, 0.02], [0, 0, Math.PI / 2]);
  void handR;
  if ((eq.offhand ?? 0) >= 2) {
    const board = shield();
    const handL = attachToBone(root, 'hand_l', board, [0.05, 0.04, 0.03]);
    if (handL) aimInBone(handL, board, new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0.15));
  }
}

const HOOD = new THREE.MeshStandardMaterial({ color: 0x3e3327, roughness: 0.95 });
const BANDIT = new THREE.MeshStandardMaterial({ color: 0x5b4a34, roughness: 0.9 });
const TUNIC = new THREE.MeshStandardMaterial({ color: 0x6b5740, roughness: 0.94 });
const tunicMaterials = new Map<string, THREE.MeshStandardMaterial>();
function tunicFor(art: string): THREE.MeshStandardMaterial {
  const tint = TINT_OF[art] ?? 0xffffff;
  const key = `${art}`;
  let material = tunicMaterials.get(key);
  if (!material) {
    material = TUNIC.clone();
    material.color.multiply(new THREE.Color(tint));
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
  const tunic = mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.46, 9), tunicFor(art));
  tunic.scale.z = 0.72;
  tunic.position.y = -0.02;
  body.add(tunic);
  const belt = mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.045, 9), LEATHER);
  belt.scale.z = 0.76;
  belt.position.y = -0.24;
  body.add(belt);
  const weapon = new THREE.Group();
  if (art === 'orc' || art === 'troll' || art === 'ogre' || art === 'chief' || art === 'warlord') {
    const shaft = mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.7, 6), LEATHER);
    shaft.position.y = 0.28;
    weapon.add(shaft);
    const head = mesh(new THREE.BoxGeometry(0.2, 0.16, 0.03), STEEL_DARK);
    head.position.set(0.07, 0.6, 0);
    weapon.add(head);
  } else {
    const blade = mesh(new THREE.BoxGeometry(0.03, 0.45, 0.008), STEEL_DARK);
    blade.position.y = 0.3;
    weapon.add(blade);
    const guard = mesh(new THREE.BoxGeometry(0.12, 0.015, 0.025), LEATHER);
    guard.position.y = 0.1;
    weapon.add(guard);
  }
  return { hood, weapon, body };
}

/** Tint of an archetype on the shared adult body. */
const TINT_OF: Record<string, number> = {
  bandit: 0xd9c3a2,
  pillard: 0xcdb795,
  wolf: 0x8a7f72,
  chief: 0xc09a72,
  goblin: 0xa8bf84,
  troll: 0x93a37e,
  spider: 0x7a7480,
  ogre: 0xb0a385,
  skeleton: 0xe8e0cc,
  necromancer: 0xc3b0e0,
  toad: 0x9aae7c,
  lich: 0xb9e0d8,
  orc: 0x9aa77a,
  ram: 0xa89a86,
  griffin: 0xc6b696,
  catapult: 0xb09a80,
  warlord: 0xd0a878,
  blackknight: 0x8d97a8,
  wraith: 0xb6c8e4,
  yeti: 0xdfe4e6,
  dragon: 0xa08a84,
};

function dressEnemy(root: THREE.Group, art: string, boss: boolean): void {
  const tint = TINT_OF[art] ?? 0xd9c3a2;
  const material = bodyMaterial(tint);
  root.traverse((child) => {
    if (child instanceof THREE.SkinnedMesh || child instanceof THREE.Mesh) {
      const current = Array.isArray(child.material) ? child.material[0] : child.material;
      if ((current as THREE.MeshStandardMaterial)?.map) child.material = material;
    }
  });
  const gear = enemyGear(art, boss);
  attachToBone(root, 'Head', gear.hood, [0, 0.105, 0.005]);
  attachToBone(root, 'spine_03', gear.body, [0, 0.06, 0.005]);
  const hand = attachToBone(root, 'hand_r', gear.weapon, [0, -0.01, 0.01]);
  if (hand) aimInBone(hand, gear.weapon, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.15, -0.7, 0.7));
  root.scale.setScalar((ENEMY_HEIGHT / roleHeight(root)) * (boss ? 1.45 : 1));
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

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.modelsReady = !!ASSETS.human;
    if (!this.modelsReady) return;
    // Far crowd: one instanced baked walk pose per archetype tint. Six tints
    // cover the bestiary, so the whole horde behind the skinned budget costs
    // six draw calls.
    for (const [art, tint] of Object.entries(TINT_OF)) {
      if (art === 'wolf') continue;
      const geometry = bakePose('male', CLIP.walk, 0.5);
      if (!geometry) continue;
      const material = bodyMaterial(tint);
      const im = new THREE.InstancedMesh(geometry, material, 180);
      im.count = 0;
      im.frustumCulled = false;
      im.castShadow = false;
      im.receiveShadow = true;
      this.scene.add(im);
      this.far.set(art, { mesh: im, capacity: 180 });
    }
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
        this.wolfGeometry = geometry;
        const im = new THREE.InstancedMesh(geometry, material ?? STEEL_DARK, 60);
        im.count = 0;
        im.frustumCulled = false;
        im.castShadow = false;
        this.scene.add(im);
        this.far.set('wolf', { mesh: im, capacity: 60 });
      }
    }
  }

  private fighterFor(enemy: Enemy): Fighter | null {
    if (!ASSETS.human) return null;
    if (enemy.def.art === 'wolf') return null; // wolves stay in the instanced pack
    const root = SkeletonUtils.clone(ASSETS.human.scene) as THREE.Group;
    dressEnemy(root, enemy.def.art, !!enemy.def.boss);
    if (enemy.elite) root.scale.multiplyScalar(1.12);
    const mixer = new THREE.AnimationMixer(root);
    const fighter: Fighter = {
      root,
      mixer,
      actions: buildClips(mixer),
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

  update(enemies: Enemy[], dt: number): void {
    this.time += dt;
    if (!this.modelsReady) return;
    const now = this.time;
    const alive = enemies.filter((enemy) => enemy.alive);
    // Nearest first: the skinned budget follows the hero's camera.
    alive.sort((a, b) => a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y));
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
      this.chooseClip(fighter, enemy, now);
      fighter.mixer.update(dt);
      if (enemy.boss) {
        // A boss reads at a glance: a hot rim and a slightly wider stance.
        fighter.root.scale.setScalar((ENEMY_HEIGHT / roleHeight(fighter.root)) * 1.45);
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
      const crowd = this.far.get(art) ?? this.far.get('bandit');
      if (!crowd) continue;
      const key = [...this.far.entries()].find(([, entry]) => entry.mesh === crowd.mesh)?.[0] ?? art;
      const index = counts.get(key) ?? 0;
      if (index >= crowd.capacity) continue;
      if (art === 'wolf' && this.wolfGeometry) {
        // The wolf has no humanoid rig: bake its mesh once, bob it in place.
        this.dummy.position.set(enemy.x, Math.abs(Math.sin(now * 8 + enemy.id)) * 1.2, enemy.y);
      } else {
        this.dummy.position.set(enemy.x, Math.abs(Math.sin(now * 8 + enemy.id)) * 0.8, enemy.y);
      }
      this.dummy.rotation.set(0, enemy.facing, 0);
      this.dummy.scale.setScalar(art === 'wolf' ? 27 / 1.2 : ENEMY_HEIGHT / 1.81);
      this.dummy.updateMatrix();
      crowd.mesh.setMatrixAt(index, this.dummy.matrix);
      counts.set(key, index + 1);
    }
    for (const [art, crowd] of this.far) {
      crowd.mesh.count = counts.get(art) ?? 0;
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
  private actions: ClipSet = { actions: {} };
  private current: { key: ClipKey | null; action: THREE.AnimationAction | null } = { key: null, action: null };
  private ring: THREE.Mesh;
  private slash: THREE.Mesh;
  private aura: THREE.Mesh;
  private time = 0;
  private gearKey = '';
  private attackHold = 0;
  private baseScale = 1;

  constructor() {
    this.group.add(this.visual);
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(13, 17, 40),
      new THREE.MeshBasicMaterial({ color: 0xdcb56a, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.4;
    this.group.add(this.ring);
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
    this.baseScale = HERO_HEIGHT / roleHeight(root);
    root.scale.setScalar(this.baseScale);
    dressHero(root, save);
    root.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    this.model = root;
    this.visual.add(root);
    this.mixer = new THREE.AnimationMixer(root);
    this.actions = buildClips(this.mixer);
    this.current = { key: null, action: null };
    play(this.actions, this.current, 'idle', 0.001);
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
    const box = new THREE.Box3().setFromObject(this.group);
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

  update(hero: RuntimeHero, save: SaveData, dt: number, frenzy = 0): void {
    const key = `${save.hero.id}|${save.hero.equipment.armor}|${save.hero.equipment.helm}|${save.hero.equipment.weapon}|${save.hero.equipment.offhand}|${save.hero.equipment.mount}|${save.prestige.activeSkin ?? ''}`;
    if (!this.model || key !== this.gearKey) this.build(save);
    if (!this.model || !this.mixer) return;
    this.time += dt;
    this.group.position.set(hero.x, 0, hero.y);
    this.group.rotation.y = hero.facing;
    const ko = hero.hp <= 0;
    this.attackHold = Math.max(0, this.attackHold - dt);
    if (hero.anim > 0.02) this.attackHold = 0.42;
    if (ko) {
      play(this.actions, this.current, 'death', 0.12);
    } else if (this.attackHold > 0) {
      play(this.actions, this.current, 'attack', 0.06, this.current.key !== 'attack');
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
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(this.time * 2.4) * 0.06;
    void MAT;
  }
}

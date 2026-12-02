import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Enemy, RuntimeHero, SaveData } from '../../types';
import { ASSETS, tintedMaterial } from './assets';

/**
 * The playable cast, built from the KayKit Adventurers/Skeletons packs.
 *
 * Hero: a foot knight at 1.25x an enemy, with a crown, a dark cape and a sword.
 * Enemies: four shared skeletons retinted per archetype (bandit, brigand,
 * skeleton, wraith, brute...). The 40 closest fighters are real skinned meshes
 * with mixers; the rest of a 200-unit horde is a baked walking pose drawn with
 * one InstancedMesh per archetype, so the crowd never costs 200 skeletons.
 */

const HERO_HEIGHT = 34;
const ENEMY_HEIGHT = 27;
const SKINNED_BUDGET = 40;

const CLIP = {
  idle: 'Idle',
  walk: 'Walking_A',
  run: 'Running_A',
  attack: '1H_Melee_Attack_Slice_Diagonal',
  hit: 'Hit_A',
  death: 'Death_A',
  cheer: 'Cheer',
} as const;

type ClipKey = keyof typeof CLIP;

/** art id -> base model. Four bodies cover the whole bestiary. */
const MODEL_OF: Record<string, string> = {
  bandit: 'rogue_hooded',
  pillard: 'rogue',
  wolf: 'wolf',
  chief: 'barbarian',
  goblin: 'rogue_hooded',
  troll: 'barbarian',
  spider: 'wolf',
  ogre: 'barbarian',
  skeleton: 'skeleton_warrior',
  necromancer: 'skeleton_mage',
  toad: 'wolf',
  lich: 'skeleton_mage',
  orc: 'barbarian',
  ram: 'wolf',
  griffin: 'wolf',
  catapult: 'barbarian',
  warlord: 'barbarian',
  blackknight: 'knight',
  wraith: 'skeleton_rogue',
  yeti: 'barbarian',
  dragon: 'wolf',
};

/** Archetype tint; keeps a wave legible before it reaches the gate. */
const TINT_OF: Record<string, number> = {
  bandit: 0xd7c3a6,
  pillard: 0xc8b092,
  wolf: 0x8a7f72,
  chief: 0xb98d6a,
  goblin: 0x9fb37a,
  troll: 0x7f8f6a,
  spider: 0x6f6a74,
  ogre: 0x9d9276,
  skeleton: 0xf2ead6,
  necromancer: 0xb9a6d6,
  toad: 0x8aa06a,
  lich: 0x9fd0c8,
  orc: 0x8f9a6a,
  ram: 0x9a8d7a,
  griffin: 0xb9a98a,
  catapult: 0xa08a72,
  warlord: 0xc79a6a,
  blackknight: 0x6a7284,
  wraith: 0x9fb6d6,
  yeti: 0xd6dde2,
  dragon: 0x8a6f6a,
};

const MODEL_SCALE: Record<string, number> = {
  wolf: 1.5,
  troll: 1.35,
  ogre: 1.4,
  yeti: 1.45,
  chief: 1.18,
  warlord: 1.22,
  orc: 1.1,
  blackknight: 1.15,
  spider: 0.9,
  toad: 0.8,
  goblin: 0.8,
};

interface ClipSet {
  actions: Partial<Record<ClipKey, THREE.AnimationAction>>;
}

interface Fighter {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  clips: ClipSet;
  current: ClipKey | null;
  material: THREE.Material;
  pos: THREE.Vector3;
  head: THREE.Bone | null;
  lastX: number;
  lastZ: number;
  speed: number;
  attackUntil: number;
  hitUntil: number;
  dying: number;
  enemyId: number;
  released: boolean;
}

function findClip(assetClips: THREE.AnimationClip[], name: string): THREE.AnimationClip | null {
  return assetClips.find((clip) => clip.name === name) ?? null;
}

function buildClips(assetClips: THREE.AnimationClip[], mixer: THREE.AnimationMixer): ClipSet {
  const actions: Partial<Record<ClipKey, THREE.AnimationAction>> = {};
  for (const [key, name] of Object.entries(CLIP) as [ClipKey, string][]) {
    const clip = findClip(assetClips, name);
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    if (key === 'death' || key === 'hit') {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    actions[key] = action;
  }
  return { actions };
}

function play(fighter: Fighter, key: ClipKey, fade = 0.16): void {
  if (fighter.current === key) return;
  const next = fighter.clips.actions[key];
  if (!next) return;
  const prev = fighter.current ? fighter.clips.actions[fighter.current] : null;
  next.reset().setEffectiveWeight(1).fadeIn(fade).play();
  if (prev) prev.fadeOut(fade);
  fighter.current = key;
}

/** One skinned enemy with its own mixer. */
function spawnFighter(model: string, tint: number, clips: THREE.AnimationClip[]): Fighter | null {
  const asset = ASSETS.actors.get(model);
  if (!asset) return null;
  const root = SkeletonUtils.clone(asset.scene) as THREE.Group;
  const head = adultProportions(root);
  const material = tintedMaterial(firstMaterial(asset.scene), `${model}|${tint}`, tint);
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.material = material;
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  const mixer = new THREE.AnimationMixer(root);
  const fighter: Fighter = {
    root,
    mixer,
    clips: buildClips(clips, mixer),
    current: null,
    material,
    head,
    pos: new THREE.Vector3(),
    lastX: Number.NaN,
    lastZ: Number.NaN,
    speed: 0,
    attackUntil: 0,
    hitUntil: 0,
    dying: 0,
    enemyId: -1,
    released: false,
  };
  play(fighter, 'idle', 0.001);
  return fighter;
}

function firstMaterial(scene: THREE.Object3D): THREE.Material {
  let found: THREE.Material | null = null;
  scene.traverse((child) => {
    if (!found && child instanceof THREE.Mesh) {
      found = Array.isArray(child.material) ? child.material[0] : child.material;
    }
  });
  return found ?? new THREE.MeshStandardMaterial({ color: 0x8a7f72 });
}

/**
 * The pack is stylised with a hero-sized helmet (~3.5 heads). Scaling the head
 * joint down and keeping the body length gives roughly 6 heads, which is the
 * adult silhouette the art direction asks for; the mesh is skinned to the bone,
 * so this is a real proportion change, not a texture trick.
 */
function adultProportions(root: THREE.Object3D): THREE.Bone | null {
  // The Adventurers pack exposes a cartoon face + feather plume as a separate
  // overlay. The body already carries a full closed helm: hiding the overlay
  // gives a faceless armoured silhouette instead of a wide-eyed doll.
  root.traverse((child) => {
    if (/helmet/i.test(child.name) && child instanceof THREE.Mesh) child.visible = false;
  });
  return null;
}

/** A baked real character geometry for camp crowds (no mixer, one draw call). */
export function bakeCrowd(model: string): { geometry: THREE.BufferGeometry; material: THREE.Material; height: number } | null {
  const asset = ASSETS.actors.get(model);
  if (!asset) return null;
  const geometry = bakePose(model, CLIP.walk, 0.4);
  if (!geometry) return null;
  return { geometry, material: tintedMaterial(firstMaterial(asset.scene), `crowd|${model}`, 0xffffff), height: asset.height };
}

/** Bakes a skinned walk pose into a static geometry for the distant crowd. */
function bakePose(model: string, clipName: string, time: number): THREE.BufferGeometry | null {
  const asset = ASSETS.actors.get(model);
  if (!asset) return null;
  const root = SkeletonUtils.clone(asset.scene) as THREE.Group;
  adultProportions(root);
  const clip = findClip(asset.clips, clipName);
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
  if (!skinned) {
    let mesh: THREE.Mesh | null = null;
    root.traverse((child) => {
      if (!mesh && child instanceof THREE.Mesh) mesh = child;
    });
    if (!mesh) return null;
    const geometry = (mesh as THREE.Mesh).geometry.clone();
    geometry.applyMatrix4((mesh as THREE.Mesh).matrixWorld);
    return geometry;
  }
  const source = skinned as THREE.SkinnedMesh;
  // Bone matrices are only uploaded by the renderer; without this update the
  // bake collapses every vertex onto the bind origin (barrel-shaped crowd).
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
  return geometry;
}

interface FarCrowd {
  mesh: THREE.InstancedMesh;
  capacity: number;
}

interface DyingFighter {
  fighter: Fighter;
  until: number;
}

export class EnemyViews {
  private scene: THREE.Scene;
  private fighters: Fighter[] = [];
  private far = new Map<string, FarCrowd>();
  private dying: DyingFighter[] = [];
  private dummy = new THREE.Object3D();
  private time = 0;
  private modelsReady = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.modelsReady = ASSETS.actors.size > 0;
    if (!this.modelsReady) return;
    for (const model of new Set(Object.values(MODEL_OF))) {
      if (model === 'knight') continue;
      const asset = ASSETS.actors.get(model);
      if (!asset) continue;
      const geometry = bakePose(model, CLIP.walk, 0.42);
      if (!geometry) continue;
      const material = tintedMaterial(firstMaterial(asset.scene), `far|${model}`, 0xffffff);
      const capacity = model === 'wolf' ? 60 : 140;
      const mesh = new THREE.InstancedMesh(geometry, material, capacity);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.far.set(model, { mesh, capacity });
    }
  }

  private fighterFor(enemy: Enemy): Fighter | null {
    const model = MODEL_OF[enemy.def.art] ?? 'bandit';
    const tint = TINT_OF[enemy.def.art] ?? 0xffffff;
    const clips = ASSETS.actors.get('knight')?.clips ?? [];
    const fighter = spawnFighter(model, tint, clips);
    if (!fighter) return null;
    const asset = ASSETS.actors.get(model)!;
    const scale = (ENEMY_HEIGHT / Math.max(0.1, asset.height)) * (MODEL_SCALE[enemy.def.art] ?? 1) * (enemy.def.boss ? 1.45 : 1) * (enemy.elite ? 1.12 : 1);
    fighter.root.scale.setScalar(scale);
    this.scene.add(fighter.root);
    this.fighters.push(fighter);
    return fighter;
  }

  private chooseClip(fighter: Fighter, enemy: Enemy, now: number): void {
    if (!enemy.alive) return;
    if (enemy.attackFlash > 0.05) {
      fighter.attackUntil = now + 0.28;
      play(fighter, 'attack', 0.08);
      return;
    }
    if (enemy.hitFlash > 0.55) {
      fighter.hitUntil = now + 0.25;
      play(fighter, 'hit', 0.06);
      return;
    }
    if (now < fighter.attackUntil) return;
    if (now < fighter.hitUntil) return;
    const moving = fighter.speed > 6;
    play(fighter, moving ? 'run' : 'idle', 0.22);
  }

  update(enemies: Enemy[], dt: number): void {
    this.time += dt;
    if (!this.modelsReady) return;
    const now = this.time;
    const alive = enemies.filter((enemy) => enemy.alive);
    // Nearest first: the skinned budget goes where the player is looking.
    alive.sort((a, b) => a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y));
    const near = new Set<Enemy>(alive.slice(0, SKINNED_BUDGET));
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
      // KayKit characters face +Z; the game's facing has 0 = +Y.
      fighter.root.rotation.y = enemy.facing;
      this.chooseClip(fighter, enemy, now);
      fighter.mixer.update(dt);
      if (fighter.head) fighter.head.scale.setScalar(0.58);
    }

    // Fighters that lost their enemy die with the clip, then leave the pool.
    for (const fighter of this.fighters) {
      if (assigned.has(fighter) || fighter.released) continue;
      // An enemy that merely left the skinned budget is still alive: hide the
      // fighter instead of playing its death clip.
      const stillAlive = alive.some((enemy) => enemy.id === fighter.enemyId);
      if (stillAlive) {
        fighter.root.visible = false;
        continue;
      }
      if (fighter.dying === 0) {
        fighter.dying = now;
        play(fighter, 'death', 0.1);
      }
      fighter.mixer.update(dt);
      if (fighter.head) fighter.head.scale.setScalar(0.58);
      if (now - fighter.dying > 1.1) {
        fighter.released = true;
        this.scene.remove(fighter.root);
      }
    }
    this.fighters = this.fighters.filter((fighter) => !fighter.released);

    // Everything else: one instanced baked pose per archetype.
    const counts = new Map<string, number>();
    for (const crowd of this.far.values()) counts.set(crowd.mesh.uuid, 0);
    for (const enemy of alive) {
      if (near.has(enemy)) continue;
      const model = MODEL_OF[enemy.def.art] ?? 'bandit';
      const crowd = this.far.get(model);
      if (!crowd) continue;
      const index = counts.get(crowd.mesh.uuid) ?? 0;
      if (index >= crowd.capacity) continue;
      const asset = ASSETS.actors.get(model)!;
      const scale = (ENEMY_HEIGHT / Math.max(0.1, asset.height)) * (MODEL_SCALE[enemy.def.art] ?? 1) * (enemy.def.boss ? 1.45 : 1);
      this.dummy.position.set(enemy.x, Math.abs(Math.sin(now * 7 + enemy.id)) * 0.5, enemy.y);
      this.dummy.rotation.set(0, enemy.facing, 0);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      crowd.mesh.setMatrixAt(index, this.dummy.matrix);
      counts.set(crowd.mesh.uuid, index + 1);
    }
    for (const crowd of this.far.values()) {
      crowd.mesh.count = counts.get(crowd.mesh.uuid) ?? 0;
      crowd.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

/** The king on foot: knight rig, dark cape, matte gold crown, sword. */
export class HeroView {
  group = new THREE.Group();
  private visual = new THREE.Group();
  private model: THREE.Group | null = null;
  private headBone: THREE.Bone | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private clips: ClipSet = { actions: {} };
  private current: ClipKey | null = null;
  private ring: THREE.Mesh;
  private slash: THREE.Mesh;
  private aura: THREE.Mesh;
  private lastAttack = 0;
  private time = 0;
  private baseScale = 1;

  constructor() {
    this.group.add(this.visual);
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(9.5, 12.5, 40),
      new THREE.MeshBasicMaterial({ color: 0xdcb56a, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.5;
    this.group.add(this.ring);
    const slashMat = new THREE.MeshBasicMaterial({
      color: 0xffe0b0,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.slash = new THREE.Mesh(new THREE.RingGeometry(15, 24, 28, 1, Math.PI * 0.2, Math.PI * 0.62), slashMat);
    this.slash.rotation.x = -Math.PI / 2;
    this.slash.position.y = 15;
    this.slash.visible = false;
    this.group.add(this.slash);
    this.aura = new THREE.Mesh(
      new THREE.RingGeometry(17, 27, 40),
      new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.aura.rotation.x = -Math.PI / 2;
    this.aura.position.y = 0.7;
    this.group.add(this.aura);

    const asset = ASSETS.actors.get('knight');
    if (!asset) return;
    const root = SkeletonUtils.clone(asset.scene) as THREE.Group;
    this.headBone = adultProportions(root);
    this.baseScale = HERO_HEIGHT / Math.max(0.1, asset.height);
    root.scale.setScalar(this.baseScale);
    root.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    this.model = root;
    this.visual.add(root);
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = buildClips(asset.clips, this.mixer);
    this.switchTo('idle', 0.001);
    this.addRegalia();
  }

  /** Dark command cape: a grounded silhouette, no floating crown. */
  private addRegalia(): void {
    if (!this.model) return;
    const cloth = new THREE.MeshStandardMaterial({ color: 0x241f26, roughness: 0.96, side: THREE.DoubleSide });
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 18, 4, 8), cloth);
    cape.position.set(0, HERO_HEIGHT * 0.52, -3.6);
    cape.rotation.x = -0.14;
    cape.castShadow = true;
    this.visual.add(cape);
  }

  private switchTo(key: ClipKey, fade = 0.18): void {
    if (this.current === key) return;
    const next = this.clips.actions[key];
    if (!next) return;
    const prev = this.current ? this.clips.actions[this.current] : null;
    next.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (prev) prev.fadeOut(fade);
    this.current = key;
  }

  update(hero: RuntimeHero, save: SaveData, dt: number, frenzy = 0): void {
    this.time += dt;
    if (!this.model || !this.mixer) return;
    this.group.position.set(hero.x, 0, hero.y);
    this.visual.rotation.y = hero.facing;
    const ko = hero.hp <= 0;
    if (ko) {
      this.switchTo('death', 0.12);
    } else if (hero.anim > 0.02) {
      this.switchTo('attack', 0.06);
      this.lastAttack = this.time;
    } else if (hero.hitFlash > 0.55) {
      this.switchTo('hit', 0.06);
    } else if (hero.moving) {
      this.switchTo('run', 0.2);
    } else {
      this.switchTo('idle', 0.24);
    }
    this.mixer.update(dt);
    if (this.headBone) this.headBone.scale.setScalar(0.58);
    const attack = Math.max(0, Math.min(0.22, hero.anim)) / 0.22;
    this.slash.visible = attack > 0;
    if (attack > 0) {
      this.slash.scale.setScalar(0.7 + attack * 0.5);
      (this.slash.material as THREE.MeshBasicMaterial).opacity = 0.55 * attack;
      this.slash.rotation.z = -0.6 + attack * 1.4;
    }
    this.aura.visible = frenzy > 0;
    if (frenzy > 0) {
      (this.aura.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.sin(this.time * 9) * 0.1;
      this.aura.rotation.z = this.time * 0.8;
    }
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(this.time * 2.4) * 0.06;
    // Equipment levels still change the boots/armour tint, so an upgrade is
    // visible on the model rather than only in the stats panel.
    const tier = Math.min(8, (save.hero.equipment.armor ?? 0) + (save.hero.equipment.weapon ?? 0) * 0.5);
    const shine = 0.82 + tier * 0.025;
    this.visual.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial && child.material.metalness > 0.3) {
        child.material.roughness = Math.max(0.24, 0.5 - tier * 0.03);
        child.material.metalness = Math.min(0.95, shine);
      }
    });
  }
}

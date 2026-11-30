import * as THREE from 'three';
import type { Enemy, RuntimeHero, SaveData } from '../../types';
import { HEROES } from '../../data/heroes';
import { GeoBuilder, MAT, markShadows } from './materials';

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Visible hero equipment, one silhouette per tier. */
export class HeroView {
  group = new THREE.Group();
  private visual = new THREE.Group();
  private body = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private legL = new THREE.Group();
  private legR = new THREE.Group();
  private head = new THREE.Group();
  private weaponPivot = new THREE.Group();
  private slash: THREE.Mesh;
  private cape: THREE.Mesh | null = null;
  private mount: THREE.Group | null = null;
  private key = '';
  private time = 0;
  private baseY = 0;

  constructor() {
    this.group.add(this.visual);
    this.visual.add(this.body);
    this.body.add(this.legL, this.legR, this.head, this.armL, this.armR);
    this.armR.add(this.weaponPivot);
    const ring = mesh(new THREE.RingGeometry(17, 22, 32), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.5;
    this.group.add(ring);
    const slashMat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    // A narrow blade trail, not a giant flat banana in front of the hero.
    this.slash = new THREE.Mesh(new THREE.RingGeometry(17, 25, 28, 1, Math.PI * 0.16, Math.PI * 0.76), slashMat);
    this.slash.rotation.x = -Math.PI / 2;
    this.slash.position.y = 24;
    this.slash.visible = false;
    this.group.add(this.slash);
    markShadows(this.group);
    this.slash.castShadow = false;
    this.slash.receiveShadow = false;
  }

  private disposeVisual(): void {
    this.visual.clear();
    this.mount = null;
    this.cape = null;
    this.body.clear();
    this.body.add(this.legL, this.legR, this.head, this.armL, this.armR);
    this.armL.clear();
    this.armR.clear();
    this.armR.add(this.weaponPivot);
    this.weaponPivot.clear();
    this.legL.clear();
    this.legR.clear();
    this.head.clear();
  }

  private makeWeapon(tier: number, heroId: string): void {
    const weapon = new THREE.Group();
    if (heroId === 'archer') {
      const wood = new THREE.MeshStandardMaterial({ color: 0x5d3e23, roughness: 0.7 });
      const string = new THREE.MeshBasicMaterial({ color: 0xe9dfc0 });
      const grip = mesh(new THREE.CylinderGeometry(0.9, 1.1, 30, 8), wood);
      grip.rotation.x = Math.PI / 2.2;
      const arc = mesh(new THREE.TorusGeometry(14, 1.1, 6, 16, Math.PI), wood);
      arc.rotation.y = Math.PI / 2;
      const stringMesh = mesh(new THREE.CylinderGeometry(0.25, 0.25, 28, 4), string);
      stringMesh.position.y = -1;
      stringMesh.rotation.x = Math.PI / 2;
      weapon.add(arc, grip, stringMesh);
      weapon.rotation.z = -0.15;
    } else if (heroId === 'mage') {
      const staff = mesh(new THREE.CylinderGeometry(1.1, 1.6, 42, 8), MAT.woodDark);
      staff.position.y = 14;
      const orb = mesh(new THREE.IcosahedronGeometry(4.4 + tier * 0.25, 1), new THREE.MeshStandardMaterial({
        color: 0x9fe3ff,
        emissive: 0x4fc7ff,
        emissiveIntensity: 2.2,
        roughness: 0.2,
      }));
      orb.position.y = 36;
      const ring = mesh(new THREE.TorusGeometry(7, 0.5, 4, 16), MAT.gold);
      ring.position.y = 36;
      ring.rotation.x = Math.PI / 2;
      weapon.add(staff, orb, ring);
      weapon.rotation.z = 0.12;
    } else if (tier <= 1) {
      const club = mesh(new THREE.CylinderGeometry(2.4, 1.4, 28, 7), MAT.woodDark);
      club.position.y = 12;
      weapon.add(club);
    } else if (tier === 2 || tier === 3) {
      const blade = mesh(new THREE.BoxGeometry(2.6, 27 + tier * 2, 1.1), MAT.metal);
      blade.position.y = 17;
      const guard = mesh(new THREE.BoxGeometry(9, 1.8, 2), MAT.ironDark);
      guard.position.y = 5;
      const grip = mesh(new THREE.CylinderGeometry(1.1, 1.2, 7, 6), MAT.woodDark);
      grip.position.y = 1;
      weapon.add(blade, guard, grip);
      if (tier === 3) {
        const gem = mesh(new THREE.OctahedronGeometry(2, 0), MAT.gold);
        gem.position.set(0, 4, 0);
        weapon.add(gem);
      }
    } else if (tier === 4) {
      const shaft = mesh(new THREE.CylinderGeometry(1.4, 1.6, 34, 7), MAT.woodDark);
      shaft.position.y = 15;
      const head = mesh(new THREE.BoxGeometry(15, 9, 2), MAT.metal);
      head.position.set(5, 31, 0);
      const spike = mesh(new THREE.ConeGeometry(2.2, 9, 4), MAT.ironDark);
      spike.position.set(12, 31, 0);
      spike.rotation.z = -Math.PI / 2;
      weapon.add(shaft, head, spike);
    } else if (tier === 5) {
      const shaft = mesh(new THREE.CylinderGeometry(1.6, 1.8, 30, 7), MAT.woodDark);
      shaft.position.y = 14;
      const head = mesh(new THREE.BoxGeometry(13, 12, 5), MAT.ironDark);
      head.position.y = 30;
      const gold = mesh(new THREE.BoxGeometry(15, 3, 6), MAT.gold);
      gold.position.y = 35;
      weapon.add(shaft, head, gold);
    } else {
      const blade = mesh(new THREE.BoxGeometry(3.4, 38, 1.2), new THREE.MeshStandardMaterial({
        color: tier >= 7 ? 0xffe08a : 0xcadfff,
        emissive: tier >= 7 ? 0x9b6a18 : 0x2b6f8f,
        emissiveIntensity: tier >= 7 ? 1.2 : 0.8,
        metalness: 0.85,
        roughness: 0.24,
      }));
      blade.position.y = 21;
      const guard = mesh(new THREE.BoxGeometry(14, 2.4, 3), MAT.gold);
      guard.position.y = 5;
      const grip = mesh(new THREE.CylinderGeometry(1.1, 1.3, 8, 8), MAT.woodDark);
      grip.position.y = 0;
      const pommel = mesh(new THREE.SphereGeometry(2.1, 8, 6), MAT.gold);
      pommel.position.y = -4;
      weapon.add(blade, guard, grip, pommel);
      if (tier >= 8) {
        const aura = mesh(new THREE.TorusGeometry(6, 0.4, 4, 18), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.7 }));
        aura.position.y = 18;
        aura.rotation.x = Math.PI / 2;
        weapon.add(aura);
      }
    }
    weapon.rotation.z = 0.2;
    this.weaponPivot.add(weapon);
  }

  private rebuild(hero: RuntimeHero, save: SaveData): void {
    this.disposeVisual();
    const def = HEROES[hero.id];
    const eq = save.hero.equipment;
    const armorTier = Math.max(1, eq.armor ?? 1);
    const helmTier = Math.max(1, eq.helm ?? 1);
    const weaponTier = Math.max(1, eq.weapon ?? 1);
    const offTier = Math.max(0, eq.offhand ?? 0);
    const mountTier = Math.max(0, eq.mount ?? 0);
    this.key = `${hero.id}|${armorTier}|${helmTier}|${weaponTier}|${offTier}|${mountTier}|${save.prestige.activeSkin ?? ''}`;
    const armorColors = [0x6e5238, 0x8b6c47, 0x8f9298, 0x9ba1a6, 0x8c939b, 0xbabdc1, 0xd4c59a, 0xd9c477];
    const armor = new THREE.MeshStandardMaterial({
      color: armorColors[Math.min(7, armorTier - 1)],
      roughness: armorTier >= 4 ? 0.42 : 0.75,
      metalness: armorTier >= 3 ? 0.48 : 0.08,
    });
    const trim = new THREE.MeshStandardMaterial({ color: armorTier >= 7 ? 0xe6bd52 : 0x3d2c1f, roughness: 0.55, metalness: armorTier >= 7 ? 0.7 : 0.1 });
    const cloth = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.9 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xc5926c, roughness: 0.85 });

    if (mountTier > 1) {
      this.mount = new THREE.Group();
      const horseColor = mountTier >= 6 ? 0x2d2724 : mountTier >= 4 ? 0x5d4030 : 0x8c6649;
      const horse = new THREE.MeshStandardMaterial({ color: horseColor, roughness: 0.92 });
      const body = mesh(new THREE.CapsuleGeometry(6.4, 22, 5, 10), horse);
      body.rotation.z = Math.PI / 2;
      body.position.y = 13;
      const neck = mesh(new THREE.CylinderGeometry(3.8, 5.3, 17, 8), horse);
      neck.position.set(13, 20, 0);
      neck.rotation.z = -0.5;
      const head = mesh(new THREE.BoxGeometry(8, 6, 5.4), horse);
      head.position.set(20, 27, 0);
      const mane = mesh(new THREE.BoxGeometry(3, 9, 3.2), new THREE.MeshStandardMaterial({ color: 0x211a16, roughness: 1 }));
      mane.position.set(10, 18, 0);
      this.mount.add(body, neck, head, mane);
      for (const x of [-7, 8]) for (const z of [-4, 4]) {
        const leg = mesh(new THREE.CylinderGeometry(1.4, 1.2, 14, 6), horse);
        leg.position.set(x, 6, z);
        this.mount.add(leg);
      }
      if (mountTier >= 5) {
        const caparison = mesh(new THREE.BoxGeometry(22, 1, 11), new THREE.MeshStandardMaterial({ color: 0x6d2f2d, roughness: 0.9 }));
        caparison.position.set(0, 17, 0);
        this.mount.add(caparison);
      }
      if (mountTier >= 7) {
        const armorPlate = mesh(new THREE.BoxGeometry(16, 5, 7), MAT.metal);
        armorPlate.position.set(16, 24, 0);
        this.mount.add(armorPlate);
      }
      this.visual.add(this.mount);
      this.baseY = 18;
    } else {
      this.baseY = 0;
    }
    this.visual.position.y = this.baseY;
    if (save.prestige.activeSkin) {
      const skinColors: Record<string, number> = { azure: 0x2e6f9e, crimson: 0x9a2f38, gold: 0xd0a23e, jade: 0x3d7b5a, obsidian: 0x33343b, ivory: 0xe0d6bd };
      cloth.color.setHex(skinColors[save.prestige.activeSkin] ?? def.color);
    }

    const torso = mesh(new THREE.CapsuleGeometry(7.2, 15, 5, 10), armor);
    torso.position.y = 25;
    this.body.add(torso);
    if (armorTier >= 5) {
      for (const x of [-8, 8]) {
        const pad = mesh(new THREE.SphereGeometry(5.2, 8, 6), armor);
        pad.scale.set(1.2, 0.7, 1);
        pad.position.set(x, 32, 0);
        this.body.add(pad);
      }
      const belt = mesh(new THREE.BoxGeometry(15, 2.2, 3), trim);
      belt.position.y = 19;
      this.body.add(belt);
    }
    if (armorTier >= 2) {
      const skirt = mesh(new THREE.CylinderGeometry(7.3, 10, 10, 8), cloth);
      skirt.position.y = 14;
      this.body.add(skirt);
    }
    const head = mesh(new THREE.SphereGeometry(6.4, 12, 9), skin);
    head.position.y = 40;
    this.head.add(head);
    if (helmTier === 1) {
      const hood = mesh(new THREE.ConeGeometry(8.4, 9, 10), cloth);
      hood.position.y = 45;
      this.head.add(hood);
    } else if (helmTier === 2) {
      const cap = mesh(new THREE.SphereGeometry(7, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x62462f, roughness: 0.8 }));
      cap.position.y = 43;
      this.head.add(cap);
    } else {
      const metal = new THREE.MeshStandardMaterial({ color: helmTier >= 7 ? 0xd7ad4c : 0x8d969d, metalness: 0.7, roughness: 0.34 });
      const helm = mesh(new THREE.SphereGeometry(7.6, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.72), metal);
      helm.position.y = 42;
      this.head.add(helm);
      const visor = mesh(new THREE.BoxGeometry(8, 2.4, 2), MAT.ironDark);
      visor.position.set(0, 41, 5.8);
      this.head.add(visor);
      if (helmTier >= 4) {
        for (const x of [-6.5, 6.5]) {
          const horn = mesh(new THREE.ConeGeometry(1.5, 10, 6), MAT.bone);
          horn.position.set(x, 48, 0);
          horn.rotation.z = x > 0 ? -0.5 : 0.5;
          this.head.add(horn);
        }
      }
      if (helmTier >= 6) {
        const crest = mesh(new THREE.BoxGeometry(2, 8, 12), new THREE.MeshStandardMaterial({ color: 0x8e2f2d, roughness: 0.9 }));
        crest.position.y = 49;
        this.head.add(crest);
      }
      if (helmTier >= 8) {
        const crown = mesh(new THREE.CylinderGeometry(7.8, 7.2, 3.4, 10, 1, true), MAT.gold);
        crown.position.y = 48;
        this.head.add(crown);
        for (let i = 0; i < 5; i++) {
          const spike = mesh(new THREE.ConeGeometry(1.1, 5, 4), MAT.gold);
          spike.position.set(Math.cos((i / 5) * Math.PI * 2) * 6.8, 52, Math.sin((i / 5) * Math.PI * 2) * 6.8);
          this.head.add(spike);
        }
      }
    }

    const armMat = armor;
    const upperL = mesh(new THREE.CapsuleGeometry(2.5, 10, 3, 6), armMat);
    upperL.position.y = -8;
    this.armL.position.set(-9, 30, 0);
    this.armL.add(upperL);
    const handL = mesh(new THREE.SphereGeometry(2.2, 7, 5), skin);
    handL.position.y = -14;
    this.armL.add(handL);
    const upperR = mesh(new THREE.CapsuleGeometry(2.6, 10, 3, 6), armMat);
    upperR.position.y = -8;
    this.armR.position.set(9, 30, 0);
    this.armR.add(upperR);
    const handR = mesh(new THREE.SphereGeometry(2.2, 7, 5), skin);
    handR.position.y = -14;
    this.armR.add(handR);
    this.weaponPivot.position.set(0, -15, 0);
    this.makeWeapon(weaponTier, hero.id);

    if (hero.id === 'archer') {
      const quiver = mesh(new THREE.CylinderGeometry(2.2, 2.4, 14, 7), new THREE.MeshStandardMaterial({ color: 0x513720, roughness: 0.9 }));
      quiver.position.set(-3, 31, -7);
      quiver.rotation.z = 0.25;
      this.body.add(quiver);
    }
    if (hero.id !== 'archer') {
      if (offTier >= 2) {
        const shieldMat = new THREE.MeshStandardMaterial({
          color: offTier >= 6 ? 0xd1a540 : 0x415d76,
          roughness: 0.48,
          metalness: 0.35,
        });
        const shield = new THREE.Group();
        const face = mesh(new THREE.CylinderGeometry(7.5, 7.5, 1.2, 12), shieldMat);
        face.rotation.x = Math.PI / 2;
        const boss = mesh(new THREE.SphereGeometry(2.3, 8, 6), MAT.gold);
        boss.position.z = 1;
        shield.add(face, boss);
        shield.position.set(-11, 7, 4);
        shield.rotation.y = 0.2;
        this.armL.add(shield);
        shield.position.y = -11;
      }
    }
    const legs = new THREE.MeshStandardMaterial({ color: 0x4b4037, roughness: 0.9 });
    for (const arm of [this.legL, this.legR]) {
      const leg = mesh(new THREE.CapsuleGeometry(2.6, 13, 3, 6), legs);
      leg.position.y = -7;
      arm.add(leg);
      const boot = mesh(new THREE.BoxGeometry(4.4, 3, 6), MAT.ironDark);
      boot.position.set(0, -14, 1.2);
      arm.add(boot);
    }
    this.legL.position.set(-4, 15, 0);
    this.legR.position.set(4, 15, 0);

    if (armorTier >= 3) {
      const cape = mesh(new THREE.PlaneGeometry(17, 25, 2, 2), new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.95, side: THREE.DoubleSide }));
      cape.position.set(0, 25, -6.5);
      cape.rotation.x = -0.08;
      this.cape = cape;
      this.body.add(cape);
    }
    this.visual.scale.setScalar(hero.id === 'knight' ? 1.24 : hero.id === 'mage' ? 1.18 : 1.27);
    this.visual.add(this.body);
    markShadows(this.visual);
  }

  update(hero: RuntimeHero, save: SaveData, dt: number): void {
    const key = `${hero.id}|${save.hero.equipment.armor}|${save.hero.equipment.helm}|${save.hero.equipment.weapon}|${save.hero.equipment.offhand}|${save.hero.equipment.mount}|${save.prestige.activeSkin ?? ''}`;
    if (key !== this.key) this.rebuild(hero, save);
    this.time += dt;
    this.group.position.set(hero.x, 0, hero.y);
    const speed = hero.moving ? 1 : 0.18;
    const walk = this.time * (hero.moving ? 11 : 2);
    this.legL.rotation.x = Math.sin(walk) * 0.58 * speed;
    this.legR.rotation.x = -Math.sin(walk) * 0.58 * speed;
    this.armL.rotation.x = -Math.sin(walk) * 0.35 * speed;
    this.animAttack(hero, walk);
    if (this.cape) this.cape.rotation.x = -0.08 + Math.min(0.22, speed * 0.12) + Math.sin(walk * 0.5) * 0.03;
    if (this.mount) {
      this.mount.rotation.z = Math.sin(walk * 0.55) * 0.035 * speed;
      this.mount.position.y = Math.abs(Math.sin(walk * 0.55)) * 1.1 * speed;
    }
    this.body.position.y = hero.moving ? Math.abs(Math.sin(walk)) * 1.6 : Math.sin(this.time * 1.8) * 0.6;
    this.group.rotation.y = hero.dir > 0 ? 0.14 : -0.14;
    if (hero.hp <= 0) {
      this.visual.rotation.z += (-Math.PI / 2 - this.visual.rotation.z) * Math.min(1, dt * 5);
      this.visual.position.y += (-10 - this.visual.position.y) * Math.min(1, dt * 4);
    } else {
      this.visual.rotation.z += (0 - this.visual.rotation.z) * Math.min(1, dt * 8);
      this.visual.position.y += (this.baseY - this.visual.position.y) * Math.min(1, dt * 8);
    }
  }

  private animAttack(hero: RuntimeHero, walk: number): void {
    const attack = Math.max(0, Math.min(0.22, hero.anim)) / 0.22;
    const swing = attack > 0 ? Math.sin((1 - attack) * Math.PI) : 0;
    this.armR.rotation.x = -swing * 1.95;
    this.armR.rotation.z = 0.12 + swing * 0.5;
    this.weaponPivot.rotation.z = 0.2 + swing * 0.95;
    this.weaponPivot.rotation.x = swing * 0.18;
    this.armL.rotation.x = -Math.sin(walk) * 0.12 - swing * 0.2;
    // A bright arc follows the blade, and the whole torso leans into melee.
    const slashMat = this.slash.material as THREE.MeshBasicMaterial;
    slashMat.color.setHex(hero.id === 'archer' ? 0xffe0a0 : hero.id === 'mage' ? 0x9fe3ff : 0xffd166);
    slashMat.opacity = swing * 0.4;
    this.slash.visible = swing > 0.02;
    this.slash.scale.setScalar(0.85 + swing * 0.35);
    this.slash.rotation.z = (hero.dir > 0 ? -1 : 1) * (0.5 - swing * 1.6);
    this.body.rotation.x = swing * 0.14;
    this.visual.position.z = hero.dir > 0 ? swing * 2.5 : -swing * 2.5;
    if (!this.slash.visible) this.visual.position.z *= 0.8;
  }
}

interface EnemyArchetype {
  id: string;
  meshes: THREE.InstancedMesh[];
  capacity: number;
  last: Map<number, { x: number; z: number; scale: number; facing: number }>;
  dying: { x: number; z: number; scale: number; t: number; facing: number }[];
}

const dummy = new THREE.Object3D();

function enemyBuilder(art: string, color: number, accent: number, boss: boolean): GeoBuilder {
  const b = new GeoBuilder();
  const skin = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  const cloth = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).lerp(new THREE.Color(0x403029), 0.42).multiplyScalar(0.52),
    roughness: 0.95,
  });
  const metal = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.45, metalness: 0.55 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xd8d2bc, roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 0.9 });
  const eyes = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 2.2 });
  const skinShade = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.55), roughness: 0.92 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x2d2721, roughness: 0.96 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3726, roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x33383d, roughness: 0.48, metalness: 0.62 });
  /**
   * A hunched, armoured raider. The old body was a smooth capsule with two dot
   * eyes, which read as a toy at the game camera. This silhouette has a heavy
   * jaw, narrow eyes, shoulder spikes, a shield and a real axe so a crowd of
   * bandits still looks like a threat.
   */
  const humanoid = (h = 42, bulky = false, armored = true, hood = false): void => {
    const s = (bulky ? 1.3 : 1) * (h > 44 ? 1.06 : 1);
    const headY = 40 * s;
    const shoulderX = 9.6 * s;
    for (const side of [-1, 1]) {
      // Feet planted wide, bent legs: a fighter, not a standing pill.
      b.box(6.4 * s, 2.8 * s, 9 * s, dark, [side * 5.2 * s, 1.8 * s, 2.2 * s]);
      b.add(new THREE.ConeGeometry(1.5 * s, 4 * s, 5), bone, [side * 5.2 * s, 1.5 * s, 7.6 * s], [Math.PI / 2, 0, 0]);
      b.add(new THREE.CapsuleGeometry(2.3 * s, 7 * s, 4, 8), skinShade, [side * 5.2 * s, 13 * s, 0.8], [-0.22, 0, side * 0.08]);
      b.box(5.6 * s, 7 * s, 5.8 * s, leather, [side * 5.2 * s, 7.5 * s, 0.8], [0.08, 0, 0]);
      b.box(2.8 * s, 3.4 * s, 1.6 * s, iron, [side * 5.2 * s, 9.5 * s, 3.9 * s]);
      b.box(5.9 * s, 1.4 * s, 6.1 * s, cloth, [side * 5.2 * s, 5.8 * s, 0.8], [0.08, 0, 0]);
    }
    // Ragged skirt and a broad belt.
    b.cylinder(7 * s, 11 * s, 8 * s, cloth, [0, 17 * s, 0], 8);
    for (const x of [-6, -2, 2, 6]) {
      b.box(3.4 * s, (7 + Math.abs(x) * 0.3) * s, 1.8 * s, leather, [x * s, 13 * s, 7.2 * s], [0.12, 0, x > 0 ? 0.14 : -0.14]);
    }
    b.box(16 * s, 2.8 * s, 2.4 * s, leather, [0, 21 * s, 5.8 * s]);
    b.box(4 * s, 3.4 * s, 3 * s, metal, [0, 21 * s, 7.2 * s]);

    // Hunched torso with a visible leather chest harness.
    b.add(new THREE.CapsuleGeometry(8.6 * s, 13 * s, 5, 10), armored ? cloth : skin, [0, 28 * s, 1], [-0.1, 0, 0], [1.15, 1, 0.82]);
    if (armored) {
      b.box(13 * s, 11 * s, 2.2 * s, metal, [0, 29 * s, 6.1 * s], [-0.08, 0, 0]);
      b.box(3.2 * s, 12 * s, 1.6 * s, leather, [-4.8 * s, 29 * s, 7.6 * s], [0, 0, 0.38]);
      b.box(8 * s, 2.2 * s, 1.5 * s, iron, [4 * s, 32 * s, 7.5 * s], [0, 0, -0.32]);
      // Rear plate and spine spikes: the horde is often seen from behind as it
      // marches up the road, and a flat red back read as a pawn.
      b.box(11 * s, 9 * s, 1.8 * s, iron, [0, 29 * s, -6.4 * s], [0.06, 0, 0]);
      for (let i = 0; i < 3; i++) {
        b.add(new THREE.ConeGeometry(1.4 * s, 4.8 * s, 5), bone, [0, (25 + i * 4) * s, -8.2 * s], [-Math.PI / 2, 0, 0]);
      }
    } else {
      b.sphere(7.4 * s, skin, [0, 24 * s, 4.6 * s], [1.08, 0.82, 0.72]);
      b.box(12 * s, 2.2 * s, 1.8 * s, leather, [0, 31 * s, 6.8 * s], [0, 0, -0.15]);
    }

    // Broad shoulders with spikes, then long arms and clawed hands.
    for (const side of [-1, 1]) {
      b.add(new THREE.SphereGeometry(5.6 * s, 10, 8), armored ? iron : skinShade, [side * shoulderX, 34.5 * s, 1], undefined, [1.25, 0.82, 1]);
      b.add(new THREE.ConeGeometry(2.1 * s, 7 * s, 5), iron, [side * (shoulderX + 2.2 * s), 39 * s, 1.5], [0, 0, -side * 0.55]);
      b.add(new THREE.ConeGeometry(1.5 * s, 5 * s, 5), bone, [side * (shoulderX + 4.2 * s), 37 * s, 3], [0, 0, -side * 0.72]);
      b.add(new THREE.CapsuleGeometry(2.7 * s, 10 * s, 4, 8), armored ? cloth : skinShade, [side * 11 * s, 29 * s, 2], [0.1, 0, side * 0.28]);
      b.add(new THREE.CapsuleGeometry(2.2 * s, 8 * s, 4, 8), skin, [side * 12.2 * s, 22 * s, 5.2 * s], [-0.62, 0, side * 0.2]);
      b.sphere(3.2 * s, skinShade, [side * 12.2 * s, 17.5 * s, 7.2 * s], [1.1, 0.85, 1]);
      for (const claw of [-1, 0, 1]) {
        b.add(new THREE.ConeGeometry(0.7 * s, 3.6 * s, 4), bone, [side * (12.2 + claw * 1.5) * s, 15 * s, 7.2 * s], [1.15, 0, 0]);
      }
    }

    // Left arm carries a round shield; right hand a broad axe.
    b.add(new THREE.CylinderGeometry(7.4 * s, 7.4 * s, 1.4 * s, 16), leather, [-13.4 * s, 25 * s, 7.2 * s], [Math.PI / 2, 0, 0.12]);
    b.add(new THREE.TorusGeometry(7.2 * s, 0.7 * s, 4, 18), iron, [-13.4 * s, 25 * s, 8.1 * s], [0, 0, 0.12]);
    b.sphere(2.8 * s, metal, [-13.4 * s, 25 * s, 8.6 * s]);
    b.add(new THREE.CylinderGeometry(1.2 * s, 1.5 * s, 27 * s, 6), wood, [13.6 * s, 30 * s, 5], [0.1, 0, -0.18]);
    b.box(2.3 * s, 13 * s, 1.6 * s, iron, [17 * s, 41 * s, 5], [0, 0, -0.48]);
    b.box(9 * s, 2.8 * s, 1.8 * s, metal, [15.8 * s, 44 * s, 5], [0, 0, -0.18]);
    b.add(new THREE.ConeGeometry(1.7 * s, 6 * s, 5), iron, [14.2 * s, 48 * s, 5], [0, 0, Math.PI]);

    // Heavy jaw, narrow glowing eyes, tusks and a brow ridge.
    b.add(new THREE.DodecahedronGeometry(6.2 * s, 0), skin, [0, headY, 2.2 * s], [0, 0, 0], [1.04, 0.95, 0.9]);
    b.box(7.6 * s, 2.1 * s, 1.5 * s, skinShade, [0, headY + 2.2 * s, 7.2 * s], [0.16, 0, 0]);
    b.box(5.8 * s, 2.5 * s, 1.4 * s, dark, [0, headY - 3.2 * s, 7.8 * s]);
    for (const side of [-1, 1]) {
      b.box(2.2 * s, 0.95 * s, 0.8 * s, eyes, [side * 2.4 * s, headY + 0.6 * s, 8.0 * s], [0, 0, side * 0.13]);
      b.add(new THREE.ConeGeometry(1.1 * s, 4.4 * s, 5), bone, [side * 3.1 * s, headY - 1.2 * s, 8.4 * s], [-0.2, 0, side * 0.16]);
      b.add(new THREE.ConeGeometry(1.6 * s, 5 * s, 5), skinShade, [side * 6.2 * s, headY + 1.5 * s, 3.2 * s], [0, 0, side * 1.1]);
    }
    if (hood) {
      b.cone(9 * s, 13 * s, leather, [0, headY + 5.5 * s, 1.4 * s], 7);
      b.box(11 * s, 2.2 * s, 5 * s, leather, [0, headY - 2.8 * s, 2.8 * s], [0.1, 0, 0]);
      b.box(7 * s, 3 * s, 1 * s, dark, [0, headY - 3.1 * s, 7.4 * s], [0.12, 0, 0]);
    } else {
      b.add(new THREE.SphereGeometry(7 * s, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.64), iron, [0, headY + 2.2 * s, 1.6 * s], [0.06, 0, 0]);
      b.box(10 * s, 1.3 * s, 5 * s, iron, [0, headY + 0.4 * s, 4.2 * s]);
    }
    if (bulky) {
      b.add(new THREE.CapsuleGeometry(2.2 * s, 7 * s, 4, 7), bone, [-4 * s, headY + 8 * s, 1.2 * s], [0, 0, 0.38]);
      b.add(new THREE.CapsuleGeometry(2.2 * s, 7 * s, 4, 7), bone, [4 * s, headY + 8 * s, 1.2 * s], [0, 0, -0.38]);
      b.box(26 * s, 20 * s, 1.2 * s, cloth, [0, 27 * s, -6.4 * s], [0.08, 0, 0]);
    }
  };
  switch (art) {
    case 'bandit':
      humanoid(40, false, true, true);
      // A stolen soldier's belt and a loot sack break up the repeated horde.
      b.box(3.2, 7, 4, cloth, [10.8, 18, -7], [0, 0, 0.2]);
      b.add(new THREE.TorusGeometry(5.4, 0.5, 4, 12), metal, [0, 26, 8.3], [0, 0, 0.1]);
      break;
    case 'pillard':
      humanoid(38, false, false, true);
      b.box(4, 5, 3, leather, [-10, 18, 6], [0, 0, -0.2]);
      b.box(3, 4, 2.5, leather, [9, 17, 6], [0, 0, 0.2]);
      break;
    case 'goblin':
      humanoid(34, false, false, true);
      for (const side of [-1, 1]) {
        b.add(new THREE.ConeGeometry(2.6, 11, 5), skinShade, [side * 7.2, 40, 2], [0, 0, -side * 1.25]);
      }
      b.add(new THREE.TorusGeometry(8, 0.7, 4, 14, Math.PI), wood, [0, 32, -6], [0, Math.PI / 2, 0]);
      b.add(new THREE.CylinderGeometry(0.18, 0.18, 15, 3), bone, [0, 32, -6.5]);
      break;
    case 'orc':
      humanoid(44, true, true, false);
      for (const x of [-2.8, 0, 2.8]) b.add(new THREE.ConeGeometry(0.8, 5, 4), iron, [x, 48, 1]);
      b.box(4, 9, 3, leather, [0, 24, -8], [0.1, 0, 0]);
      break;
    case 'wolf':
      b.add(new THREE.CapsuleGeometry(6.5, 14, 5, 10), cloth, [0, 12, 0], [Math.PI / 2, 0, 0]);
      b.add(new THREE.SphereGeometry(6.5, 16, 12), skin, [0, 14, 14], undefined, [1, 1, 1.2]);
      b.add(new THREE.CapsuleGeometry(3.4, 5, 4, 8), skin, [0, 13, 21], [Math.PI / 2, 0, 0]);
      b.add(new THREE.BoxGeometry(2, 2, 1.2), eyes, [-2.2, 15, 25.5]);
      b.add(new THREE.BoxGeometry(2, 2, 1.2), eyes, [2.2, 15, 25.5]);
      b.add(new THREE.BoxGeometry(6, 1.5, 2), bone, [0, 10, 25]);
      for (const x of [-6, 6]) for (const z of [-7, 7]) b.add(new THREE.CapsuleGeometry(1.7, 9, 4, 6), dark, [x, 6, z]);
      b.add(new THREE.CapsuleGeometry(1.8, 12, 4, 6), skin, [0, 17, -18], [0.75, 0, 0]);
      break;
    case 'spider':
      b.add(new THREE.SphereGeometry(8, 16, 10), dark, [0, 11, 0], undefined, [1.1, 0.8, 1.3]);
      b.add(new THREE.SphereGeometry(4.4, 14, 10), skin, [0, 11, 10]);
      for (const x of [-3, 3]) b.add(new THREE.BoxGeometry(1.8, 1.8, 1.2), eyes, [x, 13, 13.5]);
      for (let i = 0; i < 4; i++) for (const side of [-1, 1]) {
        b.add(new THREE.CylinderGeometry(1.1, 1.3, 20, 6), dark, [side * (9 + i * 1.5), 8, -5 + i * 5], [0.7, side * 0.55, side * (0.45 + i * 0.1)]);
      }
      b.add(new THREE.SphereGeometry(4, 12, 8), cloth, [0, 14, -9], undefined, [0.8, 0.8, 1]);
      break;
    case 'toad':
      b.sphere(12, skin, [0, 10, 0], [1.1, 0.85, 1]);
      b.sphere(8, skin, [0, 13, 8], [1, 0.8, 1]);
      b.sphere(2, eyes, [-3, 15, 13]);
      b.sphere(2, eyes, [3, 15, 13]);
      for (const side of [-1, 1]) b.sphere(5, cloth, [side * 11, 5, -1], [0.8, 0.8, 1.3]);
      break;
    case 'catapult':
    case 'ram':
      b.box(30, 5, 17, dark, [0, 9, 0]);
      for (const x of [-11, 11]) for (const z of [-8, 8]) b.add(new THREE.CylinderGeometry(5, 5, 2, 10), dark, [x, 8, z], [Math.PI / 2, 0, 0]);
      b.box(4, 25, 4, metal, [-11, 18, 0]);
      b.box(4, 25, 4, metal, [11, 18, 0]);
      b.box(26, 3, 4, cloth, [0, 27, 0], [0, 0, art === 'catapult' ? -0.5 : 0.1]);
      if (art === 'ram') b.box(28, 8, 8, metal, [0, 18, 0]);
      else b.box(12, 8, 9, cloth, [-15, 23, 0]);
      break;
    case 'griffin':
      b.box(12, 10, 19, skin, [0, 18, 0]);
      b.sphere(5, skin, [0, 22, 12]);
      b.box(7, 2, 4, metal, [0, 21, 17]);
      for (const side of [-1, 1]) {
        b.box(22, 1.5, 9, cloth, [side * 13, 21, 0], [0, 0, side * 0.35]);
      }
      b.box(3, 13, 3, dark, [0, 8, -5]);
      b.box(2, 2, 10, skin, [0, 17, -14], [0.4, 0, 0]);
      break;
    case 'wraith':
      b.cylinder(8, 2, 26, new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.5, emissive: color, emissiveIntensity: 0.6 }), [0, 18, 0], 8);
      b.sphere(5.5, dark, [0, 34, 0]);
      b.box(2, 2, 1.2, eyes, [-2, 35, 5]);
      b.box(2, 2, 1.2, eyes, [2, 35, 5]);
      b.box(4, 2, 2, cloth, [0, 31, 3]);
      for (const side of [-1, 1]) b.box(2, 9, 2, dark, [side * 8, 11, 0], [0, 0, side * 0.2]);
      break;
    case 'dragon':
      b.box(20, 14, 30, skin, [0, 22, 0]);
      b.box(14, 10, 16, skin, [0, 28, 18], [0.25, 0, 0]);
      b.box(9, 6, 13, skin, [0, 30, 28]);
      for (const x of [-3, 3]) b.sphere(2, eyes, [x, 34, 32]);
      for (const side of [-1, 1]) {
        b.box(3, 24, 9, cloth, [side * 18, 31, 0], [0, 0, side * -0.7]);
        b.box(3, 16, 7, cloth, [side * 27, 37, 4], [0, 0, side * -0.4]);
      }
      for (const side of [-1, 1]) for (const z of [-10, 8]) b.box(5, 8, 5, dark, [side * 7, 10, z]);
      b.box(6, 5, 20, skin, [0, 20, -24], [0.2, 0, 0]);
      b.box(8, 3, 4, bone, [0, 40, 30]);
      break;
    case 'chief':
    case 'warlord':
      humanoid(48, true, true, false);
      b.box(3, 10, 3, bone, [-7, 50, 2], [0, 0, 0.42]);
      b.box(3, 10, 3, bone, [7, 50, 2], [0, 0, -0.42]);
      b.box(14, 2.5, 3, MAT.gold, [0, 48, 2]);
      b.box(22, 4, 2, metal, [0, 27, 8]);
      break;
    case 'ogre':
    case 'troll':
    case 'yeti':
      humanoid(46, true, false);
      b.box(3.5, 18, 3.5, wood, [12, 24, 2], [0, 0, 0.15]);
      b.box(5, 5, 5, skin, [12, 34, 2]);
      if (art === 'yeti') b.sphere(13, new THREE.MeshStandardMaterial({ color: 0xd6d8cf, roughness: 1 }), [0, 22, 0], [1.1, 1.1, 0.85]);
      break;
    case 'lich':
    case 'necromancer':
      humanoid(40, false, false, true);
      b.cone(6, 13, cloth, [0, 48, -1], 8);
      b.cylinder(1, 1.3, 44, dark, [-10, 20, 3], 5);
      b.sphere(3.4, eyes, [-10, 46, 3]);
      b.add(new THREE.TorusGeometry(7, 0.7, 4, 16), metal, [0, 40, 0], [Math.PI / 2, 0, 0]);
      break;
    case 'skeleton': {
      // No flesh under the bones: the old skeleton drew a complete humanoid
      // first, which made its ribcage look like a torn costume.
      for (const side of [-1, 1]) {
        b.cylinder(1.5, 2.1, 12, bone, [side * 4.4, 7, 0], 5);
        b.box(4.4, 2, 6.4, bone, [side * 4.4, 1.5, 1.2]);
        b.cylinder(1.2, 1.4, 10, bone, [side * 5.4, 17, 1], 5);
        b.add(new THREE.CapsuleGeometry(1.3, 9, 4, 6), bone, [side * 8.7, 25, 3], [-0.3, 0, side * 0.42]);
        b.sphere(2.4, bone, [side * 10, 19, 6]);
        b.box(1.1, 5, 1.1, bone, [side * 10.5, 16, 6.4], [0, 0, side * 0.2]);
      }
      b.box(4, 10, 4, bone, [0, 15, -1]);
      b.box(12, 2.2, 4, bone, [0, 20, -1]);
      for (let i = 0; i < 4; i++) b.box(11 - i * 1.6, 1.5, 7 + (i % 2) * 1.5, bone, [0, 26 - i * 3, 0]);
      b.cylinder(3, 4.4, 5, bone, [0, 31, -0.5], 6);
      b.sphere(6, bone, [0, 41, 1.5]);
      b.box(8, 2.4, 3.2, bone, [0, 36.8, 4.8]);
      b.box(6, 2.8, 3, dark, [0, 39, 6.6]);
      for (const side of [-1, 1]) b.box(1.8, 1.1, 0.7, eyes, [side * 2.2, 41, 7.1]);
      b.add(new THREE.CylinderGeometry(0.8, 1, 24, 5), wood, [10, 25, 5], [0.1, 0, -0.2]);
      b.box(7, 1.4, 1.2, iron, [12, 36, 5], [0, 0, -0.2]);
      break;
    }
    case 'blackknight':
      humanoid(44, false, true, false);
      b.sphere(7.4, iron, [0, 42, 1.6], [1, 1.04, 0.95]);
      b.box(12, 2.2, 2, dark, [0, 43, 6.6]);
      b.box(2.2, 1.2, 1, eyes, [-2.2, 43.3, 7.2]);
      b.box(2.2, 1.2, 1, eyes, [2.2, 43.3, 7.2]);
      b.box(15, 18, 9, iron, [0, 25, 0]);
      b.box(20, 3, 3, metal, [0, 23, 6]);
      break;
    default:
      humanoid(boss ? 48 : 42, !!boss);
      if (boss) {
        b.box(3, 12, 3, bone, [-7, 49, 1], [0, 0, 0.4]);
        b.box(3, 12, 3, bone, [7, 49, 1], [0, 0, -0.4]);
        b.box(16, 3, 3, metal, [0, 30, 7]);
      }
  }
  return b;
}

export class EnemyViews {
  scene: THREE.Scene;
  archetypes = new Map<string, EnemyArchetype>();
  private prev = new Map<number, { x: number; z: number; scale: number; facing: number }>();
  private time = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  private getArchetype(enemy: Enemy): EnemyArchetype {
    const id = enemy.def.id;
    let a = this.archetypes.get(id);
    if (a) return a;
    const color = new THREE.Color(enemy.def.color).getHex();
    const accent = new THREE.Color(enemy.def.accent).getHex();
    const builder = enemyBuilder(enemy.def.art, color, accent, !!enemy.def.boss);
    const group = builder.build();
    const capacity = 360;
    const meshes: THREE.InstancedMesh[] = [];
    group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const im = new THREE.InstancedMesh(child.geometry, child.material, capacity);
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.castShadow = true;
        im.receiveShadow = true;
        im.frustumCulled = false;
        im.count = 0;
        this.scene.add(im);
        meshes.push(im);
      }
    });
    a = { id, meshes, capacity, last: new Map(), dying: [] };
    this.archetypes.set(id, a);
    return a;
  }

  update(enemies: Enemy[], dt: number): void {
    this.time += dt;
    const byType = new Map<string, Enemy[]>();
    for (const e of enemies) {
      if (!e.alive) continue;
      let list = byType.get(e.def.id);
      if (!list) {
        list = [];
        byType.set(e.def.id, list);
      }
      list.push(e);
    }
    // Create instanced archetypes the first time each enemy type appears.
    for (const [id, list] of byType) {
      if (!this.archetypes.has(id) && list.length) this.getArchetype(list[0]);
    }
    for (const [id, archetype] of this.archetypes) {
      const list = byType.get(id) ?? [];
      let index = 0;
      for (const e of list) {
        if (index >= archetype.capacity) break;
        const runtimeScale = Number.isFinite(e.scale) ? Math.max(0.7, Math.min(1.25, e.scale)) : 1;
        const scale = e.boss ? 1.45 : (e.def.behavior === 'tank' ? 1.15 : 1) * runtimeScale;
        const anim = Number.isFinite(e.anim) ? e.anim : 0;
        const fly = e.def.flying ? 16 + Math.sin(anim * 2.5 + e.id) * 2 : 0;
        const bob = e.def.flying ? Math.sin(anim * 2.5) * 1.5 : Math.abs(Math.sin(anim * 8 + e.id)) * 2.5;
        const hit = e.hitFlash > 0 ? 1 + e.hitFlash * 3 : 1;
        const atk = Number.isFinite(e.attackFlash) ? Math.max(0, Math.min(1, e.attackFlash / 0.28)) : 0;
        const facing = Number.isFinite(e.facing) ? e.facing : ((e.dir ?? 1) > 0 ? Math.PI / 2 : -Math.PI / 2);
        const lunge = atk * 3;
        dummy.position.set(e.x + Math.sin(facing) * lunge, fly + bob, e.y + Math.cos(facing) * lunge);
        dummy.rotation.set(atk * 0.22, facing, (Number.isFinite(e.slowPct) ? e.slowPct : 0) > 0 ? 0.08 : 0);
        dummy.scale.set(scale * hit, scale * (1 - (e.hitFlash > 0 ? e.hitFlash * 0.5 : 0)), scale * hit);
        dummy.updateMatrix();
        for (const im of archetype.meshes) im.setMatrixAt(index, dummy.matrix);
        archetype.last.set(e.id, { x: e.x, z: e.y, scale, facing });
        index++;
      }
      // Keep short death reactions alive by animating the last known transform.
      for (let d = archetype.dying.length - 1; d >= 0; d--) {
        const dying = archetype.dying[d];
        dying.t -= dt;
        if (dying.t <= 0) {
          archetype.dying.splice(d, 1);
          continue;
        }
        if (index >= archetype.capacity) continue;
        const p = 1 - dying.t / 0.55;
        dummy.position.set(dying.x + p * 4, 2 + Math.sin(p * Math.PI) * 4, dying.z);
        dummy.rotation.set(0, dying.facing, Math.PI / 2 * Math.min(1, p * 1.6));
        const s = dying.scale * (1 - p * 0.35);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        for (const im of archetype.meshes) im.setMatrixAt(index, dummy.matrix);
        index++;
      }
      for (const im of archetype.meshes) {
        im.count = index;
        im.instanceMatrix.needsUpdate = true;
      }
    }
    // Detect removals and launch a short falling death reaction.
    for (const [id, prev] of this.prev) {
      const still = enemies.some((e) => e.id === id && e.alive);
      if (!still) {
        const e = enemies.find((x) => x.id === id);
        void e;
        const archetype = [...this.archetypes.values()].find((a) => a.last.has(id));
        if (archetype) {
          const last = archetype.last.get(id)!;
          archetype.dying.push({ x: last.x, z: last.z, scale: last.scale, t: 0.55, facing: last.facing });
          archetype.last.delete(id);
        }
        void prev;
      }
    }
    this.prev.clear();
    for (const e of enemies) if (e.alive) this.prev.set(e.id, { x: e.x, z: e.y, scale: 1, facing: e.facing });
  }

  dispose(): void {
    for (const a of this.archetypes.values()) {
      for (const im of a.meshes) {
        this.scene.remove(im);
        im.dispose();
      }
    }
    this.archetypes.clear();
  }
}

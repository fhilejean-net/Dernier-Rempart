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
  last: Map<number, { x: number; z: number; scale: number; dir: number }>;
  dying: { x: number; z: number; scale: number; t: number; dir: number }[];
}

const dummy = new THREE.Object3D();

function enemyBuilder(art: string, color: number, accent: number, boss: boolean): GeoBuilder {
  const b = new GeoBuilder();
  const skin = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  const cloth = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.65), roughness: 0.95 });
  const metal = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.45, metalness: 0.55 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xd8d2bc, roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 0.9 });
  const eyes = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 2.2 });
  const humanoid = (h = 34, bulky = false): void => {
    const s = bulky ? 1.25 : 1;
    // Capsules instead of boxes: the old limb blocks read as oversized pixels
    // at the game camera distance. Rounded silhouettes stay readable when many
    // enemies are crowded together.
    b.add(new THREE.CapsuleGeometry(7 * s, 15 * s, 5, 10), cloth, [0, 20 * s, 0]);
    b.add(new THREE.SphereGeometry(6.2 * s, 16, 12), skin, [0, 31 * s, 0], undefined, [1, 1.12, 1]);
    // Eyes sit on the surface of the head. The old boxes were slightly inside
    // the sphere, which made every humanoid look like a faceless pill.
    b.add(new THREE.SphereGeometry(1.35, 10, 7), eyes, [-2.3 * s, 32.2 * s, 5.85 * s]);
    b.add(new THREE.SphereGeometry(1.35, 10, 7), eyes, [2.3 * s, 32.2 * s, 5.85 * s]);
    b.box(7.4, 1.1, 1.2, dark, [0, 35.5 * s, 5.1 * s]);
    for (const x of [-3.2, 3.2]) b.add(new THREE.ConeGeometry(1.2, 4.2, 6), bone, [x * s, 28.7 * s, 5.3 * s]);
    for (const x of [-4.6, 4.6]) {
      b.add(new THREE.CapsuleGeometry(2.2, 10, 4, 8), dark, [x * s, 7 * s, 0]);
      b.add(new THREE.CapsuleGeometry(2.5, 8, 4, 8), cloth, [x * s, 21 * s, 0], [0, 0, x > 0 ? -0.22 : 0.22]);
      b.add(new THREE.SphereGeometry(3.1 * s, 12, 8), skin, [x * s, 15 * s, 0]);
    }
    b.add(new THREE.CylinderGeometry(1.1, 1.3, 20, 8), metal, [8 * s, 18 * s, 2]);
    b.add(new THREE.BoxGeometry(8, 2, 2), metal, [8 * s, 28 * s, 2]);
    if (h > 34) b.add(new THREE.CylinderGeometry(1.1, 1.4, h - 20, 7), metal, [-8 * s, 18 * s, 0]);
    if (bulky) {
      b.add(new THREE.SphereGeometry(9, 16, 10), skin, [0, 20 * s, 0], undefined, [1.1, 1, 0.8]);
      b.add(new THREE.CapsuleGeometry(2.4, 6, 4, 8), bone, [-5, 37 * s, 2], [0, 0, 0.35]);
      b.add(new THREE.CapsuleGeometry(2.4, 6, 4, 8), bone, [5, 37 * s, 2], [0, 0, -0.35]);
    }
  };
  switch (art) {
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
      humanoid(44, true);
      b.box(2.5, 7, 2.5, bone, [-5, 42, 2]);
      b.box(2.5, 7, 2.5, bone, [5, 42, 2]);
      b.box(22, 4, 2, metal, [0, 27, 8]);
      break;
    case 'ogre':
    case 'troll':
    case 'yeti':
      humanoid(46, true);
      b.box(3.5, 18, 3.5, new THREE.MeshStandardMaterial({ color: 0x6a5a43, roughness: 1 }), [12, 24, 2], [0, 0, 0.15]);
      b.box(5, 5, 5, skin, [12, 34, 2]);
      if (art === 'yeti') b.sphere(13, new THREE.MeshStandardMaterial({ color: 0xd6d8cf, roughness: 1 }), [0, 22, 0], [1.1, 1.1, 0.85]);
      break;
    case 'lich':
    case 'necromancer':
      humanoid(40, false);
      b.cone(6, 13, cloth, [0, 42, -2], 8);
      b.cylinder(1, 1.3, 40, dark, [-10, 20, 3], 5);
      b.sphere(3.4, eyes, [-10, 42, 3]);
      b.add(new THREE.TorusGeometry(7, 0.7, 4, 16), metal, [0, 34, 0], [Math.PI / 2, 0, 0]);
      break;
    case 'skeleton':
      humanoid(33, false);
      b.sphere(6, bone, [0, 31, 0]);
      b.box(3, 8, 3, bone, [-4, 8, 0]);
      b.box(3, 8, 3, bone, [4, 8, 0]);
      b.box(9, 3, 3, bone, [0, 20, 0]);
      b.sphere(3, bone, [8, 30, 2]);
      b.box(1.5, 12, 1.5, bone, [10, 31, 2], [0, 0, -0.2]);
      break;
    case 'blackknight':
      humanoid(42, false);
      b.sphere(7.3, metal, [0, 32, 0], [1, 1, 1]);
      b.box(12, 2, 2, dark, [0, 32, 6]);
      b.box(2, 2, 1.2, eyes, [-2, 33, 7]);
      b.box(2, 2, 1.2, eyes, [2, 33, 7]);
      b.box(15, 18, 9, metal, [0, 19, 0]);
      break;
    default:
      humanoid(boss ? 46 : 34, !!boss);
      if (boss) {
        b.box(3, 12, 3, bone, [-7, 43, 0], [0, 0, 0.4]);
        b.box(3, 12, 3, bone, [7, 43, 0], [0, 0, -0.4]);
        b.box(16, 3, 3, metal, [0, 30, 7]);
      }
  }
  return b;
}

export class EnemyViews {
  scene: THREE.Scene;
  archetypes = new Map<string, EnemyArchetype>();
  private prev = new Map<number, { x: number; z: number; scale: number; dir: number }>();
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
        dummy.position.set(e.x, fly + bob, e.y);
        const atk = Number.isFinite(e.attackFlash) ? Math.max(0, Math.min(1, e.attackFlash / 0.28)) : 0;
        dummy.rotation.set(-atk * 0.3, (Number.isFinite(e.dir) ? e.dir : 0) > 0 ? -0.35 : Math.PI + 0.35, (Number.isFinite(e.slowPct) ? e.slowPct : 0) > 0 ? 0.08 : 0);
        dummy.scale.set(scale * hit, scale * (1 - (e.hitFlash > 0 ? e.hitFlash * 0.5 : 0)), scale * hit);
        dummy.updateMatrix();
        for (const im of archetype.meshes) im.setMatrixAt(index, dummy.matrix);
        archetype.last.set(e.id, { x: e.x, z: e.y, scale, dir: e.dir });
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
        dummy.rotation.set(0, dying.dir > 0 ? -0.35 : Math.PI + 0.35, Math.PI / 2 * Math.min(1, p * 1.6));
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
          archetype.dying.push({ x: last.x, z: last.z, scale: last.scale, t: 0.55, dir: last.dir });
          archetype.last.delete(id);
        }
        void prev;
      }
    }
    this.prev.clear();
    for (const e of enemies) if (e.alive) this.prev.set(e.id, { x: e.x, z: e.y, scale: 1, dir: e.dir });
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

import * as THREE from 'three';
import type { RuntimeHero, SaveData } from '../../types';
import { MAT, markShadows } from './materials';

/**
 * The hero on foot: a chibi king with a crown, a red cape and a sword taller
 * than he is. There is no horse any more — the mount slot is now a pair of
 * boots (speed + magnet), and the whole silhouette is built around two legs
 * so walking, attacking and being knocked down all read at the game camera.
 */
export class HeroView {
  group = new THREE.Group();
  private visual = new THREE.Group();
  private body = new THREE.Group();
  private legs: { leg: THREE.Group; shin: THREE.Group }[] = [];
  private head = new THREE.Group();
  private armR = new THREE.Group();
  private armL = new THREE.Group();
  private swordPivot = new THREE.Group();
  private cape: THREE.Group | null = null;
  private crown: THREE.Group | null = null;
  private ring: THREE.Mesh;
  private slash: THREE.Mesh;
  private key = '';
  private time = 0;
  private baseY = 0;

  constructor() {
    this.group.add(this.visual);
    this.visual.add(this.body);
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(24, 30, 40),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.6;
    this.group.add(this.ring);
    const slashMat = new THREE.MeshBasicMaterial({
      color: 0xffe0a0,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.slash = new THREE.Mesh(new THREE.RingGeometry(26, 40, 28, 1, Math.PI * 0.2, Math.PI * 0.62), slashMat);
    this.slash.rotation.x = -Math.PI / 2;
    this.slash.position.y = 36;
    this.slash.visible = false;
    this.group.add(this.slash);
  }

  private part(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  private buildLegs(bootsTier: number, cloth: THREE.Material): void {
    const bootColors = [0x4a3a2c, 0x6b4a2c, 0x5a4630, 0x6b6f76, 0x8a929b, 0xb9963f, 0xd9ad45, 0xf0cf78, 0xffe6a0];
    const bootColor = bootColors[Math.min(bootColors.length - 1, Math.max(0, bootsTier))];
    const bootMat = new THREE.MeshStandardMaterial({
      color: bootColor,
      roughness: bootsTier >= 3 ? 0.45 : 0.9,
      metalness: bootsTier >= 3 ? 0.45 : 0.05,
      flatShading: true,
    });
    const greaveMat = new THREE.MeshStandardMaterial({
      color: bootsTier >= 5 ? 0xd8b45a : 0x8b939c,
      roughness: 0.38,
      metalness: 0.55,
      flatShading: true,
    });
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 5.6, 19.5, 0);
      leg.add(this.part(new THREE.CapsuleGeometry(3.6, 7, 4, 8), cloth, 0, -6, 0));
      const shin = new THREE.Group();
      shin.position.set(0, -11.5, 0);
      leg.add(shin);
      shin.add(this.part(new THREE.CapsuleGeometry(3, 6, 4, 8), cloth, 0, -4, 0));
      if (bootsTier >= 3) {
        shin.add(this.part(new THREE.BoxGeometry(5.6, 5.4, 1.4), greaveMat, 0, -4.8, 2.5, 0.05));
        shin.add(this.part(new THREE.SphereGeometry(3.1, 8, 6), greaveMat, 0, -1.6, 1.8, 0, 0, 0));
      }
      shin.add(this.part(new THREE.BoxGeometry(6.2, 3.6, 8.4), bootMat, 0, -7.2, 1.4));
      shin.add(this.part(new THREE.BoxGeometry(6.1, 1.8, 2.6), bootMat, 0, -6.6, 4.8));
      if (bootsTier >= 5) {
        shin.add(this.part(new THREE.BoxGeometry(7.2, 1.4, 9.8), MAT.gold, 0, -5.4, 1.8));
      }
      this.visual.add(leg);
      this.legs.push({ leg, shin });
    }
  }

  private buildBody(hero: RuntimeHero, save: SaveData): void {
    const eq = save.hero.equipment;
    const armorTier = Math.max(1, eq.armor ?? 1);
    const helmTier = Math.max(1, eq.helm ?? 1);
    const weaponTier = Math.max(1, eq.weapon ?? 1);
    const offTier = Math.max(0, eq.offhand ?? 0);
    const armorColors = [0xaeb7c0, 0xc2aa76, 0x9aa3ab, 0xb9c2ca, 0xcfd6dc, 0xe2e8ee, 0xd9c27a, 0xf5df9b];
    const armor = new THREE.MeshStandardMaterial({
      color: armorColors[Math.min(armorColors.length - 1, armorTier - 1)],
      roughness: armorTier >= 4 ? 0.35 : 0.7,
      metalness: armorTier >= 3 ? 0.55 : 0.08,
      flatShading: true,
    });
    const leather = new THREE.MeshStandardMaterial({ color: 0x4a3323, roughness: 0.9, flatShading: true });
    const skin = new THREE.MeshStandardMaterial({ color: 0xf0b58a, roughness: 0.85, flatShading: true });
    const capeColor = save.prestige.activeSkin
      ? { azure: 0x2e6f9e, crimson: 0xb43a34, gold: 0xd0a23e, jade: 0x3d7b5a, obsidian: 0x33343b, ivory: 0xe0d6bd }[save.prestige.activeSkin] ?? 0xb43a34
      : 0xb43a34;
    const capeMat = new THREE.MeshStandardMaterial({ color: capeColor, roughness: 0.92, side: THREE.DoubleSide, flatShading: true });
    const cloth = new THREE.MeshStandardMaterial({ color: armorTier >= 6 ? 0x8d2f2c : 0x2f5f9e, roughness: 0.92, flatShading: true });

    // Hips, belt, chest. Chunky and slightly taller than an enemy so the king
    // still reads as the protagonist in a crowd.
    this.body.add(this.part(new THREE.CapsuleGeometry(8.4, 6, 4, 9), cloth, 0, 21.5, 0));
    this.body.add(this.part(new THREE.CapsuleGeometry(9.2, 8, 4, 9), armor, 0, 29, 0.4));
    this.body.add(this.part(new THREE.BoxGeometry(16.5, 2.8, 12), leather, 0, 17.5, 0));
    this.body.add(this.part(new THREE.BoxGeometry(4.4, 3.6, 2), MAT.gold, 0, 17.5, 6.2));
    if (armorTier >= 4) {
      for (const side of [-1, 1]) {
        this.body.add(this.part(new THREE.SphereGeometry(5.6, 9, 7), armor, side * 9.8, 34, 0.4, 0, 0, side * 0.24));
      }
    }
    if (armorTier >= 6) {
      // A short armoured skirt marks the top tiers without hiding the legs.
      for (const side of [-1, 1]) {
        this.body.add(this.part(new THREE.BoxGeometry(7.4, 8, 1.8), armor, side * 5.4, 15.5, 5.4, 0.12));
        this.body.add(this.part(new THREE.BoxGeometry(7.4, 8, 1.8), armor, side * 5.4, 15.5, -5.4, -0.12));
      }
    }

    // Big head (one third of the hero, as in the reference).
    this.head.position.set(0, 43, 0.6);
    this.head.add(this.part(new THREE.SphereGeometry(10.6, 14, 11), skin, 0, 0, 0));
    this.head.add(this.part(new THREE.SphereGeometry(1.5, 8, 6), skin, 0, -0.9, 10.1, 0, 0, 0));
    const eye = new THREE.MeshStandardMaterial({ color: 0x2b2119, roughness: 0.6 });
    for (const side of [-1, 1]) {
      this.head.add(this.part(new THREE.SphereGeometry(1.45, 7, 5), eye, side * 3.9, 1.2, 9.6));
      this.head.add(this.part(new THREE.SphereGeometry(0.5, 6, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }), side * 4.4, 1.8, 10.5));
      this.head.add(this.part(new THREE.BoxGeometry(3, 0.7, 1), new THREE.MeshStandardMaterial({ color: 0x7a4a32, roughness: 0.8 }), side * 3.9, 4, 9.7, 0, 0, side * -0.16));
    }
    this.head.add(this.part(new THREE.TorusGeometry(1.7, 0.32, 4, 10, Math.PI), new THREE.MeshStandardMaterial({ color: 0x8e4a3e, roughness: 0.8 }), 0, -3.5, 10.2, 0, 0, Math.PI));
    this.head.add(this.part(new THREE.SphereGeometry(1.1, 7, 5), new THREE.MeshStandardMaterial({ color: 0xf0b090, roughness: 0.7 }), 0, -1.3, 10.2));
    for (const side of [-1, 1]) {
      this.head.add(this.part(new THREE.SphereGeometry(1.5, 8, 6), new THREE.MeshStandardMaterial({ color: 0xe48f7e, roughness: 0.9, transparent: true, opacity: 0.7 }), side * 6.2, -2.6, 8.9));
    }
    this.body.add(this.head);

    // Crown: a fat gold band with five points and a ruby, always worn.
    const crown = new THREE.Group();
    crown.position.set(0, 9.8, 0);
    crown.add(this.part(new THREE.CylinderGeometry(10.9, 10.5, 5, 14, 1, true), MAT.gold, 0, 0, 0));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      crown.add(this.part(new THREE.ConeGeometry(2.2, 7.5, 4), MAT.gold, Math.cos(a) * 9.8, 5.4, Math.sin(a) * 9.8));
    }
    crown.add(this.part(new THREE.OctahedronGeometry(2.4, 0), new THREE.MeshStandardMaterial({ color: 0xd8354b, emissive: 0x5a0d18, emissiveIntensity: 0.9, roughness: 0.3 }), 0, 1.6, 10.4));
    this.head.add(crown);
    this.crown = crown;
    if (helmTier >= 5) {
      for (const side of [-1, 1]) {
        this.head.add(this.part(new THREE.ConeGeometry(1.7, 10, 5), MAT.bone, side * 8.6, 4, 0, 0, 0, -side * 0.7));
      }
    }
    if (helmTier >= 8) {
      this.head.add(this.part(new THREE.SphereGeometry(10.4, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), MAT.gold, 0, 1, -1));
    }

    // Arms: short, thick and hanging at the sides so the walk cycle reads.
    this.armL.position.set(-10.8, 34, 0.5);
    this.armL.rotation.z = 0.16;
    this.armL.add(this.part(new THREE.CapsuleGeometry(3.2, 8, 3, 7), armor, 0, -7, 0));
    this.armL.add(this.part(new THREE.SphereGeometry(3, 8, 6), skin, 0, -13.6, 0));
    this.body.add(this.armL);
    this.armR.position.set(10.8, 34, 0.5);
    this.armR.rotation.z = -0.16;
    this.armR.add(this.part(new THREE.CapsuleGeometry(3.2, 8, 3, 7), armor, 0, -7, 0));
    this.armR.add(this.part(new THREE.SphereGeometry(3, 8, 6), skin, 0, -13.6, 0));
    this.body.add(this.armR);
    this.swordPivot.position.set(0, -13.8, 0);
    this.swordPivot.rotation.z = -2.5;
    this.armR.add(this.swordPivot);
    this.buildSword(weaponTier);
    if (offTier >= 2) {
      const shieldMat = new THREE.MeshStandardMaterial({ color: offTier >= 6 ? 0xd1a540 : 0x3f5f86, roughness: 0.4, metalness: 0.55, flatShading: true });
      const shield = new THREE.Group();
      shield.add(this.part(new THREE.CylinderGeometry(8.4, 8.4, 1.8, 14), shieldMat, 0, 0, 0, Math.PI / 2));
      shield.add(this.part(new THREE.SphereGeometry(2.6, 8, 6), MAT.gold, 0, 0, 1.4));
      shield.position.set(-4.6, -12.4, 2.6);
      shield.rotation.y = 0.25;
      this.armL.add(shield);
    }

    // Cape: a long red banner, the strongest colour accent on the hero.
    const cape = new THREE.Group();
    cape.position.set(0, 37, -8);
    const length = 30 + Math.min(14, armorTier * 1.8);
    cape.add(this.part(new THREE.BoxGeometry(17, length, 0.9), capeMat, 0, -length / 2, 0));
    cape.add(this.part(new THREE.BoxGeometry(6.5, length * 0.7, 0.9), capeMat, -8.2, -length * 0.4, -1.4, 0, 0, 0.18));
    cape.add(this.part(new THREE.BoxGeometry(6.5, length * 0.7, 0.9), capeMat, 8.2, -length * 0.4, -1.4, 0, 0, -0.18));
    this.body.add(cape);
    this.cape = cape;
    void hero;
  }

  private buildSword(tier: number): void {
    const glow = tier >= 7;
    const bladeMat = new THREE.MeshStandardMaterial({
      color: glow ? 0xffe7a8 : 0xd6dde4,
      metalness: 0.85,
      roughness: 0.25,
      emissive: glow ? 0xb07b1b : 0x1a2733,
      emissiveIntensity: glow ? 0.8 : 0.25,
      flatShading: true,
    });
    const blade = this.part(new THREE.BoxGeometry(2.8, 22 + tier * 1.6, 1.2), bladeMat, 0, 17, 0);
    blade.add(this.part(new THREE.ConeGeometry(1.55, 5, 4), bladeMat, 0, 12, 0));
    this.swordPivot.add(blade);
    this.swordPivot.add(this.part(new THREE.BoxGeometry(9, 2, 2.4), MAT.gold, 0, 5, 0));
    this.swordPivot.add(this.part(new THREE.CylinderGeometry(1.3, 1.5, 6, 6), MAT.woodDark, 0, 1.4, 0));
    this.swordPivot.add(this.part(new THREE.SphereGeometry(2, 8, 6), MAT.gold, 0, -2, 0));
  }

  private rebuild(hero: RuntimeHero, save: SaveData): void {
    const eq = save.hero.equipment;
    const bootsTier = Math.max(0, eq.mount ?? 0);
    this.key = `${hero.id}|${eq.armor}|${eq.helm}|${eq.weapon}|${eq.offhand}|${eq.mount}|${save.prestige.activeSkin ?? ''}`;
    this.visual.clear();
    this.body.clear();
    this.head.clear();
    this.armL.clear();
    this.armR.clear();
    this.swordPivot.clear();
    this.legs = [];
    this.cape = null;
    this.crown = null;

    const cloth = new THREE.MeshStandardMaterial({
      color: Math.max(1, eq.armor ?? 1) >= 6 ? 0x8d2f2c : 0x2f5f9e,
      roughness: 0.92,
      flatShading: true,
    });
    this.visual.add(this.body);
    this.buildLegs(bootsTier, cloth);
    this.buildBody(hero, save);
    this.visual.scale.setScalar(1.05);
    this.baseY = 0;
    markShadows(this.visual);
    this.slash.castShadow = false;
    this.slash.receiveShadow = false;
  }

  update(hero: RuntimeHero, save: SaveData, dt: number): void {
    const key = `${hero.id}|${save.hero.equipment.armor}|${save.hero.equipment.helm}|${save.hero.equipment.weapon}|${save.hero.equipment.offhand}|${save.hero.equipment.mount}|${save.prestige.activeSkin ?? ''}`;
    if (key !== this.key) this.rebuild(hero, save);
    this.time += dt;
    this.group.position.set(hero.x, 0, hero.y);
    // Face the direction of travel, smoothing so a diagonal tap does not snap.
    const target = hero.facing;
    let delta = target - this.group.rotation.y;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    this.group.rotation.y += delta * Math.min(1, dt * 14);
    const moving = hero.moving;
    const walk = this.time * (moving ? 12 : 2.2);
    const gait = moving ? 1 : 0.07;
    this.legs.forEach((entry, i) => {
      const phase = i === 0 ? 0 : Math.PI;
      const swing = Math.sin(walk + phase);
      entry.leg.rotation.x = swing * 0.64 * gait;
      entry.shin.rotation.x = Math.max(0, -swing) * 0.85 * gait;
    });
    this.body.position.y = Math.abs(Math.sin(walk)) * 1.7 * gait + (moving ? 0 : Math.sin(this.time * 1.8) * 0.5);
    this.body.rotation.z = Math.sin(walk) * 0.024 * gait;
    this.body.rotation.x = moving ? 0.05 : 0;
    this.armL.rotation.x = -Math.sin(walk) * 0.5 * gait;
    this.armR.rotation.x = Math.sin(walk) * 0.5 * gait;
    this.armL.rotation.z = 0.16 + Math.cos(walk) * 0.03 * gait;
    this.armR.rotation.z = -0.16 - Math.cos(walk) * 0.03 * gait;
    if (this.cape) {
      const flap = Math.sin(this.time * (moving ? 8 : 2)) * (moving ? 0.16 : 0.05);
      this.cape.rotation.x = 0.24 + flap;
      this.cape.rotation.z = Math.sin(this.time * 5) * 0.04;
    }
    if (this.crown) this.crown.rotation.y = Math.sin(this.time * 0.8) * 0.05;

    // Attack: the sword sweeps forward and the whole body leans in.
    const attack = Math.max(0, Math.min(0.22, hero.anim)) / 0.22;
    const swing = attack > 0 ? Math.sin((1 - attack) * Math.PI) : 0;
    this.armR.rotation.x -= swing * 1.9;
    // Rest: point down beside the leg. Attack: sweep up over the shoulder.
    this.swordPivot.rotation.z = -2.5 + swing * 2.4;
    this.swordPivot.rotation.x = swing * 0.3;
    this.armL.rotation.x -= swing * 0.35;
    this.body.rotation.x += swing * 0.12;
    const slashMat = this.slash.material as THREE.MeshBasicMaterial;
    slashMat.color.setHex(hero.id === 'mage' ? 0x9fe3ff : hero.id === 'archer' ? 0xffe0a0 : 0xffd166);
    slashMat.opacity = swing * 0.55;
    this.slash.visible = swing > 0.02;
    this.slash.scale.setScalar(0.85 + swing * 0.4);
    this.slash.rotation.z = -0.4 + swing * 1.5;
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.32 + Math.sin(this.time * 3) * 0.08 + (moving ? 0.1 : 0);
    if (hero.hp <= 0 || hero.downCount > 0) {
      this.visual.rotation.z += (-0.9 - this.visual.rotation.z) * Math.min(1, dt * 4);
      this.visual.position.y += (-6 - this.visual.position.y) * Math.min(1, dt * 4);
    } else {
      this.visual.rotation.z += (0 - this.visual.rotation.z) * Math.min(1, dt * 8);
      this.visual.position.y += (this.baseY - this.visual.position.y) * Math.min(1, dt * 8);
    }
  }
}

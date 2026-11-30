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

/**
 * The hero: a chibi king on a stout horse. Always mounted (it is the game's
 * silhouette), always crowned, always red-caped, so he stays readable in a
 * crowd of three hundred enemies. Equipment still changes armour, weapon,
 * horse barding and cape length on every tier.
 */
export class HeroView {
  group = new THREE.Group();
  private visual = new THREE.Group();
  private horse = new THREE.Group();
  private rider = new THREE.Group();
  private legs: THREE.Group[] = [];
  private head = new THREE.Group();
  private armR = new THREE.Group();
  private armL = new THREE.Group();
  private swordPivot = new THREE.Group();
  private cape: THREE.Group | null = null;
  private tail: THREE.Group | null = null;
  private crown: THREE.Group | null = null;
  private ring: THREE.Mesh;
  private slash: THREE.Mesh;
  private key = '';
  private time = 0;
  private baseY = 0;

  constructor() {
    this.group.add(this.visual);
    this.visual.add(this.horse, this.rider);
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
    this.slash = new THREE.Mesh(new THREE.RingGeometry(30, 44, 28, 1, Math.PI * 0.2, Math.PI * 0.62), slashMat);
    this.slash.rotation.x = -Math.PI / 2;
    this.slash.position.y = 40;
    this.slash.visible = false;
    this.group.add(this.slash);
    markShadows(this.group);
    this.slash.castShadow = false;
    this.slash.receiveShadow = false;
  }

  private part(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  private buildHorse(mountTier: number, cloth: THREE.Material): void {
    const coats = [0xf2e7d0, 0xf2e7d0, 0xc98f5c, 0x9a6a42, 0x6e4a31, 0x4a3324, 0x2b2624, 0xe8dcc2, 0x2b2624];
    const coat = coats[Math.min(coats.length - 1, Math.max(0, mountTier))];
    const horse = new THREE.MeshStandardMaterial({ color: coat, roughness: 0.82, metalness: 0.02, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: mountTier >= 6 ? 0xd8b45a : 0x3a2b22, roughness: 0.9, flatShading: true });
    const hoof = new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.7, flatShading: true });

    // A stout pony: the barrel is wider than the rider so the horse stays
    // readable under the king instead of turning into a white blob.
    const body = this.part(new THREE.CapsuleGeometry(12, 26, 4, 10), horse, 0, 23, -1, Math.PI / 2);
    body.scale.set(1, 1, 0.94);
    this.horse.add(body);
    this.horse.add(this.part(new THREE.SphereGeometry(12.6, 12, 9), horse, 0, 23, 11));
    this.horse.add(this.part(new THREE.SphereGeometry(11.8, 12, 9), horse, 0, 23, -12));
    // Short neck and a head kept low and close: at 55° a long neck would cover
    // the rider's face on screen.
    this.horse.add(this.part(new THREE.CylinderGeometry(6, 8.6, 15, 8), horse, 0, 27, 10, 0.5));
    const head = new THREE.Group();
    head.position.set(0, 27.5, 16);
    head.add(this.part(new THREE.BoxGeometry(8.6, 7.6, 9.6), horse, 0, 0, 0, 0.1));
    head.add(this.part(new THREE.BoxGeometry(5.8, 5.2, 6.4), horse, 0, -2, 7, 0.06));
    head.add(this.part(new THREE.SphereGeometry(1.5, 8, 6), dark, 3.2, 1.3, 3.4));
    head.add(this.part(new THREE.SphereGeometry(1.5, 8, 6), dark, -3.2, 1.3, 3.4));
    head.add(this.part(new THREE.ConeGeometry(1.6, 5.4, 5), horse, 2.7, 4.9, -1, 0, 0, 0.16));
    head.add(this.part(new THREE.ConeGeometry(1.6, 5.4, 5), horse, -2.7, 4.9, -1, 0, 0, -0.16));
    this.horse.add(head);
    // Mane: a row of warm blocks along the neck.
    for (let i = 0; i < 4; i++) {
      this.horse.add(this.part(new THREE.BoxGeometry(3, 5.4, 4), dark, 0, 31 - i * 2.4, 12 - i * 1.2, 0.5));
    }
    // Red caparison and gold chest strap: the classic king's-horse colour pop.
    const barding = new THREE.MeshStandardMaterial({ color: 0xa8322f, roughness: 0.9, flatShading: true });
    this.horse.add(this.part(new THREE.BoxGeometry(27, 1.6, 26), barding, 0, 33.6, -3));
    this.horse.add(this.part(new THREE.BoxGeometry(27, 11, 1.4), barding, 0, 27, 11.6, 0.22));
    this.horse.add(this.part(new THREE.BoxGeometry(3.4, 1.4, 30), MAT.gold, 0, 31, 1));
    // Tail.
    const tail = new THREE.Group();
    tail.position.set(0, 27, -20);
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x5d4230, roughness: 0.9, flatShading: true });
    tail.add(this.part(new THREE.ConeGeometry(4.2, 22, 6), tailMat, 0, -8, -4, -0.5));
    tail.add(this.part(new THREE.ConeGeometry(3, 14, 6), tailMat, 0, -14, -9, -0.9));
    this.horse.add(tail);
    this.tail = tail;

    // Legs: upper + lower + hoof, pivoting at the shoulder.
    const offsets: [number, number, number][] = [
      [-7.6, 18.5, 12],
      [7.6, 18.5, 12],
      [-7.6, 18.5, -12],
      [7.6, 18.5, -12],
    ];
    for (const [x, y, z] of offsets) {
      const leg = new THREE.Group();
      leg.position.set(x, y, z);
      leg.add(this.part(new THREE.CapsuleGeometry(3.1, 8, 3, 7), horse, 0, -6, 0));
      leg.add(this.part(new THREE.CapsuleGeometry(2.4, 7, 3, 6), horse, 0, -13.5, 0));
      leg.add(this.part(new THREE.BoxGeometry(5, 3.4, 7), hoof, 0, -18.5, 1.4));
      this.horse.add(leg);
      this.legs.push(leg);
    }

    // Saddle and royal caparison.
    this.horse.add(this.part(new THREE.BoxGeometry(19, 2.6, 17), dark, 0, 33, 0));
    this.horse.add(this.part(new THREE.BoxGeometry(20.5, 3.2, 3), MAT.gold, 0, 33.4, 8));
    if (mountTier >= 2) {
      const caparison = this.part(new THREE.BoxGeometry(23, 1.6, 22), cloth, 0, 27.5, 0);
      this.horse.add(caparison);
      const skirtL = this.part(new THREE.BoxGeometry(1.4, 12, 18), cloth, -11.6, 24, 0);
      const skirtR = this.part(new THREE.BoxGeometry(1.4, 12, 18), cloth, 11.6, 24, 0);
      this.horse.add(skirtL, skirtR);
    }
    if (mountTier >= 5) {
      this.horse.add(this.part(new THREE.SphereGeometry(9.6, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55), MAT.metal, 0, 36, 13, 0.55));
      this.horse.add(this.part(new THREE.ConeGeometry(2.6, 14, 6), MAT.clothRed, 0, 48, 19, 0.4));
    }
    if (mountTier >= 7) {
      this.horse.add(this.part(new THREE.BoxGeometry(16, 2, 4), MAT.gold, 0, 40, 24));
    }
  }

  private buildRider(hero: RuntimeHero, save: SaveData): void {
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
    const cloth = new THREE.MeshStandardMaterial({ color: 0x24456e, roughness: 0.9, flatShading: true });

    // Hips, torso and belt. The rider sits low and wide, chibi proportions.
    this.rider.add(this.part(new THREE.CapsuleGeometry(7.4, 8, 4, 9), cloth, 0, 4, 0));
    this.rider.add(this.part(new THREE.CapsuleGeometry(8.6, 10, 4, 9), armor, 0, 13, 0.6));
    this.rider.add(this.part(new THREE.BoxGeometry(17, 2.6, 12), leather, 0, 7.4, 0));
    this.rider.add(this.part(new THREE.BoxGeometry(4.2, 3.4, 2), MAT.gold, 0, 7.4, 6.2));
    if (armorTier >= 4) {
      this.rider.add(this.part(new THREE.SphereGeometry(5.4, 9, 7), armor, -9.4, 16.6, 0.4, 0, 0, 0.2));
      this.rider.add(this.part(new THREE.SphereGeometry(5.4, 9, 7), armor, 9.4, 16.6, 0.4, 0, 0, -0.2));
    }
    // Big head (one third of the rider, as in the reference).
    this.head.position.set(0, 27.5, 0.5);
    this.head.add(this.part(new THREE.SphereGeometry(10.4, 14, 11), skin, 0, 0, 0));
    this.head.add(this.part(new THREE.SphereGeometry(3.4, 8, 6), skin, 0, -2.4, 9, 0, 0, 0));
    // Eyes: two friendly dark dots with a glint; a tiny smile.
    const eye = new THREE.MeshStandardMaterial({ color: 0x2b2119, roughness: 0.6 });
    for (const side of [-1, 1]) {
      this.head.add(this.part(new THREE.SphereGeometry(1.45, 7, 5), eye, side * 3.9, 1.2, 9.5));
      this.head.add(this.part(new THREE.SphereGeometry(0.5, 6, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }), side * 4.4, 1.8, 10.4));
      this.head.add(this.part(new THREE.BoxGeometry(3, 0.7, 1), new THREE.MeshStandardMaterial({ color: 0x7a4a32, roughness: 0.8 }), side * 3.9, 4, 9.6, 0, 0, side * -0.16));
    }
    this.head.add(this.part(new THREE.BoxGeometry(3.8, 1, 1), new THREE.MeshStandardMaterial({ color: 0x9c5a4a, roughness: 0.8 }), 0, -3.6, 10));
    this.head.add(this.part(new THREE.SphereGeometry(1.5, 7, 5), new THREE.MeshStandardMaterial({ color: 0xf0b090, roughness: 0.7 }), 0, -1.2, 10.1, 0, 0, 0));
    // Rosy cheeks: the fastest way to read "friendly chibi king" at 100 px.
    for (const side of [-1, 1]) {
      this.head.add(this.part(new THREE.SphereGeometry(1.9, 8, 6), new THREE.MeshStandardMaterial({ color: 0xe48f7e, roughness: 0.9, transparent: true, opacity: 0.75 }), side * 6.2, -2.4, 8.6));
    }
    this.rider.add(this.head);

    // Crown: a fat gold band with five points and a ruby. Always worn.
    const crown = new THREE.Group();
    // The band must sit OUTSIDE the 10.4-radius head, otherwise only the
    // spikes show and the king looks like he wears a tiny tiara.
    crown.position.set(0, 9.6, 0);
    crown.add(this.part(new THREE.CylinderGeometry(10.7, 10.3, 5, 14, 1, true), MAT.gold, 0, 0, 0));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      crown.add(this.part(new THREE.ConeGeometry(2.2, 7.5, 4), MAT.gold, Math.cos(a) * 9.6, 5.4, Math.sin(a) * 9.6));
    }
    crown.add(this.part(new THREE.OctahedronGeometry(2.4, 0), new THREE.MeshStandardMaterial({ color: 0xd8354b, emissive: 0x5a0d18, emissiveIntensity: 0.9, roughness: 0.3 }), 0, 1.6, 10.3));
    this.head.add(crown);
    this.crown = crown;
    if (helmTier >= 5) {
      for (const side of [-1, 1]) {
        this.head.add(this.part(new THREE.ConeGeometry(1.7, 10, 5), MAT.bone, side * 8.4, 4, 0, 0, 0, -side * 0.7));
      }
    }
    if (helmTier >= 8) {
      this.head.add(this.part(new THREE.SphereGeometry(10.2, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), MAT.gold, 0, 1, -1));
    }

    // Short legs and boots hanging on either side of the saddle.
    for (const side of [-1, 1]) {
      this.rider.add(this.part(new THREE.CapsuleGeometry(3.4, 9, 3, 7), cloth, side * 6.2, -6, 2.5, 0.2));
      this.rider.add(this.part(new THREE.BoxGeometry(4.6, 3.4, 7.4), leather, side * 6.6, -12.5, 4.6));
    }
    // Arms and weapon.
    this.armL.position.set(-9.6, 18, 1);
    this.armL.rotation.z = 0.5;
    this.armL.add(this.part(new THREE.CapsuleGeometry(2.9, 9, 3, 7), armor, 0, -9, 0));
    this.armL.add(this.part(new THREE.SphereGeometry(2.8, 8, 6), skin, 0, -15, 0));
    this.rider.add(this.armL);
    this.armR.position.set(9.8, 18, 1);
    this.armR.rotation.z = -0.4;
    this.armR.add(this.part(new THREE.CapsuleGeometry(2.9, 9, 3, 7), armor, 0, -9, 0));
    this.armR.add(this.part(new THREE.SphereGeometry(2.8, 8, 6), skin, 0, -15, 0));
    this.rider.add(this.armR);
    this.swordPivot.position.set(0, -15, 0);
    this.armR.add(this.swordPivot);
    this.buildSword(weaponTier);
    if (offTier >= 2) {
      const shieldMat = new THREE.MeshStandardMaterial({ color: offTier >= 6 ? 0xd1a540 : 0x3f5f86, roughness: 0.4, metalness: 0.55, flatShading: true });
      const shield = new THREE.Group();
      shield.add(this.part(new THREE.CylinderGeometry(8.4, 8.4, 1.8, 14), shieldMat, 0, 0, 0, Math.PI / 2));
      shield.add(this.part(new THREE.SphereGeometry(2.6, 8, 6), MAT.gold, 0, 0, 1.4));
      shield.position.set(-4, -14, 2.4);
      shield.rotation.y = 0.25;
      this.armL.add(shield);
    }

    // Cape: a long red banner, the strongest colour accent on the hero.
    const cape = new THREE.Group();
    cape.position.set(0, 18, -7.6);
    const length = 26 + Math.min(18, armorTier * 2.2);
    cape.add(this.part(new THREE.BoxGeometry(17, length, 0.9), capeMat, 0, -length / 2, 0));
    cape.add(this.part(new THREE.BoxGeometry(6.5, length * 0.7, 0.9), capeMat, -8.2, -length * 0.4, -1.4, 0, 0, 0.18));
    cape.add(this.part(new THREE.BoxGeometry(6.5, length * 0.7, 0.9), capeMat, 8.2, -length * 0.4, -1.4, 0, 0, -0.18));
    this.rider.add(cape);
    this.cape = cape;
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
    if (tier >= 6) {
      this.swordPivot.add(this.part(new THREE.TorusGeometry(5.4, 0.5, 4, 16), MAT.gold, 0, 11, 0, Math.PI / 2));
    }
  }

  private rebuild(hero: RuntimeHero, save: SaveData): void {
    const eq = save.hero.equipment;
    const mountTier = Math.max(1, eq.mount ?? 1);
    const armorTier = Math.max(1, eq.armor ?? 1);
    this.key = `${hero.id}|${eq.armor}|${eq.helm}|${eq.weapon}|${eq.offhand}|${eq.mount}|${save.prestige.activeSkin ?? ''}`;
    this.visual.clear();
    this.horse.clear();
    this.rider.clear();
    this.head.clear();
    this.armL.clear();
    this.armR.clear();
    this.swordPivot.clear();
    this.legs = [];
    this.cape = null;
    this.tail = null;
    this.crown = null;

    const cloth = new THREE.MeshStandardMaterial({
      color: armorTier >= 6 ? 0x8d2f2c : 0x2f5f9e,
      roughness: 0.92,
      flatShading: true,
    });
    this.buildHorse(mountTier, cloth);
    this.buildRider(hero, save);
    this.horse.position.y = 0;
    this.rider.position.set(0, 39, -6);
    this.visual.add(this.horse, this.rider);
    this.visual.scale.setScalar(1);
    this.baseY = 0;
    markShadows(this.visual);
    this.slash.castShadow = false;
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
    const walk = this.time * (moving ? 13 : 2.4);
    const gait = moving ? 1 : 0.12;
    this.legs.forEach((leg, i) => {
      const phase = i < 2 ? 0 : Math.PI;
      leg.rotation.x = Math.sin(walk + phase) * 0.72 * gait;
      leg.rotation.z = Math.cos(walk + phase) * 0.06 * gait;
    });
    this.horse.position.y = Math.abs(Math.sin(walk)) * 1.8 * gait;
    this.horse.rotation.z = Math.sin(walk * 0.5) * 0.025 * gait;
    this.rider.position.y = 39 + Math.abs(Math.sin(walk)) * 2.2 * gait + (moving ? 0 : Math.sin(this.time * 1.8) * 0.5);
    this.rider.rotation.x = moving ? Math.sin(walk) * 0.03 : 0;
    if (this.tail) this.tail.rotation.y = Math.sin(this.time * 3.4) * 0.28 + (moving ? 0.25 : 0);
    if (this.cape) {
      const flap = Math.sin(this.time * (moving ? 9 : 2)) * (moving ? 0.18 : 0.05);
      this.cape.rotation.x = 0.34 + flap;
      this.cape.rotation.z = Math.sin(this.time * 5) * 0.04;
    }
    // Attack: the sword sweeps forward and the whole mount leans in.
    const attack = Math.max(0, Math.min(0.22, hero.anim)) / 0.22;
    const swing = attack > 0 ? Math.sin((1 - attack) * Math.PI) : 0;
    this.armR.rotation.x = -swing * 1.7;
    this.swordPivot.rotation.z = 0.15 + swing * 1.05;
    this.swordPivot.rotation.x = swing * 0.3;
    this.armL.rotation.x = -swing * 0.35;
    this.visual.rotation.x = swing * 0.08;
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
   * Cartoon raider: huge head, round body, tiny legs, two bright eyes. The
   * old model was a hunched wall of shoulder spikes that read as a red blob at
   * the game camera; this silhouette is readable at any zoom and cheaper.
   */
  const humanoid = (h = 42, bulky = false, armored = true, hood = false): void => {
    const s = (bulky ? 1.28 : 1) * (h / 42);
    const headR = 9.6 * s;
    const headY = 40 * s;
    const bodyY = 21 * s;
    const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xfff6dc, roughness: 0.5 });
    const pupil = new THREE.MeshStandardMaterial({ color: 0x1d1712, roughness: 0.4 });
    const teeth = new THREE.MeshStandardMaterial({ color: 0xf2e7c8, roughness: 0.7 });

    for (const side of [-1, 1]) {
      // Stubby legs and oversized boots.
      b.add(new THREE.CapsuleGeometry(3 * s, 6 * s, 3, 6), skinShade, [side * 4.4 * s, 9 * s, 0.5]);
      b.box(6.2 * s, 3.4 * s, 8.4 * s, leather, [side * 4.4 * s, 2.6 * s, 2 * s]);
    }
    // Round belly with a heavy leather belt.
    b.add(new THREE.SphereGeometry(9.8 * s, 12, 9), armored ? cloth : skin, [0, bodyY, 0], [1.1, 1.02, 0.92]);
    if (armored) {
      b.sphere(6.4 * s, metal, [0, bodyY + 1.5 * s, 6.6 * s], [1.15, 0.9, 0.45]);
    }
    b.box(17 * s, 2.6 * s, 2.4 * s, leather, [0, bodyY - 7.4 * s, 6.4 * s]);
    b.box(4.4 * s, 3.2 * s, 2, metal, [0, bodyY - 7.4 * s, 7.8 * s]);

    // Short arms held out to the sides, chunky hands.
    for (const side of [-1, 1]) {
      b.add(new THREE.CapsuleGeometry(2.8 * s, 6 * s, 3, 6), armored ? cloth : skinShade, [side * 9.8 * s, bodyY + 1 * s, 1], [0.1, 0, side * 0.55]);
      b.sphere(3.1 * s, skin, [side * 12 * s, bodyY - 4.4 * s, 2]);
    }

    // The head is a third of the body: the single most important shape.
    b.add(new THREE.SphereGeometry(headR, 14, 10), skin, [0, headY, 0.8], [1.04, 1, 0.98]);
    b.sphere(5.8 * s, skinShade, [0, headY - 5.4 * s, 6.2 * s], [1.2, 0.62, 0.9]);
    for (const side of [-1, 1]) {
      b.sphere(3.1 * s, eyeWhite, [side * 3.5 * s, headY + 1.6 * s, 8.1 * s], [1, 1.15, 0.7]);
      b.sphere(1.5 * s, pupil, [side * 3.7 * s, headY + 1.5 * s, 9.4 * s]);
      // Angry brow, but still a friendly cartoon face.
      b.box(4.6 * s, 1.2 * s, 1.2 * s, dark, [side * 3.6 * s, headY + 4.3 * s, 8.8 * s], [0, 0, -side * 0.28]);
      b.add(new THREE.ConeGeometry(1.2 * s, 3.6 * s, 4), teeth, [side * 2.8 * s, headY - 3.1 * s, 8.4 * s], [Math.PI, 0, side * 0.1]);
    }
    // Big flat nose.
    b.sphere(2.3 * s, skinShade, [0, headY - 1.2 * s, 9.4 * s], [1, 0.8, 0.8]);

    if (hood) {
      b.cone(11 * s, 14 * s, leather, [0, headY + 5 * s, 0.2], 7);
      b.box(15 * s, 4 * s, 4 * s, leather, [0, headY - 3.6 * s, 5.4 * s]);
      b.box(9 * s, 2.4 * s, 1 * s, dark, [0, headY - 3.4 * s, 7.6 * s]);
    } else {
      b.add(new THREE.SphereGeometry(10.2 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), iron, [0, headY + 2.4 * s, 0.6], [1.03, 1, 1]);
      b.box(3 * s, 7 * s, 1.4 * s, iron, [0, headY - 2 * s, 9.6 * s]);
      b.box(20 * s, 1.6 * s, 2.4 * s, metal, [0, headY + 1.6 * s, 8.4 * s]);
    }
    if (bulky) {
      for (const side of [-1, 1]) {
        b.add(new THREE.ConeGeometry(2.2 * s, 9 * s, 5), bone, [side * 8.4 * s, headY + 7 * s, 0], [0, 0, -side * 0.55]);
      }
      b.box(4 * s, 3 * s, 2 * s, bone, [0, headY + 9 * s, 0.4]);
    }

    // A small axe and a round shield: silhouette, not detail noise.
    b.add(new THREE.CylinderGeometry(1.3 * s, 1.5 * s, 20 * s, 6), wood, [14 * s, bodyY + 2 * s, 2], [0, 0, -0.35]);
    b.box(2 * s, 9 * s, 1.6 * s, iron, [17.6 * s, bodyY + 9 * s, 2], [0, 0, -0.35]);
    b.add(new THREE.ConeGeometry(1.4 * s, 4 * s, 4), iron, [16.4 * s, bodyY + 14.4 * s, 2], [0, 0, 0.2]);
    b.add(new THREE.CylinderGeometry(7 * s, 7 * s, 1.3 * s, 14), leather, [-13.4 * s, bodyY - 1 * s, 3], [Math.PI / 2, 0, 0.1]);
    b.add(new THREE.TorusGeometry(6.8 * s, 0.8 * s, 4, 16), iron, [-13.4 * s, bodyY - 1 * s, 3.8], [0, 0, 0.1]);
    b.sphere(2.4 * s, metal, [-13.4 * s, bodyY - 1 * s, 4.4 * s]);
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

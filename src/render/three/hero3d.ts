import * as THREE from 'three';
import type { RuntimeHero, SaveData } from '../../types';
import { MAT, markShadows, withWind } from './materials';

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
  private aura: THREE.Mesh;
  private key = '';
  private time = 0;
  private baseY = 1.12;
  private gait = 0;
  private stride = 0;

  constructor() {
    // The scale audit measures the body, never the ground ring or the slash
    // arc: those flat decals project as a much taller box than the hero.
    this.visual.userData.scaleAudit = 'hero';
    this.group.add(this.visual);
    this.visual.add(this.body);
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(18, 23, 40),
      new THREE.MeshBasicMaterial({ color: 0xdcb56a, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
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
    this.slash.position.y = 27;
    this.slash.visible = false;
    this.group.add(this.slash);
    // Frenzy aura: a hot ring under the king when the kill combo pays out.
    // One additive quad, no draw-call cost worth counting.
    this.aura = new THREE.Mesh(
      new THREE.RingGeometry(30, 46, 40),
      new THREE.MeshBasicMaterial({
        color: 0xffc94a,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.aura.rotation.x = -Math.PI / 2;
    this.aura.position.y = 1.1;
    this.aura.visible = false;
    this.group.add(this.aura);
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
      ? { azure: 0x2e6f9e, crimson: 0xb43a34, gold: 0x9c6a22, jade: 0x3d7b5a, obsidian: 0x33343b, ivory: 0xd6c9ac }[save.prestige.activeSkin] ?? 0xb43a34
      : 0xb43a34;
    // The cape is the one cloth asset that moves with the hero: give it the
    // same wind clock as the banners, scaled down so it stays a garment.
    const capeMat = withWind(new THREE.MeshStandardMaterial({ color: capeColor, roughness: 0.92, side: THREE.DoubleSide, flatShading: true }), {
      drop: true,
      scale: 0.05,
      max: 1.35,
    });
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
    // The crown is the king's read at 55°: a fat band, five tall points and
    // a ruby, sized so it stays visible from the game camera instead of
    // disappearing into the head silhouette.
    const crown = new THREE.Group();
    crown.position.set(0, 10.2, 0);
    crown.add(this.part(new THREE.CylinderGeometry(12.5, 12.0, 6.4, 16, 1, true), MAT.gold, 0, 0, 0));
    crown.add(this.part(new THREE.TorusGeometry(12.2, 1.5, 5, 16), MAT.gold, 0, -3.2, 0, Math.PI / 2));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      crown.add(this.part(new THREE.ConeGeometry(3.0, 10.5, 4), MAT.gold, Math.cos(a) * 11.2, 8.2, Math.sin(a) * 11.2));
      crown.add(this.part(new THREE.SphereGeometry(1.1, 7, 5), MAT.clothBlue, Math.cos(a) * 11.2, 13, Math.sin(a) * 11.2));
    }
    crown.add(this.part(new THREE.OctahedronGeometry(2.9, 0), new THREE.MeshStandardMaterial({ color: 0xd8354b, emissive: 0x5a0d18, emissiveIntensity: 0.9, roughness: 0.3 }), 0, 1.4, 12.2));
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
    // One tapered cloth panel instead of stacked boxes. The old 30–44 unit
    // slab was partly underground, hid the legs from the game camera and read
    // as a wooden board from behind.
    const length = 22 + Math.min(5, armorTier * 0.7);
    const capeShape = new THREE.Shape();
    capeShape.moveTo(-6.4, 0);
    capeShape.lineTo(6.4, 0);
    capeShape.lineTo(5.1, -length * 0.72);
    capeShape.lineTo(0, -length);
    capeShape.lineTo(-5.1, -length * 0.72);
    capeShape.closePath();
    const panel = new THREE.Mesh(new THREE.ShapeGeometry(capeShape), capeMat);
    panel.castShadow = true;
    panel.receiveShadow = true;
    cape.add(panel);
    // Two folds and a gold hem break the silhouette: cloth, not a plank.
    for (const side of [-1, 1]) {
      cape.add(this.part(new THREE.BoxGeometry(0.7, length * 0.66, 0.45), capeMat, side * 3.2, -length * 0.36, -0.4, 0, 0, side * 0.03));
    }
    cape.add(this.part(new THREE.BoxGeometry(10.2, 1.2, 0.7), MAT.gold, 0, -length * 0.68, -0.3));
    for (const side of [-1, 1]) {
      cape.add(this.part(new THREE.SphereGeometry(1.4, 8, 6), MAT.gold, side * 5.5, -0.8, -0.4));
    }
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
    // The rig stood 1.65× a raider tall: in a crowd the king read as a giant
    // toy next to the horde. 0.74 puts him a head above a raider, the way a
    // hero reads in the references, and matches the keep's door and the
    // villagers instead of towering over them.
    this.visual.scale.setScalar(0.74);
    // The boot soles sit 1.05 units below the origin before scaling; the lift
    // shrinks with the rig so the feet stay planted on the courtyard paving.
    this.baseY = 0.79;
    markShadows(this.visual);
    this.slash.castShadow = false;
    this.slash.receiveShadow = false;
  }

  update(hero: RuntimeHero, save: SaveData, dt: number, frenzy = 0): void {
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
    // Ease the gait instead of switching it: the old binary walk snapped into
    // a full-amplitude hop on every tap and froze mid-stride on release.
    this.gait += ((moving ? 1 : 0) - this.gait) * Math.min(1, dt * 8);
    // The stride keeps advancing while slowing down, so the feet finish their
    // step rather than stopping in the air.
    this.stride += dt * (1.6 + this.gait * 7.4);
    const gait = this.gait;
    const stride = this.stride;
    this.legs.forEach((entry, i) => {
      const phase = i === 0 ? 0 : Math.PI;
      const swing = Math.sin(stride + phase);
      entry.leg.rotation.x = swing * 0.34 * gait;
      // The knee folds on the back half of the step: that is what keeps the
      // boot from skating through the grass.
      entry.shin.rotation.x = Math.max(0, Math.sin(stride + phase + 1.05)) * 0.46 * gait;
    });
    // Two small rises per stride instead of a pogo: the torso moves 0.4 units,
    // not 1.7, and the legs (a separate group) stay planted.
    this.body.position.y = Math.abs(Math.cos(stride)) * 0.24 * gait + Math.sin(this.time * 1.6) * 0.2 * (1 - gait);
    this.body.rotation.z = Math.sin(stride) * 0.008 * gait;
    this.body.rotation.x = gait * 0.028;
    this.head.rotation.z = -Math.sin(stride) * 0.01 * gait;
    this.head.rotation.y = Math.sin(this.time * 0.45) * 0.03 * (1 - gait);
    this.armL.rotation.x = -Math.sin(stride) * 0.24 * gait;
    this.armR.rotation.x = Math.sin(stride) * 0.15 * gait;
    this.armL.rotation.z = 0.12 + Math.cos(stride) * 0.02 * gait;
    this.armR.rotation.z = -0.12 - Math.cos(stride) * 0.02 * gait;
    if (this.cape) {
      const flap = Math.sin(this.time * (moving ? 4.4 : 1.6)) * (moving ? 0.045 : 0.018) + gait * 0.04;
      this.cape.rotation.x = 0.22 + flap;
      this.cape.rotation.z = Math.sin(this.time * 3.1) * 0.02 * gait;
    }
    if (this.crown) this.crown.rotation.y = Math.sin(this.time * 0.8) * 0.012;

    // Attack: a compact wrist-led chop with a fast wind-up, not a full-body
    // windmill. The sword still clears the hip at rest.
    const attack = Math.max(0, Math.min(0.22, hero.anim)) / 0.22;
    const progress = 1 - attack;
    const swing = attack > 0 ? Math.sin(Math.pow(progress, 0.7) * Math.PI) : 0;
    this.armR.rotation.x -= swing * 0.95;
    this.swordPivot.rotation.z = -2.5 + swing * 1.35;
    this.swordPivot.rotation.x = swing * 0.28;
    this.armL.rotation.x -= swing * 0.2;
    this.body.rotation.x += swing * 0.055;
    const slashMat = this.slash.material as THREE.MeshBasicMaterial;
    slashMat.color.setHex(hero.id === 'mage' ? 0x9fe3ff : hero.id === 'archer' ? 0xffe0a0 : 0xffd166);
    slashMat.opacity = swing * 0.38;
    this.slash.visible = swing > 0.02;
    this.slash.scale.setScalar(0.68 + swing * 0.2);
    this.slash.rotation.z = -0.4 + swing * 1.1;
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(this.time * 3) * 0.05 + (moving ? 0.08 : 0);
    // Frenzy: the payoff of the combo is visible on the hero, not only a
    // number in the corner. A pulsing gold ring and a brighter slash.
    const auraMat = this.aura.material as THREE.MeshBasicMaterial;
    const heat = Math.max(0, Math.min(1, frenzy / 8));
    this.aura.visible = heat > 0.01;
    auraMat.opacity = heat * (0.24 + Math.sin(this.time * 8.4) * 0.12);
    this.aura.scale.setScalar(0.72 * (1 + Math.sin(this.time * 7) * 0.06));
    if (heat > 0.01) {
      (this.slash.material as THREE.MeshBasicMaterial).color.setHex(0xffc247);
      this.slash.scale.multiplyScalar(1 + heat * 0.08);
    }
    if (hero.hp <= 0 || hero.downCount > 0) {
      this.visual.rotation.z += (-1.2 - this.visual.rotation.z) * Math.min(1, dt * 4);
      this.visual.position.y += (this.baseY - 4 - this.visual.position.y) * Math.min(1, dt * 4);
    } else {
      this.visual.rotation.z += (0 - this.visual.rotation.z) * Math.min(1, dt * 8);
      this.visual.position.y += (this.baseY - this.visual.position.y) * Math.min(1, dt * 8);
    }
  }
}

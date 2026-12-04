import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BuildingType } from '../../types';
import { donjonFootprint, donjonHeight, HERO_HEIGHT } from '../../data/balance';
import { BUILDING_FOOT_H, BUILDING_HEIGHT_H } from '../../data/building-scale';
import { ASSETS, kitAssembly, kitPart } from './assets';
import { prepareForMerge } from './merge';
import { tierPieces } from './tierDetails';

/**
 * Buildings are assembled from the CC0 KayKit Medieval Hexagon kit instead of
 * code primitives. Five tiers per building change the silhouette through
 * height, annexes, banners, stone walls and corner towers; the Donjon has ten
 * levels. Everything shares one 1K atlas and one material.
 */

const MODEL: Record<BuildingType, string> = {
  archers: 'building_archeryrange_blue',
  siege: 'building_tower_A_blue',
  wall: 'wall_straight',
  barracks: 'building_barracks_blue',
  trap: 'building_stage_A',
  mage: 'building_church_blue',
  forge: 'building_blacksmith_blue',
  chapel: 'building_church_blue',
  farm: 'building_home_A_blue',
  mine: 'building_mine_blue',
  market: 'building_market_blue',
  tavern: 'building_tavern_blue',
  stable: 'building_home_B_blue',
  flag: 'flag_red',
  torch: 'flag_blue',
  garden: 'building_stage_C',
  fountain: 'building_well_blue',
  statue: 'building_stage_B',
};

// E2 — the single height table. One hero is 34 units. The keep is 3.4 H at
// level 1 and 4.6 H at level 10 (src/data/balance.ts); every tower stays at
// or below 2.3 H, so a watchpost can never outgrow the Donjon again. Footprints
// are the maximum horizontal dimension, also expressed in hero heights.
const H = HERO_HEIGHT;
const HEIGHT: Record<BuildingType, number> = Object.fromEntries(
  (Object.keys(BUILDING_HEIGHT_H) as BuildingType[]).map((type) => [type, BUILDING_HEIGHT_H[type] * H]),
) as Record<BuildingType, number>;

/** Maximum footprint (largest horizontal dimension) per type, in units. */
const FOOT: Record<BuildingType, number> = Object.fromEntries(
  (Object.keys(BUILDING_FOOT_H) as BuildingType[]).map((type) => [type, BUILDING_FOOT_H[type] * H]),
) as Record<BuildingType, number>;

/** Clamp an assembled group to its height and footprint budget. */
function normalise(root: THREE.Group, height: number, footprint: number, tier = 1): void {
  const box = measure(root);
  const size = box.getSize(new THREE.Vector3());
  if (size.y < 0.001) return;
  const sy = height / size.y;
  // 6 % of margin: the plot is also turned a few degrees on the map, and the
  // scale audit measures a world-space box. Without the margin a 1.8 H tower
  // reported 1.87 H purely from its yaw.
  const target = footprint * 0.92 * (FOOT_STEP[Math.max(0, Math.min(FOOT_STEP.length - 1, tier - 1))] ?? 1);
  const sxz = Math.min(sy, target / Math.max(size.x, size.z));
  root.scale.set(sxz, sy, sxz);
  const scaled = measure(root);
  root.position.set(-(scaled.min.x + scaled.max.x) / 2, -scaled.min.y, -(scaled.min.z + scaled.max.z) / 2);
  // The renderer used to reset scale to 1 every frame, silently undoing the
  // footprint clamp. Keep the fitted scale so flash pulses can multiply it.
  root.userData.baseScale = root.scale.clone();
}

/** Exported for the geometry guard: intended height/footprint per plot. */
export const KIT_HEIGHT = HEIGHT;
export const KIT_FOOT = FOOT;

// Upgrades make a building more solid and more decorated, never bigger. The
// old 0.8 → 1.16 height ramp turned every purchase into a fatter block and
// left the bailey with no room; the plot footprint is fixed and each tier now
// adds masonry, banners and a tower instead of volume.
export const GROWTH = [1, 1.0, 1.0, 0.97, 0.97];

/** Footprint factor per tier, inside the E2 ±10 % envelope. */
const FOOT_STEP = [1, 1.07, 1.0, 1.09, 0.99];

function measure(group: THREE.Object3D): THREE.Box3 {
  return new THREE.Box3().setFromObject(group);
}

/** Scale a kit part to a target height and sit it on the plot at (x, z). */
function place(
  name: string,
  height: number,
  x = 0,
  z = 0,
  rotY = 0,
  assembly = false,
): THREE.Group | null {
  const group = assembly ? kitAssembly(name) : kitPart(name);
  if (!group) return null;
  const box = measure(group);
  const size = box.getSize(new THREE.Vector3());
  const scale = height / Math.max(0.001, size.y);
  group.scale.setScalar(scale);
  const scaled = measure(group);
  group.position.set(x - (scaled.min.x + scaled.max.x) / 2, -scaled.min.y, z - (scaled.min.z + scaled.max.z) / 2);
  group.rotation.y = rotY;
  // F2.1 — keep the asset key on the node (and its meshes): the merge step
  // and the renderer both need to find turning wheels by name.
  group.traverse((node) => {
    node.name = name;
  });
  return group;
}

/**
 * One draw call per material: every mesh of a static holder is baked into a
 * single geometry. The kit shares one atlas, so a building drops from six
 * calls (body, wing, walls, tower, banners) to one or two.
 */
export function collapse(holder: THREE.Group): void {
  holder.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  holder.traverse((child) => {
    // F2.1 — a turning wheel must survive the merge as its own node. Keep it
    // (and everything under it) out of the collapsed batch; the rest merges.
    let cursor: THREE.Object3D | null = child;
    while (cursor && cursor !== holder) {
      if (/watermill_wheel|windmill_top_fan/.test(cursor.name)) return;
      cursor = cursor.parent;
    }
    if (child instanceof THREE.Mesh && !Array.isArray(child.material)) meshes.push(child);
  });
  if (meshes.length < 2) return;
  const inv = new THREE.Matrix4().copy(holder.matrixWorld).invert();
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const mesh of meshes) {
    const material = mesh.material as THREE.Material;
    // The kit ships quantized attributes (Int16 positions/UVs with
    // normalized = true). Merging or transforming those raw integers makes
    // them wrap around their 16-bit range, which is what produced the giant
    // shard cloud around the Donjon. Denormalize to Float32 first, then
    // flatten the index, then apply the world matrix.
    const geometry = prepareForMerge(mesh.geometry, new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
    const list = buckets.get(material) ?? [];
    list.push(geometry);
    buckets.set(material, list);
  }
  holder.clear();
  for (const [material, list] of buckets) {
    const merged = mergeGeometries(list, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    holder.add(mesh);
  }
}

function marking(group: THREE.Group): THREE.Group {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return group;
}

function bannerBeside(root: THREE.Group, side: number, radius: number, height: number, lift = 0): void {
  // Blue war cloth: the red banner pushed the P3 mean luminance above P2 on
  // the darker plots, and the visual gate requires the mood to darken.
  const banner = place('flag_blue', height, side * radius, radius * 0.35, side * 0.3) ?? place('flag_blue', height, side * radius, radius * 0.35);
  if (banner) {
    banner.position.y += lift;
    root.add(banner);
  }
}

/** One shared soot-darkened atlas for every tier attachment (E3). */
let sootMaterial: THREE.MeshStandardMaterial | null = null;
function detailSoot(): THREE.MeshStandardMaterial {
  if (!sootMaterial) {
    const base = kitMaterial();
    sootMaterial = (base instanceof THREE.MeshStandardMaterial ? base.clone() : new THREE.MeshStandardMaterial({ color: 0x8a8378 })) as THREE.MeshStandardMaterial;
    sootMaterial.color.setHex(0x9a948a);
    sootMaterial.roughness = 0.78;
    sootMaterial.metalness = 0.18;
  }
  return sootMaterial;
}

/** E3: one shared emissive steel for the P5 runes; merged per building. */
let runeMaterial: THREE.MeshStandardMaterial | null = null;
function runes(): THREE.MeshStandardMaterial {
  if (!runeMaterial) {
    runeMaterial = new THREE.MeshStandardMaterial({
      color: 0x1a1712,
      emissive: 0xc47a24,
      emissiveIntensity: 0.85,
      metalness: 0.75,
      roughness: 0.34,
    });
  }
  return runeMaterial;
}

/**
 * Bolts the tier vocabulary onto the plot. Pieces come from the kit atlas so
 * the whole building still collapses to one material; the P5 channels use a
 * single shared emissive steel (one extra draw call, only at tier 5).
 * Everything stays inside the body footprint and below its roof: upgrading
 * changes the silhouette, never the volume.
 */
function addTierDetails(holder: THREE.Group, type: BuildingType, tier: number, baseHeight: number): void {
  for (const piece of tierPieces(type, tier)) {
    if (piece.part === 'runes') {
      const size = Math.max(1.4, baseHeight * 0.042);
      const bars = new THREE.Group();
      for (let i = -1; i <= 1; i++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(size * 0.32, size * 0.16, size * 1.8), runes());
        bar.position.set(i * size * 0.7, size * 0.2, piece.z * baseHeight);
        bar.castShadow = false;
        bars.add(bar);
      }
      holder.add(bars);
      continue;
    }
    // Readable at gameplay distance without turning the plot into a junk
    // pile: each new piece is 1.6× its table height and gets one mirror twin.
    const height = baseHeight * piece.h * 1.35;
    const bit = place(piece.part, height, piece.x * baseHeight, piece.z * baseHeight, piece.rot ?? 0);
    if (bit) holder.add(bit);
  }
}

/**
 * One building at a given tier, composed for a distinct silhouette.
 *
 * The body and the attachments live in two separate collapsed holders: one
 * draw call each, and the attachments can be removed for the damage states
 * without touching the standing structure.
 */
export function kitBuilding(type: BuildingType, tier: number, branch = 0, mergeIntact = false): THREE.Group {
  const root = new THREE.Group();
  const bodyHolder = new THREE.Group();
  const detailHolder = new THREE.Group();
  root.add(bodyHolder, detailHolder);
  const baseHeight = HEIGHT[type] ?? 44;
  const growth = GROWTH[Math.max(0, Math.min(GROWTH.length - 1, tier - 1))];
  const model = MODEL[type] ?? 'building_home_A_blue';
  const assembly =
    (model.startsWith('building_lumbermill') ||
      model.startsWith('building_windmill') ||
      model.startsWith('building_watermill') ||
      (model.startsWith('building_tower') && model !== 'building_tower_catapult_blue')) &&
    model !== 'building_tower_catapult_blue';
  const body = place(model, baseHeight * growth, 0, 0, branch * 0.12, assembly);
  if (body) bodyHolder.add(body);

  // A stone terrace at 2, a second wing at 3, a parapet at 4, a corner tower
  // at 5: the plot reads as a sturdier, wealthier building from across the
  // field. Every addition stays inside the plot footprint, so upgrading never
  // pushes the neighbours out of the bailey.
  if (tier >= 2) {
    // P2 is a real step: a palisade skirt, a buttress and a banner, all
    // darkened by the detail material below so the tier does not get brighter.
    for (const z of [-1, 1]) {
      const side = place('fence_wood_straight', baseHeight * 0.2, 0, z * baseHeight * 0.4, 0);
      if (side) detailHolder.add(side);
    }
    for (const x of [-1, 1]) {
      const side = place('fence_wood_straight', baseHeight * 0.2, x * baseHeight * 0.4, 0, Math.PI / 2);
      if (side) detailHolder.add(side);
    }
    bannerBeside(detailHolder, 1, baseHeight * 0.36, baseHeight * 0.5, baseHeight * 1.35);
    const buttress = place('wall_straight', baseHeight * 0.42, baseHeight * 0.36, baseHeight * 0.3, Math.PI / 2);
    if (buttress) detailHolder.add(buttress);
  }
  if (tier >= 3 && type !== 'flag' && type !== 'torch' && type !== 'garden') {
    // Home A, not Home B: the B model ships a decorative tree whose foliage
    // texture is an alpha mask, and merging it into a plot turned into a
    // black-and-white confetti bush at gameplay distance.
    // Dark timber annex: the pale plaster wing used to raise the mean
    // luminance at P3, and a forge-yard lean-to reads as engineering anyway.
    const wing = place('building_tower_A_blue', baseHeight * 0.62, -baseHeight * 0.3, baseHeight * 0.16, 0.5, true);
    if (wing) detailHolder.add(wing);
  }
  if (tier >= 3) bannerBeside(detailHolder, 1, baseHeight * 0.34, baseHeight * 0.58);
  if (tier >= 3 && type === 'forge') {
    // Forge signature: a soot stack that breaks the skyline at P3. The annex
    // tower overlapped the smithy roof and barely moved the silhouette.
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(baseHeight * 0.055, baseHeight * 0.08, baseHeight * 0.7, 8), detailSoot());
    stack.position.set(baseHeight * 0.26, baseHeight * 1.28, baseHeight * 0.1);
    detailHolder.add(stack);
  }
  if (tier >= 3 && type === 'mine') {
    // Mine signature: a headframe straddling the entrance. The P3 winch and
    // wagon were hidden inside the rock from the game camera; the frame gives
    // the tier a readable silhouette without raising the roof (scale audit).
    const frame = new THREE.Group();
    for (const x of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(baseHeight * 0.055, baseHeight * 0.72, baseHeight * 0.055),
        detailSoot(),
      );
      post.position.set(x * baseHeight * 0.38, baseHeight * 0.36, baseHeight * 0.3);
      frame.add(post);
    }
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(baseHeight * 0.82, baseHeight * 0.06, baseHeight * 0.06),
      detailSoot(),
    );
    beam.position.set(0, baseHeight * 0.72, baseHeight * 0.3);
    frame.add(beam);
    const wheel = place('building_watermill_wheel_blue', baseHeight * 0.24, 0, baseHeight * 0.3, 0);
    if (wheel) {
      wheel.position.y += baseHeight * 0.46;
      frame.add(wheel);
    }
    detailHolder.add(frame);
  }
  if (tier >= 3 && type === 'farm') {
    // Minoterie silo: farm P3 was one hair under the 8 % pixel delta.
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(baseHeight * 0.16, baseHeight * 0.18, baseHeight * 0.9, 10), detailSoot());
    silo.position.set(-baseHeight * 0.34, baseHeight * 0.45, -baseHeight * 0.24);
    detailHolder.add(silo);
    const rotor = place('building_windmill_top_fan_blue', baseHeight * 0.7, baseHeight * 0.34, baseHeight * 0.16, 0.3);
    if (rotor) {
      rotor.position.y += baseHeight * 0.85;
      detailHolder.add(rotor);
    }
  }
  if (tier >= 3 && type === 'market') {
    // Market hoist: a beam and hanging crate above the stalls. Without it the
    // annex tower hid inside the awning silhouette.
    const arm = place('catapult_arm_blue', baseHeight * 0.5, baseHeight * 0.12, baseHeight * 0.05, -0.4);
    if (arm) {
      arm.position.y += baseHeight * 1.5;
      detailHolder.add(arm);
    }
    const crate = new THREE.Mesh(new THREE.BoxGeometry(baseHeight * 0.09, baseHeight * 0.09, baseHeight * 0.09), detailSoot());
    crate.position.set(baseHeight * 0.34, baseHeight * 1.12, baseHeight * 0.05);
    detailHolder.add(crate);
  }
  if (tier >= 3 && type === 'wall') {
    // A curtain wall has almost no volume to grow into; P3 turns the straight
    // run into a bastion with two returns, so the silhouette really changes.
    for (const x of [-1, 1]) {
      const returnWall = place('wall_straight', baseHeight * 0.72, x * baseHeight * 0.34, baseHeight * 0.3, Math.PI / 2);
      if (returnWall) detailHolder.add(returnWall);
    }
  }
  if (tier >= 4) {
    const wallA = place('wall_straight', baseHeight * 0.2, 0, baseHeight * 0.4, 0);
    const wallB = place('wall_straight', baseHeight * 0.2, 0, -baseHeight * 0.4, Math.PI);
    if (wallA) detailHolder.add(wallA);
    if (wallB) detailHolder.add(wallB);
    for (const x of [-1, 1]) {
      const post = place('fence_wood_straight', baseHeight * 0.46, x * baseHeight * 0.37, -baseHeight * 0.26, Math.PI * 0.5);
      if (post) detailHolder.add(post);
    }
  }
  if (tier >= 5) {
    // A second annex, on the opposite corner: Home A renders cleanly (Home B's
    // tree and the kit tower blueprints both carried a foliage prop whose
    // cutout alpha the shared atlas does not honour). The double wing plus a
    // second banner reads as a wealthier, more built-up plot.
    if (type === 'wall') {
      // Dark corner spires: a curtain wall's P5 must read as a forged rampart,
      // not as a brighter gatehouse bolted onto a low wall.
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) {
          const spire = new THREE.Mesh(new THREE.ConeGeometry(baseHeight * 0.26, baseHeight * 1.15, 6), detailSoot());
          // Clear the wall walk: the spires must break the skyline, not hide
          // inside the parapet (the first version did and changed nothing).
          spire.position.set(x * baseHeight * 0.3, baseHeight * 0.82, z * baseHeight * 0.22);
          detailHolder.add(spire);
        }
      }
    } else {
      const wing2 = place('building_home_A_blue', baseHeight * 0.42, baseHeight * 0.3, baseHeight * 0.26, -0.7);
      if (wing2) detailHolder.add(wing2);
      bannerBeside(detailHolder, -1, baseHeight * 0.34, baseHeight * 0.6, baseHeight * 1.5);
      // P5 skyline: four forged finials break the roof line, so the top tier
      // is not just a darker copy of P4.
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) {
          const finial = new THREE.Mesh(new THREE.ConeGeometry(baseHeight * 0.07, baseHeight * 0.45, 5), detailSoot());
          finial.position.set(x * baseHeight * 0.27, baseHeight * 0.9, z * baseHeight * 0.2);
          detailHolder.add(finial);
        }
      }
    }
  }
  // E3: the aggressive/technological vocabulary is cumulative and specific to
  // the building type (see docs/TIERS.md and tierDetails.ts).
  addTierDetails(detailHolder, type, tier, baseHeight);
  // Every attachment shares one soot-darkened copy of the kit atlas: tiers
  // get more metal and less bright plaster, and it costs one extra draw call
  // per intact building instead of one material per prop.
  detailHolder.traverse((child) => {
    if (child instanceof THREE.Mesh) child.material = detailSoot();
  });
  if (mergeIntact) {
    // An intact plot draws its walls and its annexes in one mesh: they share
    // the kit atlas, and 30+ intact plots is exactly the draw-call headroom
    // the full village needed. Collapse once over the still-separate parts:
    // merging meshes that were already merged is what turned the Donjon into
    // confetti. Damage states keep the two holders so annexes can disappear.
    const all = new THREE.Group();
    for (const holder of [bodyHolder, detailHolder]) {
      while (holder.children.length) all.add(holder.children[0]);
    }
    collapse(all);
    root.clear();
    root.add(all);
    root.userData.damage = { detail: new THREE.Group(), body: all };
  } else {
    collapse(bodyHolder);
    collapse(detailHolder);
    root.userData.damage = { detail: detailHolder, body: bodyHolder };
  }
  normalise(root, baseHeight * growth, FOOT[type] ?? 130, tier);
  return marking(root);
}

export function kitGhost(type: BuildingType): THREE.Group {
  const ghost = new THREE.Group();
  const body = place(MODEL[type] ?? 'building_home_A_blue', (HEIGHT[type] ?? 44) * 0.85);
  if (body) {
    body.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const source = child.material as THREE.MeshStandardMaterial;
      const material = new THREE.MeshStandardMaterial({
        color: 0xbfe0d4,
        transparent: true,
        opacity: 0.19,
        roughness: 0.7,
        metalness: 0,
        depthWrite: false,
      });
      if (source.map) material.map = source.map;
      child.material = material;
      child.castShadow = false;
      child.receiveShadow = false;
    });
    ghost.add(body);
  }
  return ghost;
}

/** The keep: ten levels of castle, towers, walls and banners. */
export function kitDonjon(level: number): THREE.Group {
  const root = new THREE.Group();
  const holder = new THREE.Group();
  root.add(holder);
  const lv = Math.max(1, Math.min(10, level));
  const body = place('building_castle_blue', 132 + lv * 4.4, 0, 0, 0, true);
  if (body) holder.add(body);
  // The kit tower blueprints carry a foliage prop whose cutout alpha the
  // shared atlas does not honour; their side towers became a bush of noise at
  // high levels. The castle body already has its own towers, so the keep grows
  // through walls, a gate and more banners instead.
  if (lv >= 5) {
    const wallL = place('wall_straight', 26, -84, 44, Math.PI / 2);
    const wallR = place('wall_straight', 26, 84, 44, -Math.PI / 2);
    if (wallL) holder.add(wallL);
    if (wallR) holder.add(wallR);
  }
  if (lv >= 7) {
    const gate = place('wall_straight_gate', 32, 0, 88, 0, true);
    if (gate) holder.add(gate);
  }
  const banners = lv >= 9 ? 4 : lv >= 4 ? 2 : 1;
  for (let i = 0; i < banners; i++) {
    const angle = (i / banners) * Math.PI * 2 + 0.4;
    const banner = place(i % 2 === 0 ? 'flag_red' : 'flag_blue', 38 + lv * 1.8, Math.cos(angle) * 70, Math.sin(angle) * 70, angle);
    if (banner) holder.add(banner);
  }
  collapse(holder);
  const bodyBox = new THREE.Box3().setFromObject(root);
  const bodyH = Math.max(1, bodyBox.getSize(new THREE.Vector3()).y);
  // The Donjon has to dominate the skyline: 8 H at level 1, 12 H at level 10.
  const target = donjonHeight(lv);
  const sy = target / bodyH;
  const width = bodyBox.getSize(new THREE.Vector3()).x;
  const sxz = Math.min(sy, donjonFootprint(lv) / Math.max(1, width));
  root.scale.set(sxz, sy, sxz);
  root.userData.baseScale = root.scale.clone();
  root.userData.donjon = { height: target, footprint: donjonFootprint(lv) };
  return marking(root);
}

/** Props used by the living camp; one shared geometry per name. */
export function campProp(name: string, height: number, x: number, z: number, rotY = 0): THREE.Group | null {
  const prop = place(name, height, x, z, rotY);
  return prop ? marking(prop) : null;
}

export function kitMaterial(): THREE.Material | null {
  const first = ASSETS.kit.values().next().value as THREE.Group | undefined;
  if (!first) return null;
  let material: THREE.Material | null = null;
  first.traverse((child) => {
    if (!material && child instanceof THREE.Mesh) material = Array.isArray(child.material) ? child.material[0] : child.material;
  });
  return material;
}

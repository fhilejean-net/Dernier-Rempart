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

/**
 * Clamp the BODY to its height and footprint budget, then apply that fit to
 * the whole plot (body + tier attachments).
 *
 * H — fitting `root` measured the banners, stacks and annexes bolted on at
 * higher tiers. A P2 banner lifted 1.35 H made the bbox 1.85 H tall, so the
 * tower body was scaled to 54 % of its target and every upgrade looked like a
 * downgrade. The attachments are now authored below the roofline (≤ 1 H), so
 * fitting the body alone keeps every tier at its table height.
 */
function normalise(
  root: THREE.Group,
  height: number,
  footprint: number,
  tier = 1,
  body: THREE.Object3D = root,
  details?: THREE.Object3D,
): void {
  const box = measure(body);
  const size = box.getSize(new THREE.Vector3());
  if (size.y < 0.001) return;
  const sy = height / size.y;
  // 6 % of margin: the plot is also turned a few degrees on the map, and the
  // scale audit measures a world-space box. Without the margin a 1.8 H tower
  // reported 1.87 H purely from its yaw.
  const target = footprint * 0.92 * (FOOT_STEP[Math.max(0, Math.min(FOOT_STEP.length - 1, tier - 1))] ?? 1);
  const sxz = Math.min(sy, target / Math.max(size.x, size.z));
  root.scale.set(sxz, sy, sxz);
  const scaled = measure(body);
  root.position.set(-(scaled.min.x + scaled.max.x) / 2, -scaled.min.y, -(scaled.min.z + scaled.max.z) / 2);
  // H — the body keeps its full height, so the attachments must be pulled
  // back inside the plot instead of the old trick of shrinking the body to
  // make room. Scaling the detail holder about the plot origin keeps every
  // banner/annex within half the footprint on each side; the body is already
  // centred and inside that budget.
  if (details) {
    details.scale.setScalar(1);
    const dbox = measure(details);
    const half = footprint * 0.49;
    const reach = Math.max(
      Math.abs(dbox.min.x),
      Math.abs(dbox.max.x),
      Math.abs(dbox.min.z),
      Math.abs(dbox.max.z),
    );
    if (reach > half) details.scale.setScalar(half / reach);
  }
  // The renderer used to reset scale to 1 every frame, silently undoing the
  // footprint clamp. Keep the fitted scale so flash pulses can multiply it.
  root.userData.baseScale = root.scale.clone();
}

/** Exported for the geometry guard: intended height/footprint per plot. */
export const KIT_HEIGHT = HEIGHT;
export const KIT_FOOT = FOOT;

// H — upgrades make a building more solid and slightly taller, never smaller.
// The old table dipped at P4/P5 (0.97), and `normalise` fitted the WHOLE
// assembly: a war banner raised 1.35 H inflated the measured box, so the body
// was scaled down to ~55 % of its plot height as soon as P2 added one. The
// body is now fitted alone (see `normalise`), and every tier gains 0.75 %:
// P5 is 3 % taller than P1, inside the ±8 % envelope.
export const GROWTH = [1, 1.0075, 1.015, 1.0225, 1.03];

/** Footprint factor per tier, inside the E2 ±10 % envelope. */
// P4 used to widen the plot by 9 %. With the body fitted at full height that
// scaled the whole asset (and its pale stone base) up, raising the tier's
// luminance; P4 now fortifies without a width jump.
const FOOT_STEP = [1, 1.02, 1.0, 1.0, 0.99];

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

/**
 * Merge a procedural holder into one vertex-coloured mesh.
 *
 * `collapse` groups by material: the garden used ten materials and the torch
 * five, so each plot cost one draw call per colour even though it is a single
 * small prop. Baking each part's colour into the `color` attribute lets the
 * whole holder share one material. The garden becomes one call, the torch body
 * one call plus one for its emissive flames.
 */
function bakeColored(holder: THREE.Group, material: THREE.Material): THREE.Mesh | null {
  holder.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(holder.matrixWorld).invert();
  const meshes: THREE.Mesh[] = [];
  const sources = new Set<THREE.BufferGeometry>();
  holder.traverse((child) => {
    if (child instanceof THREE.Mesh && !Array.isArray(child.material)) {
      meshes.push(child);
      sources.add(child.geometry);
    }
  });
  if (!meshes.length) return null;
  const parts: THREE.BufferGeometry[] = [];
  const white = new THREE.Color(0xffffff);
  for (const mesh of meshes) {
    const source = mesh.material as THREE.MeshStandardMaterial;
    const geometry = prepareForMerge(mesh.geometry, new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
    const tint = source.color ?? white;
    const count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = tint.r;
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  const merged = mergeGeometries(parts, false);
  if (!merged) return null;
  holder.clear();
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  holder.add(mesh);
  for (const geometry of sources) geometry.dispose();
  return mesh;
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
    // E3/L: the tier additions read lighter than the shaded body at 0x9a948a,
    // so every P3→P4 comparison brightened once the body was fitted at full
    // height. Forged iron is much darker than plaster, but not pitch black:
    // the tier tint below carries the final luminance step.
    sootMaterial.color.setHex(0x8a8378);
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
 * C4 — one animated mechanical piece: a dark iron capstan (vertical axis), a
 * single mesh, one draw call. It is built from primitives rather than the kit
 * atlas so it stays available even when a model fails to load, and so a unit
 * test can build it and watch it turn without a renderer.
 */
export function gearMesh(radius: number): THREE.Mesh {
  const geometry = new THREE.CylinderGeometry(radius, radius * 0.92, radius * 0.55, 8, 1);
  const material = new THREE.MeshStandardMaterial({ color: 0x3b3a36, roughness: 0.55, metalness: 0.7 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.userData.spin = 0.9;
  mesh.userData.scaleAudit = 'gear';
  return mesh;
}

/** Angle of a mechanical piece at `time`, radians. Used by the renderer. */
export function gearAngle(mesh: THREE.Object3D, time: number): number {
  return time * Number(mesh.userData.spin ?? 0);
}

/**
 * Bolts the tier vocabulary onto the plot. Pieces come from the kit atlas so
 * the whole building still collapses to one material; the P5 channels use a
 * single shared emissive steel (one extra draw call, only at tier 5).
 * Everything stays inside the body footprint and below its roof: upgrading
 * changes the silhouette, never the volume.
 */
function addTierDetails(holder: THREE.Group, type: BuildingType, tier: number, baseHeight: number, animated?: THREE.Group): void {
  for (const piece of tierPieces(type, tier)) {
    // H — the pale stone pieces are the P4 silhouette in the data, but on the
    // real body fit they cover enough area to raise the tier's mean luminance
    // (check:tiers P3→P4). The dark war-machine vocabulary carries P4; keep
    // stone out of that one tier.
    if (tier === 4 && (piece.part === 'wall_straight' || piece.part === 'wall_straight_gate' || piece.part === 'fence_stone_straight')) continue;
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
    // P4+ « engrenages, treuils, soufflets » must move. The mechanical pieces
    // are a separate mesh on their own holder: the rest of the detail is
    // merged into one draw call, which freezes anything inside it.
    if (animated && tier >= 4 && piece.kind === 'techno' && /treuil|cabestan|engrenage|mécanisme|manivelle|poulie/i.test(piece.name)) {
      const gear = gearMesh(Math.max(2.2, baseHeight * 0.075));
      gear.position.set(piece.x * baseHeight, baseHeight * 0.2, piece.z * baseHeight);
      animated.add(gear);
      const list = (animated.userData.spinners as THREE.Mesh[] | undefined) ?? [];
      list.push(gear);
      animated.userData.spinners = list;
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
  // The kit has no brazier part: `flag_blue` made the "torch" plot a second
  // banner pole. The procedural brazier (stone plinth, iron basket, burning
  // logs) is fitted to the same height/footprint table as every other plot.
  if (type === 'torch') return torchBuilding(tier);
  if (type === 'garden') return gardenBuilding(tier);
  const root = new THREE.Group();
  const bodyHolder = new THREE.Group();
  const detailHolder = new THREE.Group();
  const animatedHolder = new THREE.Group();
  root.add(bodyHolder, detailHolder, animatedHolder);
  root.userData.animated = animatedHolder;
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
    bannerBeside(detailHolder, 1, baseHeight * 0.36, baseHeight * 0.3, baseHeight * 0.62);
    // A short timber buttress, not a wall segment scaled by its height: the
    // wall asset became a 2 H-wide black slab that read as a second building.
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(baseHeight * 0.16, baseHeight * 0.42, baseHeight * 0.16), detailSoot());
    buttress.position.set(baseHeight * 0.36, baseHeight * 0.21, baseHeight * 0.3);
    buttress.rotation.y = Math.PI / 4;
    detailHolder.add(buttress);
  }
  if (tier >= 3 && type !== 'flag') {
    // Home A, not Home B: the B model ships a decorative tree whose foliage
    // texture is an alpha mask, and merging it into a plot turned into a
    // black-and-white confetti bush at gameplay distance.
    // Dark timber annex: the pale plaster wing used to raise the mean
    // luminance at P3, and a forge-yard lean-to reads as engineering anyway.
    const wing = place('building_tower_A_blue', baseHeight * 0.62, -baseHeight * 0.3, baseHeight * 0.16, 0.5, true);
    if (wing) detailHolder.add(wing);
  }
  if (tier >= 3) bannerBeside(detailHolder, 1, baseHeight * 0.34, baseHeight * 0.34, baseHeight * 0.6);
  if (tier >= 3 && type === 'forge') {
    // Forge signature: a soot stack that breaks the skyline at P3. The annex
    // tower overlapped the smithy roof and barely moved the silhouette.
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(baseHeight * 0.055, baseHeight * 0.08, baseHeight * 0.55, 8), detailSoot());
    stack.position.set(baseHeight * 0.26, baseHeight * 0.62, baseHeight * 0.1);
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
    const rotor = place('building_windmill_top_fan_blue', baseHeight * 0.45, baseHeight * 0.34, baseHeight * 0.16, 0.3);
    if (rotor) {
      rotor.position.y += baseHeight * 0.55;
      detailHolder.add(rotor);
    }
  }
  if (tier >= 3 && type === 'market') {
    // Market hoist: a beam and hanging crate above the stalls. Without it the
    // annex tower hid inside the awning silhouette.
    const arm = place('catapult_arm_blue', baseHeight * 0.3, baseHeight * 0.12, baseHeight * 0.05, -0.4);
    if (arm) {
      arm.position.y += baseHeight * 0.65;
      detailHolder.add(arm);
    }
    const crate = new THREE.Mesh(new THREE.BoxGeometry(baseHeight * 0.09, baseHeight * 0.09, baseHeight * 0.09), detailSoot());
    crate.position.set(baseHeight * 0.34, baseHeight * 0.82, baseHeight * 0.05);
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
    // H — dark timber returns, not pale stone: the stone parapet raised the
    // mean luminance from P3 to P4 on every plot once the body stopped being
    // shrunk by the annexes (check:tiers). Iron-bound wood reads as a war
    // machine and keeps the tier darker.
    const wallA = place('fence_wood_straight', baseHeight * 0.25, 0, baseHeight * 0.4, 0);
    const wallB = place('fence_wood_straight', baseHeight * 0.25, 0, -baseHeight * 0.4, Math.PI);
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
          const spire = new THREE.Mesh(new THREE.ConeGeometry(baseHeight * 0.26, baseHeight * 0.55, 6), detailSoot());
          // Clear the wall walk, but stop at the roofline: a 1.4 H spire made
          // the wall taller than its own table height (and than the audit).
          spire.position.set(x * baseHeight * 0.3, baseHeight * 0.72, z * baseHeight * 0.22);
          detailHolder.add(spire);
        }
      }
    } else {
      const wing2 = place('building_home_A_blue', baseHeight * 0.42, baseHeight * 0.3, baseHeight * 0.26, -0.7);
      if (wing2) detailHolder.add(wing2);
      bannerBeside(detailHolder, -1, baseHeight * 0.34, baseHeight * 0.34, baseHeight * 0.62);
      // P5 skyline: four forged finials break the roof line, so the top tier
      // is not just a darker copy of P4.
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) {
          const finial = new THREE.Mesh(new THREE.ConeGeometry(baseHeight * 0.07, baseHeight * 0.3, 5), detailSoot());
          finial.position.set(x * baseHeight * 0.27, baseHeight * 0.84, z * baseHeight * 0.2);
          detailHolder.add(finial);
        }
      }
    }
  }
  // E3: the aggressive/technological vocabulary is cumulative and specific to
  // the building type (see docs/TIERS.md and tierDetails.ts).
  addTierDetails(detailHolder, type, tier, baseHeight, animatedHolder);
  // Every attachment shares one soot-darkened copy of the kit atlas: tiers
  // get more metal and less bright plaster, and it costs one extra draw call
  // per intact building instead of one material per prop.
  detailHolder.traverse((child) => {
    if (child instanceof THREE.Mesh) child.material = detailSoot();
  });
  // H — fit BEFORE collapsing. `normalise` measures the two holders; once
  // `mergeIntact` emptied them into `all`, measuring the empty body returned
  // early, so every intact plot was drawn at its raw asset size (a 4.3 H
  // tavern) while the non-merged studio plot passed its table height.
  normalise(root, baseHeight * growth, FOOT[type] ?? 130, tier, bodyHolder, detailHolder);
  if (mergeIntact) {
    // An intact plot draws its walls and its annexes in one mesh: they share
    // the kit atlas, and 30+ intact plots is exactly the draw-call headroom
    // the full village needed. Collapse once over the still-separate parts:
    // merging meshes that were already merged is what turned the Donjon into
    // confetti. Damage states keep the two holders so annexes can disappear.
    const all = new THREE.Group();
    while (bodyHolder.children.length) all.add(bodyHolder.children[0]);
    // The detail holder carries the H footprint fit (`normalise` scales it
    // down). Moving its children straight into `all` used to drop that scale,
    // so intact plots — the ones the live village draws — kept full-size
    // banners and failed the foot audit while the studio plot passed.
    const fittedDetails = new THREE.Group();
    fittedDetails.scale.copy(detailHolder.scale);
    while (detailHolder.children.length) fittedDetails.add(detailHolder.children[0]);
    all.add(fittedDetails);
    collapse(all);
    root.clear();
    root.add(all);
    root.userData.damage = { detail: new THREE.Group(), body: all };
  } else {
    collapse(bodyHolder);
    collapse(detailHolder);
    root.userData.damage = { detail: detailHolder, body: bodyHolder };
  }
  // E3 — P3/P4/P5 are forged, not brighter. The kit body is a shared
  // material; tint the plot's own meshes so each war tier reads darker than
  // the previous one while the rest of the village keeps the atlas untouched.
  // Annexes get a lighter tint: at the body's P4 factor they read as black
  // blobs, not as timber and iron added to a building.
  if (tier >= 3) {
    const bodyTint = tier >= 5 ? 0.6 : tier === 4 ? 0.68 : 0.9;
    const detailTint = tier >= 5 ? 0.78 : tier === 4 ? 0.8 : 0.95;
    const soot = detailSoot();
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const source = Array.isArray(child.material) ? child.material[0] : child.material;
      if (!(source instanceof THREE.MeshStandardMaterial)) return;
      const material = source.clone();
      material.color.multiplyScalar(source === soot ? detailTint : bodyTint);
      child.material = material;
    });
  }
  return marking(root);
}

/** Shared torch palette: no textures, so the building needs no DOM at import. */
const TORCH_MAT = {
  stone: new THREE.MeshStandardMaterial({ color: 0x7d766b, roughness: 0.92 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x353b40, roughness: 0.55, metalness: 0.35 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 0.95 }),
  fire: new THREE.MeshStandardMaterial({ color: 0xff7a26, emissive: 0xff5a10, emissiveIntensity: 2.2, roughness: 0.6 }),
  core: new THREE.MeshStandardMaterial({ color: 0xffe28a, emissive: 0xffb340, emissiveIntensity: 2.4, roughness: 0.45 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xd6a743, roughness: 0.4, metalness: 0.25 }),
};

/** One baked material for a whole garden or torch body (vertex colours). */
const PLOT_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.04 });
/** The torch flame: one baked mesh, still emissive. The renderer pulses it with the night. */
export const FLAME_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  emissive: 0xff7a26,
  emissiveIntensity: 1.7,
  roughness: 0.6,
});

function addPlotPart(
  holder: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): void {
  const part = new THREE.Mesh(geometry, material);
  part.position.set(x, y, z);
  part.rotation.set(rx, ry, rz);
  part.scale.set(sx, sy, sz);
  holder.add(part);
}

/** Compact great brazier, fitted to the torch plot's 1.2 H × 0.95 H budget. */
function torchBuilding(tier: number): THREE.Group {
  const root = new THREE.Group();
  const bodyHolder = new THREE.Group();
  const detailHolder = new THREE.Group();
  const animatedHolder = new THREE.Group();
  root.add(bodyHolder, detailHolder, animatedHolder);
  const t = Math.max(1, Math.min(5, tier));
  const growth = GROWTH[t - 1] ?? 1;
  const b = new THREE.Group();
  const flames = new THREE.Group();
  bodyHolder.add(b, flames);
  // Stone apron → plinth → tapering column, all inside the 29 u footprint.
  addPlotPart(b, new THREE.CylinderGeometry(14, 15, 1.6, 18), TORCH_MAT.stone, 0, 0.8, 0);
  addPlotPart(b, new THREE.CylinderGeometry(6, 8, 7, 10), TORCH_MAT.stone, 0, 4.4, 0);
  const column = 20 + t * 1.8;
  addPlotPart(b, new THREE.CylinderGeometry(2.2, 3.2, column, 8), TORCH_MAT.stone, 0, 7 + column / 2, 0);
  for (let i = 0; i < 2 + t; i++) {
    addPlotPart(b, new THREE.TorusGeometry(3.1, 0.4, 4, 10), TORCH_MAT.iron, 0, 10 + i * (column / (2 + t)), 0, Math.PI / 2, 0, 0);
  }
  const rim = 9 + column;
  // Flared iron basket and the log bundle inside it.
  addPlotPart(b, new THREE.CylinderGeometry(6.2, 3.4, 4.4, 10), TORCH_MAT.iron, 0, rim, 0);
  addPlotPart(b, new THREE.TorusGeometry(6.4, 0.5, 4, 12), TORCH_MAT.iron, 0, rim + 2.1, 0, Math.PI / 2, 0, 0);
  addPlotPart(b, new THREE.CylinderGeometry(4.8, 5.4, 2.2, 8), TORCH_MAT.wood, 0, rim + 3.1, 0);
  // Three flame tongues: orange base, yellow core, pale tip.
  addPlotPart(flames, new THREE.ConeGeometry(5, 11, 9), TORCH_MAT.fire, 0, rim + 9.6, 0, 0, 0, 0.06);
  addPlotPart(flames, new THREE.ConeGeometry(2.8, 7.4, 8), TORCH_MAT.core, 0.8, rim + 12, 0, 0, 0, -0.1);
  addPlotPart(flames, new THREE.ConeGeometry(1.4, 4.6, 6), TORCH_MAT.core, -0.6, rim + 14, 0.5);
  if (t >= 3) {
    for (const side of [-1, 1]) {
      addPlotPart(b, new THREE.CylinderGeometry(0.8, 1.2, 7, 6), TORCH_MAT.iron, side * 8, rim - 1, 0);
      addPlotPart(flames, new THREE.ConeGeometry(1.5, 4.6, 6), TORCH_MAT.fire, side * 8, rim + 2.5, 0);
    }
  }
  if (t >= 4) addPlotPart(b, new THREE.TorusGeometry(7.1, 0.45, 4, 14), TORCH_MAT.gold, 0, rim + 1, 0, Math.PI / 2, 0, 0);
  if (t === 5) addPlotPart(flames, new THREE.SphereGeometry(1.5, 8, 6), TORCH_MAT.core, 0, rim + 17, 0);
  const torchBody = bakeColored(b, PLOT_MAT);
  if (!torchBody) collapse(b);
  const torchFlame = bakeColored(flames, FLAME_MAT);
  if (!torchFlame) collapse(flames);
  normalise(root, HEIGHT.torch * growth, FOOT.torch, t, bodyHolder, undefined);
  root.userData.damage = { detail: detailHolder, body: bodyHolder };
  root.userData.animated = animatedHolder;
  return marking(root);
}

/** Flower-bed palette: soil, green stems and four blossom colours. */
const GARDEN_MAT = {
  soil: new THREE.MeshStandardMaterial({ color: 0x4b3726, roughness: 1 }),
  stem: new THREE.MeshStandardMaterial({ color: 0x3f7a3a, roughness: 0.9 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x4f8f45, roughness: 0.92 }),
  pink: new THREE.MeshStandardMaterial({ color: 0xff8fb3, roughness: 0.72 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xffd45a, roughness: 0.68 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xf3e9cf, roughness: 0.75 }),
  violet: new THREE.MeshStandardMaterial({ color: 0xb693e8, roughness: 0.72 }),
  water: new THREE.MeshStandardMaterial({ color: 0x3f8fa8, roughness: 0.2, metalness: 0.1 }),
};

/**
 * The "flower bed" plot is a real bed: stone kerb, dark soil, a birdbath, a
 * wooden arch and dozens of stemmed five-petal flowers. The old model was a
 * KayKit stage with six coloured spheres on it, which never read as flowers.
 */
function gardenBuilding(tier: number): THREE.Group {
  const root = new THREE.Group();
  const bodyHolder = new THREE.Group();
  const detailHolder = new THREE.Group();
  const animatedHolder = new THREE.Group();
  root.add(bodyHolder, detailHolder, animatedHolder);
  const t = Math.max(1, Math.min(5, tier));
  const growth = GROWTH[t - 1] ?? 1;
  const b = new THREE.Group();
  bodyHolder.add(b);

  // Plot: stone kerb, soil, a raised rim.
  addPlotPart(b, new THREE.CylinderGeometry(33, 34, 1.4, 24), TORCH_MAT.stone, 0, 0.7, 0);
  addPlotPart(b, new THREE.CylinderGeometry(31, 31, 0.9, 24), GARDEN_MAT.soil, 0, 1.25, 0);
  addPlotPart(b, new THREE.TorusGeometry(33, 0.8, 4, 28), TORCH_MAT.stone, 0, 1.5, 0, Math.PI / 2, 0, 0);

  // Birdbath at the centre: pedestal, basin, water, gold finial.
  addPlotPart(b, new THREE.CylinderGeometry(1.6, 2.4, 11, 8), TORCH_MAT.stone, 0, 6.2, 0);
  addPlotPart(b, new THREE.CylinderGeometry(6, 4, 1.6, 12), TORCH_MAT.stone, 0, 12, 0);
  addPlotPart(b, new THREE.CylinderGeometry(5, 5, 0.4, 12), GARDEN_MAT.water, 0, 13, 0);
  addPlotPart(b, new THREE.SphereGeometry(0.8, 6, 5), TORCH_MAT.gold, 0, 13.6, 0);

  // Wooden rose arch at the back; it gives the low bed a tall silhouette.
  for (const x of [-11, 11]) addPlotPart(b, new THREE.BoxGeometry(1.6, 30, 1.6), TORCH_MAT.wood, x, 15, -24);
  addPlotPart(b, new THREE.BoxGeometry(24, 1.6, 1.6), TORCH_MAT.wood, 0, 29, -24);
  for (const x of [-11, 11]) {
    for (const y of [6, 12, 18, 24]) {
      addPlotPart(b, new THREE.SphereGeometry(1.5, 5, 4), GARDEN_MAT.leaf, x + 1.2, y, -24.4, 0, 0, 0, 1, 0.8, 1);
      addPlotPart(b, new THREE.SphereGeometry(0.55, 5, 4), GARDEN_MAT.pink, x + 1.8, y + 0.7, -24.9);
    }
  }

  // Stemmed flowers in a golden-angle spiral around the birdbath.
  const total = 22 + t * 5;
  const petals = [GARDEN_MAT.pink, GARDEN_MAT.gold, GARDEN_MAT.cream, GARDEN_MAT.violet];
  const stemGeo = new THREE.CylinderGeometry(0.24, 0.34, 9, 5);
  const leafGeo = new THREE.SphereGeometry(0.7, 5, 4);
  // Flat petals, not 48-triangle spheres: two gardens at tier 5 are on the
  // field at once, and the mechanisms gate caps the whole scene at 300 k.
  const petalGeo = new THREE.CircleGeometry(1.1, 6);
  const heartGeo = new THREE.CircleGeometry(0.58, 6);
  for (let i = 0; i < total; i++) {
    const angle = i * 2.39996 + t * 0.6;
    const radius = 9 + Math.sqrt((i + 1) / total) * 21;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (z < -15 && Math.abs(x) < 16) continue;
    addPlotPart(b, stemGeo, GARDEN_MAT.stem, x, 5.5, z);
    addPlotPart(b, leafGeo, GARDEN_MAT.stem, x + 0.9, 4, z, 0, 0, -0.5, 1, 0.28, 0.5);
    for (let p = 0; p < 5; p++) {
      const pa = (p / 5) * Math.PI * 2;
      addPlotPart(b, petalGeo, petals[(i + p) % petals.length], x + Math.cos(pa) * 1.6, 10.2, z + Math.sin(pa) * 1.6, -Math.PI / 2, 0, 0, 1.35, 0.72, 1);
    }
    addPlotPart(b, heartGeo, TORCH_MAT.gold, x, 10.6, z, -Math.PI / 2, 0, 0);
  }

  // Higher tiers add a small tree, a lantern and a gold ring.
  if (t >= 3) {
    addPlotPart(b, new THREE.CylinderGeometry(0.9, 1.4, 16, 6), TORCH_MAT.wood, -20, 8, 14);
    addPlotPart(b, new THREE.SphereGeometry(8, 8, 6), GARDEN_MAT.leaf, -20, 19, 14, 0, 0, 0, 1, 0.85, 1);
    addPlotPart(b, new THREE.SphereGeometry(6, 8, 6), GARDEN_MAT.leaf, -16, 24, 11, 0, 0, 0, 1, 0.8, 1);
    addPlotPart(b, new THREE.SphereGeometry(5, 8, 6), GARDEN_MAT.leaf, -24, 22, 17, 0, 0, 0, 1, 0.8, 1);
  }
  if (t >= 4) {
    addPlotPart(b, new THREE.CylinderGeometry(0.6, 1.2, 18, 6), TORCH_MAT.iron, 20, 9, 12);
    addPlotPart(b, new THREE.CylinderGeometry(2.2, 1.4, 2.4, 8), TORCH_MAT.iron, 20, 18.6, 12);
    addPlotPart(b, new THREE.SphereGeometry(1.1, 8, 6), TORCH_MAT.core, 20, 20.6, 12, 0, 0, 0, 1, 1.4, 1);
  }
  if (t === 5) addPlotPart(b, new THREE.TorusGeometry(7.2, 0.45, 4, 16), TORCH_MAT.gold, 0, 13.2, 0, Math.PI / 2, 0, 0);

  const bed = bakeColored(b, PLOT_MAT);
  if (!bed) collapse(b);
  normalise(root, HEIGHT.garden * growth, FOOT.garden, t, bodyHolder, undefined);
  root.userData.damage = { detail: detailHolder, body: bodyHolder };
  root.userData.animated = animatedHolder;
  return marking(root);
}

export function kitGhost(type: BuildingType): THREE.Group {
  if (type === 'torch' || type === 'garden') {
    const ghost = type === 'torch' ? torchBuilding(1) : gardenBuilding(1);
    ghost.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.material = new THREE.MeshStandardMaterial({
        color: 0xbfe0d4,
        transparent: true,
        opacity: 0.19,
        roughness: 0.7,
        metalness: 0,
        depthWrite: false,
      });
      child.castShadow = false;
      child.receiveShadow = false;
    });
    return ghost;
  }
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

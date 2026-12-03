import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BuildingType } from '../../types';
import { donjonFootprint, donjonHeight, HERO_HEIGHT } from '../../data/balance';
import { ASSETS, kitAssembly, kitPart } from './assets';
import { prepareForMerge } from './merge';

/**
 * Buildings are assembled from the CC0 KayKit Medieval Hexagon kit instead of
 * code primitives. Five tiers per building change the silhouette through
 * height, annexes, banners, stone walls and corner towers; the Donjon has ten
 * levels. Everything shares one 1K atlas and one material.
 */

const MODEL: Record<BuildingType, string> = {
  archers: 'building_archeryrange_blue',
  siege: 'building_tower_catapult_blue',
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

// One hero is 34 units (SCALE.md). Heights below are multiples of that
// reference, and follow the D2 table: house ≤ 2.5 H, barracks ≤ 3.5 H,
// forge/tavern/chapel/market ≤ 3 H, watchtower 4–5 H, wall 1.5–2 H. The old
// table ran 2.6–3.8 H, which is why the plots towered over the raiders.
const H = HERO_HEIGHT;
const HEIGHT: Record<BuildingType, number> = {
  archers: H * 4.3, // watchtower
  siege: H * 2.9,
  wall: H * 1.9,
  barracks: H * 3.4,
  trap: H * 1.0,
  mage: H * 3.4,
  forge: H * 2.9,
  chapel: H * 3.0,
  farm: H * 2.3,
  mine: H * 2.4,
  market: H * 2.9,
  tavern: H * 2.9,
  stable: H * 2.4,
  flag: H * 1.3,
  torch: H * 1.05,
  garden: H * 1.2,
  fountain: H * 1.5,
  statue: H * 1.5,
};

/** Maximum footprint (largest horizontal dimension) per type, in units. */
const FOOT: Record<BuildingType, number> = {
  archers: 104,
  siege: 112,
  wall: 96,
  barracks: 132,
  trap: 60,
  mage: 104,
  forge: 104,
  chapel: 108,
  farm: 112,
  mine: 104,
  market: 108,
  tavern: 108,
  stable: 100,
  flag: 38,
  torch: 32,
  garden: 78,
  fountain: 78,
  statue: 68,
};

/** Clamp an assembled group to its height and footprint budget. */
function normalise(root: THREE.Group, height: number, footprint: number): void {
  const box = measure(root);
  const size = box.getSize(new THREE.Vector3());
  if (size.y < 0.001) return;
  const sy = height / size.y;
  const sxz = Math.min(sy, footprint / Math.max(size.x, size.z));
  root.scale.set(sxz, sy, sxz);
  const scaled = measure(root);
  root.position.set(-(scaled.min.x + scaled.max.x) / 2, -scaled.min.y, -(scaled.min.z + scaled.max.z) / 2);
}

/** Exported for the geometry guard: intended height/footprint per plot. */
export const KIT_HEIGHT = HEIGHT;
export const KIT_FOOT = FOOT;

// Upgrades make a building more solid and more decorated, never bigger. The
// old 0.8 → 1.16 height ramp turned every purchase into a fatter block and
// left the bailey with no room; the plot footprint is fixed and each tier now
// adds masonry, banners and a tower instead of volume.
export const GROWTH = [1, 1, 1, 1, 1];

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

function bannerBeside(root: THREE.Group, side: number, radius: number, height: number): void {
  const banner = place(side > 0 ? 'flag_red' : 'flag_blue', height, side * radius, radius * 0.35, side * 0.3) ?? place('flag_red', height, side * radius, radius * 0.35);
  if (banner) root.add(banner);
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
  const assembly = model.startsWith('building_lumbermill') || model.startsWith('building_tower') || model.startsWith('building_windmill') || model.startsWith('building_watermill');
  const body = place(model, baseHeight * growth, 0, 0, branch * 0.12, assembly);
  if (body) bodyHolder.add(body);

  // A stone terrace at 2, a second wing at 3, a parapet at 4, a corner tower
  // at 5: the plot reads as a sturdier, wealthier building from across the
  // field. Every addition stays inside the plot footprint, so upgrading never
  // pushes the neighbours out of the bailey.
  if (tier >= 2) {
    for (const z of [-1, 1]) {
      const ledge = place('wall_straight', baseHeight * 0.1, 0, z * baseHeight * 0.3, Math.PI / 2);
      if (ledge) detailHolder.add(ledge);
    }
  }
  if (tier >= 3 && type !== 'flag' && type !== 'torch' && type !== 'garden') {
    // Home A, not Home B: the B model ships a decorative tree whose foliage
    // texture is an alpha mask, and merging it into a plot turned into a
    // black-and-white confetti bush at gameplay distance.
    const wing = place('building_home_A_blue', baseHeight * 0.38, -baseHeight * 0.3, baseHeight * 0.16, 0.5);
    if (wing) detailHolder.add(wing);
  }
  if (tier >= 3) bannerBeside(detailHolder, 1, baseHeight * 0.34, baseHeight * 0.58);
  if (tier >= 4) {
    const wallA = place('wall_straight', baseHeight * 0.2, 0, baseHeight * 0.4, 0);
    const wallB = place('wall_straight', baseHeight * 0.2, 0, -baseHeight * 0.4, Math.PI);
    if (wallA) detailHolder.add(wallA);
    if (wallB) detailHolder.add(wallB);
  }
  if (tier >= 5) {
    // A second annex, on the opposite corner: Home A renders cleanly (Home B's
    // tree and the kit tower blueprints both carried a foliage prop whose
    // cutout alpha the shared atlas does not honour). The double wing plus a
    // second banner reads as a wealthier, more built-up plot.
    const wing2 = place('building_home_A_blue', baseHeight * 0.3, baseHeight * 0.3, baseHeight * 0.26, -0.7);
    if (wing2) detailHolder.add(wing2);
    bannerBeside(detailHolder, -1, baseHeight * 0.34, baseHeight * 0.6);
  }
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
  normalise(root, baseHeight * growth, FOOT[type] ?? 130);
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

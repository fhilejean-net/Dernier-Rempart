import * as THREE from 'three';
import type { BuildingType } from '../../types';
import { ASSETS, kitAssembly, kitPart } from './assets';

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
  farm: 'building_grain',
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

const HEIGHT: Record<BuildingType, number> = {
  archers: 48,
  siege: 52,
  wall: 26,
  barracks: 58,
  trap: 16,
  mage: 64,
  forge: 48,
  chapel: 68,
  farm: 40,
  mine: 44,
  market: 48,
  tavern: 54,
  stable: 42,
  flag: 40,
  torch: 30,
  garden: 18,
  fountain: 30,
  statue: 30,
};

const GROWTH = [0.8, 0.9, 1, 1.08, 1.16];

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

/** One building at a given tier, composed for a distinct silhouette. */
export function kitBuilding(type: BuildingType, tier: number, branch = 0): THREE.Group {
  const root = new THREE.Group();
  const baseHeight = HEIGHT[type] ?? 44;
  const growth = GROWTH[Math.max(0, Math.min(GROWTH.length - 1, tier - 1))];
  const model = MODEL[type] ?? 'building_home_A_blue';
  const assembly = model.startsWith('building_lumbermill') || model.startsWith('building_tower') || model.startsWith('building_windmill') || model.startsWith('building_watermill');
  const body = place(model, baseHeight * growth, 0, 0, branch * 0.12, assembly);
  if (body) root.add(body);

  // A second wing at tier 3, stone wall at 4, corner tower at 5: the plot reads
  // as a different building from across the field, not a recoloured copy.
  if (tier >= 3 && type !== 'flag' && type !== 'torch' && type !== 'garden') {
    const wing = place('building_home_B_blue', baseHeight * 0.42, -baseHeight * 0.42, baseHeight * 0.18, 0.5);
    if (wing) root.add(wing);
  }
  if (tier >= 3) bannerBeside(root, 1, baseHeight * 0.46, baseHeight * 0.6);
  if (tier >= 4) {
    const wallA = place('wall_straight', baseHeight * 0.24, 0, baseHeight * 0.52, 0);
    const wallB = place('wall_straight', baseHeight * 0.24, 0, -baseHeight * 0.52, Math.PI);
    if (wallA) root.add(wallA);
    if (wallB) root.add(wallB);
  }
  if (tier >= 5) {
    const tower = place('building_tower_A_blue', baseHeight * 0.82, baseHeight * 0.5, -baseHeight * 0.42, 0.2, true);
    if (tower) root.add(tower);
    bannerBeside(root, -1, baseHeight * 0.48, baseHeight * 0.62);
  }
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
  const lv = Math.max(1, Math.min(10, level));
  const body = place('building_castle_blue', 132 + lv * 4.4, 0, 0, 0, true);
  if (body) root.add(body);
  if (lv >= 2) {
    const towerA = place('building_tower_A_blue', 78 + lv * 3, -64, -28, 0.2, true);
    const towerB = place('building_tower_B_blue', 72 + lv * 2.8, 60, 30, -0.1, true);
    if (towerA) root.add(towerA);
    if (towerB) root.add(towerB);
  }
  if (lv >= 5) {
    const wallL = place('wall_straight', 26, -84, 44, Math.PI / 2);
    const wallR = place('wall_straight', 26, 84, 44, -Math.PI / 2);
    if (wallL) root.add(wallL);
    if (wallR) root.add(wallR);
  }
  if (lv >= 7) {
    const gate = place('wall_straight_gate', 32, 0, 88, 0, true);
    if (gate) root.add(gate);
  }
  const banners = lv >= 9 ? 4 : lv >= 4 ? 2 : 1;
  for (let i = 0; i < banners; i++) {
    const angle = (i / banners) * Math.PI * 2 + 0.4;
    const banner = place(i % 2 === 0 ? 'flag_red' : 'flag_blue', 38 + lv * 1.8, Math.cos(angle) * 70, Math.sin(angle) * 70, angle);
    if (banner) root.add(banner);
  }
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

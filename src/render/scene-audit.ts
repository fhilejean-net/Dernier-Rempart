import * as THREE from 'three';

/**
 * Real-scene scale audit. Objects declare their category with
 * `object.userData.scaleAudit = 'tree'`; the collector reports every instance
 * height and ground footprint in hero heights. It walks the scene the renderer
 * actually draws, including per-instance scales on InstancedMesh, so
 * gallery-only numbers can never hide a giant prop again.
 */
export interface AuditEntry {
  count: number;
  min: number;
  max: number;
  /** Largest horizontal dimension (footprint), in hero heights. */
  footMin: number;
  footMax: number;
  heights: number[];
}

export interface AuditReport {
  heroHeight: number;
  categories: Record<string, AuditEntry>;
  /** Projected hero box with the real default camera. */
  heroScreen?: { width: number; height: number; pctH: number; pctW: number };
  /** Projected Donjon box when the hero stands at its gate. */
  donjonScreen?: { width: number; height: number; pctH: number; pctW: number };
}

function add(report: AuditReport, category: string, height: number, footprint: number): void {
  if (!Number.isFinite(height) || height <= 0) return;
  const entry =
    report.categories[category] ??
    (report.categories[category] = { count: 0, min: Infinity, max: 0, footMin: Infinity, footMax: 0, heights: [] });
  entry.count += 1;
  entry.min = Math.min(entry.min, height);
  entry.max = Math.max(entry.max, height);
  if (Number.isFinite(footprint) && footprint > 0) {
    entry.footMin = Math.min(entry.footMin, footprint);
    entry.footMax = Math.max(entry.footMax, footprint);
  }
  if (entry.heights.length < 40) entry.heights.push(Math.round(height * 100) / 100);
}

function meshSize(mesh: THREE.Mesh | THREE.InstancedMesh, matrixWorld: THREE.Matrix4, report: AuditReport, category: string): void {
  if (!mesh.geometry) return;
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox;
  if (!box) return;
  const width = box.max.x - box.min.x;
  const depth = box.max.z - box.min.z;
  const measured =
    (mesh.userData?.auditHeight as number | undefined) ??
    (mesh.userData?.auditMeasure === 'width' ? Math.max(width, depth) : box.max.y - box.min.y);
  if (mesh instanceof THREE.InstancedMesh) {
    const local = new THREE.Matrix4();
    const world = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, local);
      world.multiplyMatrices(matrixWorld, local);
      world.decompose(position, quaternion, scale);
      const factor = Math.abs(mesh.userData?.auditMeasure === 'width' ? Math.max(scale.x, scale.z) : scale.y);
      // Unwritten instance slots hold a zero-scale matrix and are not drawn.
      if (factor < 1e-3) continue;
      add(report, category, measured * factor, Math.max(width * Math.abs(scale.x), depth * Math.abs(scale.z)));
    }
    return;
  }
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  matrixWorld.decompose(position, quaternion, scale);
  const factor = Math.abs(mesh.userData?.auditMeasure === 'width' ? Math.max(scale.x, scale.z) : scale.y);
  add(report, category, measured * factor, Math.max(width * Math.abs(scale.x), depth * Math.abs(scale.z)));
}

/**
 * Footprint of a tagged group in its own frame, not the world-axis AABB.
 *
 * H — a camp turned to face the keep (or a building yawed on its plot) had
 * its rotated AABB measured as its footprint: the pit's 9.6 × 8.0 H model
 * reported 11.9 H of "width" at 70°, and intact plots reported 5.9 H for a
 * 3.2 H market. Orientation is not size; measure the model, then apply the
 * group's world scale (height and footprint alike).
 */
export function groupSize(object: THREE.Object3D): { height: number; footprint: number } | null {
  object.updateWorldMatrix(true, true);
  const inverse = new THREE.Matrix4().copy(object.matrixWorld).invert();
  const relative = new THREE.Matrix4();
  const box = new THREE.Box3();
  const part = new THREE.Box3();
  const walk = (node: THREE.Object3D): void => {
    // Gear (crown, cape, sword, spear) hangs off bones and is taller than the
    // body; categories that care about the silhouette mark it ignored.
    if (node.userData?.scaleAuditIgnore) return;
    if (node instanceof THREE.Mesh && !(node instanceof THREE.InstancedMesh) && node.geometry) {
      node.geometry.computeBoundingBox();
      const geometryBox = node.geometry.boundingBox;
      if (geometryBox) {
        relative.multiplyMatrices(inverse, node.matrixWorld);
        part.copy(geometryBox).applyMatrix4(relative);
        box.union(part);
      }
    }
    for (const child of node.children) walk(child);
  };
  walk(object);
  if (box.isEmpty()) return null;
  const scale = new THREE.Vector3();
  object.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);
  const size = box.getSize(new THREE.Vector3());
  return {
    height: size.y * Math.abs(scale.y),
    footprint: Math.max(size.x * Math.abs(scale.x), size.z * Math.abs(scale.z)),
  };
}

export function auditScene(root: THREE.Object3D, heroHeight: number): AuditReport {
  const report: AuditReport = { heroHeight, categories: {} };
  root.updateMatrixWorld(true);
  const visit = (object: THREE.Object3D): void => {
    // An invisible branch is not rendered, so it has no on-screen scale.
    if (!object.visible) return;
    const category = object.userData?.scaleAudit as string | undefined;
    if (category) {
      if (object instanceof THREE.InstancedMesh || object instanceof THREE.Mesh) {
        meshSize(object, object.matrixWorld, report, category);
      } else {
        const size = groupSize(object);
        if (size) add(report, category, size.height, size.footprint);
      }
      // A tagged group is measured as a whole; do not double count children.
      if (!(object instanceof THREE.Mesh) && !(object instanceof THREE.InstancedMesh)) return;
    }
    for (const child of object.children) visit(child);
  };
  visit(root);
  for (const entry of Object.values(report.categories)) {
    entry.min = entry.min === Infinity ? 0 : entry.min / heroHeight;
    entry.max = entry.max / heroHeight;
    entry.footMin = entry.footMin === Infinity ? 0 : entry.footMin / heroHeight;
    entry.footMax = entry.footMax / heroHeight;
    entry.heights = entry.heights.map((h) => Math.round((h / heroHeight) * 100) / 100);
  }
  return report;
}

/**
 * Categories allowed in the game and their bounds, in hero heights. `foot` is
 * the E2 footprint cap (largest horizontal dimension) when it applies.
 */
export const SCALE_LIMITS: Record<string, { min: number; max: number; foot?: number }> = {
  hero: { min: 0.98, max: 1.02 },
  'enemy:raider': { min: 0.9, max: 1.1 },
  'enemy:bandit': { min: 0.9, max: 1.1 },
  'enemy:wolf': { min: 0.45, max: 0.65 },
  'enemy:brute': { min: 1.15, max: 1.4 },
  'enemy:boss': { min: 1.6, max: 2.2 },
  villager: { min: 0.85, max: 1.0 },
  // E2 — ±12 % tolerance around the height targets, with the hard caps.
  'building:farm': { min: 2.4, max: 2.75, foot: 3.85 },
  'building:stable': { min: 2.65, max: 3.0, foot: 3.3 },
  'building:barracks': { min: 2.85, max: 3.2, foot: 4.3 },
  'building:forge': { min: 2.75, max: 3.05, foot: 3.3 },
  'building:tavern': { min: 2.75, max: 3.05, foot: 3.3 },
  'building:chapel': { min: 2.75, max: 3.05, foot: 3.3 },
  'building:market': { min: 2.75, max: 3.05, foot: 3.3 },
  'building:mine': { min: 2.7, max: 3.0, foot: 3.3 },
  'building:archers': { min: 2.8, max: 3.1, foot: 2.1 },
  'building:mage': { min: 2.8, max: 3.1, foot: 2.1 },
  'building:siege': { min: 2.65, max: 2.95, foot: 3.2 },
  'building:trap': { min: 0.7, max: 0.95, foot: 1.65 },
  'building:wall': { min: 1.9, max: 2.2, foot: 2.1 },
  'building:flag': { min: 1.3, max: 1.7, foot: 1.2 },
  'building:torch': { min: 1.05, max: 1.35, foot: 1.05 },
  'building:garden': { min: 0.85, max: 1.15, foot: 2.3 },
  'building:fountain': { min: 1.4, max: 1.8, foot: 2.3 },
  'building:statue': { min: 1.6, max: 2.0, foot: 2.1 },
  donjon: { min: 3.3, max: 4.6, foot: 5.0 },
  // The builder's yard is a work site, not a plot: it stays below the wall's
  // 2 H silhouette and never outgrows the keep it serves.
  'rampart-yard': { min: 1.2, max: 2.4, foot: 2.4 },
  // E6/E7: the field zones keep the same architectural scale as the village.
  'zone:training': { min: 0.2, max: 2.2, foot: 8.2 },
  'zone:pit': { min: 0.2, max: 2.2, foot: 10.2 },
  wall: { min: 1.3, max: 2.0 },
  tree: { min: 1.95, max: 3.05 },
  bush: { min: 0.02, max: 0.6 },
  rock: { min: 0.15, max: 1.0 },
  coin: { min: 0.1, max: 0.14 },
  projectile: { min: 0.05, max: 0.3 },
};

/** Human-readable failures for a report. Empty means every category is inside. */
export function auditIssues(report: AuditReport): string[] {
  const issues: string[] = [];
  for (const [category, entry] of Object.entries(report.categories)) {
    const limit = SCALE_LIMITS[category];
    if (!limit) continue;
    if (entry.min < limit.min - 1e-6) issues.push(`${category}: ${entry.min.toFixed(2)} H < ${limit.min} H`);
    if (entry.max > limit.max + 1e-6) issues.push(`${category}: ${entry.max.toFixed(2)} H > ${limit.max} H`);
    if (limit.foot && entry.footMax > limit.foot + 1e-6) {
      issues.push(`${category}: emprise ${entry.footMax.toFixed(2)} H > ${limit.foot} H`);
    }
  }
  return issues;
}

/**
 * E1 framing targets. The projected hero (and the keep at its gate) must land
 * in these bands at every viewport; the CI scale gate fails otherwise.
 */
export function framingIssues(
  report: AuditReport,
  aspect: number,
  donjon: { pctH: number } | undefined,
): string[] {
  const issues: string[] = [];
  const hero = report.heroScreen;
  if (!hero) return ['héros: boîte projetée absente'];
  const portrait = aspect < 0.9;
  if (portrait) {
    if (hero.pctW < 8 || hero.pctW > 11) issues.push(`héros portrait: ${hero.pctW.toFixed(1)} % de la largeur (cible 8–11)`);
  } else if (hero.pctH < 5.5 || hero.pctH > 7.5) {
    issues.push(`héros paysage: ${hero.pctH.toFixed(1)} % de la hauteur (cible 5,5–7,5)`);
  }
  if (donjon && donjon.pctH > 25) issues.push(`donjon à la porte: ${donjon.pctH.toFixed(1)} % de la hauteur (max 25)`);
  return issues;
}

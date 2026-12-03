import * as THREE from 'three';

/**
 * Real-scene scale audit. Objects declare their category with
 * `object.userData.scaleAudit = 'tree'`; the collector reports every instance
 * height in hero heights. It walks the scene the renderer actually draws,
 * including per-instance scales on InstancedMesh, so gallery-only numbers can
 * never hide a giant prop again.
 */
export interface AuditReport {
  heroHeight: number;
  categories: Record<string, { count: number; min: number; max: number; heights: number[] }>;
}

function add(report: AuditReport, category: string, height: number): void {
  if (!Number.isFinite(height) || height <= 0) return;
  const entry = report.categories[category] ?? (report.categories[category] = { count: 0, min: Infinity, max: 0, heights: [] });
  entry.count += 1;
  entry.min = Math.min(entry.min, height);
  entry.max = Math.max(entry.max, height);
  if (entry.heights.length < 40) entry.heights.push(Math.round(height * 100) / 100);
}

function meshHeight(mesh: THREE.Mesh | THREE.InstancedMesh, matrixWorld: THREE.Matrix4, report: AuditReport, category: string): void {
  if (!mesh.geometry) return;
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox;
  if (!box) return;
  const width = box.max.x - box.min.x;
  const measured =
    (mesh.userData?.auditHeight as number | undefined) ??
    (mesh.userData?.auditMeasure === 'width' ? Math.max(width, box.max.z - box.min.z) : box.max.y - box.min.y);
  if (mesh instanceof THREE.InstancedMesh) {
    const local = new THREE.Matrix4();
    const world = new THREE.Matrix4();
    const scale = new THREE.Vector3();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, local);
      world.multiplyMatrices(matrixWorld, local);
      world.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);
      const factor = Math.abs(mesh.userData?.auditMeasure === 'width' ? Math.max(scale.x, scale.z) : scale.y);
      // Unwritten instance slots hold a zero-scale matrix and are not drawn.
      if (factor < 1e-3) continue;
      add(report, category, measured * factor);
    }
    return;
  }
  const scale = new THREE.Vector3();
  matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);
  add(report, category, measured * Math.abs(mesh.userData?.auditMeasure === 'width' ? Math.max(scale.x, scale.z) : scale.y));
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
        meshHeight(object, object.matrixWorld, report, category);
      } else {
        const box = new THREE.Box3().setFromObject(object);
        const size = box.getSize(new THREE.Vector3());
        add(report, category, size.y);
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
    entry.heights = entry.heights.map((h) => Math.round((h / heroHeight) * 100) / 100);
  }
  return report;
}

/** Categories allowed in the game and their bounds, in hero heights. */
export const SCALE_LIMITS: Record<string, { min: number; max: number }> = {
  hero: { min: 0.98, max: 1.02 },
  'enemy:raider': { min: 0.9, max: 1.1 },
  'enemy:bandit': { min: 0.9, max: 1.1 },
  'enemy:wolf': { min: 0.45, max: 0.65 },
  'enemy:brute': { min: 1.15, max: 1.4 },
  'enemy:boss': { min: 1.6, max: 2.2 },
  villager: { min: 0.85, max: 1.0 },
  'building:farm': { min: 1.7, max: 2.5 },
  'building:stable': { min: 1.7, max: 2.5 },
  'building:barracks': { min: 2.4, max: 3.5 },
  'building:forge': { min: 1.8, max: 3 },
  'building:tavern': { min: 1.8, max: 3 },
  'building:chapel': { min: 1.8, max: 3 },
  'building:market': { min: 1.8, max: 3 },
  'building:archers': { min: 3.4, max: 5 },
  'building:wall': { min: 1.4, max: 2.19 },
  // ±15 % tolerance on the D2 table.
  donjon: { min: 3.4, max: 8.05 },
  wall: { min: 1.27, max: 2.3 },
  tree: { min: 2.55, max: 5.18 },
  bush: { min: 0.02, max: 0.92 },
  rock: { min: 0.15, max: 2.0 },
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
  }
  return issues;
}

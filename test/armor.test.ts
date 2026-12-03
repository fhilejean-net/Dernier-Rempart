import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildCuirass, buildPauldron, chestSection, convexHull } from '../src/render/three/armor';

const palette = {
  steel: new THREE.MeshBasicMaterial(),
  dark: new THREE.MeshBasicMaterial(),
  gold: new THREE.MeshBasicMaterial(),
  leather: new THREE.MeshBasicMaterial(),
  cloth: new THREE.MeshBasicMaterial(),
};

/** D4 — the breastplate is a sculpted shell, not a crate. */
describe('plastron du héros (D4)', () => {
  const cuirass = buildCuirass(palette);
  const shell = cuirass.getObjectByName('cuirass-shell') as THREE.Mesh;
  const geometry = shell.geometry as THREE.BufferGeometry;

  it('a assez de triangles pour une armure sculptée', () => {
    const index = geometry.getIndex();
    expect(index ? index.count / 3 : 0).toBeGreaterThanOrEqual(400);
  });

  it('ne contient aucune boîte (le plastron en blocs est interdit)', () => {
    cuirass.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      expect(child.geometry.type, child.name || 'mesh').not.toBe('BoxGeometry');
    });
  });

  it('la coupe à hauteur de poitrine est une ellipse, pas un rectangle', () => {
    const points = chestSection(geometry, 0.02);
    expect(points.length).toBeGreaterThan(20);
    const hull = convexHull(points);
    let area = 0;
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i];
      const b = hull[(i + 1) % hull.length];
      area += a.x * b.y - b.x * a.y;
    }
    area = Math.abs(area) / 2;
    const minX = Math.min(...points.map((p) => p.x));
    const maxX = Math.max(...points.map((p) => p.x));
    const minZ = Math.min(...points.map((p) => p.y));
    const maxZ = Math.max(...points.map((p) => p.y));
    const box = (maxX - minX) * (maxZ - minZ);
    const ratio = area / box;
    const depthOverWidth = (maxZ - minZ) / (maxX - minX);
    // A rectangle scores 1.0, an ellipse π/4 ≈ 0.79.
    expect(ratio, `enveloppe/boîte = ${ratio.toFixed(3)}`).toBeLessThanOrEqual(0.85);
    expect(depthOverWidth, `profondeur/largeur = ${depthOverWidth.toFixed(3)}`).toBeGreaterThanOrEqual(0.5);
    expect(depthOverWidth, `profondeur/largeur = ${depthOverWidth.toFixed(3)}`).toBeLessThanOrEqual(0.8);
  });

  it('a une silhouette en V : épaules nettement plus larges que la taille', () => {
    const widthAt = (y: number) => {
      const points = chestSection(geometry, y);
      return Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x));
    };
    const shoulders = widthAt(0.18);
    const waist = widthAt(-0.26);
    expect(shoulders / waist).toBeGreaterThan(1.25);
  });

  it('les épaulières sont des ellipsoïdes, pas des blocs', () => {
    const pauldron = buildPauldron(palette);
    expect(pauldron.getObjectByName('pauldron-cap')).toBeTruthy();
    pauldron.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      expect(child.geometry.type).not.toBe('BoxGeometry');
    });
  });
});

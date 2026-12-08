import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { gearAngle, gearMesh, kitBuilding } from '../src/render/three/kit';
import { tierPieces } from '../src/render/three/tierDetails';

/**
 * C4 — the P4+ mechanical pieces are real instances in the building scene,
 * outside the merged detail mesh, and they turn. The test finds them the way
 * the renderer does (`root.userData.animated`), then applies the same
 * `gearAngle` the renderer applies and checks two seconds of rotation.
 */
describe('pièces mécaniques P4+', () => {
  it('les paliers 4 et 5 de toutes les catégories ont un mécanisme nommé', () => {
    // A field has no capstan: the promise is for the built trades, not the farm.
    const types = ['archers', 'barracks', 'forge', 'mine', 'siege', 'mage', 'trap'] as const;
    const missing: string[] = [];
    for (const type of types) {
      const has = [4, 5].some((tier) =>
        tierPieces(type, tier).some((p) => /treuil|cabestan|engrenage|mécanisme|manivelle|poulie/i.test(p.name)),
      );
      if (!has) missing.push(type);
    }
    // Every defensive or industrial trade gains one named mechanism by P4/P5.
    expect(missing, `métiers sans mécanisme : ${missing.join(', ')}`).toEqual([]);
  });

  it('la scène du palier 4 contient un cabestan hors du mesh fusionné', () => {
    const root = kitBuilding('archers', 4);
    const animated = root.userData.animated as THREE.Group;
    expect(animated, 'le porte-objet animé existe').toBeTruthy();
    const spinners = animated.userData.spinners as THREE.Mesh[];
    expect(spinners?.length, 'au moins un mécanisme au palier 4').toBeGreaterThanOrEqual(1);
    // The merged detail holder must not contain it: a merged geometry cannot turn.
    const merged = root.children.filter((c) => c !== animated);
    for (const holder of merged) {
      const tagged: THREE.Object3D[] = [];
      holder.traverse((o) => {
        if (o.userData.spin) tagged.push(o);
      });
      expect(tagged.length, 'aucun mécanisme ne doit être fusionné').toBe(0);
    }
  });

  it('tourne sur deux secondes, et pas d’un tour complet par image', () => {
    const root = kitBuilding('archers', 4);
    const gear = (root.userData.animated.userData.spinners as THREE.Mesh[])[0];
    const a = gearAngle(gear, 0);
    gear.rotation.y = a;
    const b = gearAngle(gear, 2);
    gear.rotation.y = b;
    expect(a).toBe(0);
    // ~1.8 rad in two seconds: visible, slow enough to read.
    expect(b).toBeGreaterThan(1);
    expect(b).toBeLessThan(Math.PI * 2);
  });

  it('le mesh est un seul objet, pas un groupe de dix pièces', () => {
    const gear = gearMesh(3);
    expect(gear).toBeInstanceOf(THREE.Mesh);
    expect(gear.children.length).toBe(0);
    expect(gear.userData.spin).toBeGreaterThan(0.2);
  });
});

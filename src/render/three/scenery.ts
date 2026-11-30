import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder, MAT, addPine, addRock, addRoundTree } from './materials';

type ModelName = 'tree_default' | 'tree_detailed' | 'tree_cone' | 'tree_oak' | 'rock_largeA' | 'rock_largeC' | 'rock_smallA' | 'plant_bushDetailed' | 'grass' | 'stump_round';
type LoadedModel = { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] };

const MODELS: ModelName[] = [
  'tree_default',
  'tree_detailed',
  'tree_cone',
  'tree_oak',
  'rock_largeA',
  'rock_largeC',
  'rock_smallA',
  'plant_bushDetailed',
  'grass',
  'stump_round',
];

function hash(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

function prepareModel(object: THREE.Object3D): LoadedModel {
  object.updateMatrixWorld(true);
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const geometry = child.geometry.clone();
    geometry.applyMatrix4(child.matrixWorld);
    const material = Array.isArray(child.material) ? child.material[0] : child.material;
    const list = groups.get(material) ?? [];
    list.push(geometry);
    groups.set(material, list);
  });
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  for (const [material, list] of groups) {
    const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (!merged) continue;
    merged.computeBoundingBox();
    geometries.push(merged);
    materials.push(material);
    list.forEach((g) => {
      if (g !== merged) g.dispose();
    });
  }
  return { geometries, materials };
}

export class Scenery {
  group = new THREE.Group();
  private props = new THREE.Group();
  private ground: THREE.Group | null = null;
  private models = new Map<ModelName, LoadedModel>();
  private ready = false;
  private worldSize = 900;
  private dungeon = 1;
  private chapter = 1;
  private keepX = 450;
  private keepY = 450;
  private loadPromise: Promise<void>;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.group.add(this.props);
    this.loadPromise = this.loadModels();
  }

  private async loadModels(): Promise<void> {
    const loader = new GLTFLoader();
    const base = new URL('models/nature/', document.baseURI).href;
    await Promise.all(
      MODELS.map(async (name) => {
        try {
          const gltf = await loader.loadAsync(`${base}${name}.glb`);
          this.models.set(name, prepareModel(gltf.scene));
        } catch {
          // The procedural fallback still gives a complete scene.
        }
      }),
    );
    this.ready = true;
    this.rebuild(this.worldSize, this.dungeon, this.chapter);
  }

  private disposeGroup(group: THREE.Group): void {
    group.traverse((child) => {
      if (child instanceof THREE.InstancedMesh) {
        child.geometry.dispose();
        child.dispose();
      } else if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    });
    group.clear();
  }

  rebuild(worldSize: number, dungeon: number, chapter: number, keepX = worldSize / 2, keepY = worldSize / 2): void {
    const changed =
      worldSize !== this.worldSize ||
      dungeon !== this.dungeon ||
      chapter !== this.chapter ||
      Math.abs(keepX - this.keepX) > 0.5 ||
      Math.abs(keepY - this.keepY) > 0.5;
    this.worldSize = worldSize;
    this.dungeon = dungeon;
    this.chapter = chapter;
    this.keepX = keepX;
    this.keepY = keepY;
    if (!changed && this.ground) return;
    if (this.ground) {
      this.group.remove(this.ground);
      this.disposeGroup(this.ground);
    }
    if (this.props.children.length) this.disposeGroup(this.props);
    const g = new THREE.Group();
    this.ground = g;
    this.group.add(g);
    this.buildGround(g, worldSize, dungeon, chapter);
    this.buildProps(worldSize, dungeon, chapter);
  }

  private buildGround(g: THREE.Group, size: number, dungeon: number, chapter: number): void {
    const grassMat = MAT.grass.clone();
    grassMat.color.setHex(chapter === 2 ? 0xa8c47d : 0xb0c681);
    if (chapter === 3) grassMat.color.setHex(0x879a68);
    if (chapter === 4) grassMat.color.setHex(0xb4aa94);
    if (chapter === 5) {
      grassMat.map = null;
      grassMat.color.setHex(0xdce5e7);
      grassMat.normalMap = null;
      grassMat.roughnessMap = null;
      grassMat.roughness = 0.92;
    }
    const terrain = new THREE.Mesh(new THREE.PlaneGeometry(size + 420, size + 420, 1, 1), grassMat);
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.set(size / 2, -0.25, size / 2);
    terrain.receiveShadow = true;
    g.add(terrain);

    const pathMat = MAT.path.clone();
    pathMat.map?.repeat.set(2, 8);
    const addPath = (width: number, length: number, x: number, z: number, turn = 0) => {
      const path = new THREE.Mesh(new THREE.PlaneGeometry(width, length), pathMat);
      path.rotation.x = -Math.PI / 2;
      path.rotation.z = turn;
      path.position.set(x, 0.02 + (turn === 0 ? 0 : 0.006), z);
      path.receiveShadow = true;
      g.add(path);
    };
    // One dominant south avenue, one east trade road and a crooked farm track.
    // No baked-in cross: the settlement is not a diagram anymore.
    const southLen = size - this.keepY + 150;
    addPath(76, southLen, this.keepX + 6, this.keepY + southLen / 2 - 74);
    const eastLen = size - this.keepX + 90;
    addPath(48, eastLen, this.keepX + eastLen / 2 - 50, this.keepY + 10);
    addPath(36, 310, this.keepX - 135, this.keepY + 145, 0.54);
    addPath(34, 240, this.keepX + 70, this.keepY - 135, -0.38);

    // Plaza grows with the keep and gives the base a believable paved heart.
    const plazaR = 126 + dungeon * 8;
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(plazaR, 48), MAT.ringSoft.clone());
    plaza.material.color.setHex(0xd6c29d);
    (plaza.material as THREE.MeshBasicMaterial).opacity = 0.22;
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(this.keepX, 0.05, this.keepY);
    plaza.receiveShadow = true;
    g.add(plaza);

    // A small irregular pond and rocky shelf on the west bank: nature, not a
    // rectangular blue strip running beside the map edge.
    if (chapter !== 5) {
      const bank = new THREE.Mesh(new THREE.CircleGeometry(78, 22), MAT.dirt);
      bank.rotation.x = -Math.PI / 2;
      bank.scale.set(1.35, 0.72, 1);
      bank.position.set(size * 0.13, 0.04, size * 0.72);
      bank.receiveShadow = true;
      g.add(bank);
      const pond = new THREE.Mesh(new THREE.CircleGeometry(54, 20), MAT.water);
      pond.rotation.x = -Math.PI / 2;
      pond.scale.set(1.4, 0.78, 1);
      pond.position.set(size * 0.13, 0.09, size * 0.72);
      g.add(pond);
    }

    if (chapter === 3) {
      const water = new THREE.Mesh(new THREE.CircleGeometry(68, 32), MAT.water);
      water.rotation.x = -Math.PI / 2;
      water.position.set(size * 0.23, 0.12, size * 0.76);
      g.add(water);
    }
    if (chapter === 5) {
      const snow = new THREE.Mesh(new THREE.CircleGeometry(plazaR + 30, 48), MAT.snow);
      snow.rotation.x = -Math.PI / 2;
      snow.position.set(this.keepX, 0.04, this.keepY);
      g.add(snow);
    }
    // Distant hills/mountains hide the hard map edge under the fog.
    const b = new GeoBuilder();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = size * 0.7 + (i % 3) * 40;
      const h = 100 + (i % 5) * 45;
      b.cone(70 + (i % 4) * 25, h, chapter === 5 ? MAT.snow : MAT.leavesDark, [size / 2 + Math.cos(a) * r, h / 2 - 10, size / 2 + Math.sin(a) * r], 5);
    }
    const hills = b.build(false, true);
    g.add(hills);
  }

  private buildProps(size: number, dungeon: number, chapter: number): void {
    const rand = hash(size * 17 + dungeon * 31 + chapter * 101);
    const center = this.keepX;
    const centerZ = this.keepY;
    const segmentDistance = (x: number, z: number, ax: number, az: number, bx: number, bz: number): number => {
      const vx = bx - ax;
      const vz = bz - az;
      const len = vx * vx + vz * vz;
      const t = len > 0 ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / len)) : 0;
      return Math.hypot(x - (ax + vx * t), z - (az + vz * t));
    };
    const isNearPath = (x: number, z: number): boolean => {
      if (segmentDistance(x, z, center + 6, centerZ - 80, center + 6, size + 40) < 62) return true;
      if (segmentDistance(x, z, center - 30, centerZ + 10, size + 40, centerZ + 10) < 46) return true;
      if (segmentDistance(x, z, center - 30, centerZ - 25, center - 280, centerZ + 230) < 38) return true;
      if (segmentDistance(x, z, center + 20, centerZ - 40, center + 210, centerZ - 260) < 34) return true;
      return false;
    };
    const isNearBase = (x: number, z: number): boolean => Math.hypot(x - center, z - centerZ) < 170 + dungeon * 4;
    const points = (count: number, margin: number, minBase: number): { x: number; z: number; rot: number; scale: number }[] => {
      const out: { x: number; z: number; rot: number; scale: number }[] = [];
      let guard = 0;
      while (out.length < count && guard < count * 25) {
        guard++;
        const x = margin + rand() * (size - margin * 2);
        const z = margin + rand() * (size - margin * 2);
        if (isNearPath(x, z) || Math.hypot(x - center, z - center) < minBase || isNearBase(x, z)) continue;
        out.push({ x, z, rot: rand() * Math.PI * 2, scale: 0.75 + rand() * 0.55 });
      }
      return out;
    };

    if (!this.ready || !this.models.size) {
      const b = new GeoBuilder();
      const treeCount = chapter === 2 ? 46 : chapter === 4 ? 25 : chapter === 1 ? 22 : 36;
      for (const p of points(treeCount, 120, 155)) {
        if (chapter === 4 || chapter === 5) addPine(b, p.x, p.z, p.scale * 1.2);
        else addRoundTree(b, p.x, p.z, p.scale * 0.88);
      }
      for (const p of points(24, 100, 140)) addRock(b, p.x, p.z, 4 + p.scale * 5);
      const group = b.build();
      this.props.add(group);
      return;
    }

    const addInstances = (name: ModelName, places: { x: number; z: number; rot: number; scale: number }[], targetHeight: number) => {
      const model = this.models.get(name);
      if (!model) return;
      for (let i = 0; i < model.geometries.length; i++) {
        const geometry = model.geometries[i].clone();
        geometry.computeBoundingBox();
        const box = geometry.boundingBox;
        if (!box) continue;
        const height = Math.max(1, box.max.y - box.min.y);
        const baseY = -box.min.y;
        const matrix = new THREE.Matrix4();
        const material = model.materials[i].clone() as THREE.MeshStandardMaterial;
        if (material.color) {
          if (chapter === 5) material.color.lerp(new THREE.Color(0xdfe9ea), 0.3);
          if (chapter === 3) material.color.lerp(new THREE.Color(0x6c8050), 0.2);
          if (chapter === 4) material.color.lerp(new THREE.Color(0x968a74), 0.2);
        }
        material.roughness = Math.max(0.6, material.roughness ?? 0.9);
        const inst = new THREE.InstancedMesh(geometry, material, places.length);
        places.forEach((p, n) => {
          const s = (targetHeight / height) * p.scale;
          matrix.compose(new THREE.Vector3(p.x, baseY * s, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot), new THREE.Vector3(s, s, s));
          inst.setMatrixAt(n, matrix);
        });
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.instanceMatrix.needsUpdate = true;
        this.props.add(inst);
      }
    };

    const treeCount = chapter === 2 ? 54 : chapter === 4 ? 30 : chapter === 1 ? 26 : 40;
    const trees = points(treeCount, 100, 155);
    addInstances('tree_default', trees.slice(0, Math.ceil(trees.length * 0.45)), 72);
    addInstances('tree_detailed', trees.slice(Math.ceil(trees.length * 0.45)), 88);
    const pines = points(Math.floor(treeCount * 0.3), 120, 155);
    addInstances('tree_cone', pines, 92);
    const oaks = points(Math.floor(treeCount * 0.22), 100, 150);
    addInstances('tree_oak', oaks, 76);
    addInstances('rock_largeA', points(15, 90, 135), 20);
    addInstances('rock_largeC', points(13, 90, 135), 17);
    addInstances('rock_smallA', points(24, 80, 125), 8);
    addInstances('plant_bushDetailed', points(Math.floor(treeCount * 0.8), 85, 125), 13);
    addInstances('grass', points(Math.floor(treeCount * 3.4), 75, 120), 11);
    addInstances('stump_round', points(8, 100, 135), 7);

    // A small mill and bridge give the camp a lived-in silhouette.
    const b = new GeoBuilder();
    if (dungeon >= 3) {
      b.cylinder(10, 14, 38, MAT.plaster, [center - 210, 19, centerZ + 170], 10);
      b.cone(21, 18, MAT.thatch, [center - 210, 47, centerZ + 170], 10);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        b.box(2, 36, 3, MAT.woodDark, [center - 210 + Math.sin(a) * 12, 38, centerZ + 170], [0, 0, a]);
      }
    }
    b.box(78, 4, 26, MAT.woodDark, [center + 220, 2, centerZ - 130]);
    for (let i = -3; i <= 3; i++) b.cylinder(2, 2, 12, MAT.wood, [center + 220 + i * 12, 4, centerZ - 130], 6);
    const details = b.build();
    this.props.add(details);
  }

  /** Called after assets finish loading so a first frame is never blocked. */
  whenReady(callback: () => void): void {
    void this.loadPromise.then(callback);
  }

  setQuality(high: boolean): void {
    this.props.traverse((child) => {
      if (child instanceof THREE.InstancedMesh) child.castShadow = high;
    });
  }
}

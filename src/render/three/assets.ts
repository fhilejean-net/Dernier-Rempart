import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { floatAttribute } from './materials';

/**
 * Real CC0 assets replace the code-built primitives.
 *
 * `kit.glb` is the whole KayKit Medieval Hexagon kit merged into one file with
 * a single 1K atlas: each entry is a template Group whose geometry and material
 * are shared by every instance. `knight.glb` carries the only animation set —
 * all the KayKit characters share the same skeleton node names, so every
 * enemy plays the knight's clips through an AnimationMixer.
 */
export interface ActorAsset {
  scene: THREE.Group;
  clips: THREE.AnimationClip[];
  height: number;
  /** Skinned meshes, for baking a static crowd pose. */
  skinned: THREE.SkinnedMesh[];
}

export interface HumanAsset {
  scene: THREE.Group;
  clips: THREE.AnimationClip[];
  height: number;
  skinned: THREE.SkinnedMesh[];
}

export interface Assets {
  kit: Map<string, THREE.Group>;
  kitBox: Map<string, THREE.Box3>;
  actors: Map<string, ActorAsset>;
  /** Adult Universal Humanoid body + animation library (Quaternius, CC0). */
  human: HumanAsset | null;
  /** Ground material set, preloaded so the ground never pops in. */
  ground: {
    grass: THREE.Texture | null;
    grassNormal: THREE.Texture | null;
    grassRough: THREE.Texture | null;
    dirt: THREE.Texture | null;
    dirtNormal: THREE.Texture | null;
    dirtRough: THREE.Texture | null;
    rock: THREE.Texture | null;
    rockNormal: THREE.Texture | null;
    rockRough: THREE.Texture | null;
  };
}

export const ASSETS: Assets = {
  kit: new Map(),
  kitBox: new Map(),
  actors: new Map(),
  human: null,
  ground: {
    grass: null,
    grassNormal: null,
    grassRough: null,
    dirt: null,
    dirtNormal: null,
    dirtRough: null,
    rock: null,
    rockNormal: null,
    rockRough: null,
  },
};

export function assetUrl(file: string): string {
  // Works from /, from a GitHub Pages sub-path and from the Sites root.
  return new URL(`models/kaykit/${file}`, document.baseURI).href;
}

function textureUrl(file: string): string {
  return new URL(`textures/${file}`, document.baseURI).href;
}

function humanUrl(file: string): string {
  return new URL(`models/human/${file}`, document.baseURI).href;
}

function loadTexture(loader: THREE.TextureLoader, file: string, colorSpace: THREE.ColorSpace): Promise<THREE.Texture | null> {
  return new Promise((resolve) => {
    loader.load(
      textureUrl(file),
      (texture) => {
        texture.colorSpace = colorSpace;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.anisotropy = 8;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        resolve(texture);
      },
      undefined,
      () => resolve(null),
    );
  });
}

function measure(scene: THREE.Object3D): number {
  const box = new THREE.Box3().setFromObject(scene);
  return box.max.y - box.min.y;
}

function indexKit(scene: THREE.Group): void {
  scene.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  scene.traverse((child) => {
    if (child instanceof THREE.Mesh && !(child instanceof THREE.SkinnedMesh)) meshes.push(child);
  });
  for (const mesh of meshes) {
    const name = mesh.name || mesh.parent?.name || '';
    if (!name || ASSETS.kit.has(name)) continue;
    // Clone the chain up to the scene root so each part keeps its authored
    // transform (some props are rotated or scaled by their glTF node).
    const chain: THREE.Object3D[] = [];
    let node: THREE.Object3D | null = mesh;
    while (node && node !== scene) {
      chain.unshift(node);
      node = node.parent;
    }
    const holder = new THREE.Group();
    let parent: THREE.Object3D = holder;
    for (const source of chain) {
      const copy = source === mesh ? new THREE.Mesh(mesh.geometry, mesh.material) : new THREE.Group();
      copy.name = source.name;
      copy.position.copy(source.position);
      copy.quaternion.copy(source.quaternion);
      copy.scale.copy(source.scale);
      if (copy instanceof THREE.Mesh) {
        copy.castShadow = true;
        copy.receiveShadow = true;
        copy.frustumCulled = true;
      }
      parent.add(copy);
      parent = copy;
    }
    holder.name = name;
    ASSETS.kit.set(name, holder);
    ASSETS.kitBox.set(name, new THREE.Box3().setFromObject(holder));
  }
}

export async function loadAssets(onProgress?: (ratio: number, label: string) => void): Promise<void> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  await MeshoptDecoder.ready;

  const files = ['kit.glb', 'knight.glb', 'barbarian.glb', 'rogue.glb', 'rogue_hooded.glb', 'mage.glb', 'skeleton_warrior.glb', 'skeleton_rogue.glb', 'skeleton_mage.glb', 'wolf.glb'];
  let done = 0;
  const read = (file: string) =>
    new Promise<{ file: string; gltf: Awaited<ReturnType<GLTFLoader['loadAsync']>> }>((resolve, reject) => {
      loader.load(
        assetUrl(file),
        (gltf) => {
          done += 1;
          onProgress?.(done / (files.length + 5), file);
          resolve({ file, gltf });
        },
        undefined,
        (error) => reject(new Error(`asset ${file}: ${String(error)}`)),
      );
    });

  const loaderTex = new THREE.TextureLoader();
  const [models, grass, grassNormal, grassRough, dirt, dirtNormal, dirtRough, rock, rockNormal, rockRough] = await Promise.all([
    Promise.all(files.map(read)),
    loadTexture(loaderTex, 'grass-diff.webp', THREE.SRGBColorSpace),
    loadTexture(loaderTex, 'grass-nor.webp', THREE.NoColorSpace),
    loadTexture(loaderTex, 'grass-rough.webp', THREE.NoColorSpace),
    loadTexture(loaderTex, 'mud-diff.webp', THREE.SRGBColorSpace),
    loadTexture(loaderTex, 'mud-nor.webp', THREE.NoColorSpace),
    loadTexture(loaderTex, 'mud-rough.webp', THREE.NoColorSpace),
    loadTexture(loaderTex, 'rockface-diff.webp', THREE.SRGBColorSpace),
    loadTexture(loaderTex, 'rockface-nor.webp', THREE.NoColorSpace),
    loadTexture(loaderTex, 'rockface-rough.webp', THREE.NoColorSpace),
  ]);
  Object.assign(ASSETS.ground, { grass, grassNormal, grassRough, dirt, dirtNormal, dirtRough, rock, rockNormal, rockRough });

  // The adult cast: one body and one animation library, shared by the king,
  // the bandits and the villagers. Loaded after the KayKit kit so a failure
  // here cannot take the buildings down with it.
  const [bodyGltf, animGltf] = await Promise.all([loader.loadAsync(humanUrl('body.glb')), loader.loadAsync(humanUrl('anim1.glb'))]);
  const humanSkinned: THREE.SkinnedMesh[] = [];
  bodyGltf.scene.traverse((child) => {
    if (child instanceof THREE.SkinnedMesh) humanSkinned.push(child);
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  ASSETS.human = {
    scene: bodyGltf.scene as THREE.Group,
    clips: animGltf.animations,
    height: Math.max(1.6, measure(bodyGltf.scene)),
    skinned: humanSkinned,
  };

  for (const { file, gltf } of models) {
    if (file === 'kit.glb') {
      indexKit(gltf.scene as THREE.Group);
      continue;
    }
    mergeSkinned(gltf.scene as THREE.Group);
    const skinned: THREE.SkinnedMesh[] = [];
    gltf.scene.traverse((child) => {
      if (child instanceof THREE.SkinnedMesh) {
        skinned.push(child);
        child.castShadow = true;
        child.receiveShadow = true;
      } else if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    ASSETS.actors.set(file.replace('.glb', ''), {
      scene: gltf.scene,
      clips: gltf.animations,
      height: measure(gltf.scene),
      skinned,
    });
  }
  onProgress?.(1, 'prêt');
}

/**
 * A KayKit character ships as ~10 skinned meshes (body, armour, weapons, cape)
 * that all share one skeleton. In a 40-fighter crowd that is 400 draw calls;
 * merging their bind-space geometry into one SkinnedMesh makes it 40.
 */
function mergeSkinned(root: THREE.Group): void {
  const meshes: THREE.SkinnedMesh[] = [];
  root.traverse((child) => {
    if (child instanceof THREE.SkinnedMesh) meshes.push(child);
  });
  if (meshes.length < 2) return;
  const geometries: THREE.BufferGeometry[] = [];
  for (const mesh of meshes) {
    const geometry = mesh.geometry.clone();
    const count = geometry.getAttribute('position').count;
    const uv = geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
    if (!uv) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    else if (!(uv.array instanceof Float32Array)) geometry.setAttribute('uv', floatAttribute(uv));
    const normal = geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
    if (normal && !(normal.array instanceof Float32Array)) geometry.setAttribute('normal', floatAttribute(normal));
    const skinIndex = geometry.getAttribute('skinIndex') as THREE.BufferAttribute | undefined;
    if (!skinIndex) {
      geometry.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(count * 4), 4));
    } else if (!(skinIndex.array instanceof Uint16Array)) {
      const packed = new Uint16Array(count * 4);
      for (let i = 0; i < count; i++) for (let c = 0; c < 4; c++) packed[i * 4 + c] = skinIndex.getComponent(i, c);
      geometry.setAttribute('skinIndex', new THREE.BufferAttribute(packed, 4));
    }
    const skinWeight = geometry.getAttribute('skinWeight') as THREE.BufferAttribute | undefined;
    if (!skinWeight) {
      const weights = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) weights[i * 4] = 1;
      geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    } else if (!(skinWeight.array instanceof Float32Array)) {
      geometry.setAttribute('skinWeight', floatAttribute(skinWeight));
    }
    // Extra streams (tangents, colours) differ between the pack's meshes and
    // would make the merge fail on an attribute the material never reads.
    for (const name of Object.keys(geometry.attributes)) {
      if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(name)) geometry.deleteAttribute(name);
    }
    // The exporter keeps every mesh in bind space with an identity node.
    geometries.push(geometry);
  }
  const merged = mergeGeometries(geometries, false);
  if (!merged) return;
  const source = meshes[0];
  const mergedMesh = new THREE.SkinnedMesh(merged, source.material);
  mergedMesh.name = 'merged';
  mergedMesh.bindMode = source.bindMode;
  mergedMesh.bind(source.skeleton, source.bindMatrix);
  mergedMesh.position.copy(source.position);
  mergedMesh.quaternion.copy(source.quaternion);
  mergedMesh.scale.copy(source.scale);
  mergedMesh.castShadow = true;
  mergedMesh.receiveShadow = true;
  source.parent?.add(mergedMesh);
  for (const mesh of meshes) {
    mesh.parent?.remove(mesh);
    mesh.geometry.dispose();
  }
}

const tintCache = new Map<string, THREE.MeshStandardMaterial>();

/**
 * A muted tint per archetype keeps four base models reading as twenty enemy
 * types: green goblins, bone-white skeletons, blue wraiths, dark knights.
 * Materials are cached per archetype, never per fighter.
 */
export function tintedMaterial(source: THREE.Material, key: string, tint: number, roughness = 0.82): THREE.Material {
  const cacheKey = `${key}|${tint}|${roughness}`;
  const cached = tintCache.get(cacheKey);
  if (cached) return cached;
  const material = (source as THREE.MeshStandardMaterial).clone();
  material.color.multiply(new THREE.Color(tint));
  material.roughness = Math.max(0.55, roughness);
  material.metalness = Math.min(0.25, (material.metalness ?? 0) * 0.6);
  tintCache.set(cacheKey, material);
  return material;
}

export function kitPart(name: string): THREE.Group | null {
  const template = ASSETS.kit.get(name);
  return template ? (template.clone(true) as THREE.Group) : null;
}

export function kitAssembly(prefix: string): THREE.Group | null {
  const group = new THREE.Group();
  for (const [name, template] of ASSETS.kit) {
    if (name === prefix || name.startsWith(prefix)) group.add(template.clone(true));
  }
  return group.children.length ? group : null;
}

export function kitSize(name: string): THREE.Vector3 {
  const box = ASSETS.kitBox.get(name);
  if (!box) return new THREE.Vector3(1, 1, 1);
  return box.getSize(new THREE.Vector3());
}

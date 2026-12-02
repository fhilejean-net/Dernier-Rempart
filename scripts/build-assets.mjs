/**
 * Builds the runtime 3D assets in public/models/kaykit from the raw CC0 packs
 * in assets-src/. Run with `npm run assets`.
 *
 * - kit.glb      : every building, wall, prop and tree, one shared 1K atlas.
 * - hero/enemies : trimmed animation sets, WebP textures, meshopt compression.
 *
 * Sources (CC0):
 *   KayKit Character Pack: Adventurers  — Kay Lousberg
 *   KayKit Medieval Hexagon Pack        — Kay Lousberg
 *   Quaternius Animated Animals (wolf)  — Quaternius
 */
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { mergeDocuments, prune, dedup, textureCompress, meshopt, reorder, unpartition, join as joinMeshes } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { readdirSync, statSync, mkdirSync, readFileSync } from 'node:fs';
import { join, basename, extname } from 'node:path';

const ROOT = 'assets-src';
const OUT = 'public/models/kaykit';
await MeshoptEncoder.ready;
mkdirSync(OUT, { recursive: true });

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const gltfs = walk(join(ROOT, 'kaykit/kit')).filter((f) => f.endsWith('.gltf'));
const target = new Document();

for (const file of gltfs) {
  const name = basename(file, '.gltf');
  const doc = await io.read(file);
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  if (scene && !scene.getName()) scene.setName(name);
  for (const mesh of doc.getRoot().listMeshes()) if (!mesh.getName()) mesh.setName(name);
  for (const node of doc.getRoot().listNodes()) if (!node.getName()) node.setName(name);
  mergeDocuments(target, doc);
}

// mergeDocuments creates one scene per source file; GLTFLoader only loads the
// default scene, so the kit appeared as a single lonely archery range.
const scenes = target.getRoot().listScenes();
if (scenes.length > 1) {
  const main = scenes[0];
  for (const scene of scenes.slice(1)) {
    for (const node of scene.listChildren()) main.addChild(node);
    scene.dispose();
  }
  target.getRoot().setDefaultScene(main);
}

// Every *original* material points at the same 1K atlas; keep one of each name
// so the merged document embeds a single image and the buildings share it.
const canonical = new Map();
for (const mesh of target.getRoot().listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const material = prim.getMaterial();
    if (!material) continue;
    const key = material.getName();
    if (!canonical.has(key)) canonical.set(key, material);
    else prim.setMaterial(canonical.get(key));
  }
}
for (const material of target.getRoot().listMaterials()) {
  if (![...canonical.values()].includes(material)) material.dispose();
}

async function grade(doc, saturation, brightness) {
  for (const texture of doc.getRoot().listTextures()) {
    const image = texture.getImage();
    if (!image) continue;
    const out = await sharp(Buffer.from(image)).modulate({ saturation, brightness }).png().toBuffer();
    texture.setImage(out).setMimeType('image/png');
  }
}
// The KayKit atlas is bright primary colour; a global mute lands it in the
// reference palette (slate roofs, weathered wood, no candy blue) while keeping
// the authored shapes and shading.
await grade(target, 0.45, 0.9);

await target.transform(
  prune(),
  dedup(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 86 }),
  meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  unpartition(),
);
await io.write(join(OUT, 'kit.glb'), target);
console.log('kit.glb', (statSync(join(OUT, 'kit.glb')).size / 1024).toFixed(0), 'KB', gltfs.length, 'models');

// Only the clips the game plays. A KayKit character ships ~80; keeping all of
// them tripled the download and every enemy carried animations it never used.
const CLIPS = new Set([
  'Idle', 'Walking_A', 'Running_A', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Chop',
  '1H_Ranged_Shoot', 'Spellcast_Raise', 'Hit_A', 'Death_A', 'Cheer', 'Interact',
]);
const chars = [
  ['Knight.glb', 'knight.glb', true],
  ['Barbarian.glb', 'barbarian.glb', false],
  ['Rogue.glb', 'rogue.glb', false],
  ['Rogue_Hooded.glb', 'rogue_hooded.glb', false],
  ['Mage.glb', 'mage.glb', false],
  ['Skeleton_Warrior.glb', 'skeleton_warrior.glb', false],
  ['Skeleton_Rogue.glb', 'skeleton_rogue.glb', false],
  ['Skeleton_Mage.glb', 'skeleton_mage.glb', false],
];
for (const [src, dst, keepClips] of chars) {
  const doc = await io.read(join(ROOT, 'kaykit/characters', src));
  // Only the hero ships clips: every KayKit character shares the same skeleton
  // node names, so enemies play the knight's clips through their own mixer.
  for (const anim of doc.getRoot().listAnimations()) {
    if (!keepClips || !CLIPS.has(anim.getName())) anim.dispose();
  }
  // The exporter leaves one skin per mesh and thousands of accessors that
  // belonged to the removed clips; collapse both before writing.
  const root = doc.getRoot();
  const skins = root.listSkins();
  if (skins.length > 1) {
    for (const node of root.listNodes()) if (node.getSkin()) node.setSkin(skins[0]);
    for (const skin of skins.slice(1)) skin.dispose();
  }
  await doc.transform(prune(), joinMeshes({ keepNamed: false }));
  const used = new Set();
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      for (const accessor of prim.listAttributes()) used.add(accessor);
      if (prim.getIndices()) used.add(prim.getIndices());
    }
  }
  for (const skin of root.listSkins()) if (skin.getInverseBindMatrices()) used.add(skin.getInverseBindMatrices());
  // Animation samplers are accessors too: disposing them broke the GLB and
  // three failed with "reading 'bufferView'" on the missing animation input.
  for (const anim of root.listAnimations()) {
    for (const sampler of anim.listSamplers()) {
      if (sampler.getInput()) used.add(sampler.getInput());
      if (sampler.getOutput()) used.add(sampler.getOutput());
    }
  }
  for (const accessor of root.listAccessors()) if (!used.has(accessor)) accessor.dispose();
  await grade(doc, 0.72, 0.92);
  await doc.transform(
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 84 }),
    reorder({ encoder: MeshoptEncoder }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  );
  await io.write(join(OUT, dst), doc);
  console.log(dst, (statSync(join(OUT, dst)).size / 1024).toFixed(0), 'KB');
}

const wolf = await io.read(join(ROOT, 'quaternius/Wolf.glb'));
await wolf.transform(
  prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 86 }),
  meshopt({ encoder: MeshoptEncoder, level: 'high' }),
);
await io.write(join(OUT, 'wolf.glb'), wolf);
console.log('wolf.glb', (statSync(join(OUT, 'wolf.glb')).size / 1024).toFixed(0), 'KB');

const total = walk(OUT)
  .filter((f) => f.endsWith('.glb'))
  .reduce((sum, f) => sum + statSync(f).size, 0);
console.log('total models', (total / 1024 / 1024).toFixed(2), 'MB');

// The three packs are CC0; keep their licence text next to the binaries.
const licences = [
  ['kaykit/CHARACTERS-LICENSE.txt', 'CC0-KayKit-Characters.txt'],
  ['kaykit/KIT-LICENSE.txt', 'CC0-KayKit-Kit.txt'],
  ['quaternius/LICENSE.txt', 'CC0-Quaternius.txt'],
];
for (const [src, dst] of licences) {
  try {
    const text = readFileSync(join(ROOT, src), 'utf8');
    const { writeFileSync } = await import('node:fs');
    writeFileSync(join(OUT, dst), text);
  } catch {
    // Optional: the CREDITS file carries the licence summary either way.
  }
}

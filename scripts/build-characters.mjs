/**
 * Build the adult character body (Quaternius Universal Base Characters, CC0)
 * and a compact animation library (Universal Animation Library, CC0).
 *
 * The previous cast came from the KayKit Adventurers pack: a ~3.5-head chibi
 * body whose face overlay had to be hidden, which is why the king read as an
 * assembled toy. These two packs share the same Universal Humanoid rig
 * (root/pelvis/spine_01/.../Head), so one adult body plays real walk, run,
 * attack and death clips without retargeting.
 *
 * Source files live in assets-src/human; the committed GLBs are the ship format.
 *
 *   node scripts/build-characters.mjs
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import sharp from 'sharp';
import path from 'node:path';

const SRC = 'assets-src/human';
const OUT = 'public/models/human';
const BODY_SRC = path.join(SRC, 'Superhero_Male_FullBody.gltf');
const ANIM_SRC = [{ file: path.join(SRC, 'UAL1.glb'), out: 'anim1.glb' }];

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'meshopt.encoder': MeshoptEncoder,
    'meshopt.simplifier': MeshoptSimplifier,
  });

/**
 * The mirror keeps the original glTF, whose image URIs contain two typos
 * (`T_Hair_1_Normal_png.png`). Rewrite them to the files that actually ship.
 * The hair mesh is dropped anyway; the body maps are kept.
 */
async function fixBodyGltf() {
  const raw = JSON.parse(await readFile(BODY_SRC, 'utf8'));
  const fix = {
    // The hair mesh is dropped, but the file still points at 4 MB of hair maps:
    // repoint them at the small eye maps so reading the body stays cheap.
    'T_Hair_1_Normal_png.png': 'T_Eye_Normal.png',
    'T_Hair_1_Normal.png': 'T_Eye_Normal.png',
    'T_Hair_1_BaseColor.png': 'T_Eye_Brown.png',
    'T_Eye_Normal_png.png': 'T_Eye_Normal.png',
  };
  for (const image of raw.images ?? []) {
    if (fix[image.uri]) image.uri = fix[image.uri];
  }
  const tmp = path.join(SRC, '_body-fixed.gltf');
  await writeFile(tmp, JSON.stringify(raw));
  await writeFile(path.join(SRC, '_body-fixed.bin'), await readFile(BODY_SRC.replace(/\.gltf$/, '.bin')));
  return tmp;
}

async function buildBody() {
  const fixed = await fixBodyGltf();
  const doc = await io.read(fixed);
  const root = doc.getRoot();

  // Drop the hair card and its material; the king wears a helm, bandits a hood.
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    if (/hair/i.test(`${node.getName()} ${mesh.getName()}`) || mesh.getName() === 'Face') {
      node.setMesh(null);
    }
  }

  await doc.transform(
    dedup(),
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: 0.5, error: 0.0015 }),
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 86 }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  );

  await mkdir(OUT, { recursive: true });
  await io.write(path.join(OUT, 'body.glb'), doc);
  const bytes = await readFile(path.join(OUT, 'body.glb'));
  console.log('body.glb', (bytes.length / 1024 / 1024).toFixed(2), 'Mo');
}

/** Keep only the clips the game plays; strip the mannequin mesh and textures. */
const CLIPS = {
  'anim1.glb': [
    'Idle_Loop',
    'Walk_Loop',
    'Jog_Fwd_Loop',
    'Sword_Attack',
    'Hit_Chest',
    'Death01',
    'Roll',
    'TreeChopping_Loop',
  ],
  'anim2.glb': [
    'Sword_Block',
    'Shield_OneShot',
    'Shield_Dash',
    'Melee_Hook',
    'OverhandThrow',
    'Zombie_Walk_Fwd_Loop',
    'Zombie_Idle_Loop',
    'Farm_PlantSeed',
    'Farm_Watering',
    'Fixing_Kneeling',
    'Consume',
  ],
};

async function buildAnims(entry) {
  const doc = await io.read(entry.file);
  const root = doc.getRoot();
  const wanted = CLIPS[entry.out] ?? [];
  for (const anim of root.listAnimations()) {
    if (!wanted.includes(anim.getName())) {
      anim.dispose();
      continue;
    }
    // Sampler size dominates the download. Fingers and toes are invisible at
    // the game camera, bone scale is constant, and only the root/pelvis ever
    // translate: dropping those channels halves the file without changing a
    // single visible pose.
    for (const channel of anim.listChannels()) {
      const node = channel.getTargetNode();
      const name = node?.getName() ?? '';
      const path = channel.getTargetPath();
      const peripheral = /index|middle|pinky|ring_|thumb|_leaf|toe/i.test(name);
      const keepTranslation = name === 'root' || name === 'pelvis';
      if (path === 'scale') channel.dispose();
      else if (path === 'translation' && !keepTranslation) channel.dispose();
      else if (peripheral) channel.dispose();
    }
    // Disposing a channel leaves its sampler (and its accessors) behind.
    for (const sampler of anim.listSamplers()) {
      if (!anim.listChannels().some((channel) => channel.getSampler() === sampler)) sampler.dispose();
    }
  }
  // Animation-only file: no mesh, skin, texture or material survives.
  for (const mesh of root.listMeshes()) mesh.dispose();
  for (const skin of root.listSkins()) skin.dispose();
  for (const texture of root.listTextures()) texture.dispose();
  for (const material of root.listMaterials()) material.dispose();
  for (const node of root.listNodes()) node.setMesh(null);
  await doc.transform(resample(), prune());
  // Prune keeps accessors that were never wired into the pruned scene (all the
  // dropped finger/scale samplers leave thousands behind). Drop anything no
  // remaining primitive, skin or animation actually reads.
  const used = new Set();
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      for (const accessor of prim.listAttributes()) used.add(accessor);
      if (prim.getIndices()) used.add(prim.getIndices());
    }
  }
  for (const skin of root.listSkins()) {
    if (skin.getInverseBindMatrices()) used.add(skin.getInverseBindMatrices());
  }
  for (const anim of root.listAnimations()) {
    for (const sampler of anim.listSamplers()) {
      if (sampler.getInput()) used.add(sampler.getInput());
      if (sampler.getOutput()) used.add(sampler.getOutput());
    }
  }
  for (const accessor of root.listAccessors()) if (!used.has(accessor)) accessor.dispose();
  await io.write(path.join(OUT, entry.out), doc);
  const bytes = await readFile(path.join(OUT, entry.out));
  console.log(
    entry.out,
    (bytes.length / 1024 / 1024).toFixed(2),
    'Mo',
    root.listAnimations().map((a) => a.getName()).join(', '),
  );
}

await buildBody();
for (const entry of ANIM_SRC) {
  if (!existsSync(entry.file)) {
    console.error('missing', entry.file);
    process.exitCode = 1;
    continue;
  }
  await buildAnims(entry);
}

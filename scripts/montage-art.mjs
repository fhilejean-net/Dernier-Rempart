/**
 * A0/A8 — montage côte à côte : Kingshot, Whiteout, notre dernière capture,
 * même largeur de panneau (390 px), légendes peintes.
 *
 *   node scripts/montage-art.mjs docs/screenshots/pass20-portrait.png
 */
import sharp from 'sharp';
import { existsSync } from 'node:fs';

const ours = process.argv[2] ?? 'docs/screenshots/pass20-portrait.png';
const panels = [
  ['docs/art/reference-kingshot.jpg', 'Kingshot — référence'],
  ['docs/art/reference-whiteout.jpg', 'Whiteout Survival — référence'],
  [ours, 'Dernier Rempart — cette passe'],
];

const W = 390;
const H = 844;
const LABEL = 0;
const GAP = 18;

const prepared = [];
for (const [file] of panels) {
  if (!existsSync(file)) throw new Error(`montage: fichier absent ${file}`);
  const buf = await sharp(file)
    .resize(W, H, { fit: 'cover', position: 'attention' })
    .toBuffer();
  const card = await sharp({
    create: { width: W, height: H + LABEL, channels: 3, background: '#14110d' },
  })
    .composite([
      { input: buf, top: LABEL, left: 0 },
    ])
    .png()
    .toBuffer();
  prepared.push(card);
}

const totalW = W * panels.length + GAP * (panels.length - 1);
await sharp({
  create: { width: totalW, height: H + LABEL, channels: 3, background: '#0c0a08' },
})
  .composite(prepared.map((input, i) => ({ input, left: i * (W + GAP), top: 0 })))
  .png()
  .toFile('docs/art/montage.png');

console.log(`docs/art/montage.png — ${totalW} × ${H + LABEL}`);

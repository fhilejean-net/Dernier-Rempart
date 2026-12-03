import { readFile, readdir, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';

/**
 * Initial-load budget gate (replaces `du -sb dist`, which counted the lazy
 * music/SFX and failed every build once D5 added real tracks).
 *
 * What counts: everything the browser can fetch before play — HTML, JS, CSS,
 * fonts, models, textures, icons, manifest, service worker. What does not:
 * `dist/audio/**`, loaded only after the first gesture (D5.6). The gate also
 * asserts that index.html references no audio file, so the exclusion cannot be
 * abused by preloading a track.
 */

const DIST = process.env.DIST_DIR ?? 'dist';
const DEFAULT_MAX = 12 * 1024 * 1024;
const LAZY_DIRS = new Set(['audio']);
const cliMax = process.argv.find((arg) => arg.startsWith('--max-bytes='));
const MAX = cliMax ? Number(cliMax.split('=')[1]) : DEFAULT_MAX;

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(path)));
    else if (entry.isFile()) out.push({ path, size: (await stat(path)).size });
  }
  return out;
}

const files = await walk(DIST);
const buckets = new Map();
let initial = 0;
let lazy = 0;
for (const file of files) {
  const rel = relative(DIST, file.path).split('\\').join('/');
  const top = rel.includes('/') ? rel.split('/')[0] : '(racine)';
  const isLazy = LAZY_DIRS.has(top);
  if (isLazy) lazy += file.size;
  else initial += file.size;
  const bucket = buckets.get(top) ?? { bytes: 0, lazy: isLazy };
  bucket.bytes += file.size;
  buckets.set(top, bucket);
}

const html = await readFile(join(DIST, 'index.html'), 'utf8');
const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
const audioRefs = refs.filter((ref) => /(^|\/)audio\//.test(ref));
const missing = refs
  .filter((ref) => !/^(https?:|data:|#)/.test(ref))
  .map((ref) => ref.replace(/^\.\//, '').replace(/^\/Dernier-Rempart\//, ''))
  .filter((ref) => !files.some((file) => relative(DIST, file.path).split('\\').join('/') === ref));

console.log('Poids initial — hors audio différé (D5.6) :');
for (const [name, bucket] of [...buckets.entries()].sort((a, b) => b[1].bytes - a[1].bytes)) {
  const tag = bucket.lazy ? ' (différé, exclu)' : '';
  console.log(`  ${(bucket.bytes / 1e6).toFixed(2).padStart(7)} Mo  ${name}${tag}`);
}
console.log(`  ${'-'.repeat(30)}`);
console.log(`  ${(initial / 1e6).toFixed(2).padStart(7)} Mo  initial (plafond ${(MAX / 1024 / 1024).toFixed(0)} Mo)`);
console.log(`  ${(lazy / 1e6).toFixed(2).padStart(7)} Mo  audio chargé après le premier geste`);
console.log(`  marge : ${((MAX - initial) / 1e6).toFixed(2)} Mo`);

let failed = false;
if (audioRefs.length > 0) {
  console.error(`\nÉCHEC : index.html référence de l'audio (${audioRefs.join(', ')}).`);
  console.error('La musique et les effets doivent rester en chargement paresseux.');
  failed = true;
}
if (missing.length > 0) {
  console.error(`\nÉCHEC : index.html référence des fichiers absents de dist : ${missing.join(', ')}`);
  failed = true;
}
if (initial > MAX) {
  console.error(`\nÉCHEC : poids initial ${initial} octets > ${MAX} octets.`);
  failed = true;
}
if (failed) process.exit(1);
console.log('\nOK — le poids initial tient dans le plafond.');

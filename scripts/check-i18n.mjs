#!/usr/bin/env node
// Checks that every literal t('key') used in src/ exists in the FR/EN dictionary,
// and that no key is declared twice (silent object-key overrides).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const i18nPath = join(root, 'src/data/i18n.ts');
const source = readFileSync(i18nPath, 'utf8');

const declared = new Map();
const duplicate = [];
const declaration = /^\s*'([^']+)':\s*\[\s*'((?:[^'\\]|\\.)*)',\s*'((?:[^'\\]|\\.)*)'\s*\]/gm;
let m;
while ((m = declaration.exec(source))) {
  const key = m[1];
  if (declared.has(key)) duplicate.push(key);
  if (!m[2].trim() || !m[3].trim()) duplicate.push(key + ' (empty translation)');
  declared.set(key, m[2]);
}

const files = [];
function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full);
    else if (entry.endsWith('.ts') && !full.endsWith('i18n.ts')) files.push(full);
  }
}
walk(join(root, 'src'));

const used = new Map();
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const regex = /\bt\(\s*'([^']+)'/g;
  let match;
  while ((match = regex.exec(text))) {
    const key = match[1];
    if (!used.has(key)) used.set(key, file);
  }
}

const missing = [...used.entries()].filter(([key]) => !declared.has(key));
const unused = [...declared.keys()].filter((key) => !used.has(key));

console.log(`i18n: ${declared.size} clés, ${used.size} clés littérales utilisées.`);
if (unused.length) {
  console.log(`Info: ${unused.length} clé(s) non utilisée(s) directement (dynamiques ou réservées): ${unused.join(', ')}`);
}
if (duplicate.length) {
  console.error('Clés dupliquées ou vides :', duplicate.join(', '));
}
if (missing.length) {
  for (const [key, file] of missing) console.error(`Clé manquante "${key}" utilisée dans ${file.replace(root + '/', '')}`);
}
if (duplicate.length || missing.length) process.exit(1);
console.log('i18n OK');

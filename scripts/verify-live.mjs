#!/usr/bin/env node
/**
 * F0.1 — prove which build the public URL actually serves.
 *
 *   node scripts/verify-live.mjs [--url=https://…/] [--expect=<hash>]
 *
 * Exits 1 when the live version.json is not the expected commit, when the
 * index references no built bundle, or when that bundle is not downloadable.
 * The CI "live" job and the local check use the same script, so a report can
 * never claim a deployment the URL does not serve.
 */
const args = process.argv.slice(2);
const urlArg = args.find((a) => a.startsWith('--url='))?.slice(6) ?? process.env.LIVE_URL ?? 'https://fhilejean-net.github.io/Dernier-Rempart/';
const expectArg = args.find((a) => a.startsWith('--expect='))?.slice(9) ?? process.env.EXPECTED_HASH ?? '';
const base = urlArg.endsWith('/') ? urlArg : `${urlArg}/`;

function fail(message) {
  console.error(`EN LIGNE : NON — ${message}`);
  process.exit(1);
}

const cacheBust = `?cb=${Date.now()}`;
let version;
try {
  const response = await fetch(`${base}version.json${cacheBust}`, { headers: { 'cache-control': 'no-cache' } });
  if (!response.ok) fail(`version.json HTTP ${response.status}`);
  version = await response.json();
} catch (error) {
  fail(`version.json illisible (${error.message})`);
}
if (!version?.hash || !version?.time) fail('version.json incomplet');

const indexResponse = await fetch(`${base}${cacheBust}`, { headers: { 'cache-control': 'no-cache' } });
if (!indexResponse.ok) fail(`index HTTP ${indexResponse.status}`);
const html = await indexResponse.text();
const asset = html.match(/assets\/[^"']+\.js/)?.[0];
if (!asset) fail('index.html ne référence aucun bundle');

const assetResponse = await fetch(`${base}${asset}${cacheBust}`, { headers: { 'cache-control': 'no-cache' } });
if (!assetResponse.ok) fail(`${asset} HTTP ${assetResponse.status}`);
const bundle = await assetResponse.arrayBuffer();
if (bundle.byteLength < 100_000) fail(`${asset} ne fait que ${bundle.byteLength} octets`);

const expected = expectArg.trim();
if (expected && expected !== version.hash) {
  fail(`le site sert ${version.hash}, attendu ${expected} (${base})`);
}

console.log('EN LIGNE : OUI');
console.log(`hash   : ${version.hash}`);
console.log(`build  : ${version.time}`);
console.log(`bundle : ${asset} (${bundle.byteLength} octets, HTTP ${assetResponse.status})`);
console.log(`url    : ${base}`);

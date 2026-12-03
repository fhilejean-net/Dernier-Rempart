import { chromium } from '@playwright/test';
/** ?debug=audio proof: page renders, a track downloads and decodes, engine plays. */
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const failed = [];
page.on('response', (r) => { if (r.url().includes('/audio/') && !r.ok()) failed.push(`${r.status()} ${r.url()}`); });
await page.goto('http://127.0.0.1:4173/?debug=audio', { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__drMusic, null, { timeout: 180000 });
// The CI sandbox ships no system fonts; inject the game's Cinzel so DOM text
// is legible in the proof capture (the app itself uses system-ui in a browser).
await page.addStyleTag({ content: "@font-face{font-family:Capture;src:url('/fonts/Cinzel.ttf')} *{font-family:Capture,serif !important}" });
await page.waitForTimeout(4000);
await page.screenshot({ path: 'docs/screenshots/audio-debug.png' });
const players = await page.locator('#audio-debug audio').count();
const styles = await page.locator('#audio-styles button').count();
// Unlock audio the way a player would, then let the prep track load and decode.
await page.locator('#audio-debug').click({ position: { x: 400, y: 60 } });
await page.waitForTimeout(7000);
const status = await page.evaluate(() => window.__drMusic());
const fetchCheck = await page.evaluate(async () => {
  const r = await fetch(`${location.origin}${location.pathname.replace(/\/$/, '')}/audio/music/prep_old_tower_inn.mp3`);
  const b = await r.arrayBuffer();
  const ctx = new AudioContext();
  const buf = await ctx.decodeAudioData(b);
  return { ok: r.ok, bytes: b.byteLength, seconds: +buf.duration.toFixed(1), rate: buf.sampleRate };
});
console.log(JSON.stringify({ players, styles, status, fetchCheck, failed }));
if (!players || !styles || failed.length || !fetchCheck.ok) process.exit(1);
await browser.close();

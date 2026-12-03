import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

/** docs/screenshots/hero-sheet.png — nine studio views of the final armour. */
const BASE = process.env.HERO_URL ?? 'http://127.0.0.1:4173';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(`${BASE}/?debug=gallery`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__drHeroSheet && window.__drGame, null, { timeout: 180000 });
await page.waitForTimeout(5000);
for (const [file, only] of [['docs/screenshots/hero-sheet.png', false], ['/tmp/armor-only.png', true]]) {
  const data = await page.evaluate((flag) => window.__drHeroSheet(flag), only);
  if (!data?.startsWith('data:image/png;base64,')) throw new Error('no sheet');
  writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
  console.log(file, data.length);
}
await browser.close();

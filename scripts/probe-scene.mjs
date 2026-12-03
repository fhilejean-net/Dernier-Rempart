import { chromium } from '@playwright/test';

const url = process.argv[2] ?? 'http://127.0.0.1:4173/?debug=village';
const out = process.argv[3] ?? '/tmp/before.png';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('PAGE ERROR', m.text()); });
page.on('pageerror', (e) => console.log('PAGE EXCEPTION', e.message));
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__drGame && window.__drRenderer, null, { timeout: 120000 });
await page.waitForTimeout(9000);
const info = await page.evaluate(() => {
  const r = window.__drRenderer;
  const g = r.donjonGroup;
  const out = { level: r.donjonLevel, meshes: [], hero: r.heroMetrics() };
  if (g) {
    g.updateMatrixWorld(true);
    const THREEBox = g.children[0]?.geometry ? null : null;
    g.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox;
      out.meshes.push({
        name: o.name,
        verts: o.geometry.getAttribute('position').count,
        indexed: !!o.geometry.index,
        indexType: o.geometry.index ? o.geometry.index.array.constructor.name : 'none',
        box: [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].map((v) => +v.toFixed(2)),
        posType: o.geometry.getAttribute('position').array.constructor.name,
        normalized: o.geometry.getAttribute('position').normalized,
      });
    });
  }
  return out;
});
console.log(JSON.stringify(info, null, 1));
await page.screenshot({ path: out });
console.log('saved', out);
await browser.close();

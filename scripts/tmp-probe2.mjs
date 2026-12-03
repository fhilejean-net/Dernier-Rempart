import { chromium } from '@playwright/test';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://127.0.0.1:4175/?debug=village', { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__drGame && window.__sceneAudit, null, { timeout: 180000 });
await page.waitForTimeout(2000);
const data = await page.evaluate(() => {
  const out = [];
  const THREE = window.__THREE;
  window.__drRenderer.scene.traverse((o) => {
    if (o.userData?.scaleAudit === 'building:archers' && o.parent) {
      const b = new THREE.Box3().setFromObject(o);
      const s = b.getSize(new THREE.Vector3());
      out.push({ pos: o.position.toArray().map((n) => Math.round(n)), rotY: o.rotation.y, scale: o.scale.toArray().map((n) => +n.toFixed(3)), size: s.toArray().map((n) => Math.round(n)), children: o.children.length, parentScale: o.parent.scale.toArray() });
    }
  });
  return out;
});
console.log(JSON.stringify(data, null, 1));
await browser.close();

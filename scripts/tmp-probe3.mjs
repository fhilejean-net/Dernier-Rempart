import { chromium } from '@playwright/test';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://127.0.0.1:4175/?debug=village', { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__drGame && window.__sceneAudit, null, { timeout: 180000 });
await page.waitForTimeout(1500);
const data = await page.evaluate(() => {
  const THREE = window.__THREE;
  let target = null;
  window.__drRenderer.scene.traverse((o) => {
    if (!target && o.userData?.scaleAudit === 'building:archers' && o.parent) target = o;
  });
  const out = [];
  target.traverse((c) => {
    if (!(c instanceof THREE.Mesh)) return;
    c.geometry.computeBoundingBox();
    const bb = c.geometry.boundingBox.getSize(new THREE.Vector3());
    out.push({ name: c.name, geo: bb.toArray().map((n) => Math.round(n)), pos: c.position.toArray().map((n) => +n.toFixed(1)), rot: c.rotation.toArray().slice(0, 3).map((n) => +Number(n).toFixed(2)), scale: c.scale.toArray().map((n) => +n.toFixed(2)), matrixScale: new THREE.Vector3().setFromMatrixScale(c.matrixWorld).toArray().map((n) => +n.toFixed(2)) });
  });
  return out;
});
console.log(JSON.stringify(data, null, 1));
await browser.close();

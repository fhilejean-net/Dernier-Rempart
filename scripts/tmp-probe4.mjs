import { chromium } from '@playwright/test';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://127.0.0.1:4175/?debug=village', { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__drGame && window.__sceneAudit, null, { timeout: 180000 });
await page.waitForTimeout(1500);
const data = await page.evaluate(() => {
  const THREE = window.__THREE;
  let hero = null;
  let donjon = null;
  window.__drRenderer.scene.traverse((o) => {
    if (o.userData?.scaleAudit === 'hero') hero = o;
    if (o.userData?.scaleAudit === 'donjon') donjon = o;
  });
  const info = (o) => {
    const b = new THREE.Box3().setFromObject(o);
    const s = b.getSize(new THREE.Vector3());
    return { size: s.toArray().map((n) => Math.round(n)), children: o.children.length, pos: o.position.toArray().map((n) => Math.round(n)), name: o.type };
  };
  return { hero: hero ? info(hero) : null, donjon: donjon ? info(donjon) : null, heroPos: window.__drGame.hero };
});
console.log(JSON.stringify(data, null, 1));
await browser.close();

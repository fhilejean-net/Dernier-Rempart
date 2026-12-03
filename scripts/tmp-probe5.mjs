import { chromium } from '@playwright/test';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto('http://127.0.0.1:4175/?debug=village', { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__drGame && window.__sceneAudit, null, { timeout: 180000 });
await page.waitForTimeout(2000);
const data = await page.evaluate(() => {
  const tags = {};
  window.__drRenderer.scene.traverse((o) => {
    const t = o.userData?.scaleAudit;
    if (t) tags[t] = (tags[t] ?? 0) + 1;
  });
  return { tags, auditHero: window.__sceneAudit().heroScreen, groupChildren: window.__drRenderer.scene.children.filter((c) => c.type === 'Group').length };
});
console.log(JSON.stringify(data, null, 1));
await browser.close();

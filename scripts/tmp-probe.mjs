import { chromium } from '@playwright/test';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto('http://127.0.0.1:4175/?debug=village', { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__drGame && window.__sceneAudit, null, { timeout: 180000 });
await page.waitForTimeout(2500);
const data = await page.evaluate(() => {
  const models = window.__modelAudit().filter((m) => /archers|donjon|wall|market/.test(m.label));
  const audit = window.__sceneAudit();
  return {
    models,
    cats: Object.fromEntries(Object.entries(audit.categories).map(([k, v]) => [k, { min: v.min, max: v.max, footMin: v.footMin, footMax: v.footMax, count: v.count }])),
    hero: audit.heroScreen,
    donjon: audit.donjonScreen,
    issues: audit.issues,
    framing: audit.framing,
    slots: window.__drGame.slots.slice(0, 6).map((s) => ({ id: s.id, kind: s.kind, x: Math.round(s.x), y: Math.round(s.y), r: Math.round(window.__drGame.slotRadius(s)) })),
    zones: { training: window.__drGame.zones.training, pit: { x: window.__drGame.zones.pit.x, y: window.__drGame.zones.pit.y } },
  };
});
console.log(JSON.stringify(data, null, 1));
await browser.close();

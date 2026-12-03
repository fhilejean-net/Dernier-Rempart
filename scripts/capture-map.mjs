import { chromium } from '@playwright/test';

/**
 * docs/screenshots/map-overview.png — the whole battlefield from above, with
 * each road's arrival bearing and the Y junction annotated. Used by D3.
 */
const BASE = process.env.MAP_URL ?? 'http://127.0.0.1:4173';
const OUT = process.env.MAP_OUT ?? 'docs/screenshots/map-overview.png';

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await page.goto(`${BASE}/?debug=village`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__drGame && window.__drRenderer, null, { timeout: 180000 });
await page.waitForTimeout(6000);

const info = await page.evaluate(() => {
  const game = window.__drGame;
  const renderer = window.__drRenderer;
  const THREE = window.__THREE;
  renderer.freezeCamera = true;
  renderer.camera.fov = 32;
  renderer.camera.updateProjectionMatrix();
  const keep = { x: game.keepX, z: game.keepY };
  renderer.camera.position.set(keep.x, 3000, keep.z + 1200);
  renderer.camera.lookAt(keep.x, 0, keep.z);
  renderer.camera.updateMatrixWorld();
  const lanes = game.__lanesForMap ? game.__lanesForMap() : [];
  const project = (x, z, y = 0) => {
    const v = new THREE.Vector3(x, y, z).project(renderer.camera);
    return { x: (v.x * 0.5 + 0.5) * renderer.cssW, y: (-v.y * 0.5 + 0.5) * renderer.cssH };
  };
  const labels = lanes.map((lane, i) => {
    const spawn = lane.points[0];
    const gate = lane.points[lane.points.length - 1];
    const bearing = Math.round((lane.gateAngle * 180) / Math.PI);
    return {
      bearing,
      camp: lane.camp,
      index: i,
      spawn: project(spawn.x, spawn.y, 60),
      gate: project(gate.x, gate.y, 120),
      junction: lane.junction ? project(lane.junction.point.x, lane.junction.point.y, 80) : null,
      label: `route ${i} · ${bearing}° · ${lane.camp}${lane.junction ? ' · Y' : ''}`,
    };
  });
  return { labels, keep: project(keep.x, keep.z, 200), width: renderer.cssW, height: renderer.cssH };
});

await page.evaluate((data) => {
  document.querySelectorAll('.map-audit').forEach((node) => node.remove());
  const style = document.createElement('style');
  style.className = 'map-audit';
  style.textContent = '.map-audit-tag{position:fixed;z-index:9999;font:12px/1.3 monospace;color:#fff6d8;background:rgba(14,11,8,.82);border:1px solid #d9b36a;padding:2px 5px;white-space:nowrap;transform:translate(-50%,-50%)}';
  document.head.appendChild(style);
  for (const label of data.labels) {
    for (const [point, text] of [
      [label.spawn, label.label],
      [label.gate, `porte ${label.gate ? Math.round(label.bearing) + '°' : ''}`],
    ]) {
      if (!point) continue;
      const tag = document.createElement('div');
      tag.className = 'map-audit map-audit-tag';
      tag.style.left = `${point.x}px`;
      tag.style.top = `${point.y}px`;
      tag.textContent = text;
      document.body.appendChild(tag);
    }
    if (label.junction) {
      const tag = document.createElement('div');
      tag.className = 'map-audit map-audit-tag';
      tag.style.left = `${label.junction.x}px`;
      tag.style.top = `${label.junction.y}px`;
      tag.style.borderColor = '#8fe0a0';
      tag.textContent = 'jonction Y';
      document.body.appendChild(tag);
    }
  }
}, info);

await page.waitForTimeout(2500);
await page.screenshot({ path: OUT, timeout: 180000 });
console.log('map-overview', JSON.stringify(info.labels.map((label) => ({ bearing: label.bearing, camp: label.camp }))));
await browser.close();

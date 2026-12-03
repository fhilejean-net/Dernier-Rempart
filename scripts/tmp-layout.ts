import { SLOTS } from '../src/data/buildings';
import { approachLanes, distanceToLanes, gateRadius } from '../src/data/lanes';
import { courtRadius, HERO_HEIGHT } from '../src/data/balance';

const FOOT: Record<string, number> = {
  archers: 1.8, siege: 2.8, wall: 1.8, barracks: 3.8, trap: 1.4, mage: 1.8, forge: 2.9,
  chapel: 2.9, farm: 3.4, mine: 2.9, market: 2.9, tavern: 2.9, stable: 2.9, flag: 1.0,
  torch: 0.9, garden: 2.0, fountain: 2.0, statue: 1.8,
};

for (const dungeon of [1, 10]) {
  const size = 1220 + 58 * (dungeon - 1);
  const half = size / 2;
  const keepX = half + size * 0.07;
  const keepY = half - size * 0.025;
  const spread = half * 0.82;
  const maxRadius = gateRadius(size, dungeon) - 86;
  const court = courtRadius(dungeon);
  const lanes = approachLanes(size, keepX, keepY, dungeon);
  const pts: { id: string; kind: string; x: number; y: number; r: number }[] = [];
  for (const def of SLOTS) {
    let rawX = def.nx * spread;
    let rawY = def.ny * spread;
    const rawRadius = Math.max(0.001, Math.hypot(rawX, rawY));
    const radius = Math.min(maxRadius, Math.max(court, rawRadius));
    if (radius !== rawRadius) {
      rawX = (rawX / rawRadius) * radius;
      rawY = (rawY / rawRadius) * radius;
    }
    let px = keepX + rawX;
    let py = keepY + rawY;
    for (let attempt = 0; attempt < 8 && distanceToLanes(px, py, lanes) < 72; attempt++) {
      const dx = px - keepX;
      const dy = py - keepY;
      const len = Math.max(1, Math.hypot(dx, dy));
      px += (dx / len) * 26;
      py += (dy / len) * 26;
    }
    const r = (FOOT[def.kind === 'free' ? 'farm' : def.kind] * HERO_HEIGHT) / 2 + 8;
    pts.push({ id: def.id, kind: def.kind, x: px, y: py, r });
  }
  let worst = { d: Infinity, a: '', b: '' };
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
      const gap = d - (pts[i].r + pts[j].r);
      if (gap < worst.d) worst = { d: gap, a: pts[i].id + ':' + pts[i].kind, b: pts[j].id + ':' + pts[j].kind };
    }
  }
  const minKeep = Math.min(...pts.map((p) => Math.hypot(p.x - keepX, p.y - keepY) - p.r));
  console.log(`dungeon ${dungeon} size ${size} court ${court} maxR ${maxRadius} spread ${spread}`);
  console.log('  worst gap', worst.d.toFixed(1), worst.a, worst.b, ' min clearance from keep', minKeep.toFixed(1));
  const max = pts.reduce((a, b) => (a.r > b.r ? a : b));
  console.log('  biggest circle', max.id, max.kind, max.r.toFixed(1));
}

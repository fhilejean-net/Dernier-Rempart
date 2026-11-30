// Terrain is baked once per chapter / Dungeon level into a large offscreen canvas.
import { CHAPTERS } from '../data/chapters';
import { bush, circle, line, makeCanvas, poly, rect, rng, tree, setup } from './artbase';

export interface GroundSpot {
  x: number;
  y: number;
}

export function makeGround(
  worldSize: number,
  chapter: number,
  dungeon: number,
  spots: GroundSpot[],
  seed: number,
): HTMLCanvasElement {
  const canvas = makeCanvas(worldSize, worldSize);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  setup(ctx);
  const pal = CHAPTERS[Math.max(0, Math.min(4, chapter - 1))].palette;
  const c = worldSize / 2;
  const rand = rng(seed + dungeon * 977 + chapter * 131);

  // Base grass.
  ctx.fillStyle = pal.grass;
  ctx.fillRect(0, 0, worldSize, worldSize);
  // Soft, small patches: big blobs at this texel density read as mud.
  for (let i = 0; i < 320; i++) {
    ctx.globalAlpha = 0.06 + rand() * 0.08;
    ctx.fillStyle = i % 3 === 0 ? pal.grass2 : i % 3 === 1 ? pal.dirt : pal.accent;
    const x = rand() * worldSize;
    const y = rand() * worldSize;
    ctx.beginPath();
    ctx.ellipse(x, y, 12 + rand() * 30, 8 + rand() * 20, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Four approach roads + ring around the keep.
  const roadW = worldSize * 0.085;
  ctx.lineCap = 'round';
  for (const [dx, dy] of [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ]) {
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.quadraticCurveTo(c + dx * worldSize * 0.22 + dy * 40, c + dy * worldSize * 0.22 + dx * 40, c + dx * worldSize * 0.55, c + dy * worldSize * 0.55);
    ctx.strokeStyle = 'rgba(80,60,40,0.16)';
    ctx.lineWidth = roadW + 10;
    ctx.stroke();
    ctx.strokeStyle = pal.path;
    ctx.lineWidth = roadW;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = roadW * 0.2;
    ctx.stroke();
  }
  ctx.lineCap = 'butt';

  // Plaza.
  ctx.beginPath();
  ctx.ellipse(c, c, worldSize * 0.16, worldSize * 0.13, 0, 0, Math.PI * 2);
  ctx.fillStyle = dungeon >= 6 ? '#b9ae95' : dungeon >= 3 ? pal.path : pal.dirt;
  ctx.fill();
  ctx.strokeStyle = 'rgba(58,42,36,0.3)';
  ctx.lineWidth = 5;
  ctx.stroke();
  if (dungeon >= 6) {
    ctx.strokeStyle = 'rgba(90,75,58,0.35)';
    ctx.lineWidth = 2;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(c - worldSize * 0.15, c + i * 24);
      ctx.lineTo(c + worldSize * 0.15, c + i * 24);
      ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      circle(ctx, c + Math.cos(a) * worldSize * 0.14, c + Math.sin(a) * worldSize * 0.11, 3, 'rgba(90,75,58,0.6)', false);
    }
  }

  // Chapter-specific environmental patches.
  if (chapter === 3) {
    for (let i = 0; i < 14; i++) {
      const x = rand() * worldSize;
      const y = rand() * worldSize;
      if (Math.hypot(x - c, y - c) < worldSize * 0.2) continue;
      ctx.beginPath();
      ctx.ellipse(x, y, 26 + rand() * 40, 12 + rand() * 18, rand(), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(60,90,80,0.4)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,60,50,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  if (chapter === 5) {
    for (let i = 0; i < 40; i++) {
      const x = rand() * worldSize;
      const y = rand() * worldSize;
      ctx.globalAlpha = 0.4 + rand() * 0.3;
      ctx.beginPath();
      ctx.ellipse(x, y, 16 + rand() * 50, 10 + rand() * 26, rand(), 0, Math.PI * 2);
      ctx.fillStyle = '#eef7fb';
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Decorations away from roads, slots and plaza.
  const decorCount = 90 + dungeon * 6;
  const avoid = (x: number, y: number): boolean => {
    if (Math.hypot(x - c, y - c) < worldSize * 0.19) return true;
    const onRoadX = Math.abs(x - c) < roadW * 0.9;
    const onRoadY = Math.abs(y - c) < roadW * 0.9;
    if (onRoadX || onRoadY) return true;
    for (const s of spots) {
      if (Math.hypot(x - s.x, y - s.y) < 78) return true;
    }
    return false;
  };
  for (let i = 0; i < decorCount; i++) {
    const x = rand() * worldSize;
    const y = rand() * worldSize;
    if (avoid(x, y)) continue;
    const roll = rand();
    if (chapter === 2 || (chapter === 1 && roll < 0.35)) {
      tree(ctx, x, y, 0.9 + rand() * 0.7, chapter === 2 ? '#3f6a3c' : pal.deco);
    } else if (roll < 0.3) {
      bush(ctx, x, y, 0.8 + rand() * 0.6, pal.deco);
    } else if (roll < 0.5) {
      rock(ctx, x, y, 0.7 + rand() * 0.8, chapter === 5 ? '#c3d8df' : pal.deco);
    } else if (roll < 0.68) {
      // flowers / grass tufts
      for (let j = 0; j < 4; j++) {
        line(ctx, x + j * 4 - 6, y, x + j * 4 - 4, y - 8, '#4f7a3a', 1.5);
        circle(ctx, x + j * 4 - 4, y - 9, 2.2, ['#f0d05a', '#f0a0b8', '#c9a0f0'][j % 3], false);
      }
    } else if (roll < 0.8 && dungeon >= 4) {
      // crates and barrels around the settlement
      rect(ctx, x - 8, y - 14, 16, 14, '#a2763f', true, 2);
      line(ctx, x - 8, y - 7, x + 8, y - 7, '#7a5533', 2);
    } else if (roll < 0.86 && dungeon >= 7) {
      // paved stone
      rect(ctx, x - 10, y - 6, 20, 12, '#b9ae95', true, 3);
    } else {
      // dirt / frost patch
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.ellipse(x, y, 10 + rand() * 24, 6 + rand() * 12, rand() * 3, 0, Math.PI * 2);
      ctx.fillStyle = chapter === 5 ? '#f4fbff' : pal.dirt;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Banners along the main avenue for a developed realm.
  if (dungeon >= 5) {
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const y = c + (i < 3 ? -1 : 1) * (worldSize * 0.12 + (i % 3) * worldSize * 0.08);
      const x = c + side * roadW * 0.8;
      line(ctx, x, y, x, y - 54, '#6b4a30', 4);
      poly(ctx, [[x, y - 54], [x, y - 30], [x + side * 22, y - 26], [x + side * 20, y - 50]], pal.accent);
      ctx.strokeStyle = '#3a2a24';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // Vignette edge.
  const grad = ctx.createRadialGradient(c, c, worldSize * 0.35, c, c, worldSize * 0.72);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, chapter === 5 ? 'rgba(30,60,80,0.22)' : 'rgba(20,30,20,0.24)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, worldSize, worldSize);
  return canvas;
}

function rock(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  poly(ctx, [[x - 12 * s, y], [x - 8 * s, y - 12 * s], [x + 2 * s, y - 17 * s], [x + 12 * s, y - 8 * s], [x + 10 * s, y]], color);
  poly(ctx, [[x - 8 * s, y - 12 * s], [x + 2 * s, y - 17 * s], [x + 4 * s, y - 10 * s], [x - 3 * s, y - 8 * s]], 'rgba(255,255,255,0.18)');
}

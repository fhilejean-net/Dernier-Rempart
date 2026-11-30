// Shared drawing primitives for all procedural art.

export const OUTLINE = '#3a2a24';

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return c;
}

export function setup(ctx: CanvasRenderingContext2D): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = OUTLINE;
}

export function rrPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, stroke = true, r = 0): void {
  if (r > 0) rrPath(ctx, x, y, w, h, r);
  else {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
  }
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }
}

export function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke = true): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }
}

export function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, stroke = true): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }
}

export function poly(ctx: CanvasRenderingContext2D, pts: number[][], fill: string, stroke = true): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }
}

export function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width = 2.5): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = OUTLINE;
}

/** Front face of a building block with a shaded right side. */
export function block(ctx: CanvasRenderingContext2D, x: number, ground: number, w: number, h: number, color: string, shade: string): void {
  rect(ctx, x, ground - h, w, h, color);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + w * 0.7, ground - h + 1, w * 0.3 - 1, h - 2);
  ctx.clip();
  ctx.fillStyle = shade;
  ctx.fillRect(x + w * 0.7, ground - h, w * 0.3, h);
  ctx.restore();
  ctx.strokeStyle = OUTLINE;
  ctx.strokeRect(x + w * 0.7, ground - h, w * 0.3, h);
}

export function roof(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, overhang = 8): void {
  poly(
    ctx,
    [
      [x - overhang, y],
      [x + w / 2, y - h],
      [x + w + overhang, y],
    ],
    color,
  );
  // roof shading
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y - h + 2);
  ctx.lineTo(x + w + overhang - 2, y - 1);
  ctx.lineTo(x + w / 2, y - 1);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fill();
  ctx.restore();
}

/** Round/conical roof using a path. */
export function coneRoof(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.quadraticCurveTo(x - w / 4, y - h * 0.6, x, y - h);
  ctx.quadraticCurveTo(x + w / 4, y - h * 0.6, x + w / 2, y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - h + 1);
  ctx.quadraticCurveTo(x + w * 0.22, y - h * 0.5, x + w / 2 - 1, y - 1);
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = OUTLINE;
}

export function crenellations(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, count: number, color: string): void {
  const step = w / count;
  for (let i = 0; i < count; i++) {
    if (i % 2 === 0) rect(ctx, x + i * step, y - 7, step * 0.9, 8, color);
  }
}

export function glowWindow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color = '#ffd67a'): void {
  rect(ctx, x, y, w, h, color, true, 2);
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#fff3c4';
  ctx.fillRect(x + 2, y + 2, w * 0.35, h - 4);
  ctx.restore();
}

export function banner(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, size = 1, glyph = '♜'): void {
  line(ctx, x, y, x, y - 46 * size, OUTLINE, 2.5);
  poly(
    ctx,
    [
      [x, y - 46 * size],
      [x + 22 * size, y - 40 * size],
      [x + 22 * size, y - 22 * size],
      [x, y - 27 * size],
    ],
    color,
  );
  ctx.save();
  ctx.translate(x + 8 * size, y - 37 * size);
  ctx.fillStyle = '#f8e6b8';
  ctx.font = `${12 * size}px serif`;
  ctx.fillText(glyph, 0, 5);
  ctx.restore();
}

export function flagPole(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, color: string, size = 1): void {
  line(ctx, x, y, x, y - h, '#5a4432', 3);
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.quadraticCurveTo(x + 16 * size, y - h + 4, x + 24 * size, y - h + 2);
  ctx.lineTo(x + 18 * size, y - h + 16 * size);
  ctx.quadraticCurveTo(x + 8 * size, y - h + 14 * size, x, y - h + 15 * size);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  circle(ctx, x, y - h - 3, 3, '#e7c35a');
}

export function torch(ctx: CanvasRenderingContext2D, x: number, y: number, size = 1): void {
  line(ctx, x, y, x, y - 26 * size, '#5a4030', 3);
  circle(ctx, x, y - 28 * size, 5 * size, '#ffb64d');
  circle(ctx, x, y - 31 * size, 3 * size, '#ffe58a');
  ctx.save();
  ctx.globalAlpha = 0.25;
  circle(ctx, x, y - 30 * size, 12 * size, '#ffcf6a', false);
  ctx.restore();
}

export function fence(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, color = '#b98a52'): void {
  const posts = Math.max(2, Math.floor(w / 12));
  for (let i = 0; i <= posts; i++) {
    const px = x + (i * w) / posts;
    rect(ctx, px - 2, y - 18, 5, 18, color);
  }
  rect(ctx, x - 2, y - 14, w + 4, 4, '#a2763f');
  rect(ctx, x - 2, y - 7, w + 4, 4, '#a2763f');
}

export function barrel(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1): void {
  rect(ctx, x - 6 * s, y - 14 * s, 12 * s, 14 * s, '#9a6a3c', true, 3);
  line(ctx, x - 6 * s, y - 10 * s, x + 6 * s, y - 10 * s, '#6b4526', 1.8);
  line(ctx, x - 6 * s, y - 5 * s, x + 6 * s, y - 5 * s, '#6b4526', 1.8);
}

export function tree(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  rect(ctx, x - 3 * s, y - 20 * s, 6 * s, 20 * s, '#7a5533', false);
  circle(ctx, x, y - 30 * s, 14 * s, color);
  circle(ctx, x - 10 * s, y - 22 * s, 10 * s, color);
  circle(ctx, x + 10 * s, y - 22 * s, 10 * s, color);
  circle(ctx, x - 4 * s, y - 34 * s, 6 * s, 'rgba(255,255,255,0.15)', false);
}

export function bush(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  circle(ctx, x - 6 * s, y - 4 * s, 7 * s, color);
  circle(ctx, x + 6 * s, y - 4 * s, 7 * s, color);
  circle(ctx, x, y - 9 * s, 8 * s, color);
}

export function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  poly(ctx, [[x, y - s], [x + s * 0.3, y - s * 0.3], [x + s, y], [x + s * 0.3, y + s * 0.3], [x, y + s], [x - s * 0.3, y + s * 0.3], [x - s, y], [x - s * 0.3, y - s * 0.3]], color, false);
}

export function cart(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1): void {
  rect(ctx, x - 14 * s, y - 16 * s, 28 * s, 12 * s, '#94663a', true, 2);
  circle(ctx, x - 9 * s, y - 2, 5 * s, '#5d4630');
  circle(ctx, x + 9 * s, y - 2, 5 * s, '#5d4630');
}

export function ladder(ctx: CanvasRenderingContext2D, x: number, y: number, h: number): void {
  line(ctx, x - 5, y, x - 5, y - h, '#7a5533', 2);
  line(ctx, x + 5, y, x + 5, y - h, '#7a5533', 2);
  for (let i = 1; i < h / 12; i++) line(ctx, x - 5, y - i * 12, x + 5, y - i * 12, '#7a5533', 2);
}

export function smoke(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1): void {
  ctx.save();
  ctx.globalAlpha = 0.35;
  circle(ctx, x, y, 7 * s, '#d9d4ce', false);
  circle(ctx, x + 5 * s, y - 9 * s, 9 * s, '#e4e0da', false);
  circle(ctx, x - 2 * s, y - 18 * s, 7 * s, '#eeeae4', false);
  ctx.restore();
}

export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

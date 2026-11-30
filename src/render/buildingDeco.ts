// Decorative buildings and the evolving Dungeon (town hall).
import { banner, block, bush, circle, coneRoof, crenellations, fence, flagPole, glowWindow, line, poly, rect, roof, sparkle, torch } from './artbase';

type Ctx = CanvasRenderingContext2D;

export function drawFlag(ctx: Ctx, tier: number): void {
  const g = 170;
  const h = 46 + tier * 18;
  const colors = ['#c8503f', '#3f6fa8', '#6b5aa8', '#e8c35a', '#c8503f'];
  line(ctx, 100, g, 100, g - h, '#6b4a30', 4);
  circle(ctx, 100, g - h - 4, 5, '#e8c35a');
  if (tier >= 4) circle(ctx, 100, g - 8, 8, '#b0a897');
  // waving pennant
  ctx.beginPath();
  ctx.moveTo(100, g - h + 4);
  ctx.quadraticCurveTo(128, g - h + 2, 154, g - h + 12);
  ctx.lineTo(100, g - h + 30 + tier * 2);
  ctx.closePath();
  ctx.fillStyle = colors[Math.min(4, tier - 1)];
  ctx.fill();
  ctx.strokeStyle = '#3a2a24';
  ctx.stroke();
  // emblem
  ctx.save();
  ctx.translate(112, g - h + 17);
  ctx.fillStyle = '#f6e5a8';
  ctx.font = '16px serif';
  ctx.fillText(tier >= 4 ? '♛' : '♜', 0, 5);
  ctx.restore();
  if (tier >= 3) {
    ctx.beginPath();
    ctx.moveTo(96, g - h + 10);
    ctx.quadraticCurveTo(78, g - h + 8, 64, g - h + 18);
    ctx.lineTo(96, g - h + 30);
    ctx.closePath();
    ctx.fillStyle = colors[Math.min(4, tier - 1)];
    ctx.globalAlpha = 0.8;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#3a2a24';
    ctx.stroke();
  }
  if (tier >= 5) {
    sparkle(ctx, 100, g - h - 18, 8, '#ffe58a');
    sparkle(ctx, 138, g - h + 2, 5, '#ffe58a');
  }
  if (tier >= 2) poster(ctx, 100, g);
}

function poster(ctx: Ctx, x: number, y: number): void {
  rect(ctx, x - 14, y - 10, 28, 10, '#9a7a52', true, 2);
}

export function drawTorch(ctx: Ctx, tier: number): void {
  const g = 170;
  if (tier === 1) {
    torch(ctx, 100, g, 1.2);
  } else if (tier === 2) {
    line(ctx, 100, g, 100, g - 28, '#6b4a30', 4);
    poly(ctx, [[78, g - 34], [122, g - 34], [114, g - 56], [86, g - 56]], '#6b6b70');
    circle(ctx, 100, g - 62, 11, '#ff9d3f');
    circle(ctx, 100, g - 66, 6, '#ffe08a');
  } else if (tier === 3) {
    block(ctx, 88, g, 24, 58, '#b0a897', '#958d7d');
    rect(ctx, 80, g - 64, 40, 10, '#c6bda9');
    circle(ctx, 100, g - 74, 12, '#ff9d3f');
    circle(ctx, 100, g - 78, 7, '#ffe08a');
    circle(ctx, 86, g - 70, 6, '#ffb64d');
    circle(ctx, 114, g - 70, 6, '#ffb64d');
  } else if (tier === 4) {
    block(ctx, 82, g, 36, 84, '#c6bda9', '#a89f8d');
    rect(ctx, 74, g - 94, 52, 12, '#d6cdb9');
    crenellations(ctx, 74, g - 94, 52, 4, '#d6cdb9');
    circle(ctx, 100, g - 104, 16, '#ff9d3f');
    circle(ctx, 100, g - 110, 9, '#ffe08a');
    banner(ctx, 140, g - 90, '#3f6fa8', 0.8, '♜');
  } else {
    block(ctx, 76, g, 48, 104, '#d6cdb9', '#b5ab96');
    rect(ctx, 66, g - 116, 68, 14, '#e8e0cd');
    crenellations(ctx, 66, g - 116, 68, 5, '#e8e0cd');
    circle(ctx, 100, g - 128, 20, '#ff9d3f');
    circle(ctx, 100, g - 136, 11, '#ffe08a');
    circle(ctx, 82, g - 120, 7, '#ffb64d');
    circle(ctx, 118, g - 120, 7, '#ffb64d');
    ctx.save();
    ctx.globalAlpha = 0.25;
    circle(ctx, 100, g - 134, 34, '#ffcf6a', false);
    ctx.restore();
    flagPole(ctx, 100, g - 140, 24, '#e8c35a');
  }
}

export function drawGarden(ctx: Ctx, tier: number): void {
  const g = 170;
  if (tier === 1) {
    for (let i = 0; i < 9; i++) {
      const x = 58 + (i % 3) * 42;
      const y = g - 8 - Math.floor(i / 3) * 20;
      line(ctx, x, y, x, y - 12, '#5f9a4a', 2);
      circle(ctx, x, y - 14, 4, ['#f0a0b8', '#f0d05a', '#c9a0f0'][i % 3]);
    }
  } else if (tier === 2) {
    ell(ctx, 100, g - 6, 70, 26, '#6f9a52');
    for (let i = 0; i < 12; i++) {
      const x = 50 + (i % 4) * 34;
      const y = g - 4 - Math.floor(i / 4) * 16;
      circle(ctx, x, y - 6, 4, ['#f0a0b8', '#f0d05a', '#c9a0f0'][i % 3]);
    }
    bush(ctx, 46, g, 0.8, '#4f7c42');
    bush(ctx, 154, g, 0.8, '#4f7c42');
    fence(ctx, 30, g + 4, 30, '#c9a05a');
  } else if (tier === 3) {
    ell(ctx, 100, g - 6, 74, 26, '#7fae5c');
    // hedge rows
    for (const y of [g - 26, g - 48]) rect(ctx, 36, y, 128, 12, '#4f7c42', true, 6);
    for (let i = 0; i < 10; i++) {
      circle(ctx, 44 + i * 13, g - 52, 5, '#5f9a4a');
      circle(ctx, 44 + i * 13, g - 30, 5, '#5f9a4a');
    }
    // arbor
    line(ctx, 84, g - 56, 84, g - 96, '#8a6238', 4);
    line(ctx, 116, g - 56, 116, g - 96, '#8a6238', 4);
    line(ctx, 80, g - 96, 120, g - 96, '#8a6238', 4);
    for (let i = 0; i < 6; i++) circle(ctx, 80 + i * 8, g - 100, 6, '#5f9a4a');
    for (let i = 0; i < 8; i++) circle(ctx, 42 + i * 16, g - 62, 4, ['#f0a0b8', '#f0d05a'][i % 2]);
    fountainSmall(ctx, 100, g - 14);
  } else if (tier === 4) {
    ell(ctx, 100, g - 6, 80, 30, '#7fae5c');
    rect(ctx, 22, g - 10, 156, 10, '#c6bda9', true, 3);
    for (const x of [34, 100, 166]) {
      line(ctx, x, g - 24, x, g - 78, '#b0a897', 8);
      circle(ctx, x, g - 84, 10, '#c6bda9');
    }
    // hedges
    for (let i = 0; i < 14; i++) circle(ctx, 30 + i * 11, g - 40, 7, '#4f7c42');
    for (let i = 0; i < 14; i++) circle(ctx, 30 + i * 11, g - 68, 6, '#5f9a4a');
    fountainSmall(ctx, 100, g - 20);
    for (let i = 0; i < 6; i++) circle(ctx, 40 + i * 24, g - 12, 4, ['#f0a0b8', '#f0d05a', '#c9a0f0'][i % 3]);
    statueSmall(ctx, 48, g - 10);
    statueSmall(ctx, 152, g - 10);
  } else {
    // hanging gardens on terraces
    for (let i = 0; i < 3; i++) {
      const w = 156 - i * 34;
      const y = g - i * 26;
      rect(ctx, 100 - w / 2, y - 26, w, 26, '#c6bda9', true, 4);
      rect(ctx, 100 - w / 2 + 8, y - 32, w - 16, 8, '#5f9a4a', true, 3);
      for (let j = 0; j < 6; j++) circle(ctx, 100 - w / 2 + 14 + j * ((w - 28) / 5), y - 36, 5, '#6fae52');
    }
    for (let i = 0; i < 10; i++) circle(ctx, 52 + i * 11, g - 6, 3.5, ['#f0a0b8', '#f0d05a', '#c9a0f0'][i % 3]);
    fountainSmall(ctx, 100, g - 86);
    statueSmall(ctx, 36, g - 8);
    statueSmall(ctx, 164, g - 8);
    for (const x of [60, 140]) {
      line(ctx, x, g - 30, x, g - 52, '#8a6238', 2);
      circle(ctx, x, g - 56, 5, '#ffe58a', false);
    }
  }
}

export function drawFountain(ctx: Ctx, tier: number): void {
  const g = 170;
  if (tier === 1) {
    ell(ctx, 100, g - 8, 44, 18, '#9a9384');
    ell(ctx, 100, g - 10, 36, 14, '#5aa9c9');
    line(ctx, 100, g - 12, 100, g - 44, '#b0a897', 4);
    circle(ctx, 100, g - 46, 5, '#8fd9ff');
  } else if (tier === 2) {
    ell(ctx, 100, g - 6, 56, 22, '#b0a897');
    ell(ctx, 100, g - 10, 46, 17, '#5aa9c9');
    rect(ctx, 94, g - 56, 12, 46, '#c6bda9', true, 4);
    ell(ctx, 100, g - 58, 26, 10, '#b0a897');
    line(ctx, 100, g - 62, 100, g - 86, '#c6bda9', 3);
    circle(ctx, 100, g - 88, 6, '#8fd9ff');
    for (let i = 0; i < 4; i++) circle(ctx, 74 + i * 17, g - 20, 3, '#cdefff', false);
  } else if (tier === 3) {
    ell(ctx, 100, g - 4, 64, 26, '#c6bda9');
    ell(ctx, 100, g - 9, 54, 21, '#5aa9c9');
    rect(ctx, 90, g - 70, 20, 62, '#d0c7b3', true, 6);
    ell(ctx, 100, g - 72, 34, 12, '#c6bda9');
    ell(ctx, 100, g - 75, 26, 8, '#5aa9c9');
    rect(ctx, 96, g - 96, 8, 22, '#d0c7b3');
    circle(ctx, 100, g - 100, 7, '#a9ecff');
    statueSmall(ctx, 46, g - 14);
    statueSmall(ctx, 154, g - 14);
    for (let i = 0; i < 6; i++) circle(ctx, 66 + i * 14, g - 34, 3, '#d6f6ff', false);
  } else if (tier === 4) {
    ell(ctx, 100, g - 2, 74, 30, '#d6cdb9');
    ell(ctx, 100, g - 8, 64, 25, '#5aa9c9');
    ell(ctx, 100, g - 72, 50, 16, '#d6cdb9');
    ell(ctx, 100, g - 76, 42, 12, '#5aa9c9');
    rect(ctx, 88, g - 80, 24, 72, '#e0d7c3', true, 8);
    rect(ctx, 94, g - 116, 12, 38, '#e0d7c3');
    circle(ctx, 100, g - 122, 9, '#a9ecff');
    for (const x of [64, 136]) {
      statueSmall(ctx, x, g - 12);
      circle(ctx, x, g - 8, 4, '#cdefff', false);
    }
    for (let i = 0; i < 8; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      circle(ctx, 100 + Math.cos(a) * 36, g - 78 + Math.sin(a) * 22, 4, '#d6f6ff', false);
    }
  } else {
    ell(ctx, 100, g - 2, 84, 32, '#e8c35a');
    ell(ctx, 100, g - 6, 76, 28, '#c9a64b');
    ell(ctx, 100, g - 10, 66, 24, '#7fd3ea');
    // golden dome fountain
    rect(ctx, 86, g - 58, 28, 48, '#e8dcc0', true, 8);
    ctx.beginPath();
    ctx.ellipse(100, g - 76, 40, 28, 0, Math.PI, 0);
    ctx.fillStyle = '#e8c35a';
    ctx.fill();
    ctx.strokeStyle = '#3a2a24';
    ctx.stroke();
    line(ctx, 100, g - 104, 100, g - 126, '#e8c35a', 3);
    circle(ctx, 100, g - 130, 6, '#a9ecff');
    for (const x of [54, 146]) {
      rect(ctx, x - 12, g - 26, 24, 20, '#e8dcc0', true, 4);
      line(ctx, x, g - 26, x, g - 46, '#8fd9ff', 3);
      circle(ctx, x, g - 48, 4, '#d6f6ff');
    }
    for (let i = 0; i < 10; i++) {
      circle(ctx, 36 + i * 14, g - 16, 4, '#d6f6ff', false);
    }
    sparkle(ctx, 100, g - 146, 9, '#fff3c4');
  }
}

export function drawStatue(ctx: Ctx, tier: number): void {
  const g = 170;
  if (tier === 1) {
    rect(ctx, 80, g - 26, 40, 26, '#b8b3a5', true, 3);
    circle(ctx, 100, g - 42, 14, '#c6c1b2');
    rect(ctx, 88, g - 38, 24, 12, '#b0ab9c', true, 3);
  } else if (tier === 2) {
    rect(ctx, 76, g - 30, 48, 30, '#b8b3a5', true, 4);
    rect(ctx, 84, g - 86, 32, 56, '#c6c1b2', true, 10);
    circle(ctx, 100, g - 98, 13, '#d0cbbc');
    rect(ctx, 88, g - 88, 24, 8, '#b0ab9c', true, 3);
    line(ctx, 116, g - 80, 130, g - 118, '#9a9587', 4);
  } else if (tier === 3) {
    rect(ctx, 68, g - 38, 64, 38, '#b8b3a5', true, 4);
    rect(ctx, 72, g - 44, 56, 8, '#c6c1b2');
    rect(ctx, 82, g - 108, 36, 64, '#c6c1b2', true, 12);
    circle(ctx, 100, g - 122, 14, '#d0cbbc');
    // sword
    line(ctx, 100, g - 108, 100, g - 156, '#b0b6bd', 4);
    line(ctx, 92, g - 138, 108, g - 138, '#9a9587', 4);
    rect(ctx, 84, g - 60, 32, 10, '#a9a496', true, 2);
    circle(ctx, 100, g - 30, 10, '#8fae6a', false);
  } else if (tier === 4) {
    rect(ctx, 62, g - 44, 76, 44, '#c6bda9', true, 4);
    rect(ctx, 68, g - 52, 64, 10, '#d6cdb9');
    rect(ctx, 80, g - 120, 40, 68, '#e8c35a', true, 12);
    circle(ctx, 100, g - 134, 15, '#f0d58a');
    line(ctx, 100, g - 120, 100, g - 172, '#f6e5a8', 5);
    line(ctx, 90, g - 152, 110, g - 152, '#d8b64c', 5);
    // crown
    poly(ctx, [[90, g - 146], [92, g - 156], [96, g - 148], [100, g - 158], [104, g - 148], [108, g - 156], [110, g - 146]], '#f6e5a8');
    banner(ctx, 148, g - 48, '#355f9c', 0.8, '♜');
    sparkle(ctx, 64, g - 64, 6, '#ffe58a');
  } else {
    rect(ctx, 54, g - 54, 92, 54, '#d6cdb9', true, 5);
    rect(ctx, 60, g - 64, 80, 12, '#e8e0cd');
    crenellations(ctx, 60, g - 64, 80, 5, '#e8e0cd');
    rect(ctx, 78, g - 148, 44, 84, '#e8c35a', true, 12);
    circle(ctx, 100, g - 164, 17, '#f6e5a8');
    rect(ctx, 88, g - 152, 24, 10, '#f6e5a8', true, 3);
    line(ctx, 100, g - 148, 100, g - 210, '#f6e5a8', 5);
    poly(ctx, [[90, g - 176], [92, g - 190], [96, g - 180], [100, g - 192], [104, g - 180], [108, g - 190], [110, g - 176]], '#fff3c4');
    // cloak
    poly(ctx, [[78, g - 148], [64, g - 96], [84, g - 96]], '#8a2f3a');
    poly(ctx, [[122, g - 148], [136, g - 96], [116, g - 96]], '#8a2f3a');
    banner(ctx, 44, g - 70, '#c8503f', 0.9, '♛');
    banner(ctx, 156, g - 70, '#c8503f', 0.9, '♛');
    ctx.save();
    ctx.globalAlpha = 0.2;
    circle(ctx, 100, g - 150, 46, '#ffe58a', false);
    ctx.restore();
    for (const [x, y] of [[58, g - 86], [142, g - 86], [100, g - 220]]) sparkle(ctx, x, y, 8, '#ffe58a');
  }
}

function fountainSmall(ctx: Ctx, x: number, y: number): void {
  ell(ctx, x, y, 22, 9, '#b0a897');
  ell(ctx, x, y - 2, 17, 6, '#5aa9c9');
  line(ctx, x, y - 2, x, y - 22, '#c6bda9', 3);
  circle(ctx, x, y - 24, 4, '#8fd9ff');
}

function statueSmall(ctx: Ctx, x: number, y: number): void {
  rect(ctx, x - 10, y - 14, 20, 14, '#b8b3a5', true, 2);
  rect(ctx, x - 5, y - 32, 10, 20, '#c6c1b2', true, 4);
  circle(ctx, x, y - 37, 5, '#d0cbbc');
}

function ell(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = '#3a2a24';
  ctx.stroke();
}

/** The Dungeon, 10 distinct silhouettes from tent camp to royal fortress. */
export function drawDonjon(ctx: Ctx, level: number): void {
  const g = 280;
  const gold = '#e8c35a';
  if (level <= 2) {
    // camp
    tent(ctx, 100, g, 1.5, '#cdb48a');
    tent(ctx, 48, g + 4, 1, '#c3a878');
    tent(ctx, 152, g + 4, 1, '#d8c096');
    if (level === 2) {
      for (let i = 0; i < 9; i++) {
        const x = 24 + i * 19;
        poly(ctx, [[x, g + 2], [x + 5, g - 46 - (i % 2) * 4], [x + 10, g + 2]], '#b98a52');
      }
      rect(ctx, 20, g - 30, 168, 7, '#a2763f');
      rect(ctx, 20, g - 14, 168, 7, '#a2763f');
      line(ctx, 150, g, 150, g - 110, '#8a6238', 6);
      rect(ctx, 138, g - 128, 24, 22, '#a2763f');
    }
    line(ctx, 100, g - 96, 100, g - 132, '#7a5533', 3);
    poly(ctx, [[100, g - 132], [134, g - 124], [100, g - 114]], '#c8503f');
    circle(ctx, 78, g - 10, 10, '#e89b3c', false);
    circle(ctx, 78, g - 12, 5, '#ffe08a', false);
  } else if (level === 3) {
    house(ctx, 100, g, 66, 76, '#d8c9a8', '#8e4e33');
    house(ctx, 44, g + 2, 40, 52, '#c3b18e', '#a2763f');
    house(ctx, 156, g + 2, 40, 52, '#c3b18e', '#355f9c');
    well(ctx, 132, g - 4);
    flagPole(ctx, 100, g - 104, 34, '#c8503f');
    fence(ctx, 18, g + 6, 26);
    fence(ctx, 158, g + 6, 26);
  } else if (level === 4) {
    house(ctx, 100, g - 6, 78, 96, '#d8c9a8', '#8e4e33');
    house(ctx, 42, g + 2, 46, 60, '#c3b18e', '#a2763f');
    house(ctx, 158, g + 2, 46, 60, '#c3b18e', '#355f9c');
    // gate and walls
    rect(ctx, 8, g - 52, 184, 52, '#b98a52');
    for (let i = 0; i < 10; i++) line(ctx, 10 + i * 19, g - 50, 10 + i * 19, g - 4, '#9a6c3f', 2);
    rect(ctx, 4, g - 62, 192, 12, '#a2763f');
    for (let i = 0; i < 9; i++) rect(ctx, 8 + i * 21, g - 70, 12, 8, '#b98a52');
    rect(ctx, 84, g - 34, 32, 34, '#5c3c27', true, 16);
    for (const x of [50, 150]) {
      rect(ctx, x - 14, g - 94, 28, 32, '#c9a05a');
      roof(ctx, x - 18, g - 94, 36, 26, '#8e4e33', 4);
      flagPole(ctx, x, g - 120, 18, '#c8503f');
    }
    banner(ctx, 100, g - 96, '#3f6fa8', 0.9, '♜');
    well(ctx, 132, g - 4);
  } else if (level === 5) {
    // stone hall / borough
    block(ctx, 54, g - 4, 92, 108, '#c6bda9', '#aba290');
    rect(ctx, 48, g - 124, 104, 14, '#d6cdb9');
    crenellations(ctx, 48, g - 124, 104, 8, '#d6cdb9');
    roof(ctx, 64, g - 108, 72, 44, '#a33f3a', 6);
    rect(ctx, 84, g - 54, 32, 54, '#6b4a30', true, 16);
    for (const x of [66, 134]) glowWindow(ctx, x - 7, g - 90, 14, 20);
    house(ctx, 26, g + 2, 44, 58, '#d8c9a8', '#8e4e33');
    house(ctx, 174, g + 2, 44, 58, '#d8c9a8', '#355f9c');
    flagPole(ctx, 100, g - 138, 44, '#3f6fa8');
    torch(ctx, 56, g - 4, 0.9);
    torch(ctx, 144, g - 4, 0.9);
    well(ctx, 100, g + 6);
  } else if (level <= 7) {
    // fortified keep
    const h = level === 6 ? 130 : 150;
    block(ctx, 52, g, 96, h, '#c6bda9', '#aba290');
    rect(ctx, 46, g - h - 14, 108, 14, '#d6cdb9');
    crenellations(ctx, 46, g - h - 14, 108, 8, '#d6cdb9');
    if (level >= 7) {
      block(ctx, 68, g - h - 14, 64, 50, '#d0c7b3', '#b2a894');
      rect(ctx, 62, g - h - 28, 76, 12, '#dcd3bf');
      crenellations(ctx, 62, g - h - 28, 76, 6, '#dcd3bf');
      roof(ctx, 78, g - h - 60, 44, 34, '#355f9c', 5);
      flagPole(ctx, 100, g - h - 94, 30, gold);
    } else {
      roof(ctx, 64, g - h - 14, 72, 40, '#a33f3a', 6);
      flagPole(ctx, 100, g - h - 54, 34, '#c8503f');
    }
    rect(ctx, 80, g - 62, 40, 62, '#5c3c27', true, 20);
    for (const x of [64, 136]) glowWindow(ctx, x - 8, g - 100, 16, 22);
    for (const x of [20, 180]) {
      block(ctx, x - 20, g, 40, 156, '#c6bda9', '#aba290');
      rect(ctx, x - 24, g - 168, 48, 12, '#d6cdb9');
      crenellations(ctx, x - 24, g - 168, 48, 4, '#d6cdb9');
      coneRoof(ctx, x, g - 168, 52, 44, '#355f9c');
      flagPole(ctx, x, g - 212, 22, '#e8c35a');
    }
    // curtain wall
    rect(ctx, 34, g - 50, 132, 50, '#b5ab96');
    crenellations(ctx, 34, g - 50, 132, 9, '#c6bda9');
    banner(ctx, 76, g - 76, '#3f6fa8', 0.9, '♜');
    banner(ctx, 124, g - 76, '#3f6fa8', 0.9, '♜');
  } else if (level === 8) {
    // castle
    block(ctx, 56, g, 88, 168, '#cdc4b0', '#b0a692');
    rect(ctx, 50, g - 182, 100, 14, '#dcd3bf');
    crenellations(ctx, 50, g - 182, 100, 8, '#dcd3bf');
    for (const x of [76, 124]) {
      block(ctx, x - 12, g - 182, 24, 54, '#d6cdb9', '#b5ab96');
      coneRoof(ctx, x, g - 236, 36, 40, '#a33f3a');
      flagPole(ctx, x, g - 270, 22, gold);
    }
    rect(ctx, 80, g - 72, 40, 72, '#4a3020', true, 20);
    for (const x of [28, 172]) {
      block(ctx, x - 26, g, 52, 190, '#cdc4b0', '#b0a692');
      rect(ctx, x - 30, g - 202, 60, 14, '#dcd3bf');
      crenellations(ctx, x - 30, g - 202, 60, 5, '#dcd3bf');
      coneRoof(ctx, x, g - 202, 64, 48, '#355f9c');
      flagPole(ctx, x, g - 246, 26, gold);
      glowWindow(ctx, x - 8, g - 120, 16, 24);
    }
    rect(ctx, 8, g - 60, 184, 60, '#b5ab96');
    crenellations(ctx, 8, g - 60, 184, 12, '#cdc4b0');
    banner(ctx, 100, g - 108, '#c8503f', 1, '♛');
    torch(ctx, 46, g - 8, 0.9);
    torch(ctx, 154, g - 8, 0.9);
  } else if (level === 9) {
    // grand castle, terraces and many towers
    block(ctx, 46, g, 108, 200, '#d6cdb9', '#b5ab96');
    rect(ctx, 40, g - 214, 120, 14, '#e8e0cd');
    crenellations(ctx, 40, g - 214, 120, 10, '#e8e0cd');
    block(ctx, 66, g - 214, 68, 62, '#dcd3bf', '#bcb29c');
    rect(ctx, 60, g - 276, 80, 12, '#ece4d1');
    crenellations(ctx, 60, g - 276, 80, 6, '#ece4d1');
    for (const x of [100]) {
      coneRoof(ctx, x, g - 276, 48, 46, '#5a55a8');
      flagPole(ctx, x, g - 322, 26, gold);
    }
    rect(ctx, 78, g - 80, 44, 80, '#4a3020', true, 22);
    poly(ctx, [[78, g - 80], [100, g - 110], [122, g - 80]], '#e8c35a');
    for (const x of [22, 178]) {
      block(ctx, x - 22, g, 44, 218, '#d6cdb9', '#b5ab96');
      rect(ctx, x - 26, g - 232, 52, 14, '#e8e0cd');
      crenellations(ctx, x - 26, g - 232, 52, 4, '#e8e0cd');
      coneRoof(ctx, x, g - 232, 58, 54, '#5a55a8');
      flagPole(ctx, x, g - 286, 24, gold);
      glowWindow(ctx, x - 8, g - 140, 16, 26);
      glowWindow(ctx, x - 8, g - 180, 16, 26);
    }
    rect(ctx, 4, g - 72, 192, 72, '#c6bda9');
    crenellations(ctx, 4, g - 72, 192, 13, '#d6cdb9');
    for (const x of [60, 140]) banner(ctx, x, g - 120, '#3f6fa8', 1, '♜');
    torch(ctx, 40, g - 8, 1);
    torch(ctx, 160, g - 8, 1);
    // gold dome
    ctx.beginPath();
    ctx.ellipse(100, g - 238, 22, 16, 0, Math.PI, 0);
    ctx.fillStyle = gold;
    ctx.fill();
    ctx.strokeStyle = '#3a2a24';
    ctx.stroke();
  } else {
    // level 10 royal fortress
    block(ctx, 38, g, 124, 224, '#e0d7c3', '#bcb29c');
    rect(ctx, 32, g - 238, 136, 14, '#ece4d1');
    crenellations(ctx, 32, g - 238, 136, 11, '#ece4d1');
    block(ctx, 58, g - 238, 84, 86, '#e8e0cd', '#c6bca6');
    rect(ctx, 52, g - 324, 96, 14, '#f2ebd9');
    crenellations(ctx, 52, g - 324, 96, 7, '#f2ebd9');
    // central golden dome
    ctx.beginPath();
    ctx.ellipse(100, g - 324, 52, 40, 0, Math.PI, 0);
    ctx.fillStyle = gold;
    ctx.fill();
    ctx.strokeStyle = '#3a2a24';
    ctx.stroke();
    line(ctx, 100, g - 364, 100, g - 394, gold, 4);
    flagPole(ctx, 100, g - 394, 26, '#355f9c');
    rect(ctx, 76, g - 86, 48, 86, '#3a2a24', true, 24);
    poly(ctx, [[76, g - 86], [100, g - 120], [124, g - 86]], gold);
    // side towers
    for (const x of [16, 184]) {
      block(ctx, x - 24, g, 48, 246, '#e0d7c3', '#bcb29c');
      rect(ctx, x - 28, g - 260, 56, 14, '#ece4d1');
      crenellations(ctx, x - 28, g - 260, 56, 5, '#ece4d1');
      coneRoof(ctx, x, g - 260, 60, 58, '#355f9c');
      flagPole(ctx, x, g - 318, 24, gold);
      glowWindow(ctx, x - 8, g - 130, 16, 26);
      glowWindow(ctx, x - 8, g - 180, 16, 26);
      glowWindow(ctx, x - 8, g - 220, 16, 26);
    }
    rect(ctx, 2, g - 84, 192, 84, '#d6cdb9');
    crenellations(ctx, 2, g - 84, 192, 14, '#e8e0cd');
    // inner towers
    for (const x of [58, 142]) {
      block(ctx, x - 18, g - 238, 36, 64, '#ece4d1', '#cfc5ae');
      coneRoof(ctx, x, g - 302, 46, 40, '#a33f3a');
      flagPole(ctx, x, g - 342, 18, gold);
    }
    for (const x of [56, 144]) banner(ctx, x, g - 150, '#c8503f', 1, '♛');
    banner(ctx, 100, g - 250, '#3f6fa8', 1.1, '♛');
    torch(ctx, 34, g - 92, 1);
    torch(ctx, 166, g - 92, 1);
    ctx.save();
    ctx.globalAlpha = 0.18;
    circle(ctx, 100, g - 260, 96, '#ffe58a', false);
    ctx.restore();
  }
  // ground shadow/base plaza
  ctx.save();
  ctx.globalAlpha = 0.12;
  ell(ctx, 100, 278, 96, 20, '#1c140e');
  ctx.globalAlpha = 1;
  ctx.restore();
}

function tent(ctx: Ctx, x: number, y: number, s: number, color: string): void {
  poly(ctx, [[x - 40 * s, y], [x, y - 78 * s], [x + 40 * s, y]], color);
  poly(ctx, [[x, y - 78 * s], [x + 14 * s, y], [x - 14 * s, y]], 'rgba(0,0,0,0.15)', false);
  poly(ctx, [[x - 10 * s, y], [x, y - 36 * s], [x + 10 * s, y]], '#5c3c27');
  line(ctx, x, y - 78 * s, x, y - 96 * s, '#6b4a30', 3);
  poly(ctx, [[x, y - 96 * s], [x + 22 * s, y - 90 * s], [x, y - 82 * s]], '#c8503f');
}

function house(ctx: Ctx, x: number, y: number, w: number, h: number, wall: string, roofColor: string): void {
  rect(ctx, x - w / 2, y - h, w, h, wall);
  roof(ctx, x - w / 2 - 6, y - h, w + 12, h * 0.5, roofColor, 6);
  rect(ctx, x - w * 0.16, y - h * 0.52, w * 0.32, h * 0.52, '#6b4a30', true, 10);
  glowWindow(ctx, x - w * 0.38, y - h * 0.52, 10, 14);
  glowWindow(ctx, x + w * 0.28, y - h * 0.52, 10, 14);
}

function well(ctx: Ctx, x: number, y: number): void {
  ell(ctx, x, y, 18, 8, '#9a9384');
  ell(ctx, x, y - 2, 13, 5, '#3a5f6b');
  line(ctx, x - 14, y, x - 14, y - 34, '#8a6238', 3);
  line(ctx, x + 14, y, x + 14, y - 34, '#8a6238', 3);
  roof(ctx, x - 18, y - 34, 36, 18, '#8e4e33', 3);
}

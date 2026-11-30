// Support and economy building art.
import { banner, barrel, block, bush, cart, circle, coneRoof, crenellations, fence, flagPole, glowWindow, line, poly, rect, roof, smoke, torch } from './artbase';

type Ctx = CanvasRenderingContext2D;

export function drawForge(ctx: Ctx, tier: number): void {
  const g = 170;
  if (tier === 1) {
    rect(ctx, 82, g - 22, 36, 22, '#7a5533', true, 4);
    poly(ctx, [[68, g - 26], [72, g - 38], [128, g - 38], [132, g - 26], [120, g - 22], [80, g - 22]], '#6b6b70');
    rect(ctx, 88, g - 42, 24, 6, '#8a8a90');
    circle(ctx, 100, g - 6, 8, '#4f4f52');
    circle(ctx, 70, g - 8, 5, '#e89b3c', false);
  } else if (tier === 2) {
    rect(ctx, 64, g - 66, 72, 66, '#a2763f');
    roof(ctx, 58, g - 66, 84, 34, '#7d4e33', 7);
    rect(ctx, 126, g - 112, 18, 46, '#8f897c');
    smoke(ctx, 135, g - 122, 0.8);
    rect(ctx, 78, g - 40, 26, 40, '#3a2a24', true, 12);
    glowWindow(ctx, 82, g - 34, 18, 20, '#ffb64d');
    rect(ctx, 116, g - 22, 22, 22, '#6b6b70');
    torch(ctx, 150, g - 4, 0.8);
  } else if (tier === 3) {
    block(ctx, 54, g, 92, 86, '#a9a294', '#8f897c');
    roof(ctx, 48, g - 86, 104, 34, '#8e4e33', 7);
    for (const x of [66, 128]) {
      rect(ctx, x - 9, g - 126, 18, 44, '#8f897c');
      smoke(ctx, x, g - 136, 0.7);
    }
    rect(ctx, 82, g - 50, 36, 50, '#4a3020', true, 16);
    glowWindow(ctx, 88, g - 42, 24, 26, '#ffb64d');
    rect(ctx, 56, g - 26, 30, 20, '#6b6b70');
    banner(ctx, 58, g - 86, '#c8503f', 0.75, '⚒');
    torch(ctx, 152, g - 4, 0.9);
  } else if (tier === 4) {
    block(ctx, 44, g, 112, 112, '#b0a897', '#958d7d');
    rect(ctx, 38, g - 124, 124, 14, '#c6bda9');
    crenellations(ctx, 38, g - 124, 124, 8, '#c6bda9');
    roof(ctx, 52, g - 112, 96, 30, '#a33f3a', 6);
    for (const x of [58, 100, 142]) {
      rect(ctx, x - 10, g - 160, 20, 48, '#9f9684');
      smoke(ctx, x, g - 172, 0.8);
    }
    rect(ctx, 78, g - 58, 44, 58, '#3a2a24', true, 18);
    glowWindow(ctx, 84, g - 50, 32, 32, '#ffb64d');
    rect(ctx, 54, g - 24, 34, 22, '#70707a');
    rect(ctx, 116, g - 24, 32, 22, '#70707a');
    banner(ctx, 52, g - 100, '#3f6fa8', 0.85, '⚒');
    banner(ctx, 152, g - 100, '#3f6fa8', 0.85, '⚒');
    torch(ctx, 72, g - 60, 0.8);
    torch(ctx, 130, g - 60, 0.8);
  } else {
    block(ctx, 38, g, 124, 128, '#c6bda9', '#a89f8d');
    rect(ctx, 32, g - 140, 136, 14, '#d6cdb9');
    crenellations(ctx, 32, g - 140, 136, 9, '#d6cdb9');
    roof(ctx, 46, g - 128, 108, 34, '#355f9c', 6);
    for (const x of [52, 100, 148]) {
      rect(ctx, x - 12, g - 186, 24, 56, '#b5ab96');
      rect(ctx, x - 14, g - 190, 28, 8, '#e8c35a');
      smoke(ctx, x, g - 198, 0.9);
    }
    rect(ctx, 74, g - 64, 52, 64, '#2f2a26', true, 20);
    glowWindow(ctx, 80, g - 56, 40, 38, '#ffcf6a');
    // golden anvil
    poly(ctx, [[84, g - 26], [90, g - 38], [118, g - 38], [124, g - 26], [112, g - 22], [88, g - 22]], '#e8c35a');
    rect(ctx, 94, g - 40, 20, 6, '#f6e5a8');
    banner(ctx, 48, g - 110, '#c8503f', 0.95, '⚒');
    banner(ctx, 158, g - 110, '#c8503f', 0.95, '⚒');
    flagPole(ctx, 100, g - 214, 26, '#e8c35a');
    torch(ctx, 64, g - 68, 0.9);
    torch(ctx, 138, g - 68, 0.9);
  }
}

export function drawChapel(ctx: Ctx, tier: number): void {
  const g = 170;
  if (tier === 1) {
    rect(ctx, 74, g - 30, 52, 30, '#c9c2b0', true, 3);
    rect(ctx, 80, g - 44, 40, 14, '#d9d2c0', true, 3);
    rect(ctx, 96, g - 66, 8, 24, '#8a6a3f');
    rect(ctx, 90, g - 60, 20, 7, '#8a6a3f');
    circle(ctx, 64, g - 8, 6, '#f2e3a8', false);
    circle(ctx, 140, g - 8, 6, '#f2e3a8', false);
  } else if (tier === 2) {
    rect(ctx, 62, g - 70, 76, 70, '#c3b18e');
    roof(ctx, 56, g - 70, 88, 42, '#8e4e33', 7);
    line(ctx, 100, g - 112, 100, g - 148, '#7a5533', 3);
    rect(ctx, 92, g - 142, 16, 6, '#7a5533');
    rect(ctx, 88, g - 46, 24, 46, '#6b4a30', true, 12);
    glowWindow(ctx, 70, g - 52, 10, 14, '#ffd67a');
    glowWindow(ctx, 120, g - 52, 10, 14, '#ffd67a');
    fence(ctx, 44, g + 4, 24);
    fence(ctx, 132, g + 4, 24);
  } else if (tier === 3) {
    block(ctx, 56, g, 88, 92, '#bdb6a7', '#a29b8d');
    roof(ctx, 50, g - 92, 100, 46, '#6b5aa8', 7);
    line(ctx, 100, g - 138, 100, g - 168, '#d8c26a', 3);
    line(ctx, 92, g - 156, 108, g - 156, '#d8c26a', 3);
    // stained glass
    poly(ctx, [[68, g - 54], [82, g - 54], [82, g - 76], [75, g - 84], [68, g - 76]], '#8fd9ff');
    poly(ctx, [[118, g - 54], [132, g - 54], [132, g - 76], [125, g - 84], [118, g - 76]], '#f0a8c0');
    rect(ctx, 88, g - 46, 24, 46, '#6b4a30', true, 12);
    banner(ctx, 60, g - 92, '#e8c35a', 0.8, '✝');
    banner(ctx, 140, g - 92, '#e8c35a', 0.8, '✝');
    circle(ctx, 100, g - 22, 12, 'rgba(255,240,180,0.3)', false);
  } else if (tier === 4) {
    block(ctx, 44, g, 100, 112, '#c6bda9', '#aba290');
    roof(ctx, 38, g - 112, 112, 40, '#6b5aa8', 8);
    // tower
    block(ctx, 128, g, 30, 150, '#d0c7b3', '#b2a894');
    coneRoof(ctx, 143, g - 150, 44, 46, '#355f9c');
    line(ctx, 143, g - 196, 143, g - 214, '#e8c35a', 3);
    line(ctx, 136, g - 206, 150, g - 206, '#e8c35a', 3);
    // rose window
    circle(ctx, 90, g - 74, 18, '#8fd9ff');
    circle(ctx, 90, g - 74, 8, '#f0d58a', false);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      line(ctx, 90 + Math.cos(a) * 8, g - 74 + Math.sin(a) * 8, 90 + Math.cos(a) * 17, g - 74 + Math.sin(a) * 17, '#3a2a24', 1.4);
    }
    rect(ctx, 70, g - 40, 28, 40, '#6b4a30', true, 14);
    glowWindow(ctx, 132, g - 100, 14, 20, '#ffd67a');
    banner(ctx, 56, g - 128, '#e8c35a', 0.9, '✝');
    circle(ctx, 100, g, 30, 'rgba(255,240,180,0.12)', false);
  } else {
    // cathedral
    block(ctx, 38, g, 104, 126, '#d0c7b3', '#b2a894');
    roof(ctx, 32, g - 126, 116, 46, '#5a55a8', 8);
    for (const x of [40, 160]) {
      block(ctx, x - 18, g, 36, 184, '#d8cfbb', '#b8ae99');
      coneRoof(ctx, x, g - 184, 50, 52, '#355f9c');
      line(ctx, x, g - 236, x, g - 256, '#e8c35a', 3);
      line(ctx, x - 7, g - 247, x + 7, g - 247, '#e8c35a', 3);
      glowWindow(ctx, x - 7, g - 100, 14, 22);
    }
    circle(ctx, 100, g - 96, 24, '#8fd9ff');
    circle(ctx, 100, g - 96, 11, '#f6e5a8', false);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      line(ctx, 100 + Math.cos(a) * 11, g - 96 + Math.sin(a) * 11, 100 + Math.cos(a) * 23, g - 96 + Math.sin(a) * 23, '#3a2a24', 1.5);
    }
    rect(ctx, 84, g - 54, 32, 54, '#4a3020', true, 16);
    poly(ctx, [[90, g - 54], [110, g - 54], [100, g - 68]], '#e8c35a');
    rect(ctx, 60, g - 40, 20, 40, '#6b4a30', true, 10);
    rect(ctx, 120, g - 40, 20, 40, '#6b4a30', true, 10);
    banner(ctx, 60, g - 140, '#e8c35a', 1, '✝');
    banner(ctx, 140, g - 140, '#e8c35a', 1, '✝');
    circle(ctx, 100, g, 46, 'rgba(255,240,180,0.14)', false);
  }
}

export function drawFarm(ctx: Ctx, tier: number): void {
  const g = 170;
  // wheat rows are part of every tier
  const rows = Math.min(5, 2 + tier);
  for (let i = 0; i < rows; i++) {
    const y = g - 4 - i * 11;
    for (let x = 0; x < 8; x++) {
      const px = 34 + x * 17 + (i % 2) * 6;
      line(ctx, px, y, px - 2, y - 10, '#c9a23f', 2);
      circle(ctx, px - 2, y - 11, 2.5, '#e8c35a', false);
    }
  }
  if (tier >= 2) {
    fence(ctx, 26, g + 2, 40);
    fence(ctx, 134, g + 2, 40);
  }
  if (tier === 1) {
    basket(ctx, 148, g - 4);
  } else if (tier === 2) {
    scarecrow(ctx, 100, g - 26);
    basket(ctx, 152, g - 6);
  } else if (tier === 3) {
    rect(ctx, 104, g - 66, 66, 66, '#d8c9a8');
    roof(ctx, 98, g - 66, 78, 34, '#8e4e33', 7);
    rect(ctx, 126, g - 40, 20, 40, '#6b4a30', true, 10);
    glowWindow(ctx, 138, g - 54, 10, 12, '#ffd67a');
    scarecrow(ctx, 62, g - 46);
    basket(ctx, 86, g - 6);
  } else if (tier === 4) {
    // barn + silo
    rect(ctx, 92, g - 76, 74, 76, '#a33f3a');
    roof(ctx, 86, g - 76, 86, 38, '#7d3434', 8);
    rect(ctx, 116, g - 50, 30, 50, '#6b4a30', true, 14);
    line(ctx, 120, g - 50, 146, g - 4, '#8a6238', 2);
    rect(ctx, 60, g - 96, 34, 96, '#c6bda9', true, 14);
    ell(ctx, 77, g - 96, 22, 12, '#b8b0a0');
    coneRoof(ctx, 77, g - 102, 44, 26, '#8e4e33');
    // windmill
    line(ctx, 40, g, 40, g - 84, '#b98a52', 6);
    rect(ctx, 28, g - 106, 24, 26, '#a2763f');
    millBlades(ctx, 40, g - 96, 34, 0.4);
    scarecrow(ctx, 66, g - 50);
    basket(ctx, 150, g - 6);
  } else {
    rect(ctx, 84, g - 86, 82, 86, '#c9a24a');
    roof(ctx, 78, g - 86, 94, 40, '#a33f3a', 8);
    rect(ctx, 112, g - 58, 34, 58, '#6b4a30', true, 16);
    rect(ctx, 52, g - 108, 32, 108, '#d8cfbb', true, 14);
    ell(ctx, 68, g - 108, 21, 12, '#c9c1ae');
    coneRoof(ctx, 68, g - 114, 44, 30, '#355f9c');
    line(ctx, 26, g, 26, g - 96, '#b98a52', 6);
    rect(ctx, 12, g - 120, 28, 28, '#a2763f');
    millBlades(ctx, 26, g - 108, 40, 0.9);
    scarecrow(ctx, 64, g - 48);
    for (const x of [160, 170]) circle(ctx, x, g - 12, 9, '#e8c35a');
    flagPole(ctx, 100, g - 126, 26, '#e8c35a');
    basket(ctx, 154, g - 6);
  }
}

function basket(ctx: Ctx, x: number, y: number): void {
  rect(ctx, x - 12, y - 16, 24, 16, '#c9a05a', true, 4);
  for (let i = 0; i < 3; i++) circle(ctx, x - 7 + i * 7, y - 19, 4, '#e8c35a');
}

function scarecrow(ctx: Ctx, x: number, y: number): void {
  line(ctx, x, y, x, y - 46, '#7a5533', 3);
  line(ctx, x - 18, y - 32, x + 18, y - 32, '#7a5533', 3);
  circle(ctx, x, y - 52, 9, '#c9a05a');
  poly(ctx, [[x - 12, y - 58], [x + 12, y - 58], [x, y - 66]], '#8e4e33');
  rect(ctx, x - 9, y - 30, 18, 16, '#a33f3a', true, 4);
}

function millBlades(ctx: Ctx, x: number, y: number, r: number, angle: number): void {
  for (let i = 0; i < 4; i++) {
    const a = angle + (i / 4) * Math.PI * 2;
    const ex = x + Math.cos(a) * r;
    const ey = y + Math.sin(a) * r;
    line(ctx, x, y, ex, ey, '#8a6238', 3);
    rect(ctx, ex - 8, ey - 5, 16, 10, '#e8dcc0');
  }
  circle(ctx, x, y, 5, '#5a4030');
}

export function drawMine(ctx: Ctx, tier: number): void {
  const g = 170;
  if (tier === 1) {
    poly(ctx, [[54, g], [66, g - 52], [92, g - 76], [132, g - 66], [148, g]], '#8d8f96');
    poly(ctx, [[66, g - 20], [74, g - 48], [100, g - 58], [122, g - 46], [130, g - 18]], '#4a4640');
    poly(ctx, [[92, g - 58], [108, g - 52], [112, g - 20], [96, g - 16]], '#2f2a26');
    circle(ctx, 128, g - 64, 6, '#c9a64b');
    circle(ctx, 84, g - 62, 4, '#b8b3a5');
    line(ctx, 46, g - 66, 54, g - 30, '#6b4a30', 3);
  } else if (tier === 2) {
    poly(ctx, [[46, g], [54, g - 62], [86, g - 84], [146, g - 70], [156, g]], '#8d8f96');
    rect(ctx, 76, g - 72, 48, 72, '#3a322a');
    poly(ctx, [[68, g - 72], [100, g - 94], [132, g - 72]], '#a2763f');
    rect(ctx, 70, g - 74, 10, 74, '#8a6238');
    rect(ctx, 120, g - 74, 10, 74, '#8a6238');
    rect(ctx, 90, g - 46, 22, 20, '#c9a64b', true, 4);
    line(ctx, 102, g - 46, 102, g - 26, '#7a5533', 2);
    circle(ctx, 136, g - 58, 5, '#c9a64b');
    line(ctx, 44, g - 10, 60, g - 34, '#6b4a30', 3);
  } else if (tier === 3) {
    poly(ctx, [[42, g], [50, g - 72], [84, g - 96], [150, g - 80], [162, g]], '#8d8f96');
    rect(ctx, 72, g - 84, 56, 84, '#3a322a');
    poly(ctx, [[62, g - 84], [100, g - 112], [138, g - 84]], '#b98a52');
    rect(ctx, 64, g - 86, 12, 86, '#a2763f');
    rect(ctx, 124, g - 86, 12, 86, '#a2763f');
    // rails and cart
    line(ctx, 100, g - 4, 100, g - 62, '#6b6b70', 4);
    line(ctx, 88, g - 4, 88, g - 62, '#6b6b70', 4);
    cart(ctx, 100, g - 8, 0.8);
    for (let i = 0; i < 3; i++) {
      line(ctx, 110 + i * 14, g - 6, 110 + i * 14, g - 66, '#a2763f', 3);
    }
    circle(ctx, 140, g - 70, 7, '#c9a64b');
    circle(ctx, 58, g - 56, 5, '#b8b3a5');
    banner(ctx, 148, g - 84, '#3f6fa8', 0.75, '⛏');
  } else if (tier === 4) {
    poly(ctx, [[34, g], [44, g - 84], [76, g - 108], [150, g - 96], [170, g]], '#8d8f96');
    rect(ctx, 66, g - 96, 56, 96, '#2f2a26');
    poly(ctx, [[56, g - 96], [94, g - 126], [132, g - 96]], '#a2763f');
    // lift tower
    for (const x of [128, 152]) line(ctx, x, g, x, g - 156, '#8a6238', 7);
    line(ctx, 120, g - 156, 160, g - 156, '#7a5533', 7);
    rect(ctx, 136, g - 220, 8, 64, '#5a4030');
    poly(ctx, [[144, g - 216], [164, g - 210], [164, g - 196], [144, g - 200]], '#c8503f');
    rect(ctx, 120, g - 190, 44, 8, '#7a5533');
    line(ctx, 142, g - 156, 142, g - 96, '#5a4030', 2.5);
    rect(ctx, 130, g - 96, 24, 20, '#94663a');
    glowWindow(ctx, 80, g - 46, 14, 20, '#ffb64d');
    smoke(ctx, 142, g - 210, 0.7);
    circle(ctx, 52, g - 60, 6, '#c9a64b');
  } else {
    poly(ctx, [[30, g], [40, g - 92], [74, g - 118], [152, g - 104], [174, g]], '#8d8f96');
    // gold veins
    for (const [x, y, s] of [[52, 120, 6], [156, 132, 7], [70, 150, 5], [148, 158, 4]]) {
      circle(ctx, x, g - (170 - y) * 0.4, s, '#e8c35a', false);
    }
    rect(ctx, 62, g - 104, 64, 104, '#2f2a26');
    poly(ctx, [[50, g - 104], [94, g - 138], [138, g - 104]], '#c9a24a');
    rect(ctx, 56, g - 106, 12, 106, '#b98a3f');
    rect(ctx, 120, g - 106, 12, 106, '#b98a3f');
    for (const x of [130, 158]) {
      line(ctx, x, g, x, g - 176, '#a2763f', 7);
      line(ctx, x - 8, g - 176, x + 8, g - 176, '#e8c35a', 5);
    }
    line(ctx, 124, g - 176, 164, g - 176, '#a2763f', 8);
    line(ctx, 144, g - 176, 144, g - 108, '#7a5533', 2.5);
    rect(ctx, 134, g - 108, 22, 22, '#c9a24a');
    // crystals
    for (const [x, y] of [[74, 126], [88, 118], [156, 100]]) {
      poly(ctx, [[x, g - y - 14], [x + 7, g - y], [x, g - y + 8], [x - 7, g - y]], '#9fe3ff');
    }
    rect(ctx, 132, g - 108, 26, 18, '#94663a');
    smoke(ctx, 144, g - 196, 0.8);
    flagPole(ctx, 94, g - 138, 30, '#e8c35a');
    torch(ctx, 172, g - 10, 0.9);
  }
}

function ell(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = '#3a2a24';
  ctx.stroke();
}

export function drawMarket(ctx: Ctx, tier: number): void {
  const g = 170;
  if (tier === 1) {
    rect(ctx, 66, g - 42, 50, 42, '#b98a52');
    for (const x of [70, 112]) line(ctx, x, g - 42, x, g - 78, '#8a6238', 3);
    for (let i = 0; i < 5; i++) rect(ctx, 62 + i * 14, g - 84, 14, 18, i % 2 ? '#e8dcc0' : '#c8503f');
    rect(ctx, 76, g - 32, 12, 14, '#e8c35a', true, 2);
    rect(ctx, 96, g - 30, 14, 12, '#c9a05a', true, 2);
    barrel(ctx, 138, g - 2, 0.8);
  } else if (tier === 2) {
    rect(ctx, 46, g - 52, 60, 52, '#b98a52');
    for (const x of [50, 100]) line(ctx, x, g - 52, x, g - 88, '#8a6238', 3);
    for (let i = 0; i < 4; i++) rect(ctx, 42 + i * 17, g - 94, 17, 20, i % 2 ? '#e8dcc0' : '#3f6fa8');
    rect(ctx, 58, g - 38, 16, 16, '#e8c35a', true, 2);
    rect(ctx, 82, g - 34, 14, 14, '#c9a05a', true, 2);
    rect(ctx, 108, g - 46, 46, 46, '#cca57a');
    for (let i = 0; i < 3; i++) rect(ctx, 106 + i * 16, g - 58, 16, 12, i % 2 ? '#c8503f' : '#e8dcc0');
    barrel(ctx, 160, g - 4, 0.9);
    barrel(ctx, 150, g - 2, 0.7);
  } else if (tier === 3) {
    block(ctx, 44, g, 112, 88, '#c6bda9', '#aba290');
    for (const x of [62, 100, 138]) {
      poly(ctx, [[x - 14, g], [x - 14, g - 52], [x, g - 64], [x + 14, g - 52], [x + 14, g]], '#3a2a24');
    }
    rect(ctx, 38, g - 100, 124, 14, '#d6cdb9');
    crenellations(ctx, 38, g - 100, 124, 7, '#d6cdb9');
    for (let i = 0; i < 3; i++) rect(ctx, 50 + i * 38, g - 128, 32, 16, i % 2 ? '#c8503f' : '#3f6fa8');
    // goods
    circle(ctx, 56, g - 10, 8, '#e8c35a', false);
    rect(ctx, 96, g - 20, 18, 16, '#c9a05a', true, 2);
    barrel(ctx, 146, g - 2, 0.9);
  } else if (tier === 4) {
    block(ctx, 34, g, 132, 100, '#cdc4b0', '#b0a692');
    for (const x of [50, 100, 150]) {
      poly(ctx, [[x - 12, g], [x - 12, g - 60], [x, g - 72], [x + 12, g - 60], [x + 12, g]], '#3a2a24');
    }
    rect(ctx, 28, g - 112, 144, 14, '#dcd3bf');
    crenellations(ctx, 28, g - 112, 144, 8, '#dcd3bf');
    // striped awnings
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++) rect(ctx, 42 + i * 32 + j * 8, g - 136 + i * 4, 8, 18, j % 2 ? '#c8503f' : '#f3e7c8');
    }
    for (const x of [54, 100, 146]) {
      rect(ctx, x - 16, g - 26, 32, 26, '#b98a52');
      circle(ctx, x, g - 32, 7, '#e8c35a', false);
    }
    banner(ctx, 30, g - 112, '#3f6fa8', 0.9, '⚖');
    banner(ctx, 170, g - 112, '#3f6fa8', 0.9, '⚖');
  } else {
    block(ctx, 28, g, 144, 116, '#dcd3bf', '#bdb39d');
    for (const x of [44, 100, 156]) {
      rect(ctx, x - 8, g - 72, 16, 72, '#e8e0cd');
      rect(ctx, x - 12, g - 78, 24, 8, '#e8c35a');
    }
    poly(ctx, [[30, g - 116], [100, g - 156], [170, g - 116]], '#355f9c');
    crenellations(ctx, 30, g - 118, 140, 8, '#dcd3bf');
    circle(ctx, 100, g - 124, 22, '#e8c35a');
    circle(ctx, 100, g - 124, 12, '#f6e5a8', false);
    // gold dome
    ctx.beginPath();
    ctx.ellipse(100, g - 150, 40, 28, 0, Math.PI, 0);
    ctx.fillStyle = '#e8c35a';
    ctx.fill();
    ctx.strokeStyle = '#3a2a24';
    ctx.stroke();
    line(ctx, 100, g - 178, 100, g - 196, '#e8c35a', 3);
    flagPole(ctx, 100, g - 196, 22, '#355f9c');
    for (const x of [46, 154]) {
      glowWindow(ctx, x - 8, g - 82, 16, 22, '#ffd67a');
    }
    banner(ctx, 34, g - 130, '#c8503f', 0.9, '◉');
    banner(ctx, 166, g - 130, '#c8503f', 0.9, '◉');
    barrel(ctx, 178, g - 2, 0.7);
  }
}

export function drawTavern(ctx: Ctx, tier: number): void {
  const g = 170;
  if (tier === 1) {
    barrel(ctx, 92, g, 1.6);
    line(ctx, 128, g, 128, g - 56, '#7a5533', 3);
    rect(ctx, 116, g - 62, 34, 24, '#b98a52', true, 3);
    circle(ctx, 133, g - 50, 5, '#e8c35a', false);
    barrel(ctx, 154, g - 2, 0.7);
  } else if (tier === 2) {
    rect(ctx, 60, g - 70, 80, 70, '#b98a52');
    roof(ctx, 54, g - 70, 92, 38, '#8e4e33', 7);
    rect(ctx, 86, g - 42, 26, 42, '#6b4a30', true, 12);
    glowWindow(ctx, 70, g - 44, 12, 16, '#ffd67a');
    glowWindow(ctx, 122, g - 44, 12, 16, '#ffd67a');
    line(ctx, 58, g - 54, 38, g - 62, '#5a4030', 3);
    rect(ctx, 26, g - 72, 20, 18, '#c9a05a', true, 2);
    smoke(ctx, 132, g - 82, 0.7);
  } else if (tier === 3) {
    rect(ctx, 54, g - 100, 92, 100, '#c3b18e');
    roof(ctx, 48, g - 100, 104, 42, '#8e4e33', 7);
    rect(ctx, 54, g - 52, 92, 6, '#8a6238');
    for (let i = 0; i < 5; i++) line(ctx, 58 + i * 20, g - 52, 58 + i * 20, g - 28, '#8a6238', 3);
    rect(ctx, 86, g - 40, 28, 40, '#6b4a30', true, 14);
    glowWindow(ctx, 64, g - 80, 14, 18, '#ffd67a');
    glowWindow(ctx, 120, g - 80, 14, 18, '#ffd67a');
    // hanging sign
    line(ctx, 150, g - 92, 174, g - 92, '#5a4030', 3);
    line(ctx, 168, g - 92, 168, g - 74, '#5a4030', 2);
    rect(ctx, 156, g - 74, 24, 18, '#c9a05a', true, 3);
    circle(ctx, 168, g - 65, 5, '#8a5a30', false);
    barrel(ctx, 42, g - 2, 0.9);
    smoke(ctx, 138, g - 112, 0.8);
  } else if (tier === 4) {
    rect(ctx, 46, g - 118, 108, 118, '#cdbb95');
    roof(ctx, 40, g - 118, 120, 46, '#a33f3a', 8);
    rect(ctx, 46, g - 66, 108, 7, '#8a6238');
    for (let i = 0; i < 6; i++) line(ctx, 50 + i * 20, g - 66, 50 + i * 20, g - 38, '#8a6238', 3);
    rect(ctx, 84, g - 44, 32, 44, '#6b4a30', true, 14);
    for (const x of [62, 138]) {
      glowWindow(ctx, x - 8, g - 92, 16, 20, '#ffd67a');
      torch(ctx, x, g - 70, 0.8);
    }
    line(ctx, 150, g - 112, 176, g - 112, '#5a4030', 3);
    rect(ctx, 158, g - 110, 28, 22, '#c9a05a', true, 3);
    circle(ctx, 172, g - 99, 6, '#8a5a30', false);
    for (let i = 0; i < 3; i++) barrel(ctx, 46 + i * 16, g - 2, 0.7);
    smoke(ctx, 66, g - 130, 0.8);
  } else {
    rect(ctx, 36, g - 132, 104, 132, '#d8c9a8');
    roof(ctx, 30, g - 132, 116, 48, '#355f9c', 8);
    // tower
    block(ctx, 140, g, 34, 150, '#cdbb95', '#b0a080');
    coneRoof(ctx, 157, g - 150, 46, 44, '#a33f3a');
    flagPole(ctx, 157, g - 194, 22, '#e8c35a');
    rect(ctx, 36, g - 78, 104, 7, '#8a6238');
    for (let i = 0; i < 5; i++) line(ctx, 40 + i * 22, g - 78, 40 + i * 22, g - 46, '#8a6238', 3);
    rect(ctx, 74, g - 46, 30, 46, '#4a3020', true, 14);
    for (const x of [50, 108, 144]) {
      glowWindow(ctx, x - 8, g - 104, 16, 22, '#ffd67a');
    }
    for (const x of [46, 66, 140]) torch(ctx, x, g - 54, 0.8);
    line(ctx, 120, g - 132, 168, g - 132, '#5a4030', 3);
    rect(ctx, 140, g - 130, 36, 26, '#c9a05a', true, 4);
    circle(ctx, 158, g - 117, 7, '#8a5a30', false);
    // patio tables
    for (const x of [58, 94]) {
      line(ctx, x, g - 4, x, g - 18, '#7a5533', 3);
      ell(ctx, x, g - 20, 14, 5, '#c9a05a');
    }
    barrel(ctx, 20, g - 2, 0.8);
    torch(ctx, 176, g - 8, 1);
  }
}

export function drawStable(ctx: Ctx, tier: number): void {
  const g = 170;
  if (tier === 1) {
    fence(ctx, 40, g + 2, 120);
    rect(ctx, 62, g - 22, 20, 20, '#c9a05a', true, 3);
    line(ctx, 132, g, 132, g - 46, '#7a5533', 3);
    circle(ctx, 132, g - 50, 8, '#e8dcc0');
  } else if (tier === 2) {
    rect(ctx, 58, g - 66, 84, 66, '#b98a52');
    roof(ctx, 52, g - 66, 96, 34, '#a33f3a', 7);
    rect(ctx, 74, g - 44, 24, 44, '#6b4a30', true, 10);
    for (const x of [110, 128]) {
      rect(ctx, x - 8, g - 52, 16, 20, '#3a2a24', true, 8);
      rect(ctx, x - 7, g - 50, 14, 16, '#c9a05a', false, 6);
    }
    fence(ctx, 40, g + 2, 22);
    rect(ctx, 148, g - 16, 18, 16, '#c9a05a', true, 3);
  } else if (tier === 3) {
    rect(ctx, 46, g - 84, 96, 84, '#c3b18e');
    roof(ctx, 40, g - 84, 108, 40, '#8e4e33', 8);
    for (const x of [70, 108, 146]) {
      rect(ctx, x - 13, g - 56, 26, 56, '#6b4a30', true, 3);
      rect(ctx, x - 12, g - 55, 24, 30, '#3a2a24', true, 12);
      // horse heads
      rect(ctx, x - 9, g - 78, 18, 22, '#9a6b42', true, 8);
      rect(ctx, x - 6, g - 90, 12, 16, '#a97a4c', true, 6);
      circle(ctx, x + 4, g - 84, 2, '#3a2a24', false);
    }
    fence(ctx, 32, g + 2, 28);
    fence(ctx, 140, g + 2, 28);
    rect(ctx, 156, g - 20, 22, 20, '#e8c35a', true, 3);
  } else if (tier === 4) {
    block(ctx, 38, g, 124, 104, '#c6bda9', '#aba290');
    roof(ctx, 32, g - 104, 136, 44, '#355f9c', 8);
    rect(ctx, 38, g - 116, 124, 14, '#d6cdb9');
    crenellations(ctx, 38, g - 116, 124, 8, '#d6cdb9');
    for (const x of [62, 100, 138]) {
      rect(ctx, x - 14, g - 62, 28, 62, '#6b4a30', true, 3);
      rect(ctx, x - 12, g - 58, 24, 34, '#3a2a24', true, 12);
      rect(ctx, x - 10, g - 88, 20, 26, '#a97a4c', true, 8);
      rect(ctx, x - 7, g - 102, 14, 18, '#b98a52', true, 6);
      circle(ctx, x + 4, g - 95, 2, '#3a2a24', false);
    }
    banner(ctx, 48, g - 116, '#3f6fa8', 0.8, '🐎');
    banner(ctx, 152, g - 116, '#3f6fa8', 0.8, '🐎');
    fence(ctx, 14, g + 2, 20);
  } else {
    block(ctx, 30, g, 132, 126, '#d6cdb9', '#b5ab96');
    roof(ctx, 24, g - 126, 144, 48, '#355f9c', 8);
    for (const x of [30, 170]) {
      rect(ctx, x - 12, g - 164, 24, 164, '#c6bda9');
      coneRoof(ctx, x, g - 164, 38, 36, '#a33f3a');
      flagPole(ctx, x, g - 198, 20, '#e8c35a');
    }
    for (const x of [60, 100, 140]) {
      rect(ctx, x - 16, g - 70, 32, 70, '#6b4a30', true, 3);
      rect(ctx, x - 14, g - 66, 28, 40, '#3a2a24', true, 14);
      rect(ctx, x - 11, g - 100, 22, 30, '#b98a52', true, 8);
      rect(ctx, x - 8, g - 116, 16, 20, '#c9a05a', true, 6);
      circle(ctx, x + 5, g - 108, 2, '#3a2a24', false);
    }
    banner(ctx, 62, g - 140, '#c8503f', 0.9, '🐎');
    banner(ctx, 138, g - 140, '#c8503f', 0.9, '🐎');
    torch(ctx, 46, g - 70, 0.9);
    torch(ctx, 154, g - 70, 0.9);
  }
}

// keep tree/bush imports used by other modules from being tree-shaken oddly
void bush;

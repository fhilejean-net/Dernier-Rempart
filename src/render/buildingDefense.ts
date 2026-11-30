// Defence building art: archer tower, siege engine, wall, barracks, trap, mage tower.
import { banner, block, circle, coneRoof, crenellations, ellipse, flagPole, glowWindow, ladder, line, poly, rect, roof, rng, setup, smoke, torch } from './artbase';

type Ctx = CanvasRenderingContext2D;

export function drawArchers(ctx: Ctx, tier: number, branch: number): void {
  const t = Math.min(5, tier);
  const g = 170;
  if (t === 1) {
    // Wooden watchpost: four legs, platform, little roof.
    for (const dx of [-26, 26]) line(ctx, 100 + dx * 0.6, g, 100 + dx * 0.35, g - 82, '#8a6238', 5);
    line(ctx, 84, g - 42, 116, g - 62, '#a2763f', 4);
    rect(ctx, 68, g - 92, 64, 12, '#b98a52');
    line(ctx, 70, g - 92, 70, g - 118, '#8a6238', 3);
    line(ctx, 130, g - 92, 130, g - 112, '#8a6238', 3);
    roof(ctx, 74, g - 92, 52, 26, '#9b5c3c', 6);
    ladder(ctx, 96, g + 4, 66);
    banner(ctx, 132, g - 92, '#c8503f', 0.75, '🏹');
  } else if (t === 2) {
    block(ctx, 58, g, 84, 92, '#a9a294', '#8f897c');
    rect(ctx, 58, g - 96, 84, 10, '#b8b1a2');
    for (const y of [g - 34, g - 66]) {
      glowWindow(ctx, 78, y, 12, 16, '#5b574e');
      glowWindow(ctx, 110, y, 12, 16, '#5b574e');
    }
    rect(ctx, 90, g - 40, 20, 40, '#6b4a30', true, 8);
    rect(ctx, 66, g - 120, 68, 26, '#c98b4b', true, 2);
    roof(ctx, 64, g - 118, 72, 22, '#8e4e33', 7);
    for (let i = 0; i < 4; i++) rect(ctx, 72 + i * 18, g - 128, 5, 10, '#8a6238');
    if (branch === 0) flagPole(ctx, 132, g - 118, 44, '#3f6fa8');
    else flagPole(ctx, 132, g - 118, 44, '#d4622f');
  } else if (t === 3) {
    block(ctx, 52, g, 96, 122, '#aaa396', '#8e877a');
    rect(ctx, 48, g - 132, 104, 12, '#bdb6a7');
    crenellations(ctx, 48, g - 132, 104, 7, '#bdb6a7');
    rect(ctx, 58, g - 118, 18, 20, '#5b574e');
    rect(ctx, 124, g - 118, 18, 20, '#5b574e');
    for (const y of [g - 54, g - 88]) {
      glowWindow(ctx, 74, y, 13, 18);
      glowWindow(ctx, 112, y, 13, 18);
    }
    rect(ctx, 88, g - 44, 24, 44, '#6b4a30', true, 10);
    banner(ctx, 60, g - 132, '#3f6fa8', 0.85, '▲');
    banner(ctx, 142, g - 132, '#3f6fa8', 0.85, '▲');
    if (branch === 0) {
      // crossbow turret
      rect(ctx, 76, g - 154, 48, 22, '#8e877a');
      crenellations(ctx, 76, g - 154, 48, 4, '#bdb6a7');
      line(ctx, 80, g - 146, 120, g - 146, '#5a4030', 4);
    } else {
      // brazier on top
      rect(ctx, 86, g - 156, 28, 22, '#8e877a');
      circle(ctx, 100, g - 160, 8, '#ff8d3f');
      circle(ctx, 100, g - 164, 4, '#ffe08a');
    }
    flagPole(ctx, 100, g - 156, 40, '#c8503f');
  } else if (t === 4) {
    block(ctx, 46, g, 108, 146, '#b0a897', '#958d7d');
    rect(ctx, 40, g - 158, 120, 14, '#c6bda9');
    crenellations(ctx, 40, g - 158, 120, 8, '#c6bda9');
    // arched windows
    for (const x of [60, 92, 124]) {
      poly(ctx, [[x, g - 78], [x + 18, g - 78], [x + 18, g - 104], [x + 9, g - 114], [x, g - 104]], '#ffd67a');
    }
    rect(ctx, 84, g - 46, 32, 46, '#5c3c27', true, 12);
    rect(ctx, 78, g - 170, 44, 22, '#c6bda9');
    coneRoof(ctx, 100, g - 170, 60, 44, '#a33f3a');
    flagPole(ctx, 100, g - 214, 26, '#e8c35a');
    banner(ctx, 44, g - 120, '#3f6fa8', 0.9, '♜');
    banner(ctx, 156, g - 120, '#3f6fa8', 0.9, '♜');
    if (branch === 0) {
      line(ctx, 78, g - 130, 122, g - 130, '#3b2a22', 5);
      circle(ctx, 100, g - 134, 7, '#e8c35a');
    } else {
      circle(ctx, 66, g - 132, 6, '#ff8d3f');
      circle(ctx, 134, g - 132, 6, '#ff8d3f');
    }
  } else {
    // Twin royal towers with bridge.
    for (const x of [52, 108]) {
      block(ctx, x, g, 40, 150, '#bfb6a2', '#9f9684');
      rect(ctx, x - 4, g - 162, 48, 12, '#d2c8b1');
      crenellations(ctx, x - 4, g - 162, 48, 4, '#d2c8b1');
      glowWindow(ctx, x + 12, g - 100, 14, 20);
      coneRoof(ctx, x + 20, g - 162, 44, 40, '#355f9c');
      flagPole(ctx, x + 20, g - 200, 26, '#e8c35a');
    }
    rect(ctx, 92, g - 104, 16, 20, '#a3603c');
    // bridge
    rect(ctx, 52, g - 112, 96, 12, '#9a6a3c');
    for (let i = 0; i < 6; i++) line(ctx, 58 + i * 16, g - 112, 58 + i * 16, g - 124, '#7a5533', 3);
    circle(ctx, 100, g - 136, 13, '#e8c35a');
    circle(ctx, 100, g - 136, 7, '#f6e5a8');
    // central keep
    rect(ctx, 88, g - 54, 24, 54, '#6b4a30', true, 10);
  }
}

export function drawSiege(ctx: Ctx, tier: number, branch: number): void {
  const g = 170;
  if (tier === 1) {
    rect(ctx, 56, g - 34, 88, 12, '#a2763f');
    for (const x of [70, 130]) circle(ctx, x, g - 16, 14, '#7a5533');
    line(ctx, 62, g - 46, 138, g - 46, '#5a4030', 5);
    poly(ctx, [[100, g - 46], [100, g - 76], [112, g - 58]], '#d8c9a8');
    line(ctx, 72, g - 58, 100, g - 46, '#5a4030', 4);
    banner(ctx, 144, g - 30, '#3f6fa8', 0.7, '⚙');
  } else if (tier === 2) {
    rect(ctx, 52, g - 30, 96, 14, '#a2763f');
    for (const x of [66, 134]) circle(ctx, x, g - 12, 15, '#7a5533');
    line(ctx, 100, g - 34, 100, g - 104, '#7a5533', 7);
    line(ctx, 70, g - 108, 112, g - 68, '#5a4030', 5);
    line(ctx, 62, g - 78, 104, g - 110, '#8a6238', 4);
    poly(ctx, [[100, g - 104], [128, g - 114], [128, g - 92]], '#b98a52');
    circle(ctx, 70, g - 108, 12, '#8e6a3f');
    circle(ctx, 70, g - 108, 5, '#5a4030', false);
    banner(ctx, 150, g - 30, '#c8503f', 0.8, '⚙');
  } else if (tier === 3) {
    // trebuchet
    rect(ctx, 44, g - 26, 112, 12, '#8a6238');
    for (const x of [60, 140]) circle(ctx, x, g - 10, 16, '#6b4a30');
    poly(ctx, [[62, g - 26], [96, g - 128], [110, g - 124], [84, g - 26]], '#a2763f');
    line(ctx, 92, g - 118, 140, g - 156, '#5a4030', 6);
    rect(ctx, 128, g - 156, 26, 20, '#6b4a30', true, 2);
    line(ctx, 140, g - 36, 148, g - 140, '#5a4030', 3);
    rect(ctx, 88, g - 138, 30, 16, '#5a4030');
    banner(ctx, 160, g - 26, '#3f6fa8', 0.9, '⚙');
    flagPole(ctx, 100, g - 120, 40, '#c8503f');
  } else if (tier === 4) {
    // bombard on stone platform
    rect(ctx, 46, g - 8, 108, 8, '#9a9384');
    rect(ctx, 54, g - 30, 92, 24, '#a9a294', true, 3);
    crenellations(ctx, 54, g - 30, 92, 5, '#b8b1a2');
    rect(ctx, 64, g - 74, 72, 44, '#6b6b6b', true, 8);
    rect(ctx, 128, g - 82, 26, 18, '#4f4f52', true, 6);
    circle(ctx, 154, g - 73, 10, '#3a3a3e');
    circle(ctx, 92, g - 46, 10, '#3a3a3e');
    circle(ctx, 92, g - 46, 4, '#8f8f8f', false);
    line(ctx, 78, g - 84, 78, g - 98, '#7a5533', 3);
    banner(ctx, 56, g - 30, '#c8503f', 0.85, '✹');
    smoke(ctx, 146, g - 96, 1);
    if (branch === 0) {
      rect(ctx, 72, g - 96, 56, 14, '#8a8a8a', true, 3);
      crenellations(ctx, 72, g - 96, 56, 3, '#a9a294');
    }
  } else {
    // royal bombard with golden bands
    rect(ctx, 40, g - 10, 120, 10, '#9a9384');
    rect(ctx, 46, g - 36, 108, 26, '#b0a897', true, 3);
    rect(ctx, 56, g - 92, 86, 56, '#5f5f66', true, 10);
    rect(ctx, 58, g - 92, 12, 56, '#e8c35a', false);
    rect(ctx, 128, g - 92, 12, 56, '#e8c35a', false);
    rect(ctx, 140, g - 104, 34, 24, '#4a4a4e', true, 8);
    circle(ctx, 174, g - 92, 12, '#2f2f33');
    circle(ctx, 174, g - 92, 5, '#c9a64b', false);
    for (const x of [76, 100, 122]) circle(ctx, x, g - 52, 9, '#3a3a3e');
    coneRoof(ctx, 100, g - 110, 62, 36, '#355f9c');
    flagPole(ctx, 100, g - 144, 30, '#e8c35a');
    banner(ctx, 48, g - 36, '#355f9c', 0.9, '♛');
    smoke(ctx, 164, g - 116, 1.1);
  }
}

export function drawWall(ctx: Ctx, tier: number): void {
  const g = 170;
  if (tier === 1) {
    for (let i = 0; i < 9; i++) {
      const x = 34 + i * 16;
      poly(ctx, [[x, g], [x + 7, g - 66 - (i % 2) * 5], [x + 14, g]], '#b98a52');
      line(ctx, x + 7, g - 10, x + 7, g - 44, '#8a6238', 2);
    }
    rect(ctx, 30, g - 54, 146, 9, '#a2763f');
    rect(ctx, 30, g - 34, 146, 9, '#a2763f');
    banner(ctx, 152, g - 60, '#3f6fa8', 0.8, '▲');
  } else if (tier === 2) {
    rect(ctx, 24, g - 72, 152, 72, '#b98a52');
    for (let i = 0; i < 12; i++) line(ctx, 28 + i * 13, g - 68, 28 + i * 13, g - 6, '#9a6c3f', 2);
    rect(ctx, 20, g - 82, 160, 12, '#a2763f');
    for (let i = 0; i < 8; i++) rect(ctx, 26 + i * 20, g - 88, 12, 8, '#b98a52');
    rect(ctx, 20, g - 24, 160, 8, '#8a6238');
    banner(ctx, 44, g - 88, '#c8503f', 0.8, '▲');
    banner(ctx, 156, g - 88, '#c8503f', 0.8, '▲');
  } else {
    rect(ctx, 22, g - 90, 156, 90, '#b0a897');
    // stone blocks
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 6; col++) {
        const x = 24 + col * 26 + (row % 2) * 13;
        ctx.strokeStyle = 'rgba(58,42,36,0.35)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x, g - 86 + row * 21, 26, 21);
      }
    }
    ctx.strokeStyle = '#3a2a24';
    ctx.lineWidth = 2.6;
    rect(ctx, 18, g - 102, 164, 14, '#c2b9a4');
    crenellations(ctx, 18, g - 102, 164, 9, '#c2b9a4');
    rect(ctx, 78, g - 52, 44, 52, '#5c3c27', true, 22);
    for (const x of [48, 148]) {
      rect(ctx, x - 14, g - 118, 28, 28, '#c2b9a4');
      crenellations(ctx, x - 14, g - 118, 28, 3, '#c2b9a4');
      flagPole(ctx, x, g - 118, 30, '#3f6fa8');
    }
    banner(ctx, 34, g - 100, '#3f6fa8', 0.75, '♜');
    banner(ctx, 162, g - 100, '#3f6fa8', 0.75, '♜');
  }
}

export function drawBarracks(ctx: Ctx, tier: number, branch: number): void {
  const g = 170;
  if (tier === 1) {
    poly(ctx, [[50, g], [100, g - 90], [150, g]], '#cdb48a');
    line(ctx, 100, g - 90, 100, g - 120, '#6b4a30', 3);
    poly(ctx, [[100, g - 120], [128, g - 112], [100, g - 104]], '#c8503f');
    rect(ctx, 88, g - 46, 24, 46, '#7a5533', true, 12);
    circle(ctx, 62, g - 10, 10, '#8a6238');
    line(ctx, 70, g - 16, 78, g - 26, '#5a4030', 3);
    branch;
  } else if (tier === 2) {
    rect(ctx, 46, g - 70, 108, 70, '#b98a52');
    roof(ctx, 40, g - 70, 120, 40, '#8e4e33', 8);
    rect(ctx, 90, g - 44, 26, 44, '#6b4a30', true, 12);
    for (const x of [58, 132]) glowWindow(ctx, x, g - 44, 12, 14, '#ffd67a');
    rect(ctx, 118, g - 82, 18, 14, '#5a4030');
    banner(ctx, 52, g - 70, '#3f6fa8', 0.8, '⚔');
    rect(ctx, 138, g - 12, 24, 12, '#a2763f');
  } else if (tier === 3) {
    block(ctx, 42, g, 116, 96, '#a9a294', '#8f897c');
    rect(ctx, 38, g - 108, 124, 12, '#b8b1a2');
    crenellations(ctx, 38, g - 108, 124, 8, '#b8b1a2');
    roof(ctx, 48, g - 96, 104, 30, '#8e4e33', 5);
    rect(ctx, 84, g - 48, 32, 48, '#5c3c27', true, 14);
    banner(ctx, 50, g - 128, '#c8503f', 0.9, '⚔');
    banner(ctx, 150, g - 128, '#c8503f', 0.9, '⚔');
    // shields on facade
    for (const x of [62, 138]) circle(ctx, x, g - 66, 10, '#3f6fa8');
  } else if (tier === 4) {
    block(ctx, 36, g, 128, 118, '#b0a897', '#958d7d');
    rect(ctx, 30, g - 130, 140, 14, '#c6bda9');
    crenellations(ctx, 30, g - 130, 140, 9, '#c6bda9');
    roof(ctx, 44, g - 118, 112, 34, '#a33f3a', 6);
    rect(ctx, 82, g - 54, 36, 54, '#5c3c27', true, 16);
    for (const x of [54, 146]) {
      block(ctx, x - 12, g, 24, 150, '#c6bda9', '#a89f8d');
      coneRoof(ctx, x, g - 150, 36, 34, '#355f9c');
      flagPole(ctx, x, g - 184, 22, '#e8c35a');
    }
    banner(ctx, 64, g - 100, '#3f6fa8', 0.9, '⚔');
    banner(ctx, 136, g - 100, '#3f6fa8', 0.9, '⚔');
    if (branch === 0) torch(ctx, 100, g - 138, 0.8);
  } else {
    block(ctx, 28, g, 144, 140, '#c6bda9', '#a89f8d');
    rect(ctx, 22, g - 152, 156, 14, '#d6cdb9');
    crenellations(ctx, 22, g - 152, 156, 10, '#d6cdb9');
    roof(ctx, 38, g - 138, 124, 38, '#355f9c', 7);
    rect(ctx, 80, g - 62, 40, 62, '#4a3020', true, 18);
    for (const x of [44, 156]) {
      block(ctx, x - 14, g, 28, 176, '#d6cdb9', '#b5ab96');
      coneRoof(ctx, x, g - 176, 42, 40, '#a33f3a');
      flagPole(ctx, x, g - 216, 26, '#e8c35a');
      glowWindow(ctx, x - 7, g - 90, 14, 18);
    }
    banner(ctx, 60, g - 176, '#c8503f', 1, '♜');
    banner(ctx, 140, g - 176, '#c8503f', 1, '♜');
    circle(ctx, 100, g - 128, 15, '#e8c35a');
    torch(ctx, 74, g - 70, 0.9);
    torch(ctx, 126, g - 70, 0.9);
  }
}

export function drawTrap(ctx: Ctx, tier: number): void {
  const g = 170;
  if (tier === 1) {
    ellipse(ctx, 100, g - 8, 62, 22, '#6d5b43');
    for (let i = 0; i < 7; i++) {
      const x = 48 + i * 17;
      poly(ctx, [[x, g - 4], [x + 7, g - 48 - (i % 2) * 8], [x + 14, g - 4]], '#c9bda2');
    }
    for (const x of [74, 100, 126]) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      circle(ctx, x, g - 6, 9, '#a33f3a', false);
      ctx.restore();
    }
  } else if (tier === 2) {
    ellipse(ctx, 100, g, 74, 28, '#3f3428');
    ellipse(ctx, 100, g - 2, 62, 21, '#1f1a16', false);
    for (let i = 0; i < 8; i++) {
      const x = 48 + i * 15;
      poly(ctx, [[x, g + 6], [x + 6, g - 34], [x + 12, g + 6]], '#b0a48c');
    }
    for (let i = 0; i < 6; i++) {
      const x = 60 + i * 16;
      poly(ctx, [[x, g - 6], [x + 5, g + 12], [x + 10, g - 6]], '#8d816c');
    }
    rect(ctx, 86, g - 26, 28, 6, '#7a5533');
  } else {
    // boiling oil cauldron
    for (const x of [74, 126]) line(ctx, x, g - 6, x - 4, g - 50, '#5a4030', 4);
    ellipse(ctx, 100, g - 62, 48, 22, '#4f4f52');
    rect(ctx, 60, g - 80, 80, 26, '#5f5f66', false, 12);
    ellipse(ctx, 100, g - 62, 46, 20, '#3a3a3e');
    ellipse(ctx, 100, g - 66, 38, 14, '#e89b3c');
    ellipse(ctx, 92, g - 69, 12, 5, '#ffd67a', false);
    circle(ctx, 112, g - 63, 4, '#ffb64d', false);
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      circle(ctx, 84 + i * 8, g - 78 - Math.sin(i) * 4, 5 + (i % 3) * 2, '#ffcf6a', false);
      ctx.restore();
    }
    rect(ctx, 88, g - 46, 24, 8, '#7a5533');
  }
}

export function drawMage(ctx: Ctx, tier: number, branch: number): void {
  const g = 170;
  if (tier === 1) {
    poly(ctx, [[84, g], [84, g - 66], [100, g - 86], [116, g - 66], [116, g]], '#8f95a8');
    line(ctx, 92, g - 48, 108, g - 64, '#5fb6e0', 2.5);
    circle(ctx, 100, g - 32, 8, '#7fe3ff');
    circle(ctx, 100, g - 32, 4, '#e8ffff', false);
    circle(ctx, 72, g - 6, 10, '#7d8296');
  } else if (tier === 2) {
    block(ctx, 70, g, 60, 96, '#9aa0b3', '#7f8599');
    coneRoof(ctx, 100, g - 96, 76, 60, '#5a55a8');
    poly(ctx, [[92, g - 40], [108, g - 40], [108, g - 54], [100, g - 60], [92, g - 54]], '#7fe3ff');
    circle(ctx, 100, g - 104, 9, '#8ff0ff');
    circle(ctx, 100, g - 104, 4, '#ffffff', false);
    if (branch === 1) {
      ctx.save();
      ctx.globalAlpha = 0.3;
      circle(ctx, 100, g - 104, 22, '#7fe3ff', false);
      ctx.restore();
    }
    line(ctx, 100, g - 112, 100, g - 132, '#b9a7ff', 2);
  } else if (tier === 3) {
    block(ctx, 62, g, 76, 132, '#a4a9ba', '#888da0');
    rect(ctx, 56, g - 144, 88, 12, '#bcc1d0');
    coneRoof(ctx, 100, g - 144, 96, 46, '#5a55a8');
    for (const y of [g - 40, g - 84]) {
      poly(ctx, [[84, y], [100, y], [100, y - 16], [92, y - 22], [84, y - 16]], '#7fe3ff');
      poly(ctx, [[100, y], [116, y], [116, y - 16], [108, y - 22], [100, y - 16]], '#7fe3ff');
    }
    circle(ctx, 100, g - 156, 12, '#a9ecff');
    circle(ctx, 100, g - 156, 6, '#ffffff', false);
    circle(ctx, 100, g - 30, 20, 'rgba(127,227,255,0.25)', false);
    if (branch === 0) {
      line(ctx, 84, g - 166, 100, g - 156, '#b9a7ff', 2);
      line(ctx, 116, g - 166, 100, g - 156, '#b9a7ff', 2);
    }
  } else if (tier === 4) {
    block(ctx, 54, g, 92, 160, '#b0b4c4', '#9397a9');
    rect(ctx, 48, g - 172, 104, 14, '#c8ccda');
    crenellations(ctx, 48, g - 172, 104, 6, '#c8ccda');
    for (const y of [g - 50, g - 100]) {
      glowWindow(ctx, 78, y, 14, 20, '#7fe3ff');
      glowWindow(ctx, 108, y, 14, 20, '#7fe3ff');
    }
    coneRoof(ctx, 100, g - 172, 76, 54, '#413c8a');
    circle(ctx, 100, g - 196, 16, '#a9ecff');
    circle(ctx, 100, g - 196, 8, '#ffffff', false);
    // floating shards
    for (const [x, y] of [[62, g - 210], [138, g - 210], [100, g - 232]]) {
      poly(ctx, [[x, y - 8], [x + 7, y], [x, y + 8], [x - 7, y]], '#7fe3ff');
    }
    if (branch === 1) {
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.globalAlpha = 0.5;
        circle(ctx, 66 + i * 24, g - 30 - i * 8, 5, '#bfefff', false);
        ctx.restore();
      }
    }
  } else {
    // floating arcane citadel
    for (let i = 0; i < 3; i++) {
      ellipse(ctx, 100, g - 130 - i * 40, 70 - i * 12, 14, 'rgba(181,167,255,0.16)', false);
    }
    block(ctx, 44, g - 40, 112, 90, '#c4c8d8', '#9fa4b8');
    crenellations(ctx, 44, g - 130, 112, 7, '#c4c8d8');
    for (const x of [60, 140]) {
      block(ctx, x - 16, g - 40, 32, 130, '#b8bccd', '#959aad');
      coneRoof(ctx, x, g - 170, 48, 40, '#5a55a8');
      flagPole(ctx, x, g - 210, 20, '#9fe3ff');
    }
    rect(ctx, 82, g - 130, 36, 40, '#2f2b63', true, 10);
    circle(ctx, 100, g - 164, 26, 'rgba(127,227,255,0.3)', false);
    circle(ctx, 100, g - 164, 18, '#9fe3ff');
    circle(ctx, 100, g - 164, 9, '#ffffff', false);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      circle(ctx, 100 + Math.cos(a) * 34, g - 164 + Math.sin(a) * 34, 4, '#c9f6ff', false);
    }
    torch(ctx, 72, g - 44, 0.8);
    torch(ctx, 128, g - 44, 0.8);
  }
}

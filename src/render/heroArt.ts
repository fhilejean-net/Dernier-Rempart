// Parametric hero art: every equipment tier changes the silhouette.
import type { EquipSlot, HeroId } from '../types';
import { SKINS } from '../data/meta';
import { circle, ellipse, line, poly, rect } from './artbase';

type Ctx = CanvasRenderingContext2D;
const OUT = '#2e211c';

export interface HeroLook {
  hero: HeroId;
  equipment: Record<EquipSlot, number>;
  skin: string | null;
  frame: number;
}

function skinColors(skin: string | null, hero: HeroId): { main: string; accent: string } {
  const s = SKINS.find((k) => k.id === skin);
  if (s) return { main: s.color, accent: s.accent };
  if (hero === 'archer') return { main: '#4c8a55', accent: '#e8cf7a' };
  if (hero === 'mage') return { main: '#6a5bb8', accent: '#9fe3ff' };
  return { main: '#3f6fa8', accent: '#f0d58a' };
}

export function drawHero(ctx: Ctx, look: HeroLook): void {
  const { equipment: eq } = look;
  const { main, accent } = skinColors(look.skin, look.hero);
  const frame = look.frame % 4;
  const atk = frame === 1 || frame === 2;
  const bob = frame === 3 ? -1 : 0;
  const mount = eq.mount;
  const baseY = 96;
  ctx.save();
  if (mount > 0) {
    drawMount(ctx, 48, baseY + 4, mount, main, accent);
    ctx.translate(0, -12 - Math.min(3, mount * 0.4));
  } else {
    // legs
    const swing = frame === 0 || frame === 2 ? 0 : 3;
    rect(ctx, 38 + swing, 84, 8, 12, look.hero === 'mage' ? '#4a3f78' : '#4a3a2c', true, 3);
    rect(ctx, 50 - swing, 84, 8, 12, look.hero === 'mage' ? '#4a3f78' : '#4a3a2c', true, 3);
    rect(ctx, 35 + swing, 90, 12, 6, '#3a2a24', true, 3);
    rect(ctx, 49 - swing, 90, 12, 6, '#3a2a24', true, 3);
  }
  const y = baseY - 12 + bob;
  if (look.hero === 'knight') drawKnight(ctx, 48, y, main, accent, eq, atk, bob);
  else if (look.hero === 'archer') drawArcher(ctx, 48, y, main, accent, eq, atk, bob);
  else drawMage(ctx, 48, y, main, accent, eq, atk, bob);
  ctx.restore();
}

function drawKnight(
  ctx: Ctx,
  cx: number,
  y: number,
  main: string,
  accent: string,
  eq: Record<EquipSlot, number>,
  atk: boolean,
  bob: number,
): void {
  const armor = eq.armor;
  const torsoColor = armor >= 5 ? '#c2c7d0' : armor >= 3 ? shade(main, 0.85) : main;
  const bodyW = 20 + Math.min(8, armor * 1.2);
  // cape
  if (armor >= 4) {
    poly(ctx, [[cx - bodyW / 2, y - 22], [cx - bodyW / 2 - 8, y + 12], [cx + 4, y + 8]], shade(accent, 0.8));
  }
  // torso
  ctx.beginPath();
  ctx.ellipse(cx, y - 8, bodyW / 2, 15, 0, 0, Math.PI * 2);
  ctx.fillStyle = torsoColor;
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // belt
  rect(ctx, cx - 10, y - 3, 20, 5, eq.weapon >= 4 ? accent : '#6b4a30', true, 2);
  // legs / tabard
  if (armor >= 2) {
    poly(ctx, [[cx - 10, y + 2], [cx + 10, y + 2], [cx + 7, y + 14], [cx - 7, y + 14]], shade(torsoColor, 0.92));
  }
  // shoulders
  const shoulderR = 5 + armor * 0.7;
  circle(ctx, cx - bodyW / 2 + 2, y - 18, shoulderR, shade(torsoColor, 1.08));
  circle(ctx, cx + bodyW / 2 - 2, y - 18, shoulderR, shade(torsoColor, 1.08));
  if (armor >= 6) {
    poly(ctx, [[cx - bodyW / 2 - 3, y - 22], [cx - bodyW / 2 + 3, y - 28], [cx - bodyW / 2 + 6, y - 20]], accent);
    poly(ctx, [[cx + bodyW / 2 + 3, y - 22], [cx + bodyW / 2 - 3, y - 28], [cx + bodyW / 2 - 6, y - 20]], accent);
  }
  // head + helmet
  circle(ctx, cx, y - 30, 11, '#e8c8a0');
  drawKnightHelm(ctx, cx, y - 31, eq.helm, accent);
  // weapon arm
  const wx = cx + bodyW / 2 + 2;
  const wy = y - 14;
  drawWeapon(ctx, wx, wy, eq.weapon, accent, atk, 'knight');
  // shield
  drawOffhand(ctx, cx - bodyW / 2 - 4, y - 8, eq.offhand, main, accent, 'knight');
  // helm crown accent glow
  if (eq.helm >= 7) {
    ctx.save();
    ctx.globalAlpha = 0.25;
    circle(ctx, cx, y - 36, 22, accent, false);
    ctx.restore();
  }
}

function drawArcher(
  ctx: Ctx,
  cx: number,
  y: number,
  main: string,
  accent: string,
  eq: Record<EquipSlot, number>,
  atk: boolean,
  bob: number,
): void {
  const armor = eq.armor;
  const torsoColor = armor >= 5 ? shade(main, 1.2) : main;
  // cloak
  if (armor >= 2) poly(ctx, [[cx - 10, y - 22], [cx - 16, y + 10], [cx, y + 6]], shade(main, 0.7));
  ellipse(ctx, cx, y - 8, 10 + Math.min(4, armor), 14, torsoColor);
  rect(ctx, cx - 8, y - 2, 16, 4, accent, true, 2);
  circle(ctx, cx, y - 29, 10, '#e8c8a0');
  drawArcherHood(ctx, cx, y - 31, eq.helm, main, accent);
  // quiver on back
  if (eq.offhand >= 1) {
    const qx = cx - 14;
    rect(ctx, qx - 3, y - 26, 7, 24, '#7a5533', true, 3);
    for (let i = 0; i < Math.min(4, 1 + eq.offhand); i++) {
      line(ctx, qx - 2 + i * 2, y - 26, qx - 4 + i * 2, y - 34, '#e8e0cd', 1.5);
      poly(ctx, [[qx - 4 + i * 2, y - 34], [qx - 2 + i * 2, y - 38], [qx - 1 + i * 2, y - 33]], '#c8503f');
    }
  }
  // bow
  const bx = cx + 14;
  const pull = atk ? 6 : 0;
  ctx.beginPath();
  ctx.arc(bx, y - 12, 17, -Math.PI * 0.55, Math.PI * 0.55);
  ctx.strokeStyle = '#8a6238';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.2;
  line(ctx, bx + 2, y - 26, bx - pull, y - 12, '#e8e0cd', 1.2);
  line(ctx, bx - pull, y - 12, bx + 2, y + 2, '#e8e0cd', 1.2);
  if (atk) line(ctx, bx - 2, y - 12, bx + 16, y - 12, '#e8e0cd', 2);
  // side blade for high weapon tiers
  if (eq.weapon >= 4) {
    line(ctx, cx - 14, y - 8, cx - 6, y - 20, '#b0b6bd', 2);
    poly(ctx, [[cx - 14, y - 8], [cx - 20, y - 12], [cx - 16, y - 16]], '#cfd4dd');
  }
}

function drawMage(
  ctx: Ctx,
  cx: number,
  y: number,
  main: string,
  accent: string,
  eq: Record<EquipSlot, number>,
  atk: boolean,
  bob: number,
): void {
  const armor = eq.armor;
  // robe silhouette grows with armour tier
  const robeW = 14 + armor * 1.4;
  poly(
    ctx,
    [
      [cx - 10, y - 24],
      [cx - robeW, y + 10],
      [cx - robeW + 6, y + 12],
      [cx + robeW - 6, y + 12],
      [cx + robeW, y + 10],
      [cx + 10, y - 24],
    ],
    main,
  );
  // robe trim
  line(ctx, cx - robeW + 3, y + 8, cx + robeW - 3, y + 8, accent, 2.5);
  if (armor >= 3) {
    for (let i = 0; i < 3; i++) circle(ctx, cx, y - 18 + i * 7, 2, accent, false);
  }
  circle(ctx, cx, y - 30, 10, '#e8c8a0');
  drawMageHat(ctx, cx, y - 33, eq.helm, main, accent);
  // staff
  const sx = cx + 17;
  line(ctx, sx, y + 12, sx, y - 38, '#7a5533', 3);
  const orbR = 4 + Math.min(5, eq.weapon * 0.7);
  ctx.save();
  ctx.globalAlpha = 0.3;
  circle(ctx, sx, y - 42, orbR + 7, accent, false);
  ctx.restore();
  circle(ctx, sx, y - 42, orbR, accent, true);
  circle(ctx, sx - 2, y - 44, orbR * 0.35, '#ffffff', false);
  if (atk) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    circle(ctx, sx, y - 42, orbR + 12, accent, false);
    ctx.restore();
  }
  // offhand tome/orb
  drawOffhand(ctx, cx - 16, y - 6, eq.offhand, main, accent, 'mage');
}

function drawOffhand(ctx: Ctx, x: number, y: number, tier: number, main: string, accent: string, hero: HeroId): void {
  if (hero === 'archer') return;
  if (hero === 'mage') {
    if (tier <= 0) return;
    rect(ctx, x - 7, y - 6, 14, 12, '#8a5a3a', true, 2);
    rect(ctx, x - 5, y - 4, 10, 8, '#f3e7c8', false, 1);
    if (tier >= 4) circle(ctx, x, y - 10, 3, accent, false);
    return;
  }
  const r = 7 + tier * 0.9;
  if (tier <= 0) {
    circle(ctx, x, y, 6, '#8a6238');
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x - r, y - r);
  ctx.lineTo(x + r, y - r);
  ctx.lineTo(x + r * 0.8, y + r * 0.5);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.8, y + r * 0.5);
  ctx.closePath();
  ctx.fillStyle = tier >= 6 ? accent : tier >= 3 ? '#9aa3ad' : '#8a6238';
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  circle(ctx, x, y - r * 0.2, r * 0.28, main, false);
  if (tier >= 5) {
    line(ctx, x, y - r, x, y - r - 6, accent, 2);
    circle(ctx, x, y - r - 8, 3, accent, false);
  }
}

function drawKnightHelm(ctx: Ctx, cx: number, cy: number, tier: number, accent: string): void {
  const steel = '#b0b6bd';
  if (tier <= 0) {
    poly(ctx, [[cx - 11, cy + 4], [cx - 9, cy - 10], [cx, cy - 14], [cx + 9, cy - 10], [cx + 11, cy + 4]], '#7a5533');
  } else if (tier === 1) {
    rect(ctx, cx - 10, cy - 10, 20, 9, '#8a6238', true, 4);
    rect(ctx, cx - 11, cy - 4, 22, 4, '#6b4a30', true, 2);
  } else if (tier === 2) {
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 11, 10, 0, Math.PI, 0);
    ctx.fillStyle = steel;
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.stroke();
    rect(ctx, cx - 11, cy - 3, 22, 4, '#8a8f9c', true, 2);
  } else if (tier === 3) {
    rect(ctx, cx - 10, cy - 14, 20, 16, steel, true, 6);
    rect(ctx, cx - 7, cy - 8, 14, 3, '#2e211c', false);
  } else if (tier === 4) {
    rect(ctx, cx - 10, cy - 14, 20, 16, steel, true, 6);
    poly(ctx, [[cx - 10, cy - 10], [cx - 20, cy - 18], [cx - 8, cy - 14]], '#e8dcc0');
    poly(ctx, [[cx + 10, cy - 10], [cx + 20, cy - 18], [cx + 8, cy - 14]], '#e8dcc0');
    rect(ctx, cx - 6, cy - 8, 12, 3, '#2e211c', false);
  } else if (tier === 5) {
    poly(ctx, [[cx - 11, cy + 2], [cx - 9, cy - 18], [cx, cy - 22], [cx + 9, cy - 18], [cx + 11, cy + 2]], steel);
    line(ctx, cx, cy - 22, cx, cy - 30, accent, 2);
  } else if (tier === 6) {
    poly(ctx, [[cx - 11, cy + 2], [cx - 10, cy - 18], [cx, cy - 24], [cx + 10, cy - 18], [cx + 11, cy + 2]], '#d8b64c');
    rect(ctx, cx - 8, cy - 8, 16, 3, '#3a2a24', false);
    poly(ctx, [[cx - 10, cy - 16], [cx, cy - 32], [cx + 10, cy - 16]], accent);
  } else {
    poly(ctx, [[cx - 12, cy + 2], [cx - 10, cy - 18], [cx, cy - 24], [cx + 10, cy - 18], [cx + 12, cy + 2]], '#f6e5a8');
    // crown
    poly(
      ctx,
      [
        [cx - 11, cy - 18],
        [cx - 9, cy - 28],
        [cx - 5, cy - 21],
        [cx, cy - 32],
        [cx + 5, cy - 21],
        [cx + 9, cy - 28],
        [cx + 11, cy - 18],
      ],
      accent,
    );
    circle(ctx, cx, cy - 11, 2, '#7fe3ff', false);
  }
}

function drawArcherHood(ctx: Ctx, cx: number, cy: number, tier: number, main: string, accent: string): void {
  if (tier <= 1) {
    poly(ctx, [[cx - 12, cy + 6], [cx - 10, cy - 10], [cx, cy - 16], [cx + 10, cy - 10], [cx + 12, cy + 6]], shade(main, 0.8));
  } else if (tier === 2) {
    rect(ctx, cx - 10, cy - 10, 20, 8, '#8a6238', true, 4);
  } else if (tier === 3) {
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 11, 10, 0, Math.PI, 0);
    ctx.fillStyle = '#9aa3ad';
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.stroke();
  } else if (tier === 4) {
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 11, 10, 0, Math.PI, 0);
    ctx.fillStyle = '#9aa3ad';
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.stroke();
    poly(ctx, [[cx - 10, cy - 6], [cx - 20, cy - 16], [cx - 8, cy - 12]], accent);
    poly(ctx, [[cx + 10, cy - 6], [cx + 20, cy - 16], [cx + 8, cy - 12]], accent);
  } else if (tier === 5) {
    poly(ctx, [[cx - 12, cy + 2], [cx - 9, cy - 16], [cx, cy - 20], [cx + 9, cy - 16], [cx + 12, cy + 2]], '#9aa3ad');
    line(ctx, cx, cy - 20, cx, cy - 27, accent, 2);
  } else if (tier === 6) {
    poly(ctx, [[cx - 12, cy + 2], [cx - 9, cy - 16], [cx, cy - 22], [cx + 9, cy - 16], [cx + 12, cy + 2]], '#d8b64c');
    poly(ctx, [[cx - 9, cy - 16], [cx, cy - 30], [cx + 9, cy - 16]], accent);
  } else {
    poly(ctx, [[cx - 12, cy + 2], [cx - 10, cy - 16], [cx, cy - 22], [cx + 10, cy - 16], [cx + 12, cy + 2]], '#f6e5a8');
    circle(ctx, cx, cy - 26, 4, accent, true);
    line(ctx, cx - 11, cy - 14, cx - 24, cy - 8, accent, 2);
    line(ctx, cx + 11, cy - 14, cx + 24, cy - 8, accent, 2);
  }
}

function drawMageHat(ctx: Ctx, cx: number, cy: number, tier: number, main: string, accent: string): void {
  if (tier <= 0) {
    circle(ctx, cx, cy - 4, 11, shade(main, 0.85));
  } else if (tier === 1) {
    ctx.beginPath();
    ctx.ellipse(cx, cy - 4, 14, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(main, 0.8);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.stroke();
    poly(ctx, [[cx - 8, cy - 4], [cx, cy - 24], [cx + 8, cy - 4]], shade(main, 0.8));
  } else if (tier === 2) {
    poly(ctx, [[cx - 13, cy - 2], [cx, cy - 28], [cx + 13, cy - 2]], shade(main, 0.7));
    line(ctx, cx - 8, cy - 10, cx + 8, cy - 10, accent, 2);
  } else if (tier === 3) {
    poly(ctx, [[cx - 14, cy - 1], [cx - 2, cy - 32], [cx + 14, cy - 1]], shade(main, 0.6));
    circle(ctx, cx, cy - 18, 3, accent, false);
  } else if (tier === 4) {
    poly(ctx, [[cx - 15, cy], [cx - 2, cy - 36], [cx + 15, cy]], shade(main, 0.5));
    circle(ctx, cx, cy - 22, 4, accent, false);
    poly(ctx, [[cx - 14, cy - 2], [cx - 26, cy - 10], [cx - 12, cy - 8]], shade(main, 0.5));
  } else if (tier === 5) {
    poly(ctx, [[cx - 16, cy], [cx - 1, cy - 40], [cx + 16, cy]], '#4a3f78');
    rect(ctx, cx - 13, cy - 6, 26, 5, accent, true, 2);
    circle(ctx, cx, cy - 26, 4, accent, false);
  } else if (tier === 6) {
    poly(ctx, [[cx - 16, cy], [cx - 1, cy - 42], [cx + 16, cy]], '#5a3a78');
    rect(ctx, cx - 14, cy - 6, 28, 6, '#e8c35a', true, 2);
    sparkleStar(ctx, cx, cy - 28, accent);
  } else {
    poly(ctx, [[cx - 17, cy], [cx - 1, cy - 46], [cx + 17, cy]], '#3a2f63');
    rect(ctx, cx - 15, cy - 7, 30, 7, '#e8c35a', true, 2);
    sparkleStar(ctx, cx, cy - 30, accent);
    ctx.save();
    ctx.globalAlpha = 0.25;
    circle(ctx, cx, cy - 26, 26, accent, false);
    ctx.restore();
  }
}

function sparkleStar(ctx: Ctx, x: number, y: number, color: string): void {
  poly(
    ctx,
    [
      [x, y - 7],
      [x + 2, y - 2],
      [x + 7, y],
      [x + 2, y + 2],
      [x, y + 7],
      [x - 2, y + 2],
      [x - 7, y],
      [x - 2, y - 2],
    ],
    color,
  );
}

function drawWeapon(ctx: Ctx, x: number, y: number, tier: number, accent: string, atk: boolean, hero: HeroId): void {
  const raise = atk ? -12 : 0;
  const hx = x + (atk ? 4 : 0);
  const hy = y + raise;
  if (tier <= 0) {
    // club
    line(ctx, x, y + 8, hx, hy - 8, '#8a6238', 5);
    circle(ctx, hx, hy - 10, 6, '#8a6238');
  } else if (tier === 1) {
    line(ctx, x, y + 8, hx, hy - 10, '#6b4a30', 3);
    poly(ctx, [[hx - 3, hy - 10], [hx + 3, hy - 28], [hx + 6, hy - 10]], '#cfd4dd');
  } else if (tier === 2) {
    line(ctx, x, y + 10, hx, hy - 8, '#6b4a30', 3.5);
    poly(ctx, [[hx - 5, hy - 6], [hx + 5, hy - 32], [hx + 9, hy - 6], [hx + 2, hy]], '#cfd4dd');
    line(ctx, hx - 4, hy - 4, hx + 8, hy - 6, '#e8c35a', 2);
  } else if (tier === 3) {
    line(ctx, x, y + 10, hx, hy - 10, '#7a5533', 4);
    poly(ctx, [[hx - 2, hy - 10], [hx + 14, hy - 18], [hx + 12, hy - 6], [hx - 2, hy - 4]], '#b0b6bd');
    poly(ctx, [[hx - 2, hy - 10], [hx - 14, hy - 16], [hx - 12, hy - 5], [hx - 2, hy - 4]], '#9aa3ad');
  } else if (tier === 4) {
    line(ctx, x, y + 12, hx, hy - 8, '#7a5533', 4);
    rect(ctx, hx - 11, hy - 24, 22, 16, '#8a8f9c', true, 4);
    rect(ctx, hx - 7, hy - 20, 14, 8, accent, false, 2);
  } else if (tier === 5) {
    line(ctx, x, y + 10, hx, hy - 10, '#5a4030', 4);
    poly(ctx, [[hx - 6, hy - 8], [hx + 6, hy - 36], [hx + 12, hy - 8], [hx + 2, hy - 2]], '#a9c6e8');
    for (let i = 0; i < 3; i++) circle(ctx, hx + 3, hy - 20 + i * 5, 1.6, accent, false);
  } else if (tier === 6) {
    line(ctx, x, y + 10, hx, hy - 8, '#d8b64c', 4);
    poly(ctx, [[hx - 5, hy - 8], [hx + 7, hy - 38], [hx + 13, hy - 8], [hx + 3, hy - 2]], '#e8dcc0');
    line(ctx, hx - 7, hy - 6, hx + 14, hy - 8, '#e8c35a', 3);
    circle(ctx, hx + 8, hy - 12, 3, accent, false);
  } else {
    line(ctx, x, y + 12, hx, hy - 10, '#e8c35a', 5);
    ctx.save();
    ctx.globalAlpha = 0.35;
    circle(ctx, hx + 3, hy - 28, 22, accent, false);
    ctx.restore();
    poly(ctx, [[hx - 7, hy - 8], [hx + 8, hy - 44], [hx + 16, hy - 8], [hx + 3, hy]], '#e8f6ff');
    circle(ctx, hx + 9, hy - 18, 4, accent, false);
    circle(ctx, hx + 9, hy - 30, 2.5, '#ffffff', false);
  }
  void hero;
}

function drawMount(ctx: Ctx, cx: number, y: number, tier: number, main: string, accent: string): void {
  const s = 1 + Math.min(0.35, tier * 0.04);
  const bodyColor = tier >= 6 ? '#f3e7c8' : tier >= 4 ? '#b98a52' : tier >= 2 ? '#8a6238' : '#a97a4c';
  // legs
  for (const x of [cx - 18, cx - 8, cx + 8, cx + 18]) rect(ctx, x, y - 12, 6, 16, bodyColor, true, 3);
  ctx.beginPath();
  ctx.ellipse(cx, y - 20, 28 * s, 14 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = bodyColor;
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // neck + head
  poly(ctx, [[cx + 16, y - 26], [cx + 30, y - 42], [cx + 36, y - 36], [cx + 26, y - 18]], bodyColor);
  ctx.beginPath();
  ctx.ellipse(cx + 34, y - 42, 10 * s, 7 * s, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = bodyColor;
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.stroke();
  circle(ctx, cx + 37, y - 45, 1.8, '#2e211c', false);
  // mane / tail
  line(ctx, cx + 20, y - 30, cx + 12, y - 16, shade(bodyColor, 0.7), 5);
  line(ctx, cx - 26, y - 22, cx - 36, y - 30, shade(bodyColor, 0.7), 4);
  // saddle / caparison
  if (tier >= 2) {
    rect(ctx, cx - 14, y - 32, 26, 12, main, true, 3);
    line(ctx, cx - 14, y - 27, cx + 12, y - 27, accent, 2);
  }
  if (tier >= 4) {
    poly(ctx, [[cx - 28, y - 22], [cx - 26, y - 4], [cx - 14, y - 4], [cx - 16, y - 24]], main);
    line(ctx, cx - 26, y - 18, cx - 15, y - 18, accent, 2);
  }
  if (tier >= 6) {
    // barding plates
    for (const x of [cx - 24, cx + 6]) {
      rect(ctx, x, y - 26, 14, 12, '#c2c7d0', true, 4);
    }
    circle(ctx, cx + 34, y - 48, 3, accent, false);
  }
  if (tier >= 8) {
    ctx.save();
    ctx.globalAlpha = 0.25;
    circle(ctx, cx, y - 24, 42, accent, false);
    ctx.restore();
    poly(ctx, [[cx + 30, y - 50], [cx + 36, y - 62], [cx + 40, y - 48]], accent);
  }
}

function shade(hex: string, factor: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

// 21 enemy silhouettes, drawn procedurally at 96x96 with the feet at y=80.
import { circle, ellipse, line, poly, rect } from './artbase';

type Ctx = CanvasRenderingContext2D;

const OUT = '#2e211c';

export function drawEnemyBody(ctx: Ctx, art: string, frame: number, elite: boolean): void {
  ctx.save();
  if (elite) {
    ctx.translate(0, 0);
  }
  switch (art) {
    case 'bandit':
      legs(ctx, 78, '#6b4a30', frame);
      body(ctx, 48, 52, 26, 26, '#b4553f');
      hood(ctx, 48, 34, '#8a3a33');
      eyes(ctx, 48, 38, 6, '#ffe58a');
      dagger(ctx, 66, 52, '#cfd4dd');
      scarf(ctx, 48, 44, '#e2b45d');
      break;
    case 'pillard':
      legs(ctx, 78, '#6b4a30', frame + 1);
      body(ctx, 48, 52, 24, 24, '#8f6a3f');
      head(ctx, 48, 34, 11, '#d8b48a');
      eyePatch(ctx, 48, 34);
      spear(ctx, 70, 78, 54, '#b98a52');
      scarf(ctx, 48, 44, '#e2b45d');
      break;
    case 'wolf':
      legs(ctx, 78, '#4f535c', frame);
      ellipse(ctx, 46, 60, 22, 14, '#6b6f78');
      circle(ctx, 62, 50, 11, '#6b6f78');
      poly(ctx, [[58, 42], [61, 32], [65, 42]], '#6b6f78');
      poly(ctx, [[64, 42], [68, 33], [71, 43]], '#6b6f78');
      circle(ctx, 66, 49, 2, '#ffe58a', false);
      circle(ctx, 31, 56, 5, '#6b6f78');
      tail(ctx, 24, 58, '#6b6f78');
      break;
    case 'chief':
      legs(ctx, 80, '#5a3a28', frame);
      body(ctx, 48, 56, 32, 32, '#8d3f38');
      head(ctx, 48, 32, 13, '#d8b48a');
      hat(ctx, 48, 22, 20, '#3a2a24');
      eyes(ctx, 48, 34, 5, '#ffcf6a');
      axe(ctx, 70, 54, 30, '#cfd4dd');
      cape(ctx, 34, 56, '#5a1f24');
      break;
    case 'goblin':
      legs(ctx, 78, '#3f5f30', frame);
      body(ctx, 48, 54, 22, 24, '#5f8e4a');
      head(ctx, 48, 36, 11, '#6fa356');
      poly(ctx, [[57, 32], [74, 26], [62, 40]], '#6fa356');
      poly(ctx, [[39, 32], [22, 26], [34, 40]], '#6fa356');
      eyes(ctx, 48, 36, 4.5, '#ffe58a');
      bow(ctx, 68, 52, frame);
      break;
    case 'troll':
      legs(ctx, 78, '#3f5f4a', frame);
      body(ctx, 48, 54, 34, 30, '#4d7a63');
      head(ctx, 48, 32, 14, '#5f8e72');
      eyes(ctx, 48, 32, 5, '#ffe58a');
      tusk(ctx, 42, 36, 4);
      tusk(ctx, 54, 36, 4);
      club(ctx, 70, 44, '#7a5533');
      break;
    case 'spider':
      for (let i = 0; i < 4; i++) {
        line(ctx, 40, 62, 20 + i * 6, 76 + (frame % 2) * 3, '#2e2a38', 2);
        line(ctx, 56, 62, 76 - i * 6, 76 - (frame % 2) * 3, '#2e2a38', 2);
      }
      ellipse(ctx, 48, 60, 18, 14, '#3e3b4e');
      circle(ctx, 48, 46, 11, '#4f4a60');
      for (const [x, y] of [[42, 44], [54, 44], [48, 40]]) circle(ctx, x, y, 2, '#b06ad6', false);
      break;
    case 'ogre':
      legs(ctx, 80, '#5a6a38', frame);
      body(ctx, 48, 56, 38, 34, '#7a8a46');
      head(ctx, 48, 30, 16, '#8a9a52');
      eyes(ctx, 48, 30, 6, '#ffe08a');
      tusk(ctx, 40, 36, 6);
      tusk(ctx, 56, 36, 6);
      club(ctx, 74, 40, '#6b4a30');
      belly(ctx, 48, 60, 18, '#8a9a52');
      break;
    case 'skeleton':
      legs(ctx, 78, '#b8b3a5', frame);
      rect(ctx, 40, 48, 16, 22, '#d8d2bd', true, 5);
      for (let i = 0; i < 3; i++) line(ctx, 42, 53 + i * 6, 54, 53 + i * 6, '#8f8a7a', 1.5);
      circle(ctx, 48, 34, 11, '#e8e2cd');
      circle(ctx, 44, 33, 2.5, '#2e211c', false);
      circle(ctx, 52, 33, 2.5, '#2e211c', false);
      rect(ctx, 45, 38, 6, 3, '#2e211c', false);
      sword(ctx, 68, 52, '#9aa3ad');
      break;
    case 'necromancer':
      legs(ctx, 78, '#3a2f4a', frame);
      poly(ctx, [[30, 78], [38, 40], [58, 40], [66, 78]], '#4b3f63');
      head(ctx, 48, 32, 11, '#d8d2bd');
      hood(ctx, 48, 28, '#3a2f4a');
      circle(ctx, 44, 34, 2.5, '#7ef0c0', false);
      circle(ctx, 52, 34, 2.5, '#7ef0c0', false);
      staff(ctx, 70, 78, 56, '#7ef0c0');
      break;
    case 'toad':
      legs(ctx, 78, '#5a7a30', frame);
      ellipse(ctx, 48, 58, 26, 20, '#76a340');
      ellipse(ctx, 48, 44, 20, 14, '#86b34a');
      circle(ctx, 40, 40, 5, '#c9f06a');
      circle(ctx, 56, 40, 5, '#c9f06a');
      circle(ctx, 40, 40, 2, '#2e211c', false);
      circle(ctx, 56, 40, 2, '#2e211c', false);
      rect(ctx, 34, 50, 28, 4, '#3f5f30');
      for (const [x, y] of [[36, 62], [60, 66], [52, 56]]) circle(ctx, x, y, 2.5, '#a8d66a', false);
      break;
    case 'lich':
      poly(ctx, [[28, 82], [38, 36], [58, 36], [68, 82]], '#4b3f63');
      circle(ctx, 48, 30, 12, '#e8e2cd');
      poly(ctx, [[35, 24], [38, 12], [43, 22], [48, 8], [53, 22], [58, 12], [61, 24]], '#8ef7cf');
      circle(ctx, 44, 30, 3, '#8ef7cf', false);
      circle(ctx, 52, 30, 3, '#8ef7cf', false);
      staff(ctx, 72, 82, 60, '#8ef7cf');
      glowOrb(ctx, 72, 24, '#8ef7cf');
      break;
    case 'orc':
      legs(ctx, 80, '#3f4f2a', frame);
      body(ctx, 48, 56, 30, 28, '#5c7a44');
      head(ctx, 48, 32, 13, '#6a8a4f');
      eyes(ctx, 48, 32, 5, '#ffd67a');
      tusk(ctx, 41, 37, 5);
      tusk(ctx, 55, 37, 5);
      axe(ctx, 70, 48, 26, '#9aa3ad');
      helmet(ctx, 48, 22, '#7a7f88');
      break;
    case 'ram':
      rect(ctx, 24, 58, 48, 16, '#7a5a38');
      circle(ctx, 32, 76, 9, '#5a4030');
      circle(ctx, 64, 76, 9, '#5a4030');
      rect(ctx, 24, 42, 20, 18, '#8a6a44');
      poly(ctx, [[30, 42], [36, 26], [42, 42]], '#9a7a54');
      line(ctx, 20, 50, 76, 50, '#5a4030', 4);
      circle(ctx, 30, 38, 4, '#3a2a24', false);
      break;
    case 'griffin':
      wing(ctx, 26, 46, -1);
      wing(ctx, 70, 46, 1);
      ellipse(ctx, 48, 58, 20, 16, '#c8a25c');
      circle(ctx, 48, 36, 12, '#e8d8a8');
      poly(ctx, [[54, 32], [68, 36], [55, 40]], '#e8b24f');
      circle(ctx, 52, 34, 2.5, '#2e211c', false);
      legs(ctx, 72, '#a8823f', frame);
      break;
    case 'catapult':
      rect(ctx, 22, 62, 52, 12, '#8a6a44');
      circle(ctx, 30, 76, 8, '#5a4030');
      circle(ctx, 66, 76, 8, '#5a4030');
      line(ctx, 48, 62, 48, 26, '#7a5533', 5);
      line(ctx, 30, 22, 58, 52, '#5a4030', 4);
      rect(ctx, 22, 16, 18, 12, '#6b4a30', true, 2);
      break;
    case 'warlord':
      legs(ctx, 82, '#3a2a24', frame);
      body(ctx, 48, 58, 34, 30, '#6b4c3a');
      head(ctx, 48, 32, 13, '#c9a05a');
      horn(ctx, 38, 26, -1);
      horn(ctx, 58, 26, 1);
      eyes(ctx, 48, 33, 5, '#ffb64d');
      axe(ctx, 74, 48, 34, '#b0b6bd');
      cape(ctx, 32, 60, '#8a2f3a');
      shoulderguard(ctx, 32, 48);
      shoulderguard(ctx, 64, 48);
      break;
    case 'blackknight':
      legs(ctx, 80, '#232734', frame);
      body(ctx, 48, 54, 29, 30, '#2f3446');
      head(ctx, 48, 31, 12, '#3a4054');
      poly(ctx, [[36, 34], [60, 34], [56, 40], [48, 44], [40, 40]], '#232734');
      circle(ctx, 44, 34, 2, '#8fb6e8', false);
      circle(ctx, 52, 34, 2, '#8fb6e8', false);
      line(ctx, 48, 20, 48, 10, '#8fb6e8', 2);
      sword(ctx, 72, 52, '#b8cbe0');
      shoulderguard(ctx, 32, 48);
      shoulderguard(ctx, 64, 48);
      break;
    case 'wraith':
      ctx.save();
      ctx.globalAlpha = 0.85;
      poly(ctx, [[30, 84], [36, 38], [44, 26], [52, 38], [60, 26], [68, 84], [58, 74], [48, 84], [38, 74]], '#8ecbe0');
      ctx.restore();
      circle(ctx, 45, 36, 3, '#e8fbff', false);
      circle(ctx, 55, 36, 3, '#e8fbff', false);
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.globalAlpha = 0.4;
        circle(ctx, 34 + i * 12, 60 + (frame % 2) * 4, 4, '#e8fbff', false);
        ctx.restore();
      }
      break;
    case 'yeti':
      legs(ctx, 80, '#b8ccd8', frame);
      ellipse(ctx, 48, 58, 30, 26, '#d8e6ef');
      circle(ctx, 48, 34, 16, '#e8f2f8');
      poly(ctx, [[34, 24], [28, 14], [40, 22]], '#c9d8e2');
      poly(ctx, [[62, 24], [68, 14], [56, 22]], '#c9d8e2');
      circle(ctx, 42, 34, 3, '#3a5f6b', false);
      circle(ctx, 54, 34, 3, '#3a5f6b', false);
      rect(ctx, 42, 40, 12, 4, '#3a5f6b', false);
      for (let i = 0; i < 3; i++) circle(ctx, 40 + i * 8, 58, 3, '#b8ccd8', false);
      break;
    case 'dragon':
      wing(ctx, 24, 44, -1, '#4d7d95');
      wing(ctx, 72, 44, 1, '#4d7d95');
      ellipse(ctx, 48, 60, 24, 18, '#4d7d95');
      ellipse(ctx, 48, 38, 14, 12, '#5f93ac');
      poly(ctx, [[36, 30], [32, 18], [42, 26]], '#bff0ff');
      poly(ctx, [[60, 30], [64, 18], [54, 26]], '#bff0ff');
      circle(ctx, 43, 37, 3, '#ffe58a', false);
      circle(ctx, 53, 37, 3, '#ffe58a', false);
      poly(ctx, [[62, 62], [80, 56], [72, 68]], '#4d7d95');
      poly(ctx, [[66, 66], [78, 74], [62, 72]], '#3f6a7f');
      break;
    default:
      body(ctx, 48, 56, 26, 26, '#b4553f');
      head(ctx, 48, 34, 11, '#d8b48a');
      eyes(ctx, 48, 35, 5, '#ffe58a');
  }
  ctx.restore();
}

function body(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.beginPath();
  ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

function belly(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.75, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.6;
  ctx.fill();
  ctx.globalAlpha = 1;
}

function head(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  circle(ctx, x, y, r, color);
}

function legs(ctx: Ctx, y: number, color: string, frame: number): void {
  const off = frame % 2 === 0 ? 0 : 3;
  rect(ctx, 36, y - 20, 8, 20 - off, color, true, 3);
  rect(ctx, 52, y - 20, 8, 20 + off - 6, color, true, 3);
}

function eyes(ctx: Ctx, x: number, y: number, spread: number, color: string): void {
  circle(ctx, x - spread, y, 2.6, '#2e211c', false);
  circle(ctx, x + spread, y, 2.6, '#2e211c', false);
  circle(ctx, x - spread, y, 1, color, false);
  circle(ctx, x + spread, y, 1, color, false);
}

function hood(ctx: Ctx, x: number, y: number, color: string): void {
  poly(ctx, [[x - 13, y + 12], [x - 9, y - 14], [x, y - 20], [x + 9, y - 14], [x + 13, y + 12]], color);
  rect(ctx, x - 10, y + 2, 20, 8, '#2e211c', false, 2);
}

function hat(ctx: Ctx, x: number, y: number, w: number, color: string): void {
  rect(ctx, x - w / 2, y, w, 6, color, true, 3);
  rect(ctx, x - w / 4, y - 12, w / 2, 14, color, true, 3);
}

function helmet(ctx: Ctx, x: number, y: number, color: string): void {
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 13, 11, 0, Math.PI, 0);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.stroke();
}

function scarf(ctx: Ctx, x: number, y: number, color: string): void {
  rect(ctx, x - 15, y, 30, 5, color, false, 2);
}

function tusk(ctx: Ctx, x: number, y: number, s: number): void {
  poly(ctx, [[x, y], [x + s * 0.8, y + s], [x + s * 1.4, y - s * 0.4]], '#f3ecd4');
}

function tail(ctx: Ctx, x: number, y: number, color: string): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - 14, y - 8, x - 8, y - 16);
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.2;
}

function eyePatch(ctx: Ctx, x: number, y: number): void {
  rect(ctx, x + 3, y - 3, 7, 5, '#2e211c', false, 2);
  circle(ctx, x - 5, y, 2.2, '#2e211c', false);
}

function dagger(ctx: Ctx, x: number, y: number, color: string): void {
  line(ctx, x - 2, y + 8, x + 4, y - 4, '#8a6238', 3);
  poly(ctx, [[x + 2, y - 2], [x + 8, y - 12], [x + 6, y + 1]], color);
}

function axe(ctx: Ctx, x: number, y: number, size: number, color: string): void {
  line(ctx, x, y + 16, x, y - size, '#7a5533', 3.5);
  poly(ctx, [[x, y - size], [x + 13, y - size + 2], [x + 10, y - size + 12], [x, y - size + 10]], color);
}

function sword(ctx: Ctx, x: number, y: number, color: string): void {
  line(ctx, x - 4, y + 10, x + 2, y - 2, '#7a5533', 3);
  poly(ctx, [[x, y - 1], [x + 6, y - 18], [x + 9, y - 2], [x + 4, y + 3]], color);
  line(ctx, x - 1, y - 2, x + 7, y - 4, '#e8c35a', 2);
}

function spear(ctx: Ctx, x: number, y: number, h: number, color: string): void {
  line(ctx, x, y, x, y - h, color, 3);
  poly(ctx, [[x, y - h - 10], [x + 5, y - h], [x, y - h + 2], [x - 5, y - h]], '#cfd4dd');
}

function bow(ctx: Ctx, x: number, y: number, frame: number): void {
  ctx.beginPath();
  ctx.arc(x, y, 16, -Math.PI / 2, Math.PI / 2);
  ctx.strokeStyle = '#8a6238';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.2;
  const pull = frame % 2 === 0 ? 0 : 4;
  line(ctx, x, y - 16, x - pull, y, '#e8e0cd', 1);
  line(ctx, x - pull, y, x, y + 16, '#e8e0cd', 1);
}

function club(ctx: Ctx, x: number, y: number, color: string): void {
  line(ctx, x, y + 14, x + 4, y - 10, color, 5);
  circle(ctx, x + 5, y - 13, 8, color);
  circle(ctx, x + 8, y - 16, 2, '#8f897c', false);
}

function staff(ctx: Ctx, x: number, y: number, h: number, color: string): void {
  line(ctx, x, y, x, y - h, '#7a5533', 3);
  glowOrb(ctx, x, y - h - 4, color);
}

function glowOrb(ctx: Ctx, x: number, y: number, color: string): void {
  ctx.save();
  ctx.globalAlpha = 0.3;
  circle(ctx, x, y, 12, color, false);
  ctx.restore();
  circle(ctx, x, y, 6, color, true);
  circle(ctx, x - 1, y - 1, 2, '#ffffff', false);
}

function cape(ctx: Ctx, x: number, y: number, color: string): void {
  poly(ctx, [[x, y - 14], [x - 10, y + 16], [x + 6, y + 12]], color);
}

function shoulderguard(ctx: Ctx, x: number, y: number): void {
  circle(ctx, x, y, 7, '#8a8f9c', true);
}

function horn(ctx: Ctx, x: number, y: number, dir: number): void {
  poly(ctx, [[x, y + 4], [x + dir * 14, y - 10], [x + dir * 6, y + 8]], '#e8dcc0');
}

function wing(ctx: Ctx, x: number, y: number, dir: number, color = '#c8a25c'): void {
  poly(ctx, [[x, y], [x + dir * 22, y - 16], [x + dir * 18, y + 4], [x + dir * 20, y + 14]], color);
}

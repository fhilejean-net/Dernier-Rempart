import type { Game } from '../game/game';
import type { Enemy, SlotRuntime } from '../types';
import { BUILDINGS, buildingStats, canUpgrade } from '../data/buildings';
import { ENEMIES } from '../data/enemies';
import { CHAPTERS, chapterOf } from '../data/chapters';
import { fmt } from '../data/balance';
import { makeCanvas } from './artbase';
import { buildingSprite, donjonSprite, enemySprite, heroSprite, BUILDING_GROUND } from './sprites';
import { waveComposition } from '../game/waves';
import { costForBuild, costForUpgrade } from '../game/progress';
import { pick, t } from '../data/i18n';

export class Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  cssW = 1;
  cssH = 1;
  dpr = 1;
  camX = 450;
  camY = 450;
  zoom = 1;
  time = 0;
  private fogCanvas: HTMLCanvasElement | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D;
    this.resize();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.cssW = Math.max(320, rect.width || window.innerWidth);
    this.cssH = Math.max(320, rect.height || window.innerHeight);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);
  }

  updateCamera(g: Game, dt: number): void {
    const minView = 780;
    let zoom = Math.max(0.48, Math.min(1.12, Math.min(this.cssW, this.cssH) / minView));
    if (this.cssW < 520) zoom = Math.max(0.5, Math.min(0.82, this.cssW / 720));
    // Cover at least one full axis so the map never floats in empty space.
    const cover = Math.max(this.cssW, this.cssH) / Math.max(400, g.worldSize);
    this.zoom = Math.max(zoom, Math.min(1.5, cover));
    const viewW = this.cssW / this.zoom;
    const viewH = this.cssH / this.zoom;
    const targetX = g.hero.x;
    const targetY = g.hero.y - 26;
    const k = Math.min(1, dt * 6);
    this.camX += (targetX - this.camX) * k;
    this.camY += (targetY - this.camY) * k;
    const halfW = viewW / 2;
    const halfH = viewH / 2;
    this.camX = g.worldSize <= viewW ? g.worldSize / 2 : Math.max(halfW, Math.min(g.worldSize - halfW, this.camX));
    this.camY = g.worldSize <= viewH ? g.worldSize / 2 : Math.max(halfH, Math.min(g.worldSize - halfH, this.camY));
  }

  worldToScreen(x: number, y: number): { x: number; y: number } {
    return {
      x: (x - this.camX) * this.zoom + this.cssW / 2,
      y: (y - this.camY) * this.zoom + this.cssH / 2,
    };
  }

  draw(g: Game, dt: number): void {
    this.time += dt;
    this.updateCamera(g, dt);
    const ctx = this.ctx;
    const palette = CHAPTERS[chapterOf(g.wave) - 1].palette;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = palette.sky;
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    ctx.save();
    ctx.translate(this.cssW / 2 + g.shakeX * 0.6, this.cssH / 2 + g.shakeY * 0.6);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.camX, -this.camY);

    const view = {
      left: this.camX - this.cssW / 2 / this.zoom - 80,
      right: this.camX + this.cssW / 2 / this.zoom + 80,
      top: this.camY - this.cssH / 2 / this.zoom - 80,
      bottom: this.camY + this.cssH / 2 / this.zoom + 80,
    };

    // Ground-colored surround for ultrawide screens / map edges.
    ctx.fillStyle = palette.grass;
    ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
    if (g.ground) {
      ctx.drawImage(g.ground, 0, 0);
    } else {
      ctx.fillStyle = palette.grass;
      ctx.fillRect(0, 0, g.worldSize, g.worldSize);
    }

    // Ambient light / chapter tint.
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = palette.accent;
    ctx.fillRect(0, 0, g.worldSize, g.worldSize);
    ctx.restore();

    this.drawDonjon(g, view);
    this.drawSlots(g, view);
    this.drawSoldiers(g, view);
    const visible = g.enemies.filter(
      (e) => e.alive && e.x > view.left && e.x < view.right && e.y > view.top && e.y < view.bottom,
    );
    visible.sort((a, b) => a.y - b.y);
    for (const e of visible) {
      if (e.y <= g.hero.y + 8) this.drawEnemy(g, e);
    }
    this.drawHero(g);
    for (const e of visible) {
      if (e.y > g.hero.y + 8) this.drawEnemy(g, e);
    }
    this.drawCoins(g, view);
    this.drawProjectiles(g, view);
    this.drawShocks(g, view);
    this.drawParticles(g, view);
    this.drawFloatingTexts(g, view);
    ctx.restore();
    this.drawScreenOverlays(g);
  }

  private drawDonjon(g: Game, view: { left: number; right: number; top: number; bottom: number }): void {
    const cx = g.worldSize / 2;
    const cy = g.worldSize / 2;
    if (cx < view.left - 300 || cx > view.right + 300 || cy < view.top - 400 || cy > view.bottom + 400) return;
    const ctx = this.ctx;
    const sprite = donjonSprite(g.save.dungeon);
    const w = 270;
    const h = w * (300 / 220);
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#1b120c';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 18, 96, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.drawImage(sprite, cx - w / 2, cy + 24 - h, w, h);
    // Repair/heal sparkle when the keep is hurt.
    if (g.donjonHp < g.donjonMax * 0.4) {
      ctx.save();
      ctx.globalAlpha = 0.12 + Math.sin(this.time * 4) * 0.05;
      ctx.fillStyle = '#ff5b5b';
      ctx.beginPath();
      ctx.arc(cx, cy - 40, 120, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawSlots(g: Game, view: { left: number; right: number; top: number; bottom: number }): void {
    const ctx = this.ctx;
    for (let i = 0; i < g.slots.length; i++) {
      const slot = g.slots[i];
      if (slot.x < view.left || slot.x > view.right || slot.y < view.top || slot.y > view.bottom) continue;
      const b = slot.building;
      const isNear = Math.hypot(slot.x - g.hero.x, slot.y - g.hero.y) < 150;
      if (!b) {
        if (slot.unlock > g.save.dungeon) {
          this.drawLockedSlot(g, slot);
          continue;
        }
        const pulse = 0.5 + Math.sin(this.time * 2.5 + slot.pulse) * 0.5;
        ctx.save();
        ctx.globalAlpha = 0.2 + pulse * 0.14;
        ctx.fillStyle = '#ffe58a';
        ctx.beginPath();
        ctx.arc(slot.x, slot.y, 34 + pulse * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = 'rgba(255,229,138,0.8)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(slot.x, slot.y, 31, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        if (slot.kind !== 'free') {
          const def = BUILDINGS[slot.kind];
          const sprite = buildingSprite(slot.kind, 1, 0);
          const size = def.size * 1.9;
          ctx.save();
          ctx.globalAlpha = isNear ? 0.5 : 0.28;
          ctx.drawImage(sprite, slot.x - size / 2, slot.y - size * 0.86 + 10, size, size);
          ctx.restore();
        } else {
          ctx.save();
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = '#fff3c4';
          ctx.font = `bold ${Math.max(18, 16 / this.zoom)}px "Trebuchet MS", sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText('+', slot.x, slot.y + 8 / this.zoom);
          ctx.restore();
        }
        this.drawRing(g, slot);
        continue;
      }
      if (b.hp <= 0) {
        this.drawRubble(slot);
        this.drawRing(g, slot);
        continue;
      }
      const def = BUILDINGS[b.type];
      const sprite = buildingSprite(b.type, b.tier, b.branch);
      const size = def.size * 2.0;
      ctx.save();
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = '#1b120c';
      ctx.beginPath();
      ctx.ellipse(slot.x, slot.y + 6, def.size * 0.72, def.size * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Damage flash.
      if (b.flash > 0.12) {
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.drawImage(sprite, slot.x - size / 2, slot.y + 6 - size * 0.9, size, size);
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = '#ff6b5b';
        ctx.fillRect(slot.x - size / 2, slot.y + 6 - size * 0.9, size, size);
        ctx.restore();
      }
      ctx.drawImage(sprite, slot.x - size / 2, slot.y + 6 - size * 0.9, size, size);
      if (b.flash > 0) {
        ctx.save();
        ctx.globalAlpha = b.flash * 0.5;
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath();
        ctx.arc(slot.x, slot.y - 30, 26 + b.flash * 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // HP bar for damaged buildings.
      if (b.hp < b.maxHp - 1) {
        const w = 46;
        ctx.fillStyle = 'rgba(20,16,12,0.6)';
        ctx.fillRect(slot.x - w / 2, slot.y + 8, w, 5);
        ctx.fillStyle = b.hp / b.maxHp > 0.4 ? '#8fd06a' : '#ff6b5b';
        ctx.fillRect(slot.x - w / 2, slot.y + 8, w * Math.max(0, b.hp / b.maxHp), 5);
      }
      // Working tower: little glow pulse.
      const st = buildingStats(b.type, b.tier, b.branch);
      if (def.cat === 'defense' && st.damage > 0 && b.type !== 'barracks') {
        ctx.save();
        ctx.globalAlpha = 0.1 + Math.sin(this.time * 3 + slot.pulse) * 0.05;
        ctx.fillStyle = b.type === 'mage' ? '#9fe3ff' : '#ffd166';
        ctx.beginPath();
        ctx.arc(slot.x, slot.y - 40, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      this.drawRing(g, slot);
    }
  }

  private drawRubble(slot: SlotRuntime): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(70,58,45,0.55)';
    ctx.beginPath();
    ctx.ellipse(slot.x, slot.y, 34, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a6a55';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.fillRect(slot.x + Math.cos(a) * 18 - 5, slot.y + Math.sin(a) * 9 - 5, 10, 8);
    }
    ctx.strokeStyle = 'rgba(255,120,90,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(slot.x, slot.y, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawLockedSlot(g: Game, slot: SlotRuntime): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = '#e8e0cd';
    ctx.setLineDash([5, 7]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(slot.x, slot.y, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (Math.hypot(slot.x - g.hero.x, slot.y - g.hero.y) < 170) {
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = '#e8e0cd';
      ctx.font = `bold ${Math.max(11, 12 / this.zoom)}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(t('hud.locked', { n: slot.unlock }), slot.x, slot.y + 4);
    }
    ctx.restore();
  }

  private drawRing(g: Game, slot: SlotRuntime): void {
    const ctx = this.ctx;
    if (slot.task) {
      const p = slot.task.progress;
      ctx.save();
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(30,22,16,0.45)';
      ctx.beginPath();
      ctx.arc(slot.x, slot.y, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffe58a';
      ctx.beginPath();
      ctx.arc(slot.x, slot.y, 34, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(20,16,12,0.55)';
      ctx.beginPath();
      ctx.arc(slot.x, slot.y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3c4';
      ctx.font = `bold ${Math.max(12, 13 / this.zoom)}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(p * 100)}%`, slot.x, slot.y + 4);
      ctx.restore();
    }
    if (g.activeSlot === slot && !slot.task && slot.building && slot.building.hp > 0) {
      const ctx2 = this.ctx;
      ctx2.save();
      ctx2.globalAlpha = 0.6 + Math.sin(this.time * 5) * 0.2;
      ctx2.strokeStyle = '#ffe58a';
      ctx2.lineWidth = 2;
      ctx2.beginPath();
      ctx2.arc(slot.x, slot.y, 40, 0, Math.PI * 2);
      ctx2.stroke();
      ctx2.restore();
    }
  }

  private drawSlotLabels(g: Game): void {
    const ctx = this.ctx;
    const hero = g.hero;
    for (const slot of g.slots) {
      const dist = Math.hypot(slot.x - hero.x, slot.y - hero.y);
      if (dist > 240) continue;
      const near = dist < 70;
      if (!slot.building && slot.unlock <= g.save.dungeon) {
        const def = slot.kind === 'free' ? null : BUILDINGS[slot.kind];
        const label = slot.kind === 'free' ? t('slot.choose') : def ? pick({ fr: def.names.fr[0], en: def.names.en[0] }) : '';
        const cost = slot.kind === 'free' ? 0 : costForBuild(slot.kind, g.save.dungeon);
        const p = this.worldToScreen(slot.x, slot.y + 30);
        this.label(ctx, p.x, p.y, cost > 0 ? `${label} · ${fmt(cost)}` : label, near ? '#fff3c4' : 'rgba(255,243,196,0.8)', near ? 14 : 12);
      } else if (slot.building && slot.building.hp > 0) {
        const b = slot.building;
        const def = BUILDINGS[b.type];
        const index = Math.min(def.names.fr.length - 1, b.tier - 1);
        const name = pick({ fr: def.names.fr[index], en: def.names.en[index] });
        const cap = canUpgrade(b.type, b.tier, g.save.dungeon);
        const p = this.worldToScreen(slot.x, slot.y + 30);
        if (dist < 130) {
          const cost = cap ? costForUpgrade(g.save, b.type, b.tier) : 0;
          this.label(ctx, p.x, p.y, cap ? `${name} · ${fmt(cost)}` : `${name} · MAX`, near ? '#fff3c4' : 'rgba(255,243,196,0.75)', near ? 13 : 11);
        }
      } else if (slot.building && slot.building.hp <= 0) {
        const p = this.worldToScreen(slot.x, slot.y + 30);
        this.label(ctx, p.x, p.y, t('slot.destroyed'), '#ffb3a3', 13);
      }
    }
  }

  private label(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string, size: number): void {
    ctx.save();
    ctx.font = `bold ${size}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    const w = ctx.measureText(text).width + 14;
    ctx.fillStyle = 'rgba(20,16,12,0.55)';
    this.roundRect(ctx, x - w / 2, y - size, w, size + 7, 7);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillText(text, x, y + 2);
    ctx.restore();
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  private drawHero(g: Game): void {
    if (g.hero.hp <= 0 && g.downTimer <= 0) return;
    const ctx = this.ctx;
    const h = g.hero;
    const frame = h.anim > 0.05 ? 1 : h.moving ? (Math.floor(this.time * 8) % 2 === 0 ? 0 : 2) : 0;
    const sprite = heroSprite(h.id, g.save.hero.equipment, g.save.prestige.activeSkin, frame);
    const w = 78;
    const hh = w * (112 / 96);
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#1b120c';
    ctx.beginPath();
    ctx.ellipse(h.x, h.y + 6, 24, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (g.downTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#9fe3ff';
      ctx.beginPath();
      ctx.arc(h.x, h.y - 20, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.save();
    if (h.dir < 0) {
      ctx.translate(h.x, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(sprite, -w / 2, h.y + 8 - hh, w, hh);
    } else {
      ctx.drawImage(sprite, h.x - w / 2, h.y + 8 - hh, w, hh);
    }
    ctx.restore();
    if (h.hitFlash > 0) {
      ctx.save();
      ctx.globalAlpha = h.hitFlash * 2;
      ctx.fillStyle = '#ff6b5b';
      ctx.beginPath();
      ctx.arc(h.x, h.y - 20, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (g.shield > 0) {
      ctx.save();
      ctx.globalAlpha = 0.35 + Math.sin(this.time * 5) * 0.1;
      ctx.strokeStyle = '#9fe3ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(h.x, h.y - 18, 42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // tiny level chevron
    ctx.save();
    ctx.fillStyle = '#ffe58a';
    ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${g.save.hero.level}`, h.x, h.y + 22);
    ctx.restore();
  }

  private drawEnemy(g: Game, e: Enemy): void {
    const ctx = this.ctx;
    const size = Math.min(210, 34 + e.radius * 2.4 * e.scale);
    const sprite = enemySprite(e.def.art, e.elite, Math.floor(e.anim * 6) % 2);
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#1b120c';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + 6, size * 0.3, size * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const bob = Math.sin(e.anim * 9) * (e.def.behavior === 'flying' ? 4 : 1.5);
    ctx.save();
    if (e.hitFlash > 0) {
      ctx.globalAlpha = 0.6 + e.hitFlash * 2;
    }
    if (e.dir < 0) {
      ctx.translate(e.x, 0);
      ctx.scale(-1, 1);
      if (e.def.flying) ctx.translate(0, bob - 8);
      ctx.drawImage(sprite, -size / 2, e.y + 8 - size * 0.85 + bob, size, size);
    } else {
      if (e.def.flying) ctx.translate(0, bob - 8);
      ctx.drawImage(sprite, e.x - size / 2, e.y + 8 - size * 0.85 + bob, size, size);
    }
    ctx.restore();
    if (e.elite) {
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y - size * 0.4, size * 0.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (e.hp < e.maxHp) {
      const w = Math.max(26, size * 0.55);
      const y = e.y + 10;
      ctx.fillStyle = 'rgba(20,16,12,0.65)';
      ctx.fillRect(e.x - w / 2, y, w, e.boss ? 8 : 4);
      ctx.fillStyle = e.boss ? '#ff6b5b' : e.elite ? '#ffd166' : '#8fd06a';
      ctx.fillRect(e.x - w / 2, y, w * Math.max(0, e.hp / e.maxHp), e.boss ? 8 : 4);
    }
    if (e.burnT > 0) {
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = '#ff9d3f';
      ctx.beginPath();
      ctx.arc(e.x + 8, e.y - size * 0.3, 4 + Math.sin(this.time * 8) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (e.slowPct > 0) {
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#9fe3ff';
      ctx.beginPath();
      ctx.arc(e.x, e.y, size * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawSoldiers(g: Game, view: { left: number; right: number; top: number; bottom: number }): void {
    const ctx = this.ctx;
    for (const s of g.soldiers) {
      if (!s.alive || s.returning > 0) continue;
      if (s.x < view.left || s.x > view.right || s.y < view.top || s.y > view.bottom) continue;
      ctx.save();
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = '#1b120c';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + 4, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.fillStyle = '#3f6fa8';
      ctx.strokeStyle = '#2e211c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y - 12, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c9c2b0';
      ctx.beginPath();
      ctx.arc(s.x, s.y - 22, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#b0b6bd';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x + 7, s.y - 14);
      ctx.lineTo(s.x + 12, s.y - 28);
      ctx.stroke();
      ctx.restore();
      if (s.hp < s.maxHp) {
        ctx.fillStyle = 'rgba(20,16,12,0.5)';
        ctx.fillRect(s.x - 10, s.y + 6, 20, 3);
        ctx.fillStyle = '#8fd06a';
        ctx.fillRect(s.x - 10, s.y + 6, 20 * (s.hp / s.maxHp), 3);
      }
    }
  }

  private drawCoins(g: Game, view: { left: number; right: number; top: number; bottom: number }): void {
    const ctx = this.ctx;
    for (const c of g.coins) {
      if (!c.alive || c.x < view.left || c.x > view.right || c.y < view.top || c.y > view.bottom) continue;
      const s = c.big ? 8 : 5;
      const b = c.grounded ? 1 + Math.sin(this.time * 4 + c.spin) * 0.1 : 1;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(b, 1);
      ctx.fillStyle = 'rgba(20,16,12,0.25)';
      ctx.beginPath();
      ctx.ellipse(0, s * 0.8, s * 0.8, s * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8c35a';
      ctx.strokeStyle = '#9a7420';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(-s * 0.3, -s * 0.3, s * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawProjectiles(g: Game, view: { left: number; right: number; top: number; bottom: number }): void {
    const ctx = this.ctx;
    for (const p of g.projectiles) {
      if (!p.alive || p.x < view.left || p.x > view.right || p.y < view.top || p.y > view.bottom) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.kind === 'arrow' || p.kind === 'bolt') {
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.kind === 'bolt' ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(10, 0);
        ctx.stroke();
        ctx.fillStyle = '#e8dcc0';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(4, -3);
        ctx.lineTo(4, 3);
        ctx.fill();
      } else if (p.kind === 'stone') {
        ctx.fillStyle = '#9a9384';
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#5a544a';
        ctx.stroke();
      } else {
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawShocks(g: Game, view: { left: number; right: number; top: number; bottom: number }): void {
    const ctx = this.ctx;
    for (const s of g.shocks) {
      if (!s.alive) continue;
      if (s.x < view.left - s.maxR || s.x > view.right + s.maxR) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife) * 0.8;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(g: Game, view: { left: number; right: number; top: number; bottom: number }): void {
    const ctx = this.ctx;
    for (const p of g.particles) {
      if (!p.alive || p.x < view.left || p.x > view.right || p.y < view.top || p.y > view.bottom) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.kind === 'spark' || p.kind === 'star') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      } else if (p.kind === 'smoke') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - alpha), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawFloatingTexts(g: Game, view: { left: number; right: number; top: number; bottom: number }): void {
    const ctx = this.ctx;
    for (const t of g.texts) {
      if (!t.alive || t.x < view.left || t.x > view.right) continue;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t.life / (t.maxLife * 0.6));
      ctx.font = `bold ${Math.round(t.size / Math.max(0.6, this.zoom))}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(30,22,16,0.8)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }
  }

  private drawScreenOverlays(g: Game): void {
    const ctx = this.ctx;
    const w = this.cssW;
    const h = this.cssH;
    // Weather / atmosphere.
    if (g.plan.special === 'fog' && (g.phase === 'wave' || g.phase === 'prep')) {
      ctx.save();
      const grad = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.2, w / 2, h * 0.45, Math.max(w, h) * 0.75);
      grad.addColorStop(0, 'rgba(210,220,210,0.02)');
      grad.addColorStop(1, 'rgba(200,210,200,0.32)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (g.plan.special === 'storm') {
      ctx.save();
      ctx.globalAlpha = 0.06;
      ctx.fillStyle = '#5a7a9a';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 0.12;
      ctx.strokeStyle = '#d6f2ff';
      ctx.lineWidth = 1;
      for (let i = 0; i < 40; i++) {
        const x = ((i * 97 + this.time * 520) % (w + 100)) - 50;
        const y = ((i * 53 + this.time * 760) % (h + 80)) - 40;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 6, y + 16);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Low HP vignette.
    if (g.donjonHp < g.donjonMax * 0.3) {
      ctx.save();
      const pulse = 0.12 + Math.sin(this.time * 5) * 0.05;
      const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
      grad.addColorStop(0, 'rgba(180,30,30,0)');
      grad.addColorStop(1, `rgba(180,30,30,${pulse + 0.16})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    this.drawSlotLabels(g);
    this.drawArrows(g);
    this.drawJoystick(g);
    if (g.phase === 'prep' && g.prepLeft > 0) this.drawPrepTimer(g);
    if (g.phase === 'wave' && g.bossEnemy?.alive) this.drawBossHealth(g, g.bossEnemy);
    if (g.combo >= 5) {
      const cx = w / 2;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = `bold ${Math.min(42, w * 0.075)}px "Trebuchet MS", sans-serif`;
      ctx.globalAlpha = Math.min(1, g.comboTimer / 1.4);
      ctx.fillStyle = g.combo >= 100 ? '#ffd166' : g.combo >= 25 ? '#ffe58a' : '#fff3c4';
      ctx.strokeStyle = 'rgba(30,22,16,0.7)';
      ctx.lineWidth = 4;
      ctx.strokeText(`${g.combo} COMBO`, cx, h * 0.2);
      ctx.fillText(`${g.combo} COMBO`, cx, h * 0.2);
      ctx.restore();
    }
  }

  private drawArrows(g: Game): void {
    if (g.phase !== 'prep') return;
    const ctx = this.ctx;
    const dirs = g.plan.directions;
    const comp = waveComposition(g.plan);
    const labels = dirs.map((d) => {
      const a = d === 0 ? '▲' : d === 1 ? '▶' : d === 2 ? '▼' : '◀';
      const names = comp
        .slice(0, 2)
        .map((c) => (ENEMIES[c.enemyId] ? pick(ENEMIES[c.enemyId].name) : ''))
        .join(' · ');
      return { a, names };
    });
    const positions = [
      { x: this.cssW / 2, y: 96, dir: 0 },
      { x: this.cssW - 40, y: this.cssH / 2, dir: 1 },
      { x: this.cssW / 2, y: this.cssH - 150, dir: 2 },
      { x: 40, y: this.cssH / 2, dir: 3 },
    ];
    for (const p of positions) {
      if (!dirs.includes(p.dir)) continue;
      const info = labels[dirs.indexOf(p.dir)];
      if (!info) continue;
      ctx.save();
      const alpha = 0.6 + Math.sin(this.time * 3) * 0.25;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(20,16,12,0.55)';
      this.roundRect(ctx, p.x - 46, p.y - 16, 92, 32, 10);
      ctx.fill();
      ctx.fillStyle = '#ffe58a';
      ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${info.a} ${info.names}`, p.x, p.y + 5);
      ctx.restore();
    }
  }

  private drawPrepTimer(g: Game): void {
    const ctx = this.ctx;
    const sec = Math.ceil(g.prepLeft);
    const w = 92;
    const x = this.cssW / 2 - w / 2;
    const y = this.cssH * 0.14;
    ctx.save();
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = 'rgba(20,16,12,0.5)';
    this.roundRect(ctx, x, y, w, 34, 10);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`⏳ ${sec} s`, x + w / 2, y + 22);
    ctx.restore();
  }

  private drawBossHealth(g: Game, boss: Enemy): void {
    const ctx = this.ctx;
    const w = Math.min(420, this.cssW - 60);
    const x = this.cssW / 2 - w / 2;
    const y = 84;
    ctx.save();
    ctx.fillStyle = 'rgba(20,16,12,0.65)';
    this.roundRect(ctx, x - 8, y - 20, w + 16, 42, 10);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`☠ ${pick(boss.def.name).toUpperCase()}`, x, y - 6);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x, y, w, 12);
    ctx.fillStyle = '#ff6b5b';
    ctx.fillRect(x, y, w * Math.max(0, boss.hp / boss.maxHp), 12);
    ctx.strokeStyle = 'rgba(255,229,138,0.6)';
    ctx.strokeRect(x, y, w, 12);
    ctx.restore();
  }

  private drawJoystick(g: Game): void {
    const joy = g.input.joy;
    if (!joy.active) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(joy.ox, joy.oy, 58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(20,16,12,0.2)';
    ctx.fill();
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = '#ffe58a';
    ctx.beginPath();
    ctx.arc(joy.ox + joy.dx, joy.oy + joy.dy, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

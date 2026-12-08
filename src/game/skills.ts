import type { Game } from './game';
import { BALANCE } from '../data/balance';
import { audio } from '../core/audio';
import { damageEnemy, heroDamage, spawnParticle, spawnProjectile, spawnShock, spawnText, strongestEnemy } from './world';
import { resolveForestMove } from '../data/forest';

/** Active skills, all effects are code-driven so no assets are needed. */
export function castSkill(g: Game, kind: string): void {
  const h = g.hero;
  const power = heroDamage(g, 1);
  switch (kind) {
    case 'whirl':
      g.whirlTimer = 1.5;
      g.whirlTick = 0;
      spawnShock(g, h.x, h.y, 120, '#f0d58a', 5, 0.6);
      spawnText(g, h.x, h.y - 56, 'TOURBILLON !', '#ffe58a', 19);
      break;
    case 'cry':
      h.buffs.cry = { time: 6, power: 0.6 };
      h.buffs.crySpeed = { time: 6, power: 0.25 };
      g.shield = Math.max(g.shield, h.maxHp * 0.1);
      g.shieldTimer = 6;
      spawnShock(g, h.x, h.y, 150, '#ffd166', 4, 0.6);
      spawnText(g, h.x, h.y - 56, 'CRI DE GUERRE !', '#ffd166', 19);
      audio.play('boss', { volume: 0.5 });
      break;
    case 'charge':
      g.dashTimer = 0.34;
      g.dashHit = true;
      g.dashX = h.dir * 620;
      g.dashY = 0;
      spawnShock(g, h.x, h.y, 70, '#f0d58a', 5, 0.4);
      break;
    case 'bulwark':
      g.shield = h.maxHp * 0.4;
      g.shieldTimer = 8;
      spawnShock(g, h.x, h.y, 90, '#9fe3ff', 5, 0.6);
      spawnText(g, h.x, h.y - 56, 'REMPART !', '#9fe3ff', 18);
      break;
    case 'volley': {
      const base = Math.atan2(-1, h.dir);
      for (let i = -3; i <= 3; i++) {
        const a = base + i * 0.14;
        spawnProjectile(g, h.x, h.y - 24, h.x + Math.cos(a) * 400, h.y + Math.sin(a) * 400, 720, power * 0.8, 'arrow', {
          color: '#f0e0b0',
          aoe: 0,
          pierce: 1,
        });
      }
      spawnShock(g, h.x, h.y, 60, '#f0d58a', 3, 0.3);
      break;
    }
    case 'rain':
      g.rainTimer = 2.5;
      g.rainTick = 0;
      spawnText(g, h.x, h.y - 56, 'PLUIE DE FLÈCHES !', '#e8dcc0', 18);
      break;
    case 'snipe': {
      const target = strongestEnemy(g, h.x, h.y, 520);
      const tx = target ? target.x : h.x + h.dir * 500;
      const ty = target ? target.y : h.y;
      spawnProjectile(g, h.x, h.y - 24, tx, ty, 1100, power * 3, 'bolt', {
        color: '#fff3c4',
        pierce: 99,
        aoe: 0,
      });
      spawnShock(g, h.x, h.y, 40, '#fff3c4', 3, 0.3);
      break;
    }
    case 'dash':
      g.dashTimer = 0.25;
      g.dashX = -h.dir * 700;
      g.dashY = 0;
      h.buffs.rate = { time: 5, power: 0.5 };
      spawnShock(g, h.x, h.y, 60, '#9fe3ff', 3, 0.35);
      break;
    case 'frostnova': {
      const near = g.spatial.query(h.x, h.y, 170);
      for (const e of near) {
        damageEnemy(g, e, power * 1.2, false, 'skill');
        e.slowT = 3.5;
        e.slowPct = 0.55;
      }
      spawnShock(g, h.x, h.y, 170, '#a9f0ff', 6, 0.6);
      spawnText(g, h.x, h.y - 56, 'NOVA DE GIVRE !', '#a9f0ff', 18);
      break;
    }
    case 'meteor': {
      // Find the densest cluster among nearby enemies.
      let bestX = h.x + h.dir * 160;
      let bestY = h.y;
      let bestScore = -1;
      const near = g.spatial.query(h.x, h.y, 420);
      for (const e of near) {
        const cluster = g.spatial.query(e.x, e.y, 90);
        const score = cluster.reduce((n, c) => n + (c.boss ? 5 : 1), 0);
        if (score > bestScore) {
          bestScore = score;
          bestX = e.x;
          bestY = e.y;
        }
      }
      spawnShock(g, bestX, bestY, 110, '#ff9d3f', 7, 0.5);
      for (const e of g.spatial.query(bestX, bestY, 110)) damageEnemy(g, e, power * 2.4, true, 'skill');
      for (let i = 0; i < 14; i++) {
        spawnParticle(g, bestX, bestY, (Math.random() - 0.5) * 240, -Math.random() * 200, '#ff9d3f', 'spark', 0.6, 5);
      }
      audio.play('explosion');
      g.shake = 9;
      break;
    }
    case 'storm': {
      let fromX = h.x;
      let fromY = h.y;
      const hit = new Set<number>();
      let cur = strongestEnemy(g, h.x, h.y, 420);
      for (let i = 0; i < 6 && cur; i++) {
        hit.add(cur.id);
        spawnShock(g, cur.x, cur.y, 26, '#c9b6ff', 3, 0.25);
        damageEnemy(g, cur, power * 1.15, false, 'skill');
        fromX = cur.x;
        fromY = cur.y;
        let next: typeof cur | null = null;
        let bd = 220;
        for (const e of g.spatial.query(fromX, fromY, 220)) {
          if (hit.has(e.id)) continue;
          const d = Math.hypot(e.x - fromX, e.y - fromY);
          if (d < bd) {
            bd = d;
            next = e;
          }
        }
        cur = next;
      }
      audio.play('skill', { pitch: 1.3 });
      break;
    }
    case 'blink': {
      const ax = g.input.axis();
      const dirX = Math.abs(ax.x) > 0.1 ? ax.x : h.dir;
      const dirY = Math.abs(ax.y) > 0.1 ? ax.y : 0;
      const len = Math.hypot(dirX, dirY) || 1;
      const prevX = h.x;
      const prevY = h.y;
      const landed = resolveForestMove(
        Math.max(50, Math.min(g.worldSize - 50, h.x + (dirX / len) * 220)),
        Math.max(50, Math.min(g.worldSize - 40, h.y + (dirY / len) * 220)),
        prevX,
        prevY,
        { worldSize: g.worldSize, keepX: g.keepX, keepY: g.keepY, dungeon: g.save.dungeon },
        12,
      );
      h.x = landed.x;
      h.y = landed.y;
      h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.25);
      spawnShock(g, h.x, h.y, 80, '#9fe3ff', 4, 0.4);
      for (let i = 0; i < 8; i++) {
        spawnParticle(g, h.x, h.y - 20, (Math.random() - 0.5) * 140, (Math.random() - 0.5) * 100, '#9fe3ff', 'star', 0.5, 3);
      }
      break;
    }
    default:
      break;
  }
  g.shake = Math.max(g.shake, 2);
  void BALANCE;
}

/** Continuous skill effects, called each frame from the game loop. */
export function updateSkillEffects(g: Game, dt: number): void {
  if (g.whirlTimer > 0) {
    g.whirlTimer -= dt;
    g.whirlTick -= dt;
    if (g.whirlTick <= 0) {
      g.whirlTick = 0.2;
      const near = g.spatial.query(g.hero.x, g.hero.y, 96);
      for (const e of near) damageEnemy(g, e, g.hero.damage * 0.42, false, 'skill');
      spawnShock(g, g.hero.x, g.hero.y, 96, '#f0d58a', 2, 0.2);
      audio.play('hit', { volume: 0.25, pitch: 1.5 });
    }
  }
  if (g.rainTimer > 0) {
    g.rainTimer -= dt;
    g.rainTick -= dt;
    if (g.rainTick <= 0) {
      g.rainTick = 0.14;
      const near = g.spatial.query(g.hero.x, g.hero.y, 260);
      if (near.length) {
        const target = near[Math.floor(Math.random() * near.length)];
        damageEnemy(g, target, g.hero.damage * 0.5, false, 'skill');
        spawnParticle(g, target.x, target.y - 60, 0, 120, '#f0e0b0', 'spark', 0.3, 3, 0);
      }
    }
  }
  for (const s of g.skillFx) s.time += dt;
  g.skillFx = g.skillFx.filter((s) => s.time < s.max);
}

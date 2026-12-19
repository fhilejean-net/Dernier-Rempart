import type { Coin, Enemy, FloatText, Particle, Projectile, Shockwave, SlotRuntime, Soldier } from '../types';
import type { Game } from './game';
import { BUILDINGS, SOLDIER_ENGAGE_RADIUS, buildingStats } from '../data/buildings';
import { ENEMIES } from '../data/enemies';
import { approachLanes, gateRadius, laneBridge } from '../data/lanes';
import { assistGateDirection, resolveBaileyMove } from '../data/bailey';
import { resolveForestMove } from '../data/forest';
import { ENEMY_INSET, SPAWN_BOOST_LEAD, offscreenSpeedBoost, terrainHalfExtent } from '../data/spawn-visibility';
import { CHAPTERS } from '../data/chapters';
import { laneClamp, laneTarget } from './lane-follow';
import {
  BOSS_ATTACK_INTERVAL,
  BOSS_CONE_HALF_ANGLE,
  BOSS_CONE_LENGTH,
  BOSS_TELEGRAPH_SECONDS,
  BOSS_VULNERABLE_MULT,
  BOSS_VULNERABLE_SECONDS,
  bossPhaseFor,
  telegraphHits,
} from './boss';
import { audio } from '../core/audio';
import { clamp, BALANCE, donjonFootprint } from '../data/balance';
import { nearestGateInsidePoint, outsideBailey, resolveBailey, type BaileyWorld } from '../data/bailey';
import { pitClamp } from '../data/pit';

// ————————————————————————————————————————————————
// Effect helpers
// ————————————————————————————————————————————————

export function spawnParticle(
  g: Game,
  x: number,
  y: number,
  vx: number,
  vy: number,
  color: string,
  kind: Particle['kind'],
  life: number,
  size: number,
  grav = 220,
): void {
  if (g.reducedFx && g.particles.length > 90) return;
  const p = g.poolParticles.pop() ?? ({} as Particle);
  Object.assign(p, {
    alive: true,
    x,
    y,
    vx,
    vy,
    life,
    maxLife: life,
    size,
    color,
    kind,
    rot: Math.random() * Math.PI * 2,
    vr: (Math.random() - 0.5) * 8,
    grav,
  } as Particle);
  g.particles.push(p);
}

export function spawnText(g: Game, x: number, y: number, text: string, color: string, size = 16): void {
  if (g.texts.length > 70) return;
  const t = g.texts.find((it) => !it.alive) ?? ({} as FloatText);
  Object.assign(t, {
    alive: true,
    x,
    y,
    vy: 44,
    life: 0.9,
    maxLife: 0.9,
    text,
    color,
    size,
  } as FloatText);
  if (!g.texts.includes(t)) g.texts.push(t);
}

export function spawnShock(g: Game, x: number, y: number, maxR: number, color: string, width = 4, life = 0.45): void {
  if (g.shocks.length > 24) return;
  const s = g.shocks.find((it) => !it.alive) ?? ({} as Shockwave);
  Object.assign(s, { alive: true, x, y, r: 8, maxR, life, maxLife: life, color, width } as Shockwave);
  if (!g.shocks.includes(s)) g.shocks.push(s);
}

export function spawnProjectile(
  g: Game,
  x: number,
  y: number,
  tx: number,
  ty: number,
  speed: number,
  damage: number,
  kind: Projectile['kind'],
  opts: Partial<Projectile> = {},
): void {
  const angle = Math.atan2(ty - y, tx - x);
  const p = g.poolProjectiles.pop() ?? ({} as Projectile);
  Object.assign(p, {
    alive: true,
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    damage,
    radius: 5,
    life: 3,
    friendly: true,
    kind,
    aoe: 0,
    targetId: -1,
    color: '#ffe58a',
    slow: 0,
    burn: 0,
    pierce: 0,
    tx,
    ty,
    homing: false,
    ...opts,
  } as Projectile);
  g.projectiles.push(p);
}

function spawnCoin(g: Game, x: number, y: number, value: number, vx: number, vy: number, big = false): void {
  if (g.coins.length > 420) return;
  const c = g.poolCoins.pop() ?? ({} as Coin);
  // Enemies can die just outside the village, and the king now walks out to
  // meet them. Keep drops inside the same terrain box the hero can reach;
  // clamping to `worldSize` used to strand every coin 200 units behind him.
  const bound = terrainHalfExtent(gateRadius(g.worldSize, g.save.dungeon)) - ENEMY_INSET - 2;
  x = clamp(x, g.keepX - bound, g.keepX + bound);
  y = clamp(y, g.keepY - bound, g.keepY + bound);
  Object.assign(c, {
    alive: true,
    x,
    y,
    vx,
    vy,
    value,
    life: 0,
    grounded: false,
    big,
    spin: Math.random() * 6,
  } as Coin);
  g.coins.push(c);
}

/**
 * Ambient loot must be collectable at once. A burst coin pops up, lands up to
 * ~2.5 s later and only then drifts home, which left three-second holes with
 * nothing positive happening in the middle of a wave. The drip coin is laid
 * at rest next to the king, inside the base magnet, and picked up immediately.
 */
export function spawnAmbientCoin(g: Game, x: number, y: number, value: number): void {
  const before = g.coins.length;
  spawnCoin(g, x, y, value, 0, 0, false);
  if (g.coins.length === before) return;
  const c = g.coins[g.coins.length - 1];
  c.grounded = true;
  c.vy = 0;
}

export function spawnCoinBurst(g: Game, x: number, y: number, totalValue: number, pieces: number): void {
  const count = Math.max(1, Math.min(16, pieces));
  const each = Math.max(0.5, totalValue / count);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 130;
    spawnCoin(g, x, y - 12, each * (0.8 + Math.random() * 0.4), Math.cos(a) * sp, Math.sin(a) * sp - 80, each > 10);
  }
}

// ————————————————————————————————————————————————
// Frame update
// ————————————————————————————————————————————————

export function updateWorld(g: Game, dt: number): void {
  updateHero(g, dt);
  updateBuildings(g, dt);
  updateEnemies(g, dt);
  updateSoldiers(g, dt);
  updateProjectiles(g, dt);
  updateCoins(g, dt);
}

function heroBuff(g: Game, key: string): number {
  const b = g.hero.buffs[key];
  return b ? b.power : 0;
}

function addHeroBuff(g: Game, key: string, time: number, power: number): void {
  g.hero.buffs[key] = { time, power };
}

function baileyOf(g: Game): BaileyWorld {
  return { worldSize: g.worldSize, keepX: g.keepX, keepY: g.keepY, dungeon: g.save.dungeon };
}

export function updateHero(g: Game, dt: number): void {
  const h = g.hero;
  for (const k of Object.keys(h.buffs)) {
    h.buffs[k].time -= dt;
    if (h.buffs[k].time <= 0) delete h.buffs[k];
  }
  for (const k of Object.keys(h.skillCd)) {
    h.skillCd[k] = Math.max(0, h.skillCd[k] - dt);
  }
  h.anim = Math.max(0, h.anim - dt);
  h.hitFlash = Math.max(0, h.hitFlash - dt);

  if (g.downTimer > 0) {
    g.downTimer -= dt;
    if (g.downTimer <= 0) g.reviveHero();
    return;
  }

  // A1 — the doorway is narrower than a thumb is precise. When the player
  // holds a direction through the wall, bend it towards the nearest gate axis;
  // after 0.6 s without progress the pull becomes strong. This is only a
  // steering aid: speed, collision and the visible gap are unchanged.
  const bailey = baileyOf(g);
  const rawAxis = g.input.axis();
  const assist = assistGateDirection(h.x, h.y, rawAxis.x, rawAxis.y, bailey, g.gateBlocked ?? 0);
  const axis = assist.active ? { x: assist.x, y: assist.y } : rawAxis;
  const moving = Math.abs(axis.x) > 0.06 || Math.abs(axis.y) > 0.06;
  h.moving = moving;
  // Frenzy also moves faster: at 25 kills the king becomes a storm, which is
  // what makes staying in the horde instead of kiting worth doing.
  const speedMult =
    (1 + g.buffPower('speed') + heroBuff(g, 'speed') + 0.06 * g.cardPower('speed')) *
    (g.frenzy > 0 ? 1.18 : 1);
  const targetVx = axis.x * h.speed * speedMult;
  const targetVy = axis.y * h.speed * speedMult;
  // Short acceleration, quicker stop: the king has weight, but the stick
  // still answers on the same frame. Instant velocity felt like a cursor;
  // a long glide would make dodging and building circles feel drunk.
  const blend = 1 - Math.exp(-dt * (moving ? 17 : 13));
  h.vx += (targetVx - h.vx) * blend;
  h.vy += (targetVy - h.vy) * blend;
  let vx = h.vx;
  let vy = h.vy;
  if (g.dashTimer > 0) {
    g.dashTimer -= dt;
    vx += g.dashX;
    vy += g.dashY;
    if (g.dashTimer <= 0) g.dashHit = false;
  }
  // G — the bailey is solid: the king leaves through a gate, never through
  // the palisade. The previous point tells which side of the wall he is on,
  // so a fast dash cannot tunnel across it.
  const prevX = h.x;
  const prevY = h.y;
  // A2 — the terrain, not the village square, is the walkable box. The roads
  // start outside `worldSize`; a king who walks out to meet the scouts must
  // not stop at a map corner 200 units short of them.
  const walkable = terrainHalfExtent(gateRadius(g.worldSize, g.save.dungeon)) - ENEMY_INSET;
  const throughGate = resolveBaileyMove(
    clamp(h.x + vx * dt, g.keepX - walkable, g.keepX + walkable),
    clamp(h.y + vy * dt, g.keepY - walkable, g.keepY + walkable),
    prevX,
    prevY,
    bailey,
    12,
  );
  // The tree line closes the field: the king may follow a road through the
  // forest, never cut between the trunks.
  const next = resolveForestMove(throughGate.x, throughGate.y, prevX, prevY, bailey, 12);
  // The Donjon's terrace is a solid plinth: without this, the king walked into
  // the seven-unit platform and his legs disappeared under the stone.
  const keepClear = donjonFootprint(g.save.dungeon) / 2 + 12;
  const kdx = next.x - g.keepX;
  const kdy = next.y - g.keepY;
  const kd = Math.hypot(kdx, kdy);
  if (kd < keepClear) {
    const kux = kd > 0.001 ? kdx / kd : 1;
    const kuy = kd > 0.001 ? kdy / kd : 0;
    next.x = g.keepX + kux * keepClear;
    next.y = g.keepY + kuy * keepClear;
  }
  h.x = next.x;
  h.y = next.y;
  // A1 — how long the king has been pushing without actually moving. The
  // gate assist uses it to escalate from a nudge to a real guide.
  // Only progress *through the wall* counts: a hero sliding toward the door
  // is still blocked, and the assist must keep its strong pull. Walking
  // parallel to the stones is not a blocked step.
  const rl = Math.max(0.001, Math.hypot(prevX - g.keepX, prevY - g.keepY));
  const ux = (prevX - g.keepX) / rl;
  const uy = (prevY - g.keepY) / rl;
  const wantedRadial = vx * dt * ux + vy * dt * uy;
  const gotRadial = (h.x - prevX) * ux + (h.y - prevY) * uy;
  if (moving && Math.abs(wantedRadial) > 0.4 && Math.abs(gotRadial) < Math.abs(wantedRadial) * 0.35) {
    g.gateBlocked = Math.min(2, (g.gateBlocked ?? 0) + dt);
  } else {
    g.gateBlocked = 0;
  }
  if (moving && (Math.abs(vx) + Math.abs(vy)) > 1) {
    h.facing = Math.atan2(vx, vy);
  } else if (Math.abs(axis.x) > 0.06) {
    h.facing = Math.atan2(axis.x, 0.001);
  }
  if (Math.abs(axis.x) > 0.06) h.dir = axis.x > 0 ? 1 : -1;
  // Hoof dust while galloping: cheap, big readability win at the game camera.
  if (moving) {
    g.dustTimer = (g.dustTimer ?? 0) + dt;
    if (g.dustTimer > 0.09) {
      g.dustTimer = 0;
      spawnParticle(g, h.x - Math.sin(h.facing) * 18, h.y - Math.cos(h.facing) * 18, (Math.random() - 0.5) * 24, -8 - Math.random() * 12, '#e8d9b6', 'dust', 0.42, 4, -30);
    }
  }
  if (moving) {
    h.anim = Math.max(h.anim, 0.001);
    g.tutorialMovement();
  }
  // Only offensive dashes (the charge skill) deal contact damage. A dodge
  // must never melt a pack just because the hero passed through it.
  if (g.dashTimer > 0 && g.dashHit) {
    const nearby: Enemy[] = [];
    g.spatial.query(h.x, h.y, 48, nearby);
    for (const e of nearby) damageEnemy(g, e, h.damage * 1.6, false, 'skill');
  }

  const aura = g.cardPower('aura');
  if (aura > 0) {
    g.auraTimer -= dt;
    if (g.auraTimer <= 0) {
      g.auraTimer = 0.55;
      const near = g.spatial.query(h.x, h.y, 92);
      for (const e of near) damageEnemy(g, e, h.damage * 0.16 * aura, false, 'skill');
      spawnShock(g, h.x, h.y, 88, '#c78bff', 2, 0.3);
    }
  }

  // Regen and environmental healing.
  const regen = h.regen + 1.2 * g.cardPower('regen');
  if (h.hp > 0 && h.hp < h.maxHp) h.hp = Math.min(h.maxHp, h.hp + regen * dt);
  // Ward cards rebuild a shield on their own clock. The shield is real: the
  // same pool `damageHero` drains, so it absorbs enemy blows.
  const ward = g.cardPower('ward');
  if (ward > 0 && h.hp > 0 && g.shield <= 0 && g.shieldTimer <= 0) {
    g.shield = 45 * ward;
    g.shieldTimer = 12;
    spawnShock(g, h.x, h.y, 46, '#9fe3ff', 2, 0.3);
  }
  if (g.downTimer > 0) return;
  if (h.hp <= 0) {
    g.downHero();
    return;
  }

  // Auto attack.
  h.attackCd -= dt;
  if (h.attackCd > 0) return;
  const range = h.range * (1 + 0.12 * g.cardPower('range'));
  const candidates = g.spatial.query(h.x, h.y, range);
  if (!candidates.length) return;
  let closest: Enemy | null = null;
  let bestDist = Infinity;
  for (const e of candidates) {
    const d = (e.x - h.x) ** 2 + (e.y - h.y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      closest = e;
    }
  }
  if (!closest) return;
  const rate = h.rate * (1 + heroBuff(g, 'rate')) * (1 + 0.18 * g.cardPower('rate')) * (g.frenzy > 0 ? 1.45 : 1);
  h.attackCd = 1 / Math.max(0.2, rate);
  h.anim = 0.22;
  h.swing += 1;
  if (g.derived.id === 'knight') {
    // Melee arc hits up to 3 nearby enemies.
    const hits = candidates.sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y)).slice(0, 3);
    for (const e of hits) hitByHero(g, e, 1);
    spawnShock(g, h.x + (closest.x - h.x) * 0.5, h.y + (closest.y - h.y) * 0.5, 52, '#f0d58a', 3, 0.24);
    audio.play('hit', { pitch: 1 + Math.random() * 0.2 });
  } else if (g.derived.id === 'archer') {
    spawnProjectile(g, h.x, h.y - 22, closest.x, closest.y, 620, heroDamage(g), 'arrow', {
      friendly: true,
      targetId: closest.id,
      homing: true,
      color: '#f0e0b0',
    });
    audio.play('shoot', { pitch: 1 + Math.random() * 0.15 });
  } else {
    spawnProjectile(g, h.x, h.y - 24, closest.x, closest.y, 380, heroDamage(g), 'magic', {
      friendly: true,
      targetId: closest.id,
      homing: true,
      aoe: g.hero.range > 0 ? 52 + (g.derived.areaMult - 1) * 20 : 0,
      color: '#a9ecff',
    });
    audio.play('shoot', { pitch: 0.8 });
  }
  if (g.tutorialStep === 2 && g.combo > 0) g.tutorialCoin();
}

/** Crit chance and multiplier, including the Hawk Eye cards. */
function critProfile(g: Game): { chance: number; damage: number } {
  const stacks = g.cardPower('crit');
  return {
    chance: Math.min(0.9, g.hero.crit + 0.1 * stacks),
    damage: g.derived.critDamage + 0.25 * stacks,
  };
}

export function heroDamage(g: Game, mult = 1): number {
  let dmg = g.hero.damage * mult * (1 + g.buffPower('damage') + heroBuff(g, 'damage')) * (1 + 0.25 * g.cardPower('damage')) * g.derived.skillDamage;
  const crit = critProfile(g);
  if (Math.random() < crit.chance) dmg *= crit.damage;
  return dmg;
}

function hitByHero(g: Game, e: Enemy, mult: number): void {
  let dmg = g.hero.damage * mult * (1 + g.buffPower('damage') + heroBuff(g, 'damage')) * (1 + 0.25 * g.cardPower('damage'));
  const crit = critProfile(g);
  const isCrit = Math.random() < crit.chance;
  if (isCrit) dmg *= crit.damage;
  const execution = g.cardPower('execution');
  if (execution > 0 && e.hp < e.maxHp * 0.4) dmg *= 1 + 0.35 * execution;
  if (e.boss) dmg *= g.derived.bossMult;
  // A real shove: the enemy is pushed off its line, which buys the player a
  // step and makes each sword hit read as weight instead of a damage tick.
  const dx = e.x - g.hero.x;
  const dy = e.y - g.hero.y;
  const d = Math.hypot(dx, dy) || 1;
  const push = e.boss ? 18 : e.def.behavior === 'tank' ? 34 : 64;
  e.kbx += (dx / d) * push;
  e.kby += (dy / d) * push;
  damageEnemy(g, e, dmg, isCrit, 'hero');
  // Loot bursts out of the enemy on impact: the ad's constant micro-reward,
  // and the reason the purse never sits still while the player is fighting.
  if (Math.random() < 0.52) spawnCoinBurst(g, e.x, e.y, 1.2 + g.wave * 0.18, 1);
  const chains = g.cardPower('lightning');
  if (chains > 0) {
    const near = g.spatial.query(e.x, e.y, 96).filter((o) => o !== e && o.alive);
    for (const other of near.slice(0, 2)) {
      spawnShock(g, other.x, other.y, 26, '#a9ecff', 2, 0.18);
      damageEnemy(g, other, dmg * 0.55, false, 'skill');
    }
  }
}

export function damageEnemy(g: Game, e: Enemy, dmg: number, crit: boolean, source: 'hero' | 'tower' | 'soldier' | 'skill'): void {
  if (!e.alive) return;
  let final = Math.max(1, Math.round(dmg));
  // G3 — a boss that just committed to a heavy attack is exposed.
  if ((e.vulnerable ?? 0) > 0) final = Math.round(final * BOSS_VULNERABLE_MULT);
  // Wide Blow: the direct hit splashes onto close bodies. The splash is a
  // 'skill' hit, so it cannot splash again (no recursion storm).
  const cleave = g.cardPower('cleave');
  if (source === 'hero' && cleave > 0 && !e.pit) {
    const splash = g.spatial.query(e.x, e.y, 84).filter((other) => other !== e && other.alive).slice(0, cleave);
    for (const other of splash) {
      spawnShock(g, other.x, other.y, 22, '#ffd8a8', 2, 0.16);
      damageEnemy(g, other, final * 0.35, false, 'skill');
    }
  }
  // Frost Breath: the hero's own hits chill the target.
  if (source === 'hero') {
    const frost = g.cardPower('frost');
    if (frost > 0) {
      e.slowPct = Math.max(e.slowPct, Math.min(0.55, 0.25 + 0.05 * (frost - 1)));
      e.slowT = Math.max(e.slowT, 2);
    }
    // Bloodthirst heals on real damage dealt, so a huge crit is a real heal.
    const steal = g.cardPower('lifesteal');
    if (steal > 0 && g.hero.hp > 0) {
      g.hero.hp = Math.min(g.hero.maxHp, g.hero.hp + final * 0.03 * steal);
    }
  }
  e.hp -= final;
  e.hitFlash = 0.16;
  g.doDamage(final, e.x, e.y - e.radius - 6, crit, source === 'hero' ? '#fff3c4' : source === 'tower' ? '#ffd8a8' : '#cdefff');
  if (crit) audio.play('crit', { volume: 0.55 });
  if (source === 'hero' && !g.reducedFx) {
    const sparks = crit ? 7 : 3;
    for (let i = 0; i < sparks; i++) {
      spawnParticle(g, e.x, e.y - 16, (Math.random() - 0.5) * 170, -40 - Math.random() * 110, crit ? '#ffe08a' : '#f2d6a2', 'spark', 0.28, 2.6, 120);
    }
  }
  if (e.hp <= 0) {
    g.killEnemy(e);
    if (g.tutorialStep === 3) g.tutorialKill();
  }
}

export function damageBuilding(g: Game, slot: SlotRuntime, dmg: number): void {
  const b = slot.building;
  if (!b || b.hp <= 0) return;
  b.hp -= dmg;
  b.flash = 0.2;
  if (b.hp <= 0) {
    b.hp = 0;
    spawnText(g, slot.x, slot.y - 44, 'Détruit !', '#ff9b8a', 17);
    for (let i = 0; i < 12; i++) {
      spawnParticle(g, slot.x, slot.y - 12, (Math.random() - 0.5) * 160, -Math.random() * 140, '#9a8a72', 'dust', 0.7, 4);
    }
    g.shake = Math.max(g.shake, 6);
    audio.play('stone');
  }
}

/**
 * Smoke, flames and the occasional ember from a damaged building: the visible
 * part of the damage states, driven by the same hp the renderer reads.
 */
export function smokeDamagedBuildings(g: Game, dt: number): void {
  if (g.reducedFx) return;
  g.smokeTimer = (g.smokeTimer ?? 0) - dt;
  if (g.smokeTimer > 0) return;
  g.smokeTimer = 0.22;
  let emitters = 0;
  for (const slot of g.slots) {
    const b = slot.building;
    if (!b || b.hp <= 0) continue;
    const ratio = b.maxHp > 0 ? b.hp / b.maxHp : 1;
    if (ratio >= 0.75) continue;
    if (emitters >= 10) break;
    emitters += 1;
    const critical = ratio < 0.4;
    // Grey column first; flames lick the roof once the building is critical.
    spawnParticle(g, slot.x + (Math.random() - 0.5) * 26, slot.y - 6, (Math.random() - 0.5) * 16, -22 - Math.random() * 26, critical ? '#3a3630' : '#8d877c', 'smoke', 1.1 + Math.random() * 0.7, 8 + Math.random() * 7, -14);
    if (critical && Math.random() < 0.85) {
      spawnParticle(g, slot.x + (Math.random() - 0.5) * 30, slot.y - 4, (Math.random() - 0.5) * 26, -50 - Math.random() * 60, Math.random() < 0.5 ? '#ffb347' : '#ff7a2f', 'spark', 0.4 + Math.random() * 0.3, 5 + Math.random() * 4, 60);
    }
  }
}

export function damageDonjon(g: Game, dmg: number): void {
  // The keep cannot be hurt at all before wave 4. Clamping it at 1 HP kept it
  // alive but showed a terrifying "1 / 1200" and let wave 1 stall forever.
  if (g.wave < 4) return;
  g.donjonHp -= dmg;
  g.shake = Math.max(g.shake, Math.min(10, 2 + dmg / 30));
  if (g.donjonHp <= 0) {
    g.donjonHp = 0;
    g.defeat();
  }
}

export function damageHero(g: Game, dmg: number): void {
  const h = g.hero;
  if (h.hp <= 0 || g.downTimer > 0) return;
  // Dodge i-frames: the roll is a real defensive option, not just a dash.
  if (g.invuln > 0) return;
  // Stone Skin: a flat cut on every blow, before the shield absorbs it.
  const armor = g.cardPower('armor');
  let remaining = armor > 0 ? dmg * Math.max(0.4, 1 - 0.08 * armor) : dmg;
  if (g.shield > 0) {
    const absorbed = Math.min(g.shield, remaining);
    g.shield -= absorbed;
    remaining -= absorbed;
    if (absorbed > 0) spawnText(g, h.x, h.y - 48, `-${Math.round(absorbed)}`, '#9fe3ff', 13);
  }
  if (remaining <= 0) return;
  // Iron Thorns: the pack that jumps the king takes a share of his attack.
  const thorns = g.cardPower('thorns');
  if (thorns > 0) {
    const near = g.spatial.query(h.x, h.y, 118);
    for (const enemy of near) damageEnemy(g, enemy, h.damage * 0.2 * thorns, false, 'skill');
  }
  h.hp -= remaining;
  h.hitFlash = 0.25;
  g.shake = Math.max(g.shake, 3);
  spawnText(g, h.x + 8, h.y - 44, `-${Math.round(remaining)}`, '#ff9b8a', 14);
  if (h.hp <= 0) {
    h.hp = 0;
    g.downHero();
  }
}

function updateBuildings(g: Game, dt: number): void {
  smokeDamagedBuildings(g, dt);
  for (let i = 0; i < g.slots.length; i++) {
    const slot = g.slots[i];
    const b = slot.building;
    if (!b || b.hp <= 0) continue;
    b.flash = Math.max(0, b.flash - dt * 3);
    // C2 — between waves the villagers put the camp back up: the hp climbs and
    // hammer sparks fly from the walls, so the repair is visible, not implicit.
    if (g.phase !== 'wave' && b.hp < b.maxHp) {
      b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.055 * dt);
      b.repairTimer = (b.repairTimer ?? 0) + dt;
      if (b.repairTimer >= 0.42) {
        b.repairTimer = 0;
        spawnParticle(g, slot.x + (Math.random() - 0.5) * 34, slot.y - 6, (Math.random() - 0.5) * 70, -40 - Math.random() * 50, Math.random() < 0.5 ? '#ffe08a' : '#ffcf6b', 'spark', 0.3, 2.6, 140);
      }
    }
    // C1 — critical and ruined buildings burn and smoke. Pooled particles
    // only (same system as blood and dust), never a texture or a new draw call.
    const burnRatio = b.maxHp > 0 ? b.hp / b.maxHp : 1;
    if (burnRatio < 0.4) {
      b.fxTimer = (b.fxTimer ?? 0) + dt;
      if (b.fxTimer >= 0.22) {
        b.fxTimer = 0;
        const fx = slot.x + (Math.random() - 0.5) * 20;
        const fz = slot.y + (Math.random() - 0.5) * 20;
        spawnParticle(g, fx, fz, (Math.random() - 0.5) * 8, -16, '#ff9c42', 'spark', 0.75, 8, -30);
        spawnParticle(g, fx + 4, fz - 3, (Math.random() - 0.5) * 12, -26, '#3a3630', 'smoke', 1.8, 15, -55);
      }
    }
    const def = BUILDINGS[b.type];
    const st = buildingStats(b.type, b.tier, b.branch);
    // production piles
    if (st.production > 0) {
      b.prodTimer += dt;
      const interval = b.type === 'mine' ? 11 : 13;
      if (b.prodTimer >= interval) {
        b.prodTimer = 0;
        const value = (st.production / 60) * interval * g.derived.productionMult;
        const a = Math.random() * Math.PI * 2;
        spawnCoin(g, slot.x + Math.cos(a) * 16, slot.y + Math.sin(a) * 10, Math.max(1, value), (Math.random() - 0.5) * 30, -60, true);
      }
    }
    if (def.cat === 'defense' && st.damage > 0) {
      if (b.type === 'barracks') {
        maintainSoldiers(g, i, slot, dt);
        continue;
      }
      b.cooldown -= dt;
      if (b.type === 'trap') {
        if (b.cooldown > 0) continue;
        const nearby = g.spatial.query(slot.x, slot.y, st.range + 24);
        if (nearby.length >= 1) {
          b.cooldown = 1 / Math.max(0.05, st.rate);
          for (const e of nearby) {
            damageEnemy(g, e, st.damage * g.derived.skillDamage, false, 'tower');
            if (b.tier >= 3) {
              e.burnT = Math.max(e.burnT, 2);
              e.burnDps = st.damage * 0.15;
            }
          }
          spawnShock(g, slot.x, slot.y, st.aoe, b.type === 'trap' && b.tier >= 3 ? '#ff9d3f' : '#d8c9a8', 3, 0.4);
          audio.play('stone', { volume: 0.5 });
        }
        continue;
      }
      if (b.cooldown > 0) continue;
      const targets = g.spatial.query(slot.x, slot.y, st.range);
      if (!targets.length) continue;
      let target = targets[0];
      let bestScore = -Infinity;
      for (const e of targets) {
        const score = e.hp + (e.boss ? 1e9 : 0);
        if (score > bestScore) {
          bestScore = score;
          target = e;
        }
      }
      b.cooldown = 1 / Math.max(0.05, st.rate);
      b.flash = 0.18;
      const isMage = b.type === 'mage';
      const kind: Projectile['kind'] = isMage ? (b.branch === 1 ? 'frost' : 'magic') : b.type === 'siege' ? 'stone' : 'arrow';
      spawnProjectile(g, slot.x, slot.y - 46, target.x, target.y, isMage ? 420 : 520, st.damage * g.derived.skillDamage, kind, {
        targetId: target.id,
        homing: true,
        aoe: st.aoe * (1 + (g.derived.areaMult - 1)),
        color: isMage ? (b.branch === 1 ? '#a9f0ff' : '#c9b6ff') : '#ffe0a8',
        slow: isMage && b.branch === 1 ? 0.45 : 0,
        burn: b.type === 'archers' && b.branch === 1 ? 0.2 : 0,
      });
      if (!isMage) audio.play(b.type === 'siege' ? 'stone' : 'shoot', { volume: 0.35, pitch: 1.4 });
    }
  }
}

function maintainSoldiers(g: Game, slotIndex: number, slot: SlotRuntime, dt: number): void {
  const b = slot.building;
  if (!b) return;
  const st = buildingStats(b.type, b.tier, b.branch);
  const alive = g.soldiers.filter((s) => s.alive && s.slotId === slotIndex);
  for (let i = alive.length; i < st.soldiers; i++) {
    if (g.soldiers.filter((s) => s.alive).length > 40) break;
    const s = g.soldiers.find((it) => !it.alive);
    const soldier: Soldier = s ?? ({} as Soldier);
    Object.assign(soldier, {
      alive: true,
      x: slot.x + (Math.random() - 0.5) * 34,
      y: slot.y + 16 + Math.random() * 12,
      hp: st.soldierHp,
      maxHp: st.soldierHp,
      damage: st.soldierDamage * g.derived.skillDamage,
      attackCd: 0,
      slotId: slotIndex,
      targetId: -1,
      anim: Math.random() * 4,
      returning: 0,
    } as Soldier);
    if (!g.soldiers.includes(soldier)) g.soldiers.push(soldier);
    audio.play('soldier', { volume: 0.3 });
  }
  void dt;
}

function updateSoldiers(g: Game, dt: number): void {
  for (const s of g.soldiers) {
    if (!s.alive) continue;
    s.anim += dt;
    if (s.returning > 0) {
      s.returning -= dt;
      if (s.returning <= 0) {
        s.hp = s.maxHp;
        const slot = g.slots[s.slotId];
        if (slot) {
          s.x = slot.x;
          s.y = slot.y + 20;
        }
      }
      continue;
    }
    if (s.hp <= 0) {
      s.returning = 5;
      spawnParticle(g, s.x, s.y, 0, -50, '#c9c2b0', 'dust', 0.5, 4);
      continue;
    }
    const enemies = g.spatial.query(s.x, s.y, SOLDIER_ENGAGE_RADIUS);
    if (!enemies.length) {
      const slot = g.slots[s.slotId];
      if (slot) {
        const dx = slot.x + 10 - s.x;
        const dy = slot.y + 20 - s.y;
        const d = Math.hypot(dx, dy);
        if (d > 26) {
          s.x += (dx / d) * 55 * dt;
          s.y += (dy / d) * 55 * dt;
        }
      }
      continue;
    }
    let target: Enemy = enemies[0];
    let best = Infinity;
    for (const e of enemies) {
      const d = (e.x - s.x) ** 2 + (e.y - s.y) ** 2;
      if (d < best) {
        best = d;
        target = e;
      }
    }
    const dx = target.x - s.x;
    const dy = target.y - s.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist > 30) {
      s.x += (dx / dist) * 92 * dt;
      s.y += (dy / dist) * 92 * dt;
    } else {
      s.attackCd -= dt;
      if (s.attackCd <= 0) {
        s.attackCd = 0.8;
        damageEnemy(g, target, s.damage, false, 'soldier');
        audio.play('hit', { volume: 0.3, pitch: 1.5 });
      }
    }
  }
}

function updateEnemies(g: Game, dt: number): void {
  const hero = g.hero;
  const donjonX = g.keepX;
  const donjonY = g.keepY;
  const lanes = approachLanes(g.worldSize, g.keepX, g.keepY, g.save.dungeon);
  const baileyWorld = baileyOf(g);
  // I2 — the walkable box is the terrain, not the village. The roads start at
  // the spawn ring, ~2 400 u from the keep; clamping to the village edge
  // (`-60 … worldSize + 60`, ~1 660 u) teleported every spawn onto the map's
  // corner on the first update, i.e. inside the frame on a wide screen. The
  // grass and the roads now reach the ring, so the bounds follow them.
  const half = terrainHalfExtent(gateRadius(g.worldSize, g.save.dungeon)) - ENEMY_INSET;
  const minX = g.keepX - half;
  const maxX = g.keepX + half;
  const minY = g.keepY - half;
  const maxY = g.keepY + half;
  for (const e of g.enemies) {
    if (!e.alive) continue;
    const prevX = e.x;
    const prevY = e.y;
    if (e.spawnT !== undefined && e.spawnT > 0) e.spawnT = Math.max(0, e.spawnT - dt);
    e.anim += dt;
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.attackFlash = Math.max(0, e.attackFlash - dt);
    if (e.burnT > 0) {
      e.burnT -= dt;
      e.hp -= e.burnDps * dt;
      if (Math.random() < dt * 5) spawnParticle(g, e.x, e.y - 12, (Math.random() - 0.5) * 30, -40, '#ff9d3f', 'spark', 0.3, 3);
      if (e.hp <= 0) {
        g.killEnemy(e);
        continue;
      }
    }
    if (e.slowT > 0) e.slowT -= dt;
    else e.slowPct = 0;
    // E7: pit fighters belong to the arena, not to the invasion roads. They
    // steer straight at the hero and are clamped inside the ellipse, so no
    // enemy can ever leave the pit.
    if (e.pit) {
      const zone = g.zones.pit;
      // Fighters enter through the gate: while they are still outside, they
      // walk to the arena centre instead of cutting across the palisade.
      if ((e.pitEnter ?? 0) > 0) {
        e.pitEnter = Math.max(0, (e.pitEnter ?? 0) - dt);
        const gx = zone.x - e.x;
        const gy = zone.y - e.y;
        const gd = Math.hypot(gx, gy) || 1;
        const speed = e.speed * (1 - e.slowPct);
        e.x += (gx / gd) * speed * dt;
        e.y += (gy / gd) * speed * dt;
        e.facing = Math.atan2(gx, gy);
        e.dir = gx >= 0 ? 1 : -1;
        e.targetSlot = -1;
        if ((e.pitEnter ?? 0) <= 0) {
          // At the portal corners the arena ellipse is narrower than the
          // opening: finish the walk-in instead of letting the clamp snap the
          // fighter sideways through the palisade on the next frame.
          const inner = pitClamp(zone, g.keepX, g.keepY, e.x, e.y, 0.9);
          if (Math.hypot(inner.x - e.x, inner.y - e.y) > 0.5) e.pitEnter = dt;
        }
        continue;
      }
      const hx = g.hero.x - e.x;
      const hy = g.hero.y - e.y;
      const hd = Math.hypot(hx, hy) || 1;
      const range = Math.max(30, e.def.attackRange);
      if (g.hero.hp > 0 && hd <= range) {
        e.facing = Math.atan2(hx, hy);
        e.attackCd -= dt;
        if (e.attackCd <= 0) {
          e.attackCd = 1 / Math.max(0.1, e.def.attackRate);
          e.attackFlash = 0.28;
          attackTarget(g, e, g.hero.x, g.hero.y, null, false);
        }
      } else {
        const speed = e.speed * (1 - e.slowPct);
        e.x += (hx / hd) * speed * dt;
        e.y += (hy / hd) * speed * dt;
        e.facing = Math.atan2(hx, hy);
        e.dir = hx >= 0 ? 1 : -1;
      }
      // Ellipse clamp with a small inset: the palisade is a wall. H — the
      // arena ellipse turns with its gate, so the clamp must use the same
      // local frame; the old world-axis ellipse let fighters cross the
      // visible fence at every bearing but south.
      const clamped = pitClamp(zone, g.keepX, g.keepY, e.x, e.y, 0.9);
      e.x = clamped.x;
      e.y = clamped.y;
      e.targetSlot = -1;
      continue;
    }
    if (e.boss) updateBoss(g, e, dt);
    if (e.summonCd !== undefined && e.def.summon) {
      e.summonCd -= dt;
      if (e.summonCd <= 0) {
        e.summonCd = e.boss ? 5 : 7;
        if (g.enemies.length < BALANCE.maxEnemies - 4) {
          g.spawnEnemy(e.def.summon, Math.floor(Math.random() * 4), false);
          const last = g.enemies[g.enemies.length - 1];
          if (last?.def.id === e.def.summon) {
            last.x = e.x + (Math.random() - 0.5) * 60;
            last.y = e.y + (Math.random() - 0.5) * 60;
            // Summons appear beside their master, not on the far edge of the
            // map. Clearing the lane stops them from walking back to a road
            // entrance they never used.
            last.lane = -1;
            last.laneStep = 0;
            last.hp *= 0.6;
            last.maxHp *= 0.6;
          }
          spawnParticle(g, e.x, e.y - 20, 0, -60, '#7ef0c0', 'smoke', 0.7, 6);
        }
      }
    }
    // Follow the invasion road until the gate. Before that point the horde
    // marches instead of taking a straight line through fields and walls.
    let followingLane = false;
    let tx = donjonX;
    let ty = donjonY;
    let targetSlot: SlotRuntime | null = null;
    let targetDonjon = true;
    // Arc-length follow with stuck recovery (see game/lane-follow.ts).
    const lanePoint = laneTarget(e, lanes, dt);
    if (lanePoint) {
      tx = lanePoint.x;
      ty = lanePoint.y;
      targetDonjon = false;
      followingLane = true;
      // E8.1: a building placed across the road used to stop the column dead
      // (lane followers never attack). Sidestep the obstacle for up to 2 s,
      // then attack it; either way the queue behind can never last.
      let blocker: SlotRuntime | null = null;
      let blockerD = 82;
      for (const slot of g.slots) {
        if (!slot.building || slot.building.hp <= 0) continue;
        const d = Math.hypot(slot.x - e.x, slot.y - e.y);
        if (d < blockerD) {
          blockerD = d;
          blocker = slot;
        }
      }
      if (blocker) {
        e.blockT = (e.blockT ?? 0) + dt;
        if (e.blockT > 2) {
          targetSlot = blocker;
          tx = blocker.x;
          ty = blocker.y;
          followingLane = false;
          e.blockT = 0;
        } else {
          // Try the side with more free ground: a lateral legible detour
          // instead of a nine-body pile-up on the same pixel.
          const perpendicular = Math.atan2(lanePoint.y - e.y, lanePoint.x - e.x) + Math.PI / 2;
          tx += Math.cos(perpendicular) * 70;
          ty += Math.sin(perpendicular) * 70;
        }
      } else {
        e.blockT = 0;
      }
    }

    // Hero proximity overrides most targets once the lane has delivered the
    // attacker to the gate, or for summoned units that have no lane.
    const distHero = Math.hypot(hero.x - e.x, hero.y - e.y);
    if (!followingLane && hero.hp > 0 && distHero < 118 && !e.def.flying) {
      tx = hero.x;
      ty = hero.y;
      targetDonjon = false;
    } else if (!followingLane) {
      let bestDist = e.def.siege ? 620 : 260;
      let wallDist = 150;
      for (let i = 0; i < g.slots.length; i++) {
        const slot = g.slots[i];
        if (!slot.building || slot.building.hp <= 0) continue;
        const d = Math.hypot(slot.x - e.x, slot.y - e.y);
        const isWall = slot.building.type === 'wall';
        if (isWall && d < wallDist) {
          wallDist = d;
          targetSlot = slot;
          tx = slot.x;
          ty = slot.y;
          targetDonjon = false;
        } else if (!isWall && d < bestDist) {
          bestDist = d;
          targetSlot = slot;
          tx = slot.x;
          ty = slot.y;
          targetDonjon = false;
        }
      }
      if (e.def.flying) {
        targetDonjon = true;
        targetSlot = null;
        tx = donjonX;
        ty = donjonY;
      }
    }
    // A fighter left outside the wall without a lane (knocked out, summoned,
    // or pushed off the road) must walk back to a gate instead of pressing
    // against the stones, out of the hero's reach, until the wave times out.
    // While it is being routed it may not attack: the gate mouth lies inside
    // the bailey, so the old distance test let it strike the Donjon through
    // the wall and stop there for good.
    let routedToGate = false;
    if (!followingLane && !e.def.flying && (targetDonjon || targetSlot) && outsideBailey(e.x, e.y, baileyWorld)) {
      const mouth = nearestGateInsidePoint(e.x, e.y, baileyWorld);
      tx = mouth.x;
      ty = mouth.y;
      targetSlot = null;
      targetDonjon = true;
      routedToGate = true;
    }
    const dx = tx - e.x;
    const dy = ty - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    let attackRange = e.def.attackRange;
    if (targetDonjon) attackRange = e.def.flying ? 96 : 104;
    if (targetSlot) attackRange = e.def.siege ? e.def.attackRange : Math.max(34, e.def.attackRange);
    const canAttack = !followingLane && !routedToGate && dist <= attackRange + (targetSlot?.building?.type === 'wall' ? 40 : 0);
    if (canAttack) {
      e.facing = Math.atan2(dx, dy);
      // Ranged units keep some distance, melee units press in.
      if (e.def.behavior === 'ranged' || e.def.behavior === 'siege') {
        if (dist < attackRange * 0.62) {
          e.x -= (dx / dist) * e.speed * dt * 0.5;
          e.y -= (dy / dist) * e.speed * dt * 0.5;
        }
      }
      e.attackCd -= dt;
      if (e.attackCd <= 0) {
        e.attackCd = 1 / Math.max(0.1, e.def.attackRate);
        e.attackFlash = 0.28;
        attackTarget(g, e, tx, ty, targetSlot, targetDonjon);
      }
    } else {
      let speed = e.speed * (1 - e.slowPct);
      // I2 — the approach is much longer now (the spawn ring sits beyond the
      // widest frustum), so the march is sped up while it is off screen. Wave
      // 1 keeps its slow, readable walk: no boost at all before wave 2.
      // I2 — every wave, the opening one included, marches at 2.5× while it is
      // outside the field and eases back 120 u before the edge. Keeping wave 1
      // unboosted was tried and cost the whole economy: the road is now 2 420 u
      // long, so a 1× walk is 42 s of dead time per wave and Donjon 5 slipped
      // from 45 min to 1.5 h. The 25 s promise still holds: with the boost the
      // walk is ~30 s (see test/spawn-visibility.test.ts, which gates the 1×
      // upper bound).
      speed *= offscreenSpeedBoost(Math.hypot(e.x - hero.x, e.y - hero.y), g.visibleRadius, SPAWN_BOOST_LEAD);
      if (e.chargeT && e.chargeT > 0) {
        speed *= 2;
        e.chargeT -= dt;
      }
      if (e.def.behavior === 'kamikaze' && dist < 190) speed *= 1.6;
      e.x += (dx / dist) * speed * dt;
      e.y += (dy / dist) * speed * dt;
      e.dir = dx >= 0 ? 1 : -1;
      e.facing = Math.atan2(dx, dy);
      e.kbx *= 1 - dt * 6;
      e.kby *= 1 - dt * 6;
      e.x += e.kbx * dt;
      e.y += e.kby * dt;
    }
    // The road is a rail, not a suggestion: a shoved or detached walker is
    // held inside the shoulder so it cannot march across the field. A unit
    // that left the lane to attack a blocking building is exempt on purpose.
    if (followingLane && e.lane >= 0 && e.lane < lanes.length) {
      const lane = lanes[e.lane];
      // The bridge deck is only `width + 16` wide; a 52-unit shoulder would
      // let a shoved walker stand through the rails over the water. Hold the
      // column to the deck half-width, but only on the deck itself: the far
      // camp keeps its normal shoulder, or the first frame would snap a
      // just-spawned body 24 units onto the road.
      const bridge = laneBridge(lane);
      const nearBridge = bridge ? Math.hypot(e.x - bridge.x, e.y - bridge.y) < 90 : false;
      const rail = nearBridge ? 20 : lane.width * 0.5 + 22;
      const held = laneClamp(e.x, e.y, lane.points, rail);
      e.x = held.x;
      e.y = held.y;
    }
    // Separation keeps hordes readable instead of one giant blob.
    const neighbors = g.spatial.query(e.x, e.y, e.radius + 18);
    let pushX = 0;
    let pushY = 0;
    let count = 0;
    for (const o of neighbors) {
      if (o === e) continue;
      const ox = e.x - o.x;
      const oy = e.y - o.y;
      const od = Math.hypot(ox, oy);
      const min = (e.radius + o.radius) * 0.72;
      if (od > 0.01 && od < min) {
        pushX += (ox / od) * (min - od);
        pushY += (oy / od) * (min - od);
        count++;
        if (count > 6) break;
      }
    }
    if (count) {
      e.x += (pushX / count) * 0.6;
      e.y += (pushY / count) * 0.6;
    }
    // G — the horde walks through the gates and nowhere else. Knockback and
    // crowd separation used to squeeze raiders through the wall. Sliding (not
    // a dead radial clamp) lets a body pushed beside a doorway glide to the
    // opening instead of freezing against the stone.
    const wall = resolveBaileyMove(e.x, e.y, prevX, prevY, baileyWorld, Math.max(8, e.radius * 0.65));
    e.x = wall.x;
    e.y = wall.y;
    e.x = clamp(e.x, minX, maxX);
    e.y = clamp(e.y, minY, maxY);
    e.targetSlot = targetSlot ? g.slots.indexOf(targetSlot) : -1;
  }
  // compact dead enemies
  let w = 0;
  for (let i = 0; i < g.enemies.length; i++) {
    if (g.enemies[i].alive) g.enemies[w++] = g.enemies[i];
  }
  g.enemies.length = w;
}

function updateBoss(g: Game, e: Enemy, dt: number): void {
  const phase = bossPhaseFor(e.hp, e.maxHp);
  if (phase !== (e.bossPhase ?? 0)) {
    const previous = e.bossPhase ?? 0;
    e.bossPhase = phase;
    if (phase > previous) {
      e.speed *= 1.06;
      audio.play('boss', { volume: 0.5, pitch: 0.9 + phase * 0.08 });
      spawnShock(g, e.x, e.y, 120, '#ff8f6b', 7, 0.6);
      // Each phase brings its own wave of adds, once, and only if there is
      // room on the field: a phase change must not overflow the body budget.
      // Only the lich has a named summon; every other boss calls the first
      // fighter of its own chapter, so all five get reinforcements.
      const addId = e.def.summon ?? CHAPTERS[Math.max(0, e.def.chapter - 1)].pool[0];
      if (!((e.summoned ?? 0) & (1 << phase)) && addId) {
        e.summoned = (e.summoned ?? 0) | (1 << phase);
        for (let i = 0; i < 3 && g.enemies.length < BALANCE.maxEnemies - 3; i++) {
          g.spawnEnemy(addId, Math.floor(Math.random() * 4), false);
          const add = g.enemies[g.enemies.length - 1];
          if (add?.def.id === addId) {
            add.x = e.x + Math.cos((i / 3) * Math.PI * 2) * 70;
            add.y = e.y + Math.sin((i / 3) * Math.PI * 2) * 70;
            add.lane = -1;
            add.laneStep = 0;
            add.hp *= 0.55;
            add.maxHp *= 0.55;
          }
        }
      }
    }
  }
  e.vulnerable = Math.max(0, (e.vulnerable ?? 0) - dt);
  if ((e.telegraph ?? 0) > 0) {
    e.telegraph = (e.telegraph ?? 0) - dt;
    if (e.telegraph <= 0) resolveBossTelegraph(g, e);
    return;
  }
  e.bossAttackCd = (e.bossAttackCd ?? 4) - dt;
  const dx = g.hero.x - e.x;
  const dy = g.hero.y - e.y;
  const distance = Math.hypot(dx, dy);
  if (e.bossAttackCd <= 0 && distance < 470 && g.hero.hp > 0) {
    e.bossAttackCd = BOSS_ATTACK_INTERVAL * (1 - 0.1 * phase);
    e.telegraphKind = Math.random() < 0.55 ? 'circle' : 'cone';
    e.telegraphAngle = Math.atan2(dy, dx);
    if (e.telegraphKind === 'circle') {
      // The circle is painted where the hero stands: walking out during the
      // 0.8 s wind-up is the dodge. It does not track afterwards.
      e.telegraphX = g.hero.x;
      e.telegraphY = g.hero.y;
    } else {
      e.telegraphX = e.x;
      e.telegraphY = e.y;
    }
    e.telegraph = BOSS_TELEGRAPH_SECONDS;
    audio.play('boss', { volume: 0.28, pitch: 1.35 });
  }
}

function resolveBossTelegraph(g: Game, e: Enemy): void {
  e.telegraph = 0;
  e.vulnerable = BOSS_VULNERABLE_SECONDS;
  const originX = e.telegraphX ?? e.x;
  const originY = e.telegraphY ?? e.y;
  const dx = g.hero.x - originX;
  const dy = g.hero.y - originY;
  const distance = Math.hypot(dx, dy);
  const delta = Math.atan2(dy, dx) - (e.telegraphAngle ?? 0);
  const wrapped = Math.atan2(Math.sin(delta), Math.cos(delta));
  const hit =
    e.telegraphKind === 'cone'
      ? telegraphHits('cone', distance, wrapped)
      : telegraphHits('circle', distance, 0);
  if (hit) {
    // damageHero keeps the dodge i-frames: a well-timed roll through the
    // telegraph takes nothing, which is the whole point of the wind-up.
    damageHero(g, e.damage * 2.6);
    g.shake = Math.max(g.shake, 7);
  }
  spawnShock(g, originX, originY, e.telegraphKind === 'circle' ? 140 : 90, '#ff8f6b', 6, 0.45);
  audio.play('explosion', { volume: 0.55, pitch: 0.8 });
}

function attackTarget(g: Game, e: Enemy, tx: number, ty: number, slot: SlotRuntime | null, donjon: boolean): void {
  const isRanged = e.def.behavior === 'ranged' || e.def.behavior === 'siege' || e.boss;
  const dmg = e.damage * (e.elite ? 1.15 : 1);
  if (isRanged) {
    spawnProjectile(g, e.x, e.y - e.radius, tx, ty, 300, 0, 'enemy', {
      friendly: false,
      color: e.def.accent,
      life: 1.4,
      radius: 4,
    });
  }
  if (e.def.behavior === 'kamikaze') {
    // Explode on the target.
    for (let i = 0; i < 10; i++) {
      spawnParticle(g, e.x, e.y - 10, (Math.random() - 0.5) * 220, (Math.random() - 0.5) * 180, '#ff9d3f', 'spark', 0.5, 4);
    }
    spawnShock(g, e.x, e.y, 76, '#ff9d3f', 5, 0.4);
    audio.play('explosion');
    const distHero = Math.hypot(g.hero.x - e.x, g.hero.y - e.y);
    if (distHero < 100) damageHero(g, dmg * 3);
    if (slot?.building) damageBuilding(g, slot, dmg * 4);
    else if (donjon) damageDonjon(g, dmg * 3);
    e.hp = 0;
    g.killEnemy(e);
    return;
  }
  if (slot?.building) {
    damageBuilding(g, slot, dmg);
    if (isRanged) {
      spawnParticle(g, slot.x, slot.y - 20, 0, -50, '#d8c9a8', 'dust', 0.4, 4);
    }
    if (Math.random() < 0.18) audio.play('stone', { volume: 0.3 });
  } else if (donjon) {
    damageDonjon(g, dmg);
    audio.play('hit', { volume: 0.4, pitch: 0.7 });
  } else {
    const distHero = Math.hypot(g.hero.x - tx, g.hero.y - ty);
    if (distHero < 40) damageHero(g, dmg);
  }
  if (!isRanged) {
    spawnParticle(g, tx, ty - 16, (Math.random() - 0.5) * 60, -60, '#d8c9a8', 'dust', 0.3, 3);
  }
}

function updateProjectiles(g: Game, dt: number): void {
  for (const p of g.projectiles) {
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.alive = false;
      g.poolProjectiles.push(p);
      continue;
    }
    if (p.homing && p.targetId >= 0) {
      const target = g.enemyById.get(p.targetId);
      if (target?.alive) {
        p.tx = target.x;
        p.ty = target.y;
      }
    }
    const dx = p.tx - p.x;
    const dy = p.ty - p.y;
    const dist = Math.hypot(dx, dy);
    if (p.homing) {
      const speed = Math.hypot(p.vx, p.vy) || 400;
      p.vx = (dx / (dist || 1)) * speed;
      p.vy = (dy / (dist || 1)) * speed;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Short luminous trail so bolts and boulders read in flight.
    if (p.friendly && !g.reducedFx && Math.random() < dt * 26) {
      spawnParticle(g, p.x, p.y, 0, -8, p.color, 'spark', 0.2, 2.2, 0);
    }
    if (!p.friendly) {
      // cosmetic enemy projectile
      if (dist < 16) {
        p.alive = false;
        g.poolProjectiles.push(p);
        spawnParticle(g, p.x, p.y, 0, -30, p.color, 'spark', 0.3, 3);
      }
      continue;
    }
    if (dist < 14 || (dist < 34 && p.aoe > 0)) {
      impact(g, p);
    }
  }
  let w = 0;
  for (let i = 0; i < g.projectiles.length; i++) {
    if (g.projectiles[i].alive) g.projectiles[w++] = g.projectiles[i];
  }
  g.projectiles.length = w;
}

function impact(g: Game, p: Projectile): void {
  p.alive = false;
  g.poolProjectiles.push(p);
  if (p.aoe > 0) {
    const hits = g.spatial.query(p.tx, p.ty, p.aoe);
    for (const e of hits) {
      let dmg = p.damage;
      if (p.kind === 'frost') dmg *= 0.85;
      const crit = Math.random() < g.hero.crit * 0.6;
      if (crit) dmg *= g.derived.critDamage;
      damageEnemy(g, e, dmg, crit, 'tower');
      if (p.slow > 0) {
        e.slowT = 2.4;
        e.slowPct = Math.max(e.slowPct, p.slow);
      }
      if (p.burn > 0) {
        e.burnT = Math.max(e.burnT, 2);
        e.burnDps = Math.max(e.burnDps, p.damage * p.burn);
      }
    }
    spawnShock(g, p.tx, p.ty, p.aoe, p.kind === 'frost' ? '#a9f0ff' : p.kind === 'stone' ? '#d8c9a8' : '#ffd166', 4, 0.4);
    for (let i = 0; i < 6; i++) {
      spawnParticle(g, p.tx, p.ty, (Math.random() - 0.5) * 160, (Math.random() - 0.5) * 120 - 30, p.color, 'spark', 0.4, 3);
    }
    if (p.kind === 'stone' || p.kind === 'fire') audio.play('explosion', { volume: 0.5 });
  } else {
    const target = g.enemyById.get(p.targetId);
    if (target?.alive) {
      let dmg = p.damage;
      const crit = Math.random() < g.hero.crit * 0.6;
      if (crit) dmg *= g.derived.critDamage;
      damageEnemy(g, target, dmg, crit, 'tower');
      if (p.slow > 0) {
        target.slowT = 2.4;
        target.slowPct = Math.max(target.slowPct, p.slow);
      }
    } else {
      // retarget on arrival if the original died
      const hits = g.spatial.query(p.tx, p.ty, 34);
      if (hits[0]) damageEnemy(g, hits[0], p.damage, false, 'tower');
    }
    for (let i = 0; i < 3; i++) {
      spawnParticle(g, p.x, p.y, (Math.random() - 0.5) * 60, -30, p.color, 'spark', 0.25, 2, 0);
    }
  }
}

function collectCoin(g: Game, c: Coin): void {
  c.alive = false;
  g.poolCoins.push(c);
  g.addCoins(c.value, c.x, c.y, g.phase === 'wave');
  audio.play('coin', { pitch: 1 + Math.min(1, g.combo * 0.015), volume: 0.45 });
  if (!g.reducedFx) {
    spawnParticle(g, c.x, c.y, (Math.random() - 0.5) * 60, -60, '#ffe58a', 'star', 0.3, 4, 0);
  }
  if (g.tutorialStep === 2 && g.combo > 0) g.tutorialCoin();
  if (Math.random() < 0.35 && g.save.settings.vibration) g.vibrate(4);
}

function updateCoins(g: Game, dt: number): void {
  const h = g.hero;
  // A2 — the hero can now walk out to the spawn road, so coins must share his
  // walkable terrain box. Clamping them to `worldSize` left every drip coin
  // 200 units behind the king, uncollectable, and killed the wave's positive
  // events while he was out meeting the scouts.
  const walkable = terrainHalfExtent(gateRadius(g.worldSize, g.save.dungeon)) - ENEMY_INSET;
  const minX = g.keepX - walkable;
  const maxX = g.keepX + walkable;
  const minY = g.keepY - walkable;
  const maxY = g.keepY + walkable;
  for (const c of g.coins) {
    if (!c.alive) continue;
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || !Number.isFinite(c.value)) {
      c.alive = false;
      g.poolCoins.push(c);
      continue;
    }
    c.life += dt;
    c.spin += dt * 8;
    if (!c.grounded) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 480 * dt;
      c.vx *= 1 - dt * 0.8;
      if (c.vy > 90) {
        c.grounded = true;
        c.vy = 0;
        c.vx *= 0.2;
      }
      if (c.life > 1.4) c.grounded = true;
    } else {
      c.y -= dt * 4;
    }
    // Coins are physical 2D objects: keep them inside the hero's walkable
    // area after every bounce, including drops from enemies killed at the rim.
    c.x = clamp(c.x, minX + 1, maxX - 1);
    c.y = clamp(c.y, minY + 1, maxY - 1);
    if (c.x <= minX + 2 || c.x >= maxX - 2 || c.y <= minY + 2 || c.y >= maxY - 2) c.grounded = true;
    if (g.hero.hp > 0) {
      const dx = h.x - c.x;
      const dy = h.y - c.y;
      const d = Math.hypot(dx, dy);
      const magnet = g.hero.magnet * (1 + g.buffPower('magnet') + (h.buffs?.magnet?.power ?? 0)) * (1 + 0.9 * g.cardPower('magnet'));
      if (d < magnet) {
        const pull = 520 + (magnet - d) * 5;
        c.x += (dx / (d || 1)) * pull * dt;
        c.y += (dy / (d || 1)) * pull * dt;
      } else if (c.life > 2.5) {
        // A coin that landed behind a building or was pushed out of a burst
        // slowly drifts home instead of staying uncollectable forever.
        const pull = 95 + Math.min(240, c.life * 22);
        c.x += (dx / (d || 1)) * pull * dt;
        c.y += (dy / (d || 1)) * pull * dt;
      }
      if (d < 26 || (d < 40 && c.grounded && magnet > 200)) {
        collectCoin(g, c);
        continue;
      }
    }
    // Last-resort safety net: a coin must never be lost to a stuck spot.
    if (c.life > 18) collectCoin(g, c);
  }
  let w = 0;
  for (let i = 0; i < g.coins.length; i++) {
    if (g.coins[i].alive) g.coins[w++] = g.coins[i];
  }
  g.coins.length = w;
}

export function enemyAt(g: Game, x: number, y: number, radius: number): Enemy | null {
  const list = g.spatial.query(x, y, radius);
  return list.length ? list[0] : null;
}

export function nearestEnemy(g: Game, x: number, y: number, radius: number): Enemy | null {
  const list = g.spatial.query(x, y, radius);
  if (!list.length) return null;
  let best = list[0];
  let bd = Infinity;
  for (const e of list) {
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

export function strongestEnemy(g: Game, x: number, y: number, radius: number): Enemy | null {
  const list = g.spatial.query(x, y, radius);
  if (!list.length) return null;
  let best = list[0];
  for (const e of list) if (e.hp > best.hp) best = e;
  return best;
}

export const WORLD_CONSTANTS = {
  donjonRadius: 74,
  coinMagnetBase: 80,
};

void ENEMIES;
void audio;

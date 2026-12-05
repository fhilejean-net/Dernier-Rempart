import type { BuildingType, Enemy } from '../types';
import { BALANCE, HERO_HEIGHT } from '../data/balance';
import { approachLanes, distanceToLanes, gateRadius } from '../data/lanes';
import { ENEMIES } from '../data/enemies';
import { chapterOf } from '../data/chapters';
import { pitClamp, pitEntryPoint } from '../data/pit';
import type { Game } from './game';
import { spawnCoinBurst, spawnParticle, spawnText } from './world';
import { audio } from '../core/audio';
import { t } from '../data/i18n';

/** E6/E7 — two field zones outside the bailey, on the safe sides of the map. */
export type TrainingDomain = 'force' | 'endurance' | 'speed';

export interface TrainingState {
  x: number;
  y: number;
  radius: number;
  level: number;
  domain: TrainingDomain;
  active: boolean;
  dwell: number;
  time: number;
  gainTimer: number;
  fatigue: number;
  points: number;
  exercise: number;
  asked: boolean;
  upgradeDwell: number;
}

export interface PitState {
  x: number;
  y: number;
  rx: number;
  ry: number;
  level: number;
  active: boolean;
  dwell: number;
  countdown: number;
  roundTime: number;
  cooldown: number;
  round: number;
  streak: number;
  best: number;
  gateOpen: boolean;
  upgradeDwell: number;
}

export interface FieldZones {
  training: TrainingState;
  pit: PitState;
}

const ZONE_MARGIN = 44;

/** Rooms the training hall can hold; each one is won in the arena. */
export const TRAINING_ROOMS_MAX = 4;

/**
 * G — rooms won in the pit. They are what separates the training ground from
 * the arena: the arena is where you fight, the training hall is the building
 * you earn there, room by room, before coins can improve it.
 */
export function trainingRooms(game: Game): number {
  return Math.max(0, Math.min(TRAINING_ROOMS_MAX, Number(game.save.flags.trainRooms ?? 0)));
}

/** Hero training bonuses, read by Game.refreshDerived. */
export function trainingBonus(game: Game): { damage: number; hp: number; speed: number } {
  const flags = game.save.flags ?? {};
  return {
    damage: 1 + Number(flags.trainForce ?? 0) * 0.005,
    hp: 1 + Number(flags.trainEndurance ?? 0) * 0.01,
    speed: 1 + Number(flags.trainSpeed ?? 0) * 0.005,
  };
}

/**
 * Picks two bearings outside the wall, far from every invasion road and from
 * each other. The training ground takes the quietest bearing; the pit takes
 * the next one at least 80° away, so the two zones never share an entrance.
 */
export function zoneAnchors(
  size: number,
  keepX: number,
  keepY: number,
  dungeon: number,
): { training: { x: number; y: number; radius: number }; pit: { x: number; y: number; rx: number; ry: number } } {
  const lanes = approachLanes(size, keepX, keepY, dungeon);
  const wall = gateRadius(size, dungeon);
  const trainingRadius = HERO_HEIGHT * 4;
  const pitRx = HERO_HEIGHT * 5;
  const pitRy = HERO_HEIGHT * 3.6;
  const candidates: { angle: number; score: number; x: number; y: number; r: number }[] = [];
  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2;
    const dist = wall + Math.max(trainingRadius, pitRx) + 30;
    const x = keepX + Math.cos(angle) * dist;
    const y = keepY + Math.sin(angle) * dist;
    if (x < pitRx + ZONE_MARGIN || x > size - pitRx - ZONE_MARGIN) continue;
    if (y < pitRy + ZONE_MARGIN || y > size - pitRy - ZONE_MARGIN) continue;
    const laneClear = distanceToLanes(x, y, lanes);
    if (laneClear < HERO_HEIGHT + 12) continue;
    candidates.push({ angle, score: laneClear, x, y, r: dist });
  }
  candidates.sort((a, b) => b.score - a.score);
  const trainingSpot = candidates[0] ?? {
    angle: 0,
    score: 0,
    x: keepX + wall + trainingRadius + 30,
    y: keepY,
    r: wall,
  };
  let pitSpot = candidates.find(
    (spot) => Math.abs(Math.atan2(Math.sin(spot.angle - trainingSpot.angle), Math.cos(spot.angle - trainingSpot.angle))) > (80 * Math.PI) / 180,
  );
  if (!pitSpot) {
    const angle = trainingSpot.angle + Math.PI;
    pitSpot = {
      angle,
      score: 0,
      x: keepX + Math.cos(angle) * (wall + pitRx + 30),
      y: keepY + Math.sin(angle) * (wall + pitRy + 30),
      r: wall,
    };
  }
  const clampSpot = (x: number, y: number, rx: number, ry: number) => ({
    x: Math.max(rx + ZONE_MARGIN, Math.min(size - rx - ZONE_MARGIN, x)),
    y: Math.max(ry + ZONE_MARGIN, Math.min(size - ry - ZONE_MARGIN, y)),
  });
  const tSpot = clampSpot(trainingSpot.x, trainingSpot.y, trainingRadius, trainingRadius);
  const pSpot = clampSpot(pitSpot.x, pitSpot.y, pitRx, pitRy);
  return {
    training: { x: tSpot.x, y: tSpot.y, radius: trainingRadius },
    pit: { x: pSpot.x, y: pSpot.y, rx: pitRx, ry: pitRy },
  };
}

/**
 * Picks two bearings outside the wall, far from every invasion road and from
 * each other. The training ground takes the quietest bearing; the pit takes
 * the next one at least 80° away, so the two zones never share an entrance.
 */
export function createFieldZones(game: Game): FieldZones {
  const flags = game.save.flags;
  const spots = zoneAnchors(game.worldSize, game.keepX, game.keepY, game.save.dungeon);
  const trainingRadius = HERO_HEIGHT * 4;
  const pitRx = HERO_HEIGHT * 5;
  const pitRy = HERO_HEIGHT * 3.6;
  const tSpot = spots.training;
  const pSpot = spots.pit;
  const domain: TrainingDomain =
    Number(flags.trainDomain) === 2 ? 'endurance' : Number(flags.trainDomain) === 3 ? 'speed' : 'force';
  return {
    training: {
      x: tSpot.x,
      y: tSpot.y,
      radius: trainingRadius,
      level: Math.max(1, Math.min(5, Number(flags.trainingLevel ?? 1))),
      domain,
      active: false,
      dwell: 0,
      time: 0,
      gainTimer: 0,
      fatigue: 0,
      points: Number(flags.trainForce ?? 0) + Number(flags.trainEndurance ?? 0) + Number(flags.trainSpeed ?? 0),
      exercise: 0,
      asked: false,
      upgradeDwell: 0,
    },
    pit: {
      x: pSpot.x,
      y: pSpot.y,
      rx: pitRx,
      ry: pitRy,
      level: Math.max(1, Math.min(5, Number(flags.pitLevel ?? 1))),
      active: false,
      dwell: 0,
      countdown: 0,
      roundTime: 0,
      cooldown: 0,
      round: Number(flags.pitRounds ?? 0),
      streak: 0,
      best: Number(flags.pitBestStreak ?? 0),
      gateOpen: true,
      upgradeDwell: 0,
    },
  };
}

export function trainingUnlocked(game: Game): boolean {
  return game.wave >= 2 || game.save.maxWave >= 2;
}

export function pitUnlocked(game: Game): boolean {
  return game.wave >= 4 || game.save.dungeon >= 2;
}

/** E6.6 / E7.5 — the small ring beside each zone. Stay still to pay. */
export function trainingUpgradePoint(game: Game): { x: number; y: number } {
  const zone = game.zones.training;
  return {
    x: Math.max(70, Math.min(game.worldSize - 70, zone.x + zone.radius + 86)),
    y: zone.y,
  };
}

export function pitUpgradePoint(game: Game): { x: number; y: number } {
  const zone = game.zones.pit;
  return {
    x: Math.max(70, Math.min(game.worldSize - 70, zone.x - zone.rx - 86)),
    y: zone.y,
  };
}

export function trainingCap(game: Game): number {
  return 4 + game.save.hero.level + (game.zones.training.level - 1) * 3;
}

export function trainingUpgradeCost(level: number): number {
  return Math.round(140 * Math.pow(1.85, Math.max(0, level - 1)));
}

export function pitUpgradeCost(level: number): number {
  return Math.round(220 * Math.pow(1.9, Math.max(0, level - 1)));
}

function nearestEnemy(game: Game, x: number, y: number): Enemy | null {
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

/**
 * E6 — training. Stand still in the ring for 0.6 s; exercises loop with a
 * light fatigue gauge; every 12 s of work grants one point in the chosen
 * domain. Moving or an incoming wave stops the session.
 */
export function updateTraining(game: Game, dt: number): void {
  const zone = game.zones.training;
  if (!trainingUnlocked(game)) return;
  // Upgrade ring first: it sits just outside the training circle.
  const up = trainingUpgradePoint(game);
  const onUpgrade = Math.hypot(game.hero.x - up.x, game.hero.y - up.y) < 58;
  if (onUpgrade && !game.hero.moving && zone.level < 5) {
    zone.upgradeDwell += dt;
    if (zone.upgradeDwell >= 0.7) {
      zone.upgradeDwell = 0;
      upgradeTraining(game);
    }
  } else {
    zone.upgradeDwell = 0;
  }
  const dist = Math.hypot(game.hero.x - zone.x, game.hero.y - zone.y);
  const inside = dist <= zone.radius * 0.72;
  const moving = game.hero.moving;
  if (zone.active) {
    if (moving || !inside) {
      zone.active = false;
      zone.dwell = 0;
      game.host.toast(t('zone.trainingStop'), 'info');
      return;
    }
    // A wave closes the field: the hero is pulled back before the first enemy.
    if (game.phase === 'prep' && game.prepLeft <= BALANCE.prepWarnLate) {
      zone.active = false;
      spawnText(game, game.hero.x, game.hero.y - 40, t('zone.waveApproach'), '#ffbc7a', 16);
      return;
    }
    zone.time += dt;
    zone.gainTimer += dt;
    zone.fatigue = Math.min(100, zone.fatigue + (4.5 + (zone.level - 1) * 0.4) * dt);
    const cycle = 4;
    // F1a: six drills, four seconds each, so the montage can prove all six.
    const nextExercise = Math.floor(zone.time / cycle) % 6;
    if (nextExercise !== zone.exercise) {
      zone.exercise = nextExercise;
      spawnParticle(game, game.hero.x, game.hero.y, (Math.random() - 0.5) * 20, -8, '#d8c9a8', 'dust', 0.4, 3, -20);
    }
    if (zone.gainTimer >= BALANCE.trainingGainSeconds) {
      zone.gainTimer = 0;
      const cap = trainingCap(game);
      const total = Number(game.save.flags.trainForce ?? 0) + Number(game.save.flags.trainEndurance ?? 0) + Number(game.save.flags.trainSpeed ?? 0);
      if (total < cap) {
        const key = zone.domain === 'force' ? 'trainForce' : zone.domain === 'endurance' ? 'trainEndurance' : 'trainSpeed';
        game.save.flags[key] = Number(game.save.flags[key] ?? 0) + 1;
        zone.points += 1;
        const label = zone.domain === 'force' ? 'Force' : zone.domain === 'endurance' ? 'Endurance' : 'Vitesse';
        spawnText(game, game.hero.x, game.hero.y - 46, `+1 ${label}`, '#9fe3ff', 18);
        audio.play('levelup', { volume: 0.3 });
        game.refreshDerived();
        game.host.syncHud();
      } else {
        spawnText(game, game.hero.x, game.hero.y - 46, t('zone.trainingCap'), '#ffbc7a', 15);
      }
    }
    if (zone.fatigue >= 100) {
      zone.active = false;
      game.host.toast(t('zone.trainingTired'), 'info');
      spawnText(game, game.hero.x, game.hero.y - 46, t('zone.trainingTired'), '#ffbc7a', 16);
    }
    return;
  }
  zone.fatigue = Math.max(0, zone.fatigue - 1 * dt);
  if (!inside || moving) {
    zone.dwell = 0;
    return;
  }
  zone.dwell += dt;
  if (zone.dwell < BALANCE.trainingDwell) return;
  if (game.hero.hp <= 0 || game.downTimer > 0) return;
  if (!zone.asked) {
    zone.asked = true;
    game.host.showTrainingChoice(zone.domain);
  }
  zone.active = true;
  zone.dwell = 0;
  zone.time = 0;
  zone.gainTimer = 0;
  if (zone.fatigue >= 99) {
    zone.active = false;
    return;
  }
  game.host.toast(t('zone.trainingStart'), 'good');
  audio.play('click', { volume: 0.5 });
}

export function setTrainingDomain(game: Game, domain: TrainingDomain): void {
  game.zones.training.domain = domain;
  game.save.flags.trainDomain = domain === 'force' ? 1 : domain === 'endurance' ? 2 : 3;
  game.saveNow();
  game.host.syncHud();
}

/** E6.6 — the plot beside the ground, five levels of stations and gains. */
export function upgradeTraining(game: Game): boolean {
  const zone = game.zones.training;
  if (zone.level >= 5) return false;
  // One room won in the arena per level above the first: the pit unlocks the
  // hall, coins only pay for the work.
  const rooms = trainingRooms(game);
  if (rooms < zone.level) {
    game.host.toast(t('zone.trainingRoomLocked', { n: String(zone.level), rooms: String(rooms) }), 'bad');
    return false;
  }
  const cost = trainingUpgradeCost(zone.level);
  if (game.save.coins < cost) {
    game.host.toast(t('toast.missingCoins', { n: String(cost - game.save.coins) }), 'bad');
    return false;
  }
  game.save.coins -= cost;
  zone.level += 1;
  game.save.flags.trainingLevel = zone.level;
  game.save.stats.builds += 1;
  spawnText(game, zone.x, zone.y - 60, `Terrain ${zone.level}`, '#ffe58a', 20);
  audio.play('upgrade');
  game.saveNow();
  game.host.syncHud();
  return true;
}

export function upgradePit(game: Game): boolean {
  const zone = game.zones.pit;
  if (zone.level >= 5) return false;
  const cost = pitUpgradeCost(zone.level);
  if (game.save.coins < cost) {
    game.host.toast(t('toast.missingCoins', { n: String(cost - game.save.coins) }), 'bad');
    return false;
  }
  game.save.coins -= cost;
  zone.level += 1;
  game.save.flags.pitLevel = zone.level;
  game.save.stats.builds += 1;
  spawnText(game, zone.x, zone.y - 60, `Fosse ${zone.level}`, '#ffe58a', 20);
  audio.play('upgrade');
  game.saveNow();
  game.host.syncHud();
  return true;
}

/** E7 — one pit round: 3–6 weak attackers, 90 s cap, no loot outside rounds. */
export function startPitRound(game: Game): void {
  const zone = game.zones.pit;
  if (zone.active || zone.cooldown > 0) return;
  zone.active = true;
  zone.gateOpen = false;
  zone.countdown = 0;
  zone.roundTime = BALANCE.pitRoundSeconds;
  zone.round += 1;
  game.save.flags.pitRounds = zone.round;
  const chapter = chapterOf(game.wave);
  // Only real ids: 'brute' never existed and the filter silently dropped it.
  const pool = ['bandit', 'pillard', 'loup'].filter((id) => ENEMIES[id] && ENEMIES[id].chapter <= Math.max(1, chapter));
  const count = Math.min(6, 3 + Math.floor(zone.level / 2) + (zone.round % 2));
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + 0.3;
    const def = pool[Math.floor(Math.random() * pool.length)] ?? 'bandit';
    game.spawnEnemy(def, 0, false);
    const e = game.enemies[game.enemies.length - 1];
    if (!e) continue;
    // G/H — the squad walks in through the gate instead of materialising in
    // the middle of the sand. The gate now faces the keep, so the muster line
    // is derived from that bearing; a fixed +Y line would put half the squad
    // through the palisade on every other bearing.
    const entry = pitEntryPoint(zone, game.keepX, game.keepY, i, count);
    e.x = entry.x;
    e.y = entry.y;
    e.pitEnter = 1.2 + i * 0.12;
    e.lane = -1;
    e.laneStep = 0;
    e.pit = true;
    // The pit pays about a third of a wave: a complement, never the best
    // source of coins. It must still be a fight for an upgraded hero, so each
    // fighter survives 4–6 of the hero's current hits. The cap is bounded on
    // purpose: a maxed village must not clear the squad in one frame, but a
    // normal round must also end well before the 90 s limit.
    e.hp *= 0.55 + zone.level * 0.09;
    const heroHit = Math.max(1, Number(game.hero.damage) || 1);
    e.hp = Math.max(e.hp, heroHit * (3 + Math.ceil(zone.level / 2)));
    e.maxHp = e.hp;
    spawnParticle(game, e.x, e.y - 10, 0, -40, '#e6d3a4', 'dust', 0.6, 5);
  }
  game.host.toast(t('zone.pitStart', { n: String(count) }), 'bad');
  audio.play('boss', { volume: 0.4 });
  game.host.syncHud();
}

export function endPitRound(game: Game, reason: 'clear' | 'ko' | 'time' | 'wave'): void {
  const zone = game.zones.pit;
  if (!zone.active) return;
  zone.active = false;
  zone.gateOpen = true;
  zone.cooldown = BALANCE.pitCooldown;
  for (const e of game.enemies) {
    if (!e.alive || !e.pit) continue;
    e.alive = false;
    spawnParticle(game, e.x, e.y - 10, 0, -90, '#d8c9a8', 'smoke', 0.7, 6);
  }
  game.compact(game.enemies);
  game.enemyById.clear();
  for (const e of game.enemies) game.enemyById.set(e.id, e);
  if (reason === 'clear') {
    zone.streak += 1;
    zone.best = Math.max(zone.best, zone.streak);
    game.save.flags.pitBestStreak = zone.best;
    // Every cleared round earns one room of the training hall (up to four):
    // the arena is the only place those rooms come from.
    const rooms = trainingRooms(game);
    if (rooms < TRAINING_ROOMS_MAX) {
      game.save.flags.trainRooms = rooms + 1;
      spawnText(game, game.zones.training.x, game.zones.training.y - 58, t('zone.trainingRoomWon', { n: String(rooms + 1) }), '#ffe58a', 20);
      game.host.toast(t('zone.trainingRoomWon', { n: String(rooms + 1) }), 'good');
      audio.play('levelup', { volume: 0.35 });
    }
    const bonus = zone.streak % 5 === 0 ? Math.round(40 * zone.level * (1 + game.wave * 0.05)) : 0;
    if (bonus > 0) {
      game.save.coins += bonus;
      game.save.stats.coinsEarned += bonus;
      spawnText(game, zone.x, zone.y - 40, `Coffre +${bonus}`, '#ffe58a', 22);
      audio.play('coinBig');
    }
    game.host.toast(t('zone.pitClear', { n: String(zone.streak) }), 'good');
  } else if (reason === 'ko') {
    zone.streak = 0;
    const out = Math.hypot(game.hero.x - zone.x, game.hero.y - zone.y) || 1;
    game.hero.x = zone.x + ((game.hero.x - zone.x) / out) * (zone.rx + 60);
    game.hero.y = zone.y + ((game.hero.y - zone.y) / out) * (zone.ry + 60);
    game.hero.hp = Math.max(game.hero.maxHp * 0.35, game.hero.hp);
    game.host.toast(t('zone.pitKO'), 'bad');
  } else if (reason === 'wave') {
    game.host.toast(t('zone.pitClose'), 'bad');
  }
  game.saveNow();
  game.host.syncHud();
}

export function updatePit(game: Game, dt: number): void {
  const zone = game.zones.pit;
  if (!pitUnlocked(game)) return;
  const up = pitUpgradePoint(game);
  const onUpgrade = Math.hypot(game.hero.x - up.x, game.hero.y - up.y) < 58;
  if (onUpgrade && !game.hero.moving && zone.level < 5 && !zone.active) {
    zone.upgradeDwell += dt;
    if (zone.upgradeDwell >= 0.7) {
      zone.upgradeDwell = 0;
      upgradePit(game);
    }
  } else {
    zone.upgradeDwell = 0;
  }
  if (zone.cooldown > 0) zone.cooldown = Math.max(0, zone.cooldown - dt);
  const heroDist = Math.hypot(game.hero.x - zone.x, game.hero.y - zone.y);
  const inside = heroDist <= Math.min(zone.rx, zone.ry) * 0.9;
  if (!zone.active) {
    if (game.phase === 'prep' && game.prepLeft <= BALANCE.prepWarnLate) return;
    if (!inside || game.hero.moving || zone.cooldown > 0) {
      zone.dwell = 0;
      return;
    }
    zone.dwell += dt;
    if (zone.dwell >= BALANCE.pitDwell) {
      zone.dwell = 0;
      startPitRound(game);
    }
    return;
  }
  zone.roundTime -= dt;
  // The pit closes before every wave; a hero still inside is ejected.
  if (game.phase === 'prep' && game.prepLeft <= BALANCE.prepWarnLate) {
    endPitRound(game, 'wave');
    return;
  }
  if (zone.roundTime <= 0) {
    endPitRound(game, 'time');
    return;
  }
  if (game.hero.hp <= 0 || game.downTimer > 0) {
    endPitRound(game, 'ko');
    return;
  }
  if (!game.enemies.some((e) => e.alive && e.pit)) {
    endPitRound(game, 'clear');
    return;
  }
  // Keep the hero in the pit while the gate is closed: leaving is the reward
  // of a finished round, not a way to abandon it. The ellipse is rotated with
  // the arena, so the clamp uses the same gate frame as the palisade.
  const clamped = pitClamp(zone, game.keepX, game.keepY, game.hero.x, game.hero.y, 0.92);
  game.hero.x = clamped.x;
  game.hero.y = clamped.y;
}

/**
 * Guided objective: during preparation, if no affordable build circle is
 * available, the arrow points at the training ground or the pit.
 */
export function zoneGuide(game: Game): { x: number; y: number; label: string } | null {
  if (game.phase !== 'prep') return null;
  const build = game.guideTarget();
  if (build) return null;
  if (trainingUnlocked(game) && !game.zones.training.active) {
    const points = Number(game.save.flags.trainForce ?? 0) + Number(game.save.flags.trainEndurance ?? 0) + Number(game.save.flags.trainSpeed ?? 0);
    if (points < trainingCap(game)) return { x: game.zones.training.x, y: game.zones.training.y, label: 'training' };
  }
  if (pitUnlocked(game) && !game.zones.pit.active && game.zones.pit.cooldown <= 0) {
    return { x: game.zones.pit.x, y: game.zones.pit.y, label: 'pit' };
  }
  return null;
}

/** Coin value multiplier for a pit kill. */
export function pitLootMultiplier(game: Game): number {
  const streak = game.zones.pit.streak;
  return BALANCE.pitLootShare * Math.max(0.5, 1 - streak * 0.1);
}

import type { BuildingType, Enemy } from '../types';
import { BALANCE, HERO_HEIGHT } from '../data/balance';
import { ENEMIES } from '../data/enemies';
import { chapterOf } from '../data/chapters';
import {
  PIT_BODY_RADIUS,
  PIT_BURN_RADIUS,
  PIT_BURN_SECONDS,
  PIT_BURN_TICK_DAMAGE,
  PIT_BURN_TICK_PER_LEVEL,
  PIT_BURN_TICK_SECONDS,
  PIT_COMBO_MAX_BONUS,
  PIT_COMBO_STEP,
  PIT_COMBO_WINDOW,
  PIT_FERVEUR_EXTRA_HIT,
  PIT_FERVEUR_ERUPTION,
  PIT_FERVEUR_MAX,
  PIT_OVATION_HEAL,
  PIT_TRAP_ARM_SECONDS,
  PIT_TRAP_BLAST,
  PIT_TRAP_COOLDOWN,
  PIT_TRAP_COUNT,
  PIT_TRAP_RADIUS,
  pitClamp,
  pitEntryPoint,
  pitGateAngle,
  pitTrapSpots,
  pitTrialForRound,
  pitWorldPoint,
  type PitTrial,
} from '../data/pit';
import { TRAINING_STATIONS, TRAINING_STATION_RADIUS, trainingExerciseIndex } from '../data/training-circuit';
import { zoneAnchors } from '../data/zone-anchors';
import type { Game } from './game';
import { damageEnemy, spawnCoinBurst, spawnParticle, spawnShock, spawnText } from './world';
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
  fatigue: number;
  points: number;
  exercise: number;
  asked: boolean;
  upgradeDwell: number;
  /** Active workshop (0..2 in the Force → Endurance → Vitesse circuit). */
  station: number;
  /** Seconds the hero has held the active workshop pose. */
  stationTime: number;
  /** Complete three-workshop laps this session. */
  laps: number;
  /** Workshops completed in the current lap (0..2). */
  streak: number;
  /** Seconds since the current lap started (blazing-lap par timer). */
  lapTime: number;
  /** Blazing laps completed this session. */
  fastLaps: number;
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
  /** Crowd fervour, 0..100. Reaching 100 unleashes an ovation. */
  ferveur: number;
  /** Ovation counter (lifetime, saved in flags). */
  ovations: number;
  /** Normal rush or every-third-round champion duel. */
  trial: PitTrial;
  /** Active ember tile (0..2). */
  activeTrap: number;
  /** Hero arming progress on the active tile, 0..1. */
  trapArmed: number;
  /** Seconds before the next tile can be lit. */
  trapCooldown: number;
  /** Visual flash timer after an eruption. */
  trapFlash: number;
  /** Tile that just erupted (for the expanding flash ring and its burn). */
  trapFlashTile: number;
  /** Kill/eruption chain inside the round, and its idle timer. */
  combo: number;
  comboT: number;
  /** Seconds until the next burn tick on the tile that just erupted. */
  trapBurnTick: number;
}

export interface FieldZones {
  training: TrainingState;
  pit: PitState;
}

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

/** Builds the two field zones for the current world and saved flags. */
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
      fatigue: 0,
      points: Number(flags.trainForce ?? 0) + Number(flags.trainEndurance ?? 0) + Number(flags.trainSpeed ?? 0),
      exercise: 0,
      asked: false,
      upgradeDwell: 0,
      station: 0,
      stationTime: 0,
      laps: 0,
      streak: 0,
      lapTime: 0,
      fastLaps: 0,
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
      ferveur: 0,
      ovations: Number(flags.pitOvations ?? 0),
      trial: 'melee',
      activeTrap: 0,
      trapArmed: 0,
      trapCooldown: 0,
      trapFlash: 0,
      trapFlashTile: 0,
      combo: 0,
      comboT: 0,
      trapBurnTick: 0,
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

/** World points of the three workshops for this hero's yard. */
export function trainingStationPoints(game: Game): { x: number; y: number }[] {
  const zone = game.zones.training;
  const angle = pitGateAngle(zone, game.keepX, game.keepY);
  return TRAINING_STATIONS.map((station) => pitWorldPoint(zone, angle, station.localX, station.localY));
}

/** World point of the pit's ember tile `index`. */
export function pitTrapPoint(game: Game, index: number): { x: number; y: number } {
  const zone = game.zones.pit;
  const angle = pitGateAngle(zone, game.keepX, game.keepY);
  const local = pitTrapSpots()[((index % PIT_TRAP_COUNT) + PIT_TRAP_COUNT) % PIT_TRAP_COUNT];
  return pitWorldPoint(zone, angle, local.x, local.y);
}

/** Grants up to `count` training points in the zone's domain, within the cap. */
function awardTrainingPoint(game: Game, zone: TrainingState, count = 1): number {
  const cap = trainingCap(game);
  const total =
    Number(game.save.flags.trainForce ?? 0) +
    Number(game.save.flags.trainEndurance ?? 0) +
    Number(game.save.flags.trainSpeed ?? 0);
  const gain = Math.min(count, Math.max(0, cap - total));
  if (gain > 0) {
    const key = zone.domain === 'force' ? 'trainForce' : zone.domain === 'endurance' ? 'trainEndurance' : 'trainSpeed';
    game.save.flags[key] = Number(game.save.flags[key] ?? 0) + gain;
    zone.points += gain;
    const label = t(zone.domain === 'force' ? 'zone.force' : zone.domain === 'endurance' ? 'zone.endurance' : 'zone.speed');
    spawnText(game, game.hero.x, game.hero.y - 46, `+${gain} ${label}`, '#9fe3ff', 18);
    audio.play('levelup', { volume: 0.3 });
    game.refreshDerived();
    game.host.syncHud();
  }
  if (gain < count) spawnText(game, game.hero.x, game.hero.y - 46, t('zone.trainingCap'), '#ffbc7a', 15);
  return gain;
}

/**
 * E6 — Circuit des Trois Maîtres. The hero starts the session at the yard's
 * centre (0.6 s still, then the domain modal). Three workshops — Force,
 * Endurance, Vitesse — light up one after another; the hero must run to the
 * lit pad and hold the drill (`trainingStationSeconds`). Moving between pads
 * never stops the session: only leaving the yard, an incoming wave or full
 * fatigue closes it. Three workshops make a lap: one point in the chosen
 * domain, plus a second point and coins when the lap beats
 * `trainingLapParSeconds` (a blazing lap).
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
  const inside = dist <= zone.radius * 0.78;
  const moving = game.hero.moving;
  if (zone.active) {
    if (!inside) {
      zone.active = false;
      zone.dwell = 0;
      zone.stationTime = 0;
      zone.streak = 0;
      game.host.toast(t('zone.trainingStop'), 'info');
      return;
    }
    // A wave closes the field: the hero is pulled back before the first enemy.
    if (game.phase === 'prep' && game.prepLeft <= BALANCE.prepWarnLate) {
      zone.active = false;
      zone.stationTime = 0;
      spawnText(game, game.hero.x, game.hero.y - 40, t('zone.waveApproach'), '#ffbc7a', 16);
      return;
    }
    zone.time += dt;
    zone.lapTime += dt;
    zone.fatigue = Math.min(
      100,
      zone.fatigue + (BALANCE.trainingFatiguePerSecond + (zone.level - 1) * 0.3) * dt,
    );
    if (zone.fatigue >= 100) {
      zone.active = false;
      zone.stationTime = 0;
      game.host.toast(t('zone.trainingTired'), 'info');
      spawnText(game, game.hero.x, game.hero.y - 46, t('zone.trainingTired'), '#ffbc7a', 16);
      return;
    }
    const station = Math.max(0, Math.min(TRAINING_STATIONS.length - 1, zone.station));
    zone.exercise = trainingExerciseIndex(station, zone.laps);
    const pad = trainingStationPoints(game)[station];
    const onPad = !!pad && Math.hypot(game.hero.x - pad.x, game.hero.y - pad.y) <= TRAINING_STATION_RADIUS;
    if (onPad && !moving && game.hero.hp > 0) {
      zone.stationTime += dt;
      if (Math.random() < dt * 3.5 && !game.reducedFx) {
        spawnParticle(game, game.hero.x + (Math.random() - 0.5) * 18, game.hero.y, (Math.random() - 0.5) * 14, -12, zone.domain === 'speed' ? '#9fe3ff' : '#ffe2a0', 'dust', 0.4, 3, -18);
      }
      if (zone.stationTime >= BALANCE.trainingStationSeconds) {
        zone.stationTime = 0;
        zone.station = (station + 1) % TRAINING_STATIONS.length;
        zone.streak += 1;
        spawnShock(game, pad.x, pad.y, 52, '#ffe58a', 4, 0.4);
        if (!game.reducedFx) {
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            spawnParticle(game, pad.x, pad.y, Math.cos(a) * 90, Math.sin(a) * 90, '#ffe58a', 'spark', 0.35, 3, 40);
          }
        }
        audio.play('click', { volume: 0.55, pitch: 1.2 });
        if (zone.station === 0) {
          zone.laps += 1;
          zone.streak = 0;
          const lapSecs = zone.lapTime;
          const blazing = lapSecs <= BALANCE.trainingLapParSeconds;
          zone.lapTime = 0;
          zone.exercise = trainingExerciseIndex(0, zone.laps);
          if (blazing) {
            // Blazing lap: a small coin purse and a bonus point (still under
            // the training cap) reward the clean run between the three pads.
            zone.fastLaps += 1;
            const bonus = Math.round(BALANCE.trainingFastCoinBase + BALANCE.trainingFastCoinPerLevel * zone.level);
            game.save.coins += bonus;
            game.save.stats.coinsEarned += bonus;
            spawnText(game, game.hero.x, game.hero.y - 82, t('zone.fastLap', { n: String(bonus) }), '#ffd166', 21);
            spawnShock(game, pad.x, pad.y, 96, '#ffd166', 6, 0.5);
            if (!game.reducedFx) {
              for (let i = 0; i < 10; i++) {
                const a = (i / 10) * Math.PI * 2;
                spawnParticle(game, pad.x, pad.y, Math.cos(a) * 130, Math.sin(a) * 130, '#ffd166', 'spark', 0.4, 3, 40);
              }
            }
            audio.play('coinBig', { volume: 0.6 });
          }
          spawnText(game, game.hero.x, game.hero.y - 60, t('zone.lapDone', { s: lapSecs.toFixed(1) }), '#ffe58a', 19);
          // One call for both points: a single "+2 Force" and one level-up
          // chime, bounded by the remaining room under the cap.
          awardTrainingPoint(game, zone, blazing ? 2 : 1);
          game.host.syncHud();
        } else {
          zone.exercise = trainingExerciseIndex(zone.station, zone.laps);
          spawnText(game, pad.x, pad.y - 44, t('zone.stationDone'), '#e8f6c8', 16);
        }
      }
    } else if (zone.stationTime > 0) {
      // Stepping off the pad (or moving) resets the pose progress.
      zone.stationTime = 0;
    }
    return;
  }
  zone.fatigue = Math.max(0, zone.fatigue - BALANCE.trainingRestPerSecond * dt);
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
  if (zone.fatigue >= 99) {
    zone.dwell = 0;
    return;
  }
  zone.active = true;
  zone.dwell = 0;
  zone.time = 0;
  zone.station = 0;
  zone.stationTime = 0;
  zone.laps = 0;
  zone.streak = 0;
  zone.lapTime = 0;
  zone.fastLaps = 0;
  zone.exercise = trainingExerciseIndex(0, 0);
  game.host.toast(t('zone.trainingStart', { n: String(BALANCE.trainingLapParSeconds) }), 'good');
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

/**
 * Crowd fervour: kills and eruptions fill the gauge. At 100 it fires an
 * ovation immediately and resets to 0. Returns true when the ovation fired.
 */
export function addPitFerveur(game: Game, amount: number): boolean {
  const zone = game.zones?.pit;
  if (!zone || !zone.active || !(amount > 0)) return false;
  // Every kill or eruption feeds the chain: the longer the crowd stays hot,
  // the faster the gauge fills. The chain drops after a short idle window.
  zone.combo += 1;
  zone.comboT = PIT_COMBO_WINDOW;
  if (zone.combo >= 5 && zone.combo % 5 === 0) {
    spawnText(game, game.hero.x, game.hero.y - 72, t('zone.pitCombo', { n: zone.combo }), '#ffb35c', 18);
  }
  const mult = 1 + Math.min(PIT_COMBO_MAX_BONUS, (zone.combo - 1) * PIT_COMBO_STEP);
  zone.ferveur = Math.min(PIT_FERVEUR_MAX, zone.ferveur + amount * mult);
  if (zone.ferveur >= PIT_FERVEUR_MAX) return triggerPitOvation(game);
  return false;
}

/**
 * Ovation: heals the hero, shoves back and staggers every arena fighter and
 * hands a small capped coin purse. Fired when the crowd's fervour hits 100.
 */
export function triggerPitOvation(game: Game): boolean {
  const zone = game.zones.pit;
  if (!zone.active) return false;
  zone.ferveur = 0;
  zone.ovations += 1;
  game.save.flags.pitOvations = zone.ovations;
  if (game.hero.hp > 0) {
    const heal = Math.round(game.hero.maxHp * PIT_OVATION_HEAL);
    game.hero.hp = Math.min(game.hero.maxHp, Math.round(game.hero.hp + heal));
  }
  const bonus = Math.round((12 + 6 * zone.level) * (1 + game.wave * 0.04));
  game.save.coins += bonus;
  game.save.stats.coinsEarned += bonus;
  // The ovation also throws real coins on the sand and re-arms the next
  // ember tile at once: the crowd's reward is a second wind, not a pause.
  spawnCoinBurst(game, zone.x, zone.y, bonus * 0.6, 8);
  zone.trapCooldown = 0;
  zone.comboT = PIT_COMBO_WINDOW;
  spawnShock(game, zone.x, zone.y, 210, '#ffd166', 8, 0.75);
  spawnShock(game, zone.x, zone.y, 140, '#fff2b0', 4, 0.5);
  spawnText(game, game.hero.x, game.hero.y - 64, t('zone.pitOvation'), '#ffe58a', 21);
  spawnText(game, zone.x, zone.y - 28, `+${bonus}`, '#ffd166', 18);
  for (const e of game.enemies) {
    if (!e.alive || !e.pit) continue;
    let dx = e.x - zone.x;
    let dy = e.y - zone.y;
    let d = Math.hypot(dx, dy);
    if (d < 0.001) {
      dx = 1;
      dy = 0;
      d = 1;
    }
    e.kbx += (dx / d) * 430;
    e.kby += (dy / d) * 430;
    e.attackCd = Math.max(e.attackCd, 1.3);
    e.slowPct = Math.max(e.slowPct, 0.5);
    e.slowT = Math.max(e.slowT, 1.4);
    spawnParticle(game, e.x, e.y - 8, (dx / d) * 60, -50, '#ffe58a', 'spark', 0.4, 3);
  }
  game.shake = Math.max(game.shake, 8);
  game.host.toast(t('zone.pitOvation'), 'good');
  audio.play('levelup');
  game.host.syncHud();
  return true;
}

/**
 * Ember eruption: heavy fire damage on every arena fighter inside the blast,
 * knockback, shockwave, and fervour for the crowd. The hero is immune.
 */
export function eruptPitTrap(game: Game): { hit: number } {
  const zone = game.zones.pit;
  if (!zone.active) return { hit: 0 };
  const tile = zone.activeTrap;
  const center = pitTrapPoint(game, tile);
  zone.trapFlash = PIT_BURN_SECONDS;
  zone.trapFlashTile = tile;
  zone.trapBurnTick = 0;
  zone.trapArmed = 0;
  zone.trapCooldown = PIT_TRAP_COOLDOWN;
  zone.activeTrap = (tile + 1) % PIT_TRAP_COUNT;
  spawnShock(game, center.x, center.y, PIT_TRAP_BLAST, '#ff9a3c', 7, 0.55);
  spawnShock(game, center.x, center.y, PIT_TRAP_BLAST * 0.65, '#ffe08a', 4, 0.4);
  spawnText(game, center.x, center.y - 20, t('zone.pitTrap'), '#ffb35c', 20);
  game.shake = Math.max(game.shake, 6);
  audio.play('explosion', { volume: 0.6 });
  if (!game.reducedFx) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      spawnParticle(game, center.x + Math.cos(a) * 14, center.y + Math.sin(a) * 14, Math.cos(a) * 150, Math.sin(a) * 150 - 30, i % 2 ? '#ffb35c' : '#ffe08a', 'spark', 0.45, 3.4, 60);
    }
  }
  const heroHit = Math.max(1, Number(game.hero.damage) || 1);
  // A hot crowd raises the flames: up to double damage at full fervour.
  const heat = 1 + Math.min(1, Math.max(0, zone.ferveur) / PIT_FERVEUR_MAX);
  const dmg = (heroHit * (2.2 + 0.2 * zone.level) + game.hero.maxHp * 0.04) * heat;
  let hit = 0;
  for (const e of game.enemies) {
    if (!e.alive || !e.pit) continue;
    const d = Math.hypot(e.x - center.x, e.y - center.y);
    if (d > PIT_TRAP_BLAST + e.radius) continue;
    hit += 1;
    let dx = e.x - center.x;
    let dy = e.y - center.y;
    if (d < 0.001) {
      dx = e.x - zone.x;
      dy = e.y - zone.y;
      if (Math.hypot(dx, dy) < 0.001) {
        dx = 1;
        dy = 0;
      }
    }
    const dn = Math.hypot(dx, dy) || 1;
    dx /= dn;
    dy /= dn;
    e.kbx += dx * 420;
    e.kby += dy * 420;
    damageEnemy(game, e, dmg, true, 'skill');
  }
  const gain = PIT_FERVEUR_ERUPTION + PIT_FERVEUR_EXTRA_HIT * Math.max(0, hit - 1);
  addPitFerveur(game, gain);
  game.host.syncHud();
  return { hit };
}

/** E7 — one pit round: 4–8 attackers, 90 s cap, no loot outside rounds. */
export function startPitRound(game: Game): void {
  const zone = game.zones.pit;
  if (zone.active || zone.cooldown > 0) return;
  zone.active = true;
  zone.gateOpen = false;
  zone.countdown = 0;
  zone.roundTime = BALANCE.pitRoundSeconds;
  zone.round += 1;
  zone.trial = pitTrialForRound(zone.round);
  zone.ferveur = 0;
  zone.trapArmed = 0;
  zone.trapCooldown = 0;
  zone.trapFlash = 0;
  zone.trapFlashTile = 0;
  zone.combo = 0;
  zone.comboT = 0;
  zone.trapBurnTick = 0;
  zone.activeTrap = (zone.round - 1) % PIT_TRAP_COUNT;
  game.save.flags.pitRounds = zone.round;
  const chapter = chapterOf(game.wave);
  // Chapter-appropriate fighters for a livelier ring: bandits, wolves, then
  // goblins, spiders, skeletons and necromancers join the card as the
  // campaign advances. Only bodies that fit between the gate pillars
  // (`PIT_BODY_RADIUS`) are eligible: a wider fighter would clip the masonry.
  const pool = ['bandit', 'pillard', 'loup', 'gobelin', 'araignee', 'squelette', 'necromancien'].filter(
    (id) => ENEMIES[id] && ENEMIES[id].chapter <= Math.max(1, chapter) && ENEMIES[id].radius <= PIT_BODY_RADIUS,
  );
  const count = Math.min(8, 4 + Math.floor(zone.level / 2) + (zone.round % 2));
  const spawned: Enemy[] = [];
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
    const entry = pitEntryPoint(zone, game.keepX, game.keepY, spawned.length, count);
    e.x = entry.x;
    e.y = entry.y;
    // A short rush through the gate: the fight starts within half a second.
    e.pitEnter = 0.45 + spawned.length * 0.05;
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
    spawned.push(e);
    spawnParticle(game, e.x, e.y - 10, 0, -40, '#e6d3a4', 'dust', 0.6, 5);
  }
  // Every third round ends with a champion duel: the last fighter of the
  // squad becomes an elite with more health and heavier blows.
  if (zone.trial === 'champion') {
    const champion = spawned[spawned.length - 1];
    if (champion) {
      champion.elite = true;
      champion.scale = Math.max(champion.scale ?? 1, 1.25);
      champion.hp = Math.round(champion.hp * 1.9);
      champion.maxHp = champion.hp;
      champion.damage *= 1.25;
      spawnText(game, champion.x, champion.y - 50, t('zone.pitChampionName'), '#ffcf5e', 22);
    }
    game.host.toast(t('zone.pitChampion'), 'bad');
  } else {
    game.host.toast(t('zone.pitStart', { n: String(count) }), 'bad');
  }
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
  const leftoverFerveur = zone.ferveur;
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
    // Leftover fervour turns into a small purse at the bell.
    const ferveurBonus = Math.round(leftoverFerveur * 0.3 * (1 + zone.level * 0.25) * (1 + game.wave * 0.02));
    if (ferveurBonus > 0) {
      game.save.coins += ferveurBonus;
      game.save.stats.coinsEarned += ferveurBonus;
      spawnText(game, zone.x, zone.y - 64, t('zone.pitFerveurBonus', { n: String(ferveurBonus) }), '#ffe58a', 16);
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
  zone.ferveur = 0;
  zone.trapArmed = 0;
  zone.trapCooldown = 0;
  zone.combo = 0;
  zone.comboT = 0;
  zone.trapFlash = 0;
  zone.trapBurnTick = 0;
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
  if (zone.trapFlash > 0) zone.trapFlash = Math.max(0, zone.trapFlash - dt);
  const heroDist = Math.hypot(game.hero.x - zone.x, game.hero.y - zone.y);
  const inside = heroDist <= Math.min(zone.rx, zone.ry) * 0.9;
  if (!zone.active) {
    zone.trapArmed = 0;
    if (zone.trapCooldown > 0) zone.trapCooldown = Math.max(0, zone.trapCooldown - dt);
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
  // The crowd's combo cools down when the hero stops hitting.
  if (zone.comboT > 0) {
    zone.comboT = Math.max(0, zone.comboT - dt);
    if (zone.comboT <= 0) zone.combo = 0;
  }
  // The tile that just erupted stays alight: enemies standing in its flames
  // take repeated damage while the hero is free to pick the next target.
  if (zone.trapFlash > 0) {
    zone.trapBurnTick -= dt;
    if (zone.trapBurnTick <= 0) {
      zone.trapBurnTick = PIT_BURN_TICK_SECONDS;
      const burnCenter = pitTrapPoint(game, zone.trapFlashTile);
      const tickDmg = Math.max(1, Number(game.hero.damage) || 1) * (PIT_BURN_TICK_DAMAGE + PIT_BURN_TICK_PER_LEVEL * zone.level);
      let scorched = 0;
      for (const e of game.enemies) {
        if (!e.alive || !e.pit) continue;
        if (Math.hypot(e.x - burnCenter.x, e.y - burnCenter.y) > PIT_BURN_RADIUS + e.radius) continue;
        scorched += 1;
        damageEnemy(game, e, tickDmg, false, 'skill');
      }
      if (scorched > 0 && !game.reducedFx) {
        spawnParticle(game, burnCenter.x, burnCenter.y, (Math.random() - 0.5) * 60, -70, '#ff9a3c', 'spark', 0.35, 3, 40);
      }
      if (!game.enemies.some((e) => e.alive && e.pit)) {
        endPitRound(game, 'clear');
        return;
      }
    }
  }
  // Ember tiles: standing on the lit tile arms it, then it erupts.
  if (zone.trapCooldown > 0) zone.trapCooldown = Math.max(0, zone.trapCooldown - dt);
  const tile = pitTrapPoint(game, zone.activeTrap);
  const onTile = Math.hypot(game.hero.x - tile.x, game.hero.y - tile.y) <= PIT_TRAP_RADIUS;
  if (onTile && zone.trapCooldown <= 0) {
    zone.trapArmed = Math.min(1, zone.trapArmed + dt / PIT_TRAP_ARM_SECONDS);
    if (zone.trapArmed >= 1) {
      eruptPitTrap(game);
      if (!zone.active) return;
      if (!game.enemies.some((e) => e.alive && e.pit)) {
        endPitRound(game, 'clear');
      }
    }
  } else if (zone.trapArmed > 0) {
    zone.trapArmed = Math.max(0, zone.trapArmed - dt / Math.max(0.05, PIT_TRAP_ARM_SECONDS));
  }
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

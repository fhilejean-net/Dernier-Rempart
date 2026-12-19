import { beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import {
  PIT_BURN_RADIUS,
  PIT_BURN_SECONDS,
  PIT_COMBO_STEP,
  PIT_COMBO_WINDOW,
  PIT_FERVEUR_CHAMPION,
  PIT_FERVEUR_ERUPTION,
  PIT_FERVEUR_KILL,
  PIT_FERVEUR_MAX,
  PIT_OVATION_HEAL,
  PIT_PORTAL_HALF,
  PIT_TRAP_ARM_SECONDS,
  PIT_TRAP_COUNT,
  pitEntryPoint,
  pitLocalPoint,
  pitTrialForRound,
} from '../src/data/pit';
import { addPitFerveur, endPitRound, pitLootMultiplier, pitTrapPoint, startPitRound, updatePit } from '../src/game/field-zones';
import { damageEnemy } from '../src/game/world';
import { makeGame } from './helpers/game';

describe('E7 — fosse à ennemis', () => {
  let game: ReturnType<typeof makeGame>['game'];
  let save: ReturnType<typeof makeGame>['save'];

  beforeEach(() => {
    const made = makeGame();
    game = made.game;
    save = made.save;
    game.wave = 4;
    game.phase = 'prep';
    game.prepLeft = 80;
    game.hero.x = game.zones.pit.x;
    game.hero.y = game.zones.pit.y;
    game.hero.moving = false;
  });

  it('reste verrouillée avant la vague 4 et avant le Donjon 2', () => {
    game.wave = 3;
    save.dungeon = 1;
    for (let i = 0; i < 30; i++) updatePit(game, 0.1);
    expect(game.zones.pit.active).toBe(false);
    expect(game.enemies.length).toBe(0);
  });

  it('démarre la manche après 0,6 s immobile dans l’arène, jamais en mouvement', () => {
    game.hero.moving = true;
    for (let i = 0; i < 20; i++) updatePit(game, 0.1);
    expect(game.zones.pit.active).toBe(false);
    game.hero.moving = false;
    for (let i = 0; i < 5; i++) updatePit(game, 0.1);
    expect(game.zones.pit.active).toBe(false);
    for (let i = 0; i < 2; i++) updatePit(game, 0.1);
    expect(game.zones.pit.active).toBe(true);
    expect(game.enemies.every((e) => e.pit)).toBe(true);
  });

  it('une manche fait entrer 4 à 8 ennemis par la porte, tous marqués pit', () => {
    startPitRound(game);
    expect(game.zones.pit.active).toBe(true);
    expect(game.zones.pit.gateOpen).toBe(false);
    expect(game.enemies.length).toBeGreaterThanOrEqual(4);
    expect(game.enemies.length).toBeLessThanOrEqual(8);
    const zone = game.zones.pit;
    for (const e of game.enemies) {
      expect(e.pit).toBe(true);
      // H — the ellipse is rotated with the gate: measure in its local frame.
      const local = pitLocalPoint(zone, game.keepX, game.keepY, e.x, e.y);
      const norm = Math.hypot(local.x / zone.rx, local.y / zone.ry);
      // G — no fighter materialises in the sand: the squad musters just
      // outside the gate on the keep's side (+Z), not behind the palisade.
      expect(norm, `ennemi ${e.id} à la porte`).toBeGreaterThan(0.95);
      expect(local.y, `ennemi ${e.id} du bon côté de la herse`).toBeGreaterThan(zone.ry + 20);
      expect(Math.abs(local.x) + e.radius, `ennemi ${e.id} entre les piliers`).toBeLessThanOrEqual(PIT_PORTAL_HALF + 0.01);
      expect(e.pitEnter ?? 0, `ennemi ${e.id} en cours d’entrée`).toBeGreaterThan(0);
      const expected = pitEntryPoint(zone, game.keepX, game.keepY, game.enemies.indexOf(e), game.enemies.length);
      expect(Math.hypot(e.x - expected.x, e.y - expected.y), `ennemi ${e.id} à sa place`).toBeLessThan(1e-6);
    }
  });

  it('traverse réellement la porte : la traversée reste dans l’ouverture', () => {
    startPitRound(game);
    game.phase = 'wave';
    game.plan.total = 999;
    game.spawnedTotal = 999;
    game.spawnIndex = 999;
    game.spawnQueue = [];
    game.hero.maxHp = 1e9;
    game.hero.hp = 1e9;
    // Measure the walk-in itself: a lethal auto-attack would remove fighters
    // mid-test (and shift their indices) after they had already crossed.
    game.hero.damage = 0;
    const zone = game.zones.pit;
    const initial = game.enemies.filter((e) => e.pit);
    const crossed = new Set<number>();
    for (let step = 0; step < 80; step++) {
      const before = new Map(game.enemies.map((e) => [e.id, pitLocalPoint(zone, game.keepX, game.keepY, e.x, e.y)]));
      game.update(0.05);
      for (const e of game.enemies) {
        if (!e.alive || !e.pit) continue;
        const prev = before.get(e.id);
        const now = pitLocalPoint(zone, game.keepX, game.keepY, e.x, e.y);
        if (!prev || prev.y <= zone.ry || now.y > zone.ry) continue;
        // The fighter is crossing the gate plane this frame: its body must be
        // inside the masonry opening, never through a palisade rail.
        expect(Math.abs(now.x) + e.radius, `ennemi ${e.id} traverse la porte`).toBeLessThanOrEqual(PIT_PORTAL_HALF + 0.01);
        crossed.add(e.id);
      }
    }
    const fighters = game.enemies.filter((e) => e.pit);
    expect(fighters.length, 'un combattant a disparu du test').toBe(initial.length);
    expect(crossed.size, 'aucun combattant n’a traversé la porte').toBe(initial.length);
    for (const e of fighters) {
      const local = pitLocalPoint(zone, game.keepX, game.keepY, e.x, e.y);
      expect(Math.hypot(local.x / zone.rx, local.y / zone.ry)).toBeLessThanOrEqual(1.001);
    }
  });

  it('les ennemis de fosse survivent plusieurs coups d’un héros maxé', () => {
    game.hero.damage = 5000;
    startPitRound(game);
    for (const e of game.enemies) {
      expect(e.pit).toBe(true);
      // Level 1: 4 hits; the cap grows to 6 hits at level 5.
      expect(e.hp).toBeGreaterThanOrEqual(5000 * 4);
      expect(e.hp).toBeLessThanOrEqual(5000 * 6);
    }
  });

  it('une manche complète finit avant 90 s et donne son butin, niveaux 1 et 5', () => {
    for (const level of [1, 5]) {
      const made = makeGame();
      const g = made.game;
      g.wave = 6;
      g.phase = 'wave';
      g.plan.total = 999;
      g.spawnedTotal = 999;
      g.spawnIndex = 999;
      g.spawnQueue = [];
      g.zones.pit.level = level;
      g.hero.damage = 5000;
      g.hero.maxHp = 1e9;
      g.hero.hp = 1e9;
      g.hero.x = g.zones.pit.x;
      g.hero.y = g.zones.pit.y;
      const before = g.coins.reduce((n, c) => n + c.value, 0);
      startPitRound(g);
      let t = 0;
      let swing = 0;
      // Drive the arena directly: only the pit's clock, its 4–6 hit enemies
      // and their loot are measured, without the wave/summary machinery.
      g.phase = 'wave';
      g.prepLeft = 0;
      while (g.zones.pit.active && t < 90) {
        updatePit(g, 0.05);
        swing -= 0.05;
        if (swing <= 0) {
          const target = g.enemies.find((e) => e.alive && e.pit);
          if (!target) break;
          damageEnemy(g, target, 5000, false, 'hero');
          swing = 1 / Math.max(0.2, g.hero.rate);
        }
        t += 0.05;
      }
      if (g.zones.pit.active) updatePit(g, 0.05);
      expect(g.zones.pit.active, `niveau ${level} toujours actif`).toBe(false);
      expect(t, `niveau ${level} : manche trop longue`).toBeLessThan(90);
      expect(g.zones.pit.streak, `niveau ${level} : manche non gagnée`).toBe(1);
      // A clear leaves time on the 90 s clock; a timeout would not.
      expect(g.zones.pit.roundTime, `niveau ${level} : expiration, pas clear`).toBeGreaterThan(0);
      const loot = g.coins.reduce((n, c) => n + c.value, 0);
      expect(loot, `niveau ${level} : aucun butin`).toBeGreaterThan(before);
    }
  });

  it('le butin de fosse vaut ~35 % d’une vague et décroît avec la série', () => {
    startPitRound(game);
    game.zones.pit.streak = 0;
    const first = pitLootMultiplier(game);
    expect(first).toBeCloseTo(BALANCE.pitLootShare, 5);
    game.zones.pit.streak = 3;
    const third = pitLootMultiplier(game);
    expect(third).toBeLessThan(first);
    expect(third / first).toBeCloseTo(0.7, 5);
    game.zones.pit.streak = 20;
    expect(pitLootMultiplier(game)).toBeGreaterThanOrEqual(BALANCE.pitLootShare * 0.5);
  });

  it('aucun ennemi ne quitte l’arène pendant 5 s de combat', () => {
    startPitRound(game);
    game.phase = 'wave';
    game.plan.total = 999;
    game.spawnedTotal = 999;
    game.spawnIndex = 999;
    game.spawnQueue = [];
    game.hero.maxHp = 1e9;
    game.hero.hp = 1e9;
    const zone = game.zones.pit;
    for (let i = 0; i < 100; i++) {
      game.update(0.05);
      for (const e of game.enemies) {
        if (!e.alive || !e.pit) continue;
        // During the 1.2 s gate walk-in the fighter is outside by design.
        if ((e.pitEnter ?? 0) > 0) continue;
        const local = pitLocalPoint(zone, game.keepX, game.keepY, e.x, e.y);
        const norm = Math.hypot(local.x / zone.rx, local.y / zone.ry);
        expect(norm, `ennemi ${e.id} à ${norm.toFixed(2)}`).toBeLessThanOrEqual(1.001);
      }
    }
    // Once the round is running, every fighter is inside the palisade.
    for (const e of game.enemies) {
      if (!e.alive || !e.pit) continue;
      const local = pitLocalPoint(zone, game.keepX, game.keepY, e.x, e.y);
      const norm = Math.hypot(local.x / zone.rx, local.y / zone.ry);
      expect(norm, `ennemi ${e.id} après 5 s`).toBeLessThanOrEqual(1.001);
    }
  });

  it('la fosse se ferme 5 s avant la vague et éjecte les combattants', () => {
    startPitRound(game);
    game.phase = 'prep';
    game.prepLeft = BALANCE.prepWarnLate;
    updatePit(game, 0.1);
    expect(game.zones.pit.active).toBe(false);
    expect(game.zones.pit.gateOpen).toBe(true);
    expect(game.enemies.some((e) => e.alive && e.pit)).toBe(false);
  });

  it('un KO éjecte sans perte de pièces et sans tuer la progression', () => {
    startPitRound(game);
    const coins = save.coins;
    const streakBefore = game.zones.pit.streak;
    // Off-centre, as in a real fight: the ejection must push the hero clear of
    // the palisade.
    game.hero.x = game.zones.pit.x + game.zones.pit.rx * 0.5;
    game.hero.hp = 0;
    updatePit(game, 0.1);
    expect(game.zones.pit.active).toBe(false);
    expect(save.coins).toBe(coins);
    const dist = Math.hypot(game.hero.x - game.zones.pit.x, game.hero.y - game.zones.pit.y);
    expect(dist).toBeGreaterThan(game.zones.pit.rx);
    expect(game.hero.hp).toBeGreaterThanOrEqual(game.hero.maxHp * 0.35);
    // COOLDOWN of 10s before the next round, and no streak gain on KO.
    expect(game.zones.pit.cooldown).toBeGreaterThan(0);
    expect(game.zones.pit.streak).toBe(streakBefore);
  });

  it('pas de butin de fosse en dehors des manches : les ennemis pit sont retirés', () => {
    startPitRound(game);
    const before = save.coins;
    endPitRound(game, 'clear');
    expect(game.enemies.some((e) => e.pit && e.alive)).toBe(false);
    expect(save.coins).toBeGreaterThanOrEqual(before);
    // The streak counter is the only thing that improves outside a round.
    expect(game.zones.pit.streak).toBe(1);
  });

  it('les dalles ardentes s’arment sous les pieds et infligent des dégâts sans toucher le héros', () => {
    startPitRound(game);
    const zone = game.zones.pit;
    expect(zone.activeTrap).toBe(0);
    expect(zone.trial).toBe('melee');
    const tile = pitTrapPoint(game, 0);
    const target = game.enemies.find((e) => e.alive && e.pit)!;
    target.x = tile.x;
    target.y = tile.y;
    target.pitEnter = 0;
    target.kbx = 0;
    target.kby = 0;
    const hpBefore = target.hp;
    game.hero.x = tile.x;
    game.hero.y = tile.y;
    game.hero.moving = false;
    const heroHp = game.hero.hp;
    // A bit more than the arming time: the tile lights and erupts.
    for (let t = 0; t < PIT_TRAP_ARM_SECONDS + 0.3; t += 0.05) updatePit(game, 0.05);
    expect(zone.activeTrap).toBe(1);
    expect(zone.trapFlash).toBeGreaterThan(0);
    expect(zone.trapCooldown).toBeGreaterThan(0);
    expect(zone.trapArmed).toBe(0);
    expect(target.hp).toBeLessThan(hpBefore);
    expect(target.kbx !== 0 || target.kby !== 0).toBe(true);
    expect(zone.ferveur).toBeGreaterThanOrEqual(PIT_FERVEUR_ERUPTION);
    // The eruption is the crowd's fire: the hero standing on the tile is safe.
    expect(game.hero.hp).toBe(heroHp);
  });

  it('la ferveur remplit la jauge à 100, déclenche une ovation et se vide', () => {
    startPitRound(game);
    const zone = game.zones.pit;
    game.hero.hp = Math.round(game.hero.maxHp * 0.4);
    const lowHp = game.hero.hp;
    const coins = save.coins;
    const target = game.enemies.find((e) => e.alive && e.pit)!;
    target.attackCd = 0.2;
    target.slowPct = 0;
    target.kbx = 0;
    target.kby = 0;
    const ovations = zone.ovations;
    expect(addPitFerveur(game, PIT_FERVEUR_MAX * 0.5)).toBe(false);
    expect(zone.ferveur).toBeCloseTo(PIT_FERVEUR_MAX * 0.5, 5);
    expect(addPitFerveur(game, PIT_FERVEUR_MAX * 0.6)).toBe(true);
    expect(zone.ferveur).toBe(0);
    expect(zone.ovations).toBe(ovations + 1);
    expect(save.flags.pitOvations).toBe(zone.ovations);
    expect(game.hero.hp).toBeGreaterThan(lowHp);
    expect(game.hero.hp).toBeLessThanOrEqual(Math.round(game.hero.maxHp * (0.4 + PIT_OVATION_HEAL)) + 1);
    expect(save.coins).toBeGreaterThan(coins);
    // Every arena fighter is shoved back and staggered.
    expect(target.attackCd).toBeGreaterThanOrEqual(1.3);
    expect(target.slowPct).toBeGreaterThanOrEqual(0.5);
    expect(target.kbx !== 0 || target.kby !== 0).toBe(true);
  });

  it('un combattant de fosse tué remplit la ferveur', () => {
    startPitRound(game);
    const zone = game.zones.pit;
    const target = game.enemies.find((e) => e.alive && e.pit)!;
    zone.ferveur = 0;
    game.killEnemy(target);
    expect(target.alive).toBe(false);
    expect(zone.ferveur).toBe(PIT_FERVEUR_KILL);
    expect(zone.combo).toBe(1);
  });

  it('le combo amplifie les gains de ferveur et retombe après une pause', () => {
    startPitRound(game);
    const zone = game.zones.pit;
    zone.ferveur = 0;
    expect(addPitFerveur(game, PIT_FERVEUR_KILL)).toBe(false);
    expect(zone.combo).toBe(1);
    expect(zone.ferveur).toBeCloseTo(PIT_FERVEUR_KILL, 5);
    const afterFirst = zone.ferveur;
    expect(addPitFerveur(game, PIT_FERVEUR_KILL)).toBe(false);
    expect(zone.combo).toBe(2);
    // Second hit in the chain is worth 12 % more.
    expect(zone.ferveur - afterFirst).toBeCloseTo(PIT_FERVEUR_KILL * (1 + PIT_COMBO_STEP), 5);
    // A pause longer than the combo window drops the chain back to zero.
    zone.comboT = 0.05;
    updatePit(game, 0.1);
    expect(zone.combo).toBe(0);
    expect(zone.comboT).toBe(0);
    zone.ferveur = 0;
    addPitFerveur(game, PIT_FERVEUR_KILL);
    expect(zone.ferveur).toBeCloseTo(PIT_FERVEUR_KILL, 5);
    expect(addPitFerveur(game, 1e-6)).toBe(false);
    expect(zone.comboT).toBeGreaterThan(PIT_COMBO_WINDOW - 0.01);
  });

  it('la dalle qui vient d’éclater brûle les ennemis dans son rayon, jamais le héros', () => {
    startPitRound(game);
    const zone = game.zones.pit;
    const tile = pitTrapPoint(game, 0);
    const inside = game.enemies.find((e) => e.alive && e.pit)!;
    inside.x = tile.x + PIT_BURN_RADIUS * 0.4;
    inside.y = tile.y;
    inside.pitEnter = 0;
    inside.kbx = 0;
    inside.kby = 0;
    const far = game.enemies.filter((e) => e.alive && e.pit && e !== inside)[0]!;
    far.x = tile.x + PIT_BURN_RADIUS * 4;
    far.y = tile.y;
    far.pitEnter = 0;
    const hpInside = inside.hp;
    const hpFar = far.hp;
    const heroHp = game.hero.hp;
    // Eruption at zero health-free tile: hero stands in the flames unharmed.
    game.hero.x = tile.x;
    game.hero.y = tile.y;
    zone.trapFlash = PIT_BURN_SECONDS;
    zone.trapFlashTile = 0;
    zone.trapBurnTick = 0;
    updatePit(game, 0.05);
    expect(inside.hp, 'l’ennemi dans les flammes brûle').toBeLessThan(hpInside);
    expect(far.hp, 'l’ennemi hors du rayon est épargné').toBe(hpFar);
    expect(game.hero.hp, 'le héros ne brûle jamais').toBe(heroHp);
  });

  it('toutes les trois manches, le dernier combattant est un champion', () => {
    const zone = game.zones.pit;
    expect(pitTrialForRound(1)).toBe('melee');
    expect(pitTrialForRound(2)).toBe('melee');
    expect(pitTrialForRound(3)).toBe('champion');
    expect(pitTrialForRound(6)).toBe('champion');
    zone.round = 2;
    startPitRound(game);
    expect(zone.round).toBe(3);
    expect(zone.trial).toBe('champion');
    const fighters = game.enemies.filter((e) => e.pit);
    const champion = fighters[fighters.length - 1];
    const others = fighters.slice(0, -1);
    expect(champion.elite).toBe(true);
    expect(champion.scale ?? 1).toBeGreaterThanOrEqual(1.25);
    expect(others.every((e) => !e.elite)).toBe(true);
    // Four hits of a level-1 hero, boosted by the champion multiplier.
    const baseHp = Math.max(1, Number(game.hero.damage) || 1) * 4;
    expect(champion.maxHp).toBeGreaterThanOrEqual(Math.round(baseHp * 1.9) - 1);
    zone.ferveur = 0;
    zone.combo = 0;
    game.killEnemy(champion);
    // Kill gain first, then the champion bonus boosted by the fresh combo step.
    expect(zone.ferveur).toBeCloseTo(PIT_FERVEUR_KILL + PIT_FERVEUR_CHAMPION * (1 + PIT_COMBO_STEP), 5);
    // The next round returns to a normal rush.
    endPitRound(game, 'clear');
    zone.cooldown = 0;
    startPitRound(game);
    expect(zone.trial).toBe('melee');
    expect(game.enemies.filter((e) => e.pit).every((e) => !e.elite)).toBe(true);
    expect(zone.combo).toBe(0);
  });

  it('les combattants de fosse tiennent tous entre les piliers du portail, même aux chapitres avancés', () => {
    // Chapter 4 (wave 31+): the pool must never pick a body wider than the
    // doorway (crapaud, orc...), or its shoulders would clip the masonry.
    game.wave = 31;
    const zone = game.zones.pit;
    for (let round = 0; round < 12; round++) {
      zone.cooldown = 0;
      startPitRound(game);
      for (const e of game.enemies) {
        if (!e.alive || !e.pit) continue;
        expect(e.radius, `${e.def.id} trop large pour la porte`).toBeLessThanOrEqual(13);
        const local = pitLocalPoint(zone, game.keepX, game.keepY, e.x, e.y);
        expect(Math.abs(local.x) + e.radius, `${e.def.id} mord un pilier`).toBeLessThanOrEqual(PIT_PORTAL_HALF + 0.01);
      }
      endPitRound(game, 'clear');
    }
  });

  it('la manche suivante s’enchaîne vite : cooldown court après une victoire', () => {
    startPitRound(game);
    endPitRound(game, 'clear');
    expect(game.zones.pit.cooldown).toBeLessThanOrEqual(3);
    expect(game.zones.pit.cooldown).toBeGreaterThan(0);
  });

  it('la ferveur restante est convertie en pièces et la manche remet la jauge et les dalles à zéro', () => {
    const zone = game.zones.pit;
    zone.round = 4; // next round is 5: the leftover purse uses that level/wave
    startPitRound(game);
    expect(zone.ferveur).toBe(0);
    expect(zone.trapArmed).toBe(0);
    expect(zone.activeTrap).toBe((zone.round - 1) % PIT_TRAP_COUNT);
    zone.ferveur = 80;
    zone.trapArmed = 0.7;
    const coins = save.coins;
    const expected = Math.round(80 * 0.3 * (1 + zone.level * 0.25) * (1 + game.wave * 0.02));
    endPitRound(game, 'clear');
    expect(save.coins - coins).toBe(expected);
    expect(zone.ferveur).toBe(0);
    expect(zone.trapArmed).toBe(0);
    expect(zone.trapCooldown).toBe(0);
  });
});

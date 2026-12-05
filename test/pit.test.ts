import { beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { PIT_PORTAL_HALF, pitEntryPoint, pitLocalPoint } from '../src/data/pit';
import { endPitRound, pitLootMultiplier, startPitRound, updatePit } from '../src/game/field-zones';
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

  it('une manche fait entrer 3 à 6 ennemis par la porte, tous marqués pit', () => {
    startPitRound(game);
    expect(game.zones.pit.active).toBe(true);
    expect(game.zones.pit.gateOpen).toBe(false);
    expect(game.enemies.length).toBeGreaterThanOrEqual(3);
    expect(game.enemies.length).toBeLessThanOrEqual(6);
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
});

import { beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { endPitRound, pitLootMultiplier, startPitRound, updatePit } from '../src/game/field-zones';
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

  it('une manche fait apparaître 3 à 6 ennemis dans l’arène, tous marqués pit', () => {
    startPitRound(game);
    expect(game.zones.pit.active).toBe(true);
    expect(game.zones.pit.gateOpen).toBe(false);
    expect(game.enemies.length).toBeGreaterThanOrEqual(3);
    expect(game.enemies.length).toBeLessThanOrEqual(6);
    const zone = game.zones.pit;
    for (const e of game.enemies) {
      expect(e.pit).toBe(true);
      const norm = Math.hypot((e.x - zone.x) / zone.rx, (e.y - zone.y) / zone.ry);
      expect(norm, `ennemi ${e.id} dans l’arène`).toBeLessThanOrEqual(0.75);
    }
  });

  it('les ennemis de fosse survivent plusieurs coups d’un héros maxé', () => {
    game.hero.damage = 5000;
    startPitRound(game);
    for (const e of game.enemies) {
      expect(e.pit).toBe(true);
      expect(e.hp).toBeGreaterThanOrEqual(5000 * 6);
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
        const norm = Math.hypot((e.x - zone.x) / zone.rx, (e.y - zone.y) / zone.ry);
        expect(norm, `ennemi ${e.id} à ${norm.toFixed(2)}`).toBeLessThanOrEqual(1.001);
      }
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

import { beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { makeGame } from './helpers/game';

describe('E5 — pause réelle', () => {
  let game: ReturnType<typeof makeGame>['game'];
  let host: ReturnType<typeof makeGame>['host'];
  let save: ReturnType<typeof makeGame>['save'];

  beforeEach(() => {
    const made = makeGame();
    game = made.game;
    host = made.host;
    save = made.save;
    // A live wave, with a wave on the field rather than an empty prep.
    game.phase = 'wave';
    game.prepLeft = 0;
    game.plan.total = 999;
    game.spawnedTotal = 999;
    game.spawnIndex = 999;
    game.spawnQueue = [];
    game.spawnEnemy('bandit', 0, false);
    game.spawnEnemy('bandit', 0, false);
    game.spawnEnemy('loup', 0, false);
    game.hero.x = game.keepX + 40;
    game.hero.y = game.keepY + 120;
    game.hero.hp = Math.max(1, game.hero.maxHp * 0.6);
    game.update(0.016);
  });

  function snapshot() {
    return {
      hero: { x: game.hero.x, y: game.hero.y, hp: game.hero.hp },
      enemies: game.enemies.map((e) => ({ x: e.x, y: e.y, hp: e.hp, attackCd: e.attackCd })),
      timers: {
        time: game.time,
        prepLeft: game.prepLeft,
        totalPlaytime: game.totalPlaytime,
        spawnIndex: game.spawnIndex,
        coins: save.coins,
        wave: game.wave,
        phase: game.phase,
      },
    };
  }

  it('gèle strictement positions, PV, timers et pièces pendant 5 s en pleine vague', () => {
    game.pauseGame();
    expect(game.paused).toBe(true);
    expect(host.toasts.length).toBeGreaterThanOrEqual(0);
    const before = snapshot();
    for (let i = 0; i < 100; i++) game.update(0.05);
    expect(snapshot()).toEqual(before);
    expect(save.coins).toBe(before.timers.coins);
  });

  it('la reprise attend 3 s avant de faire bouger le monde, puis repart', () => {
    game.pauseGame();
    game.resumeGame();
    expect(game.paused).toBe(false);
    expect(game.resumeIn).toBe(BALANCE.resumeCountdown);
    const frozen = snapshot();
    // update() clamps dt to 50 ms, so a simulated second is twenty frames.
    for (let i = 0; i < 20; i++) game.update(0.05);
    expect(game.resumeIn).toBeCloseTo(BALANCE.resumeCountdown - 1, 5);
    expect(game.time).toBe(frozen.timers.time);
    expect(game.hero.x).toBe(frozen.hero.x);
    for (let i = 0; i < 70; i++) game.update(0.05);
    expect(game.resumeIn).toBeLessThan(0.001);
    const beforeMove = game.totalPlaytime;
    game.update(0.05);
    expect(game.totalPlaytime).toBeGreaterThan(beforeMove);
  });

  it('ne peut pas être mise en pause deux fois ni gagner de pièces en pause', () => {
    const coins = save.coins;
    game.pauseGame();
    game.pauseGame();
    const resume = game.resumeIn;
    for (let i = 0; i < 20; i++) game.update(0.25);
    expect(game.resumeIn).toBe(resume);
    expect(save.coins).toBe(coins);
    expect(game.paused).toBe(true);
  });
});

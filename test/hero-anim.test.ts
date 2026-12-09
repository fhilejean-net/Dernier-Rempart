import { describe, expect, it } from 'vitest';
import { attackNeedsRestart } from '../src/data/hero-anim';
import { makeGame } from './helpers/game';

describe('animation du héros — attaques à la suite', () => {
  it('une nouvelle attaque relance le clip même si la clé est déjà « attack »', () => {
    // First swing: the clip starts.
    expect(attackNeedsRestart('idle', 0, 1)).toBe(true);
    // Same swing, clip running: leave it alone.
    expect(attackNeedsRestart('attack', 1, 1)).toBe(false);
    // Second swing while the key is still 'attack': the finished clip must
    // restart, or the king freezes on his last frame.
    expect(attackNeedsRestart('attack', 1, 2)).toBe(true);
    expect(attackNeedsRestart('attack', 2, 3)).toBe(true);
  });

  it('le jeu compte chaque coup porté, même à cadence maximale', () => {
    const { game } = makeGame();
    game.hero.rate = 50;
    game.hero.damage = 1;
    game.hero.attackCd = 0;
    game.phase = 'wave';
    game.spawnEnemy('bandit', 0, false);
    const enemy = game.enemies[0];
    enemy.hp = 1e9;
    enemy.maxHp = 1e9;
    enemy.x = game.hero.x + 20;
    enemy.y = game.hero.y;
    const before = game.hero.swing;
    for (let i = 0; i < 20; i++) game.update(0.05);
    expect(game.hero.swing, 'plusieurs coups enchaînés').toBeGreaterThan(before);
    expect(game.hero.swing - before).toBeGreaterThanOrEqual(3);
  });
});

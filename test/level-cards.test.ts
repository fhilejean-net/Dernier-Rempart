import { describe, expect, it } from 'vitest';
import { LEVEL_CARDS, dealCards } from '../src/data/level-cards';
import type { CardId } from '../src/types';
import { damageEnemy, damageHero } from '../src/game/world';
import { makeGame } from './helpers/game';

/**
 * The level-up panel used to draw three cards out of five, so the same trio
 * came back wave after wave. These tests pin the new deal and a few of the
 * powers that have to change the fight, not only the number on the card.
 */
describe('pouvoirs entre les vagues', () => {
  it('offre trois pouvoirs différents, sans répéter avant la fin du paquet', () => {
    const bag: CardId[] = [];
    const seen: CardId[] = [];
    for (let offer = 0; offer < LEVEL_CARDS.length / 3; offer++) {
      const cards = dealCards(bag, 3);
      expect(cards.length, 'trois cartes par palier').toBe(3);
      expect(new Set(cards).size, 'trois cartes distinctes').toBe(3);
      seen.push(...cards);
    }
    expect(seen.length).toBe(LEVEL_CARDS.length);
    expect(new Set(seen).size, 'tout le paquet est passé une fois').toBe(LEVEL_CARDS.length);
    // A second cycle starts only now: no card repeats in the first run.
    const again = dealCards(bag, 3);
    expect(again.every((id) => LEVEL_CARDS.some((card) => card.id === id))).toBe(true);
  });

  it('chaque carte annonce un identifiant du catalogue', () => {
    expect(new Set(LEVEL_CARDS.map((card) => card.id)).size).toBe(LEVEL_CARDS.length);
    for (const card of LEVEL_CARDS) {
      expect(card.name.fr.length).toBeGreaterThan(2);
      expect(card.desc.fr.length).toBeGreaterThan(8);
      expect(card.kind === 'attack' || card.kind === 'defense' || card.kind === 'utility').toBe(true);
    }
  });

  it('peau de pierre réduit les dégâts subis', () => {
    const base = makeGame();
    base.game.hero.hp = base.game.hero.maxHp = 1000;
    damageHero(base.game, 100);
    const plainLoss = 1000 - base.game.hero.hp;

    const armored = makeGame();
    armored.game.hero.hp = armored.game.hero.maxHp = 1000;
    armored.game.cards.push('armor');
    damageHero(armored.game, 100);
    const armoredLoss = 1000 - armored.game.hero.hp;
    expect(armoredLoss).toBeLessThan(plainLoss);
    expect(armoredLoss).toBeCloseTo(92, 5);
  });

  it('les épines blessent l’ennemi qui frappe', () => {
    const { game } = makeGame();
    game.hero.hp = game.hero.maxHp = 1000;
    game.hero.damage = 100;
    game.phase = 'wave';
    game.spawnEnemy('bandit', 0, false);
    const enemy = game.enemies[0];
    enemy.x = game.hero.x + 30;
    enemy.y = game.hero.y;
    const before = enemy.hp;
    game.spatial.clear();
    for (const body of game.enemies) game.spatial.insert(body);
    game.cards.push('thorns');
    damageHero(game, 10);
    expect(enemy.hp, 'l’attaquant encaisse 20 % de l’attaque').toBeLessThan(before);
  });

  it('frappe large touche aussi un voisin', () => {
    const { game } = makeGame();
    game.phase = 'wave';
    game.hero.damage = 100;
    game.spawnEnemy('bandit', 0, false);
    game.spawnEnemy('bandit', 0, false);
    const [first, second] = game.enemies;
    first.x = game.hero.x + 40;
    first.y = game.hero.y;
    second.x = first.x + 40;
    second.y = first.y;
    first.hp = second.hp = 5000;
    first.maxHp = second.maxHp = 5000;
    const secondHp = second.hp;
    game.spatial.clear();
    for (const body of game.enemies) game.spatial.insert(body);
    game.cards.push('cleave');
    damageEnemy(game, first, 100, false, 'hero');
    expect(second.hp, 'le voisin prend une part des dégâts').toBeLessThan(secondHp);
  });

  it('garde runique reforme un bouclier entre deux coups', () => {
    const { game } = makeGame();
    game.phase = 'prep';
    game.prepLeft = 60;
    game.cards.push('ward');
    game.update(0.05);
    expect(game.shield).toBeGreaterThan(0);
  });
});

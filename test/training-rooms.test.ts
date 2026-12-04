import { beforeEach, describe, expect, it } from 'vitest';
import { approachLanes } from '../src/data/lanes';
import { PIT_ENTRY_HALF } from '../src/data/pit';
import { endPitRound, startPitRound, TRAINING_ROOMS_MAX, trainingRooms, upgradeTraining } from '../src/game/field-zones';
import { makeGame } from './helpers/game';

describe('G — les pièces du terrain se gagnent dans la fosse', () => {
  let made: ReturnType<typeof makeGame>;

  beforeEach(() => {
    made = makeGame();
    made.game.wave = 6;
    made.game.phase = 'prep';
    made.game.prepLeft = 80;
    made.game.zones.training.level = 1;
    made.game.zones.pit.active = true;
  });

  it('aucune pièce au départ, et l’amélioration du terrain reste bloquée', () => {
    expect(trainingRooms(made.game)).toBe(0);
    made.save.coins = 10_000;
    expect(upgradeTraining(made.game)).toBe(false);
    expect(made.game.zones.training.level).toBe(1);
    expect(made.host.toasts.some((message: string) => /pièce/i.test(message))).toBe(true);
  });

  it('une fosse nettoyée donne une pièce, le terrain passe au niveau 2', () => {
    endPitRound(made.game, 'clear');
    expect(trainingRooms(made.game)).toBe(1);
    expect(made.game.zones.training.level).toBe(1);
    made.save.coins = 10_000;
    expect(upgradeTraining(made.game)).toBe(true);
    expect(made.game.zones.training.level).toBe(2);
    // The next level needs a second room: coins alone no longer suffice.
    expect(upgradeTraining(made.game)).toBe(false);
  });

  it('les pièces plafonnent à quatre et ne se gagnent qu’en nettoyant', () => {
    made.save.coins = 10_000;
    for (let i = 0; i < TRAINING_ROOMS_MAX + 3; i++) {
      made.game.zones.pit.active = true;
      endPitRound(made.game, 'clear');
    }
    expect(trainingRooms(made.game)).toBe(TRAINING_ROOMS_MAX);
    const before = trainingRooms(made.game);
    made.game.zones.pit.active = true;
    endPitRound(made.game, 'ko');
    expect(trainingRooms(made.game)).toBe(before);
  });

  it('la fosse envoie ses combattants par la porte, pas au centre de l’arène', () => {
    made.game.zones.pit.active = false;
    made.game.zones.pit.cooldown = 0;
    made.game.zones.pit.level = 5;
    made.game.zones.pit.streak = 0;
    startPitRound(made.game);
    const fighters = made.game.enemies.filter((enemy) => enemy.alive && enemy.pit);
    expect(fighters.length).toBeGreaterThan(0);
    const zone = made.game.zones.pit;
    const used = new Set<number>();
    for (const enemy of fighters) {
      // Started at/behind the +Z gate and must walk in through it: outside in
      // depth, AND inside the masonry portal — a wider spread walked through
      // the palisade on either side of the gate.
      expect(enemy.y).toBeGreaterThan(zone.y + zone.ry - 2);
      expect(Math.abs(enemy.x - zone.x)).toBeLessThanOrEqual(PIT_ENTRY_HALF + 0.01);
      expect(enemy.pitEnter ?? 0).toBeGreaterThan(0);
      used.add(Math.round(enemy.x - zone.x));
    }
    // Six fighters with six distinct lanes (level 5 gives six).
    if (fighters.length >= 6) expect(used.size).toBeGreaterThanOrEqual(5);
  });
});

describe('G — l’apparition des vagues est cachée', () => {
  it('les nouveaux ennemis naissent derrière leur camp et émergent de la brume', () => {
    const { game } = makeGame();
    const start = approachLanes(game.worldSize, game.keepX, game.keepY, game.save.dungeon)[0].points[0];
    game.spawnEnemy('bandit', 0, false);
    const enemy = game.enemies[game.enemies.length - 1];
    expect(enemy.spawnT ?? 0).toBeGreaterThan(0);
    // Behind the lane start (outward from the gate), never in front of the camp.
    const spawnDistance = Math.hypot(enemy.x - game.keepX, enemy.y - game.keepY);
    const laneDistance = Math.hypot(start.x - game.keepX, start.y - game.keepY);
    expect(spawnDistance).toBeGreaterThan(laneDistance + 40);
  });
});

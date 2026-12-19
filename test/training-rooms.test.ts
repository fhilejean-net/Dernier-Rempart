import { beforeEach, describe, expect, it } from 'vitest';
import { approachLanes } from '../src/data/lanes';
import { FOREST_DEPTH, forestInnerRadius } from '../src/data/forest';
import { PIT_PORTAL_HALF, pitEntryPoint, pitLocalPoint } from '../src/data/pit';
import { endPitRound, startPitRound, TRAINING_ROOMS_MAX, trainingRooms, upgradeTraining } from '../src/game/field-zones';
import { trainingHallHalf } from '../src/data/training-hall';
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

  it('la découpe de palissade suit l’emprise réelle du hall et de ses salles', () => {
    // Base camp: the fence must close exactly on the ±1.3 H hall, not on a
    // wider hard-coded gap. One room is on +X; four rooms reach ±3.325 H.
    const expectHalf = (rooms: number, left: number, right: number) => {
      const half = trainingHallHalf(rooms);
      expect(half.left).toBeCloseTo(left, 6);
      expect(half.right).toBeCloseTo(right, 6);
    };
    expectHalf(0, 1.3, 1.3);
    expectHalf(1, 1.3, 2.375);
    expectHalf(2, 2.375, 2.375);
    expectHalf(4, 3.325, 3.325);
  });

  it('la fosse envoie ses combattants par la porte, pas au centre de l’arène', () => {
    made.game.zones.pit.active = false;
    made.game.zones.pit.cooldown = 0;
    made.game.zones.pit.level = 5;
    made.game.zones.pit.streak = 0;
    startPitRound(made.game);
    const fighters = made.game.enemies.filter((enemy) => enemy.alive && enemy.pit);
    const zone = made.game.zones.pit;
    // Level 5, round 1 gives 4 + 2 + 1 = 7 fighters (capped at 8), and each
    // body (not just its centre) must fit between the pillars: a wider spread
    // walked through the fence.
    expect(fighters.length).toBe(7);
    // H — the gate faces the keep; use the same local frame as the renderer
    // and the clamp. The squad musters outside the +Z doorway, then walks in
    // through it, never through the back palisade.
    const used = new Set<number>();
    fighters.forEach((enemy, index) => {
      const local = pitLocalPoint(zone, made.game.keepX, made.game.keepY, enemy.x, enemy.y);
      // Outside, on the keep's side of the doorway.
      expect(local.y, `ennemi ${index} hors de la porte`).toBeGreaterThan(zone.ry + 20);
      // The whole body fits between the pillars.
      expect(Math.abs(local.x) + enemy.radius).toBeLessThanOrEqual(PIT_PORTAL_HALF + 0.01);
      expect(enemy.pitEnter ?? 0).toBeGreaterThan(0);
      const expected = pitEntryPoint(zone, made.game.keepX, made.game.keepY, index, fighters.length);
      expect(Math.hypot(enemy.x - expected.x, enemy.y - expected.y)).toBeLessThan(1e-6);
      // The straight walk to the arena centre crosses the local gate plane
      // (y = ry) inside the masonry opening.
      const t = (zone.ry - local.y) / (0 - local.y);
      const crossX = local.x * (1 - t);
      expect(Math.abs(crossX) + enemy.radius, `ennemi ${index} traverse la herse`).toBeLessThanOrEqual(PIT_PORTAL_HALF);
      used.add(Math.round(local.x));
    });
    expect(used.size).toBe(7);
  });
});

describe('G — l’apparition des vagues est cachée', () => {
  it('la vague 1 sort de la forêt, les colonnes suivantes de leur camp', () => {
    const { game } = makeGame();
    const start = approachLanes(game.worldSize, game.keepX, game.keepY, game.save.dungeon)[0].points[0];
    game.wave = 1;
    game.spawnEnemy('bandit', 0, false);
    const scout = game.enemies[game.enemies.length - 1];
    expect(scout.spawnT ?? 0).toBeGreaterThan(0);
    // The opening scout steps out at the inner tree line: inside the belt, so
    // the trees hide its arrival, but far beyond the wall and the meadow.
    const world = { worldSize: game.worldSize, keepX: game.keepX, keepY: game.keepY, dungeon: game.save.dungeon };
    const inner = forestInnerRadius(world);
    const fromCentre = Math.hypot(scout.x - game.worldSize / 2, scout.y - game.worldSize / 2);
    // The scout starts deep in the outer belt (FOREST_DEPTH - 40), not on the
    // open meadow: the belt is what hides the arrival.
    expect(fromCentre).toBeLessThan(inner + FOREST_DEPTH);
    expect(fromCentre).toBeGreaterThan(inner + 200);
    // A later column still musters behind its camp (outward from the road start).
    game.wave = 2;
    game.spawnEnemy('bandit', 0, false);
    const column = game.enemies[game.enemies.length - 1];
    const columnDistance = Math.hypot(column.x - game.keepX, column.y - game.keepY);
    const laneDistance = Math.hypot(start.x - game.keepX, start.y - game.keepY);
    expect(columnDistance).toBeGreaterThan(laneDistance + 40);
  });
});

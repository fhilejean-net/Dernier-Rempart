import { beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { TRAINING_STATIONS, TRAINING_STATION_RADIUS } from '../src/data/training-circuit';
import { trainingCap, trainingStationPoints, updateTraining } from '../src/game/field-zones';
import { makeGame } from './helpers/game';

function tick(game: ReturnType<typeof makeGame>['game'], seconds: number, step = 0.1): void {
  for (let t = 0; t < seconds - 1e-9; t += step) updateTraining(game, step);
}

function goToStation(game: ReturnType<typeof makeGame>['game'], index: number): void {
  const point = trainingStationPoints(game)[index];
  game.hero.x = point.x;
  game.hero.y = point.y;
  game.hero.moving = false;
}

/** Holds each workshop in order for its full drill, without the float drift. */
function runLap(game: ReturnType<typeof makeGame>['game']): void {
  for (const index of [0, 1, 2]) {
    goToStation(game, index);
    tick(game, BALANCE.trainingStationSeconds + 0.15);
  }
}

describe('E6 — zone d’entraînement', () => {
  let game: ReturnType<typeof makeGame>['game'];
  let save: ReturnType<typeof makeGame>['save'];

  beforeEach(() => {
    const made = makeGame();
    game = made.game;
    save = made.save;
    game.wave = 2;
    save.maxWave = 2;
    game.phase = 'prep';
    game.prepLeft = 80;
    game.hero.x = game.zones.training.x;
    game.hero.y = game.zones.training.y;
    game.hero.moving = false;
    game.hero.hp = game.hero.maxHp;
  });

  it('reste verrouillée avant la vague 2', () => {
    game.wave = 1;
    save.maxWave = 1;
    tick(game, 5);
    expect(game.zones.training.active).toBe(false);
    expect(game.zones.training.dwell).toBe(0);
  });

  it('s’active après 0,6 s immobile, jamais en mouvement', () => {
    game.hero.moving = true;
    tick(game, 5);
    expect(game.zones.training.active).toBe(false);
    expect(save.flags.trainForce ?? 0).toBe(0);
    game.hero.moving = false;
    updateTraining(game, BALANCE.trainingDwell);
    expect(game.zones.training.active).toBe(true);
  });

  it('les trois ateliers sont distincts et tiennent dans le terrain', () => {
    const points = trainingStationPoints(game);
    expect(points).toHaveLength(3);
    expect(TRAINING_STATIONS.map((s) => s.id)).toEqual(['force', 'endurance', 'speed']);
    for (let i = 0; i < points.length; i++) {
      const d = Math.hypot(points[i].x - game.zones.training.x, points[i].y - game.zones.training.y);
      expect(d).toBeLessThanOrEqual(game.zones.training.radius * 0.78);
      for (let j = i + 1; j < points.length; j++) {
        expect(Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y)).toBeGreaterThan(TRAINING_STATION_RADIUS * 2);
      }
    }
  });

  it('un tour des trois ateliers donne +1 point, pas avant, et le gain est permanent dans la sauvegarde', () => {
    updateTraining(game, BALANCE.trainingDwell);
    expect(game.zones.training.active).toBe(true);
    goToStation(game, 0);
    tick(game, BALANCE.trainingStationSeconds - 0.2);
    expect(game.zones.training.station).toBe(0);
    expect(save.flags.trainForce ?? 0).toBe(0);
    tick(game, 0.4);
    expect(game.zones.training.station).toBe(1);
    expect(game.zones.training.streak).toBe(1);
    expect(save.flags.trainForce ?? 0).toBe(0);
    goToStation(game, 1);
    tick(game, BALANCE.trainingStationSeconds + 0.15);
    expect(game.zones.training.station).toBe(2);
    expect(save.flags.trainForce ?? 0).toBe(0);
    goToStation(game, 2);
    tick(game, BALANCE.trainingStationSeconds - 0.2);
    expect(save.flags.trainForce ?? 0).toBe(0);
    tick(game, 0.4);
    expect(save.flags.trainForce).toBe(1);
    expect(game.zones.training.points).toBe(1);
    expect(game.zones.training.laps).toBe(1);
    expect(game.zones.training.station).toBe(0);
    // The bonus is read from the save by refreshDerived: +0.5 % damage.
    expect(game.hero.damage).toBeGreaterThan(game.derived.damage);
  });

  it('quitter l’atelier ou bouger remet la pose à zéro, sans arrêter la séance', () => {
    updateTraining(game, BALANCE.trainingDwell);
    goToStation(game, 0);
    tick(game, 2);
    expect(game.zones.training.stationTime).toBeGreaterThan(1.5);
    // Moving between workshops never ends the session, only resets the pose.
    game.hero.moving = true;
    tick(game, 0.2);
    expect(game.zones.training.active).toBe(true);
    expect(game.zones.training.stationTime).toBe(0);
    //
    // Walking off the pad resets it too.
    game.hero.moving = false;
    game.hero.x = game.zones.training.x;
    game.hero.y = game.zones.training.y;
    tick(game, 1.8);
    expect(game.zones.training.stationTime).toBe(0);
    // Back on the pad, the full drill is needed again.
    goToStation(game, 0);
    tick(game, BALANCE.trainingStationSeconds - 0.2);
    expect(game.zones.training.station).toBe(0);
    tick(game, 0.4);
    expect(game.zones.training.station).toBe(1);
  });

  it('le plafond dépend du niveau du héros et de la zone et bloque les gains', () => {
    const cap = trainingCap(game);
    save.flags.trainForce = cap;
    updateTraining(game, BALANCE.trainingDwell);
    runLap(game);
    expect(save.flags.trainForce).toBe(cap);
    expect(game.zones.training.points).toBe(0);
    expect(game.zones.training.active).toBe(true); // still training, just capped
  });

  it('la fatigue arrête la séance', () => {
    updateTraining(game, BALANCE.trainingDwell);
    game.zones.training.fatigue = 99.9;
    updateTraining(game, 0.2);
    expect(game.zones.training.active).toBe(false);
  });

  it('est éjecté 5 s avant une vague, sans gain supplémentaire', () => {
    updateTraining(game, BALANCE.trainingDwell);
    const before = save.flags.trainForce ?? 0;
    game.prepLeft = BALANCE.prepWarnLate;
    updateTraining(game, 0.1);
    expect(game.zones.training.active).toBe(false);
    expect(save.flags.trainForce ?? 0).toBe(before);
  });

  it('le domaine choisi décide du gain (Force / Endurance / Vitesse)', () => {
    game.zones.training.domain = 'speed';
    updateTraining(game, BALANCE.trainingDwell);
    runLap(game);
    expect(save.flags.trainSpeed).toBe(1);
    expect(save.flags.trainForce ?? 0).toBe(0);
    expect(game.zones.training.laps).toBe(1);
  });
});

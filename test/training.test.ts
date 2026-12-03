import { beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { trainingCap, updateTraining } from '../src/game/field-zones';
import { makeGame } from './helpers/game';

function tick(game: ReturnType<typeof makeGame>['game'], seconds: number, step = 0.1): void {
  for (let t = 0; t < seconds - 1e-9; t += step) updateTraining(game, step);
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

  it('+1 point après 12 s, pas avant, et le gain est permanent dans la sauvegarde', () => {
    updateTraining(game, BALANCE.trainingDwell);
    expect(game.zones.training.active).toBe(true);
    tick(game, 11.5);
    expect(save.flags.trainForce ?? 0).toBe(0);
    tick(game, 1);
    expect(save.flags.trainForce).toBe(1);
    expect(game.zones.training.points).toBe(1);
    // The bonus is read from the save by refreshDerived: +0.5 % damage.
    expect(game.hero.damage).toBeGreaterThan(game.derived.damage);
  });

  it('le plafond dépend du niveau du héros et de la zone et bloque les gains', () => {
    save.flags.trainForce = trainingCap(game);
    const cap = trainingCap(game);
    updateTraining(game, BALANCE.trainingDwell);
    tick(game, 13);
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
    tick(game, 12.5);
    expect(save.flags.trainSpeed).toBe(1);
    expect(save.flags.trainForce ?? 0).toBe(0);
  });
});

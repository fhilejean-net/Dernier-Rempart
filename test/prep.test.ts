import { describe, expect, it } from 'vitest';
import { BALANCE, prepSecondsFor } from '../src/data/balance';
import { makeGame } from './helpers/game';

describe('E4 — temps de préparation', () => {
  it('90 s vagues 1–5, 100 s vagues 6–20, 120 s à partir de la vague 21', () => {
    for (const wave of [1, 2, 3, 4, 5]) expect(prepSecondsFor(wave)).toBe(90);
    for (const wave of [6, 10, 15, 20]) expect(prepSecondsFor(wave)).toBe(100);
    for (const wave of [21, 25, 40, 50]) expect(prepSecondsFor(wave)).toBe(120);
  });

  it('les alertes sont à T-15 et T-5, une seule fois chacune', () => {
    const { game, host } = makeGame();
    game.phase = 'prep';
    game.prepLeft = 16;
    game.checkPrepWarnings();
    expect(game.prepWarn15).toBe(false);
    game.prepLeft = BALANCE.prepWarnEarly;
    game.checkPrepWarnings();
    expect(game.prepWarn15).toBe(true);
    expect(game.prepWarn5).toBe(false);
    game.prepLeft = BALANCE.prepWarnLate;
    game.checkPrepWarnings();
    expect(game.prepWarn5).toBe(true);
    expect(host.toasts.length).toBe(2);
    game.prepLeft = 1;
    game.checkPrepWarnings();
    expect(host.toasts.length).toBe(2);
  });

  it('le compte à rebours est gelé pendant un achat en cours', () => {
    const { game } = makeGame();
    game.phase = 'prep';
    game.prepLeft = 60;
    game.slots[0].task = { kind: 'build' } as never;
    const frozen = game.prepLeft;
    for (let i = 0; i < 40; i++) game.update(0.05);
    expect(game.prepLeft).toBe(frozen);
    game.slots[0].task = null;
    game.update(0.05);
    expect(game.prepLeft).toBeLessThan(frozen);
  });

  it('le compte à rebours est gelé pendant la pause', () => {
    const { game } = makeGame();
    game.phase = 'prep';
    game.prepLeft = 60;
    game.pauseGame();
    for (let i = 0; i < 40; i++) game.update(0.05);
    expect(game.prepLeft).toBe(60);
    game.resumeGame();
    for (let i = 0; i < 62; i++) game.update(0.05);
    game.update(0.05);
    expect(game.prepLeft).toBeLessThan(60);
  });

  it('la préparation d’une partie neuve est de 90 s', () => {
    const { game } = makeGame();
    expect(game.phase).toBe('prep');
    expect(game.prepLeft).toBe(BALANCE.initialPrepSeconds);
    expect(BALANCE.initialPrepSeconds).toBe(90);
  });

  it('F2.3 — le premier bâtiment ouvre 30 s visibles, jamais un raccourci ensuite', () => {
    const { game } = makeGame();
    const task = {
      type: 'farm',
      branch: 0,
      upgrade: false,
      progress: 1,
      duration: 0,
      cost: 0,
    } as const;
    game.phase = 'prep';
    game.wave = 1;
    game.prepLeft = 70;
    game.firstBuildDone = false;
    game.slots[0].task = { ...task };
    game.completeBuildTask(game.slots[0]);
    expect(game.firstBuildDone).toBe(true);
    // Thirty visible seconds, and the launch button is already live: the
    // player can cut it short with "Lancer maintenant".
    expect(game.prepLeft).toBe(30);

    for (const wave of [2, 3, 7, 21, 40]) {
      game.wave = wave;
      game.prepLeft = 70;
      game.firstBuildDone = false;
      game.slots[wave % game.slots.length].task = { ...task };
      game.completeBuildTask(game.slots[wave % game.slots.length]);
      expect(game.firstBuildDone, `vague ${wave}`).toBe(true);
      expect(game.prepLeft, `vague ${wave} garde le temps plein`).toBe(70);
    }
  });
});

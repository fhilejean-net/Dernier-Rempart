import { beforeEach, describe, expect, it } from 'vitest';
import { makeGame } from './helpers/game';

describe('qualité graphique automatique', () => {
  let made: ReturnType<typeof makeGame>;

  beforeEach(() => {
    made = makeGame();
    made.save.settings.quality = 'auto';
    made.game.quality = 1;
    made.game.fps = 60;
  });

  it('ne descend pas sur un unique échantillon bas', () => {
    const { game } = made;
    game.fps = 30;
    game.applySettings();
    expect(game.quality).toBe(1);
    // Four more samples: still inside the 3 s hold.
    for (let i = 0; i < 4; i++) game.applySettings();
    expect(game.quality).toBe(1);
    // Sixth consistent sample: the drop is allowed.
    game.applySettings();
    expect(game.quality).toBe(0.75);
  });

  it('ignore une mesure qui oscille autour du seuil', () => {
    const { game } = made;
    for (let i = 0; i < 30; i++) {
      game.fps = i % 2 === 0 ? 47 : 49;
      game.applySettings();
    }
    // 47 asks for 0.75, 49 asks for 1: no run of six, so no change at all.
    expect(game.quality).toBe(1);
  });

  it('remonte seulement avec de la marge, après 3 s', () => {
    const { game } = made;
    game.quality = 0.75;
    game.fps = 58;
    for (let i = 0; i < 30; i++) game.applySettings();
    // 58 fps is a safe medium, not enough headroom for high.
    expect(game.quality).toBe(0.75);
    game.fps = 64;
    for (let i = 0; i < 5; i++) game.applySettings();
    expect(game.quality).toBe(0.75);
    game.applySettings();
    expect(game.quality).toBe(1);
  });

  it('applique un réglage manuel immédiatement', () => {
    const { game, save } = made;
    save.settings.quality = 'low';
    game.applySettings();
    expect(game.quality).toBe(0.55);
    save.settings.quality = 'high';
    game.applySettings();
    expect(game.quality).toBe(1);
    save.settings.quality = 'auto';
    game.fps = 20;
    game.applySettings();
    // Back on auto: a single low sample must not flip the pipeline.
    expect(game.quality).toBe(1);
  });
});

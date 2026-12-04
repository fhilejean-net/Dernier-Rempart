import { describe, expect, it } from 'vitest';
import {
  BOSS_CIRCLE_RADIUS,
  BOSS_CONE_HALF_ANGLE,
  BOSS_TELEGRAPH_SECONDS,
  BOSS_VULNERABLE_MULT,
  BOSS_VULNERABLE_SECONDS,
  bossPhaseFor,
  telegraphHits,
  telegraphIsReadable,
} from '../src/game/boss';

describe('G3 — boss phases', () => {
  it('changes phase at 66 % and 33 %, and never earlier', () => {
    expect(bossPhaseFor(100, 100)).toBe(0);
    expect(bossPhaseFor(67, 100)).toBe(0);
    expect(bossPhaseFor(66, 100)).toBe(1);
    expect(bossPhaseFor(34, 100)).toBe(1);
    expect(bossPhaseFor(33, 100)).toBe(2);
    expect(bossPhaseFor(0, 100)).toBe(2);
  });

  it('treats a dead or missing maximum as phase 2, not NaN', () => {
    expect(bossPhaseFor(10, 0)).toBe(2);
  });
});

describe('G3 — announced attacks are readable and dodgeable', () => {
  it('keeps a fixed 0.8 s wind-up', () => {
    expect(BOSS_TELEGRAPH_SECONDS).toBe(0.8);
    expect(telegraphIsReadable(0.8)).toBe(true);
    expect(telegraphIsReadable(0.2)).toBe(false);
  });

  it('the circle is centred at wind-up: stepping out dodges it', () => {
    expect(telegraphHits('circle', BOSS_CIRCLE_RADIUS - 1, 0)).toBe(true);
    expect(telegraphHits('circle', BOSS_CIRCLE_RADIUS + 1, 0)).toBe(false);
  });

  it('the cone only hits inside its half-angle', () => {
    expect(telegraphHits('cone', 120, 0)).toBe(true);
    expect(telegraphHits('cone', 120, BOSS_CONE_HALF_ANGLE - 0.01)).toBe(true);
    expect(telegraphHits('cone', 120, BOSS_CONE_HALF_ANGLE + 0.01)).toBe(false);
    expect(telegraphHits('cone', 320, 0)).toBe(false);
  });

  it('exposes the boss for 2.2 s and +50 % damage after a heavy attack', () => {
    expect(BOSS_VULNERABLE_SECONDS).toBe(2.2);
    expect(BOSS_VULNERABLE_MULT).toBe(1.5);
  });
});

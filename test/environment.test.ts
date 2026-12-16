import { describe, expect, it } from 'vitest';
import { makeGame } from './helpers/game';
import {
  DAY_PART_ORDER,
  DAY_SECONDS,
  SEASON_CYCLE,
  START_HOUR,
  WAVES_PER_SEASON,
  dayPartOf,
  formatClock,
  hourAt,
  lightingAt,
  seasonDef,
  seasonOf,
} from '../src/render/environment';

describe('saisons', () => {
  it('fait tourner quatre saisons de trois vagues chacune', () => {
    expect(SEASON_CYCLE).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(WAVES_PER_SEASON).toBe(3);
    expect([1, 2, 3].map(seasonOf)).toEqual(['spring', 'spring', 'spring']);
    expect([4, 5, 6].map(seasonOf)).toEqual(['summer', 'summer', 'summer']);
    expect([7, 8, 9].map(seasonOf)).toEqual(['autumn', 'autumn', 'autumn']);
    expect([10, 11, 12].map(seasonOf)).toEqual(['winter', 'winter', 'winter']);
    // Boucle après douze vagues et tolérance aux entrées bancales.
    expect(seasonOf(13)).toBe('spring');
    expect(seasonOf(24)).toBe('winter');
    expect(seasonOf(101)).toBe(seasonOf(101 - 12 * Math.floor((101 - 1) / 12)));
    expect(seasonOf(0)).toBe('spring');
    expect(seasonOf(Number.NaN)).toBe('spring');
  });

  it('donne un décor et une météo distincts par saison', () => {
    const defs = SEASON_CYCLE.map((s) => seasonDef(s, 1));
    expect(new Set(defs.map((d) => d.id)).size).toBe(4);
    expect(defs.map((d) => d.weather)).toEqual(['petals', 'pollen', 'leaves', 'snow']);
    expect(new Set(defs.map((d) => d.groundTint.join(','))).size).toBe(4);
    expect(seasonDef('spring', 1).snow).toBe(0);
    expect(seasonDef('summer', 1).snow).toBe(0);
    expect(seasonDef('winter', 1).snow).toBeGreaterThan(0.5);
    expect(seasonDef('autumn', 1).flowerDensity).toBeLessThan(seasonDef('spring', 1).flowerDensity);
    expect(seasonDef('winter', 1).flowerDensity).toBe(0);
    expect(seasonDef('spring', 1).light).toMatchObject({ sun: 1, hemi: 1, ambient: 1, fogMix: 0, skyMix: 0 });
  });

  it('garde les Terres gelées givrées toute l’année', () => {
    for (const season of SEASON_CYCLE) {
      const frozen = seasonDef(season, 5);
      expect(frozen.snow).toBeGreaterThanOrEqual(0.4);
      expect(frozen.flowerDensity).toBe(0);
      expect(frozen.flowers).toHaveLength(0);
      expect(frozen.weather).toBe(season === 'summer' ? 'pollen' : 'snow');
    }
    expect(seasonDef('winter', 5).snow).toBeGreaterThan(seasonDef('summer', 5).snow);
  });
});

describe('horloge du jour', () => {
  it('survit à saveNow() et avance avec le jeu', () => {
    const { game } = makeGame();
    game.paused = false;
    game.phase = 'prep';
    for (let i = 0; i < 20; i++) game.update(0.05);
    expect(game.envClock).toBeGreaterThan(0.9);
    const before = game.envClock;
    const playtimeBefore = game.totalPlaytime;
    game.saveNow();
    // saveNow remet le compteur de statistiques à zéro mais pas l'horloge du décor.
    expect(game.totalPlaytime).toBe(0);
    expect(playtimeBefore).toBeGreaterThan(0.9);
    expect(game.envClock).toBeCloseTo(before, 5);
    for (let i = 0; i < 20; i++) game.update(0.05);
    expect(game.envClock).toBeGreaterThan(before + 0.5);
  });

  it('part à 16 h et parcourt 24 h en une journée de jeu', () => {
    expect(START_HOUR).toBe(16);
    expect(DAY_SECONDS).toBe(480);
    expect(hourAt(0)).toBe(16);
    expect(hourAt(60)).toBeCloseTo(19, 5);
    expect(hourAt(120)).toBeCloseTo(22, 5);
    expect(hourAt(DAY_SECONDS / 2)).toBeCloseTo(4, 5);
    expect(hourAt(DAY_SECONDS)).toBeCloseTo(16, 5);
    expect(hourAt(DAY_SECONDS * 2)).toBeCloseTo(16, 5);
    expect(hourAt(-50)).toBe(16);
    expect(hourAt(Number.NaN)).toBe(16);
  });

  it('formate l’heure en HH:MM sans minute 60', () => {
    expect(formatClock(16)).toBe('16:00');
    expect(formatClock(9.5)).toBe('09:30');
    expect(formatClock(23.999)).toBe('23:59');
    expect(formatClock(24)).toBe('00:00');
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(-0.5)).toBe('23:30');
    for (let m = 0; m < 24 * 60; m++) {
      const text = formatClock(m / 60);
      expect(text).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
    }
  });

  it('nomme les moments de la journée', () => {
    expect(dayPartOf(16)).toBe('afternoon');
    expect(dayPartOf(6)).toBe('dawn');
    expect(dayPartOf(9)).toBe('morning');
    expect(dayPartOf(12.5)).toBe('noon');
    expect(dayPartOf(18.2)).toBe('dusk');
    expect(dayPartOf(22)).toBe('night');
    expect(dayPartOf(3)).toBe('night');
    expect(dayPartOf(18)).toBe('dusk');
    expect(dayPartOf(21)).toBe('night');
    expect(dayPartOf(5)).toBe('dawn');
    expect(dayPartOf(7.5)).toBe('morning');
    for (let h = 0; h < 24; h += 0.125) {
      expect(DAY_PART_ORDER).toContain(dayPartOf(h));
    }
  });
});

describe('lumière du jour', () => {
  it('retrouve l’heure dorée d’ouverture à 16 h', () => {
    const look = lightingAt(16);
    expect(look.sun).toBeCloseTo(2.4, 5);
    expect(look.sunH).toBeCloseTo(0.078, 5);
    expect(look.sunS).toBeCloseTo(0.56, 5);
    expect(look.sunL).toBeCloseTo(0.64, 5);
    expect(look.hemi).toBeCloseTo(0.99, 5);
    expect(look.hemiSky).toBe(0x8ea6c2);
    expect(look.hemiGround).toBe(0x4a4131);
    expect(look.ambient).toBeCloseTo(0.3, 5);
    expect(look.fill).toBeCloseTo(0.5, 5);
    expect(look.fillColor).toBe(0x6f93c4);
    expect(look.rim).toBeCloseTo(0.62, 5);
    expect(look.skyTop).toBe(0x314f63);
    expect(look.skyHorizon).toBe(0xe2b183);
    expect(look.skyWarm).toBe(0xffd39b);
    expect(look.fog).toBe(0xc2b294);
    expect(look.background).toBe(0x6d7f80);
    expect(look.exposure).toBeCloseTo(1.42, 5);
    expect(look.dark).toBeCloseTo(0.04, 5);
  });

  it('éclaircit à midi et plonge dans la nuit', () => {
    const noon = lightingAt(12.5);
    const afternoon = lightingAt(16);
    const dusk = lightingAt(18.5);
    const night = lightingAt(22);
    expect(noon.sun).toBeGreaterThan(afternoon.sun);
    expect(noon.dark).toBe(0);
    expect(dusk.dark).toBeGreaterThan(0.5);
    expect(dusk.dark).toBeLessThan(1);
    expect(dusk.sun).toBeLessThan(afternoon.sun);
    expect(night.dark).toBe(1);
    expect(night.sun).toBeLessThan(1);
    expect(night.sun).toBeGreaterThan(0.5);
    expect(night.hemi).toBeLessThan(0.9);
    expect(night.ambient).toBeLessThan(0.3);
    expect(night.rim).toBeGreaterThan(0.4);
  });

  it('reste continue sur toute la journée, minuit compris', () => {
    const channels = ['hemiSky', 'hemiGround', 'ambientColor', 'fillColor', 'rimColor', 'skyTop', 'skyHorizon', 'skyWarm', 'fog', 'background', 'disc'] as const;
    let previous = lightingAt(0);
    for (let step = 1; step <= 2400; step++) {
      const hour = (step / 2400) * 24;
      const current = lightingAt(hour);
      expect(Number.isFinite(current.dark)).toBe(true);
      expect(current.dark).toBeGreaterThanOrEqual(0);
      expect(current.dark).toBeLessThanOrEqual(1);
      expect(current.exposure).toBeGreaterThan(1);
      for (const ch of channels) {
        const a = previous[ch];
        const b = current[ch];
        for (let shift = 0; shift <= 16; shift += 8) {
          expect(Math.abs(((a >> shift) & 255) - ((b >> shift) & 255))).toBeLessThanOrEqual(18);
        }
      }
      expect(Math.abs(current.sun - previous.sun)).toBeLessThan(0.1);
      // La teinte est un angle : 0.999 et 0.001 sont rouges tous les deux.
      const dh = Math.abs(current.sunH - previous.sunH);
      expect(Math.min(dh, 1 - dh)).toBeLessThan(0.08);
      previous = current;
    }
    // La boucle de minuit ne saute pas : 23 h 59 et 0 h 01 se ressemblent.
    const before = lightingAt(23.98);
    const after = lightingAt(0.02);
    expect(Math.abs(before.sun - after.sun)).toBeLessThan(1e-6);
    expect(before.dark).toBeCloseTo(after.dark, 4);
    expect(before.skyTop).toBe(after.skyTop);
  });
});

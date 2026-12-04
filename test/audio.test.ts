import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import {
  BUS_DEFAULT_VOLUMES,
  COIN_MIX,
  CROSSFADE_SECONDS,
  DUCK_RATIO,
  MUSIC_VOLUME,
  SFX_FILES,
  SPATIAL_SOURCES,
  STYLES,
  TRACKS,
  trackById,
} from '../src/audio/manifest';
import { spatialGain } from '../src/audio/spatial';
import { AudioEngine } from '../src/core/audio';
import { createSave, normalizeSave } from '../src/core/save';

const root = process.cwd();

/** D5 — la bande-son est faite d'enregistrements libres, pas de synthèse. */
describe('bande-son enregistrée (D5)', () => {
  it('chaque piste existe, pèse plus de 50 Ko et a une licence', () => {
    for (const track of TRACKS) {
      const path = `${root}/public/audio/music/${track.file}`;
      expect(existsSync(path), track.file).toBe(true);
      expect(statSync(path).size, track.file).toBeGreaterThan(50_000);
      expect(track.licence, track.id).toMatch(/^CC0|^CC-BY/);
      expect(track.licenceUrl, track.id).toMatch(/^https:/);
      expect(track.source, track.id).toMatch(/^https:\/\/opengameart\.org/);
      expect(track.duration, track.id).toBeGreaterThan(10);
    }
  });

  it('propose au moins deux candidats par emplacement musical', () => {
    const counts = (slot: string) => TRACKS.filter((track) => track.slot === slot).length;
    expect(counts('prep')).toBeGreaterThanOrEqual(2);
    expect(counts('wave')).toBeGreaterThanOrEqual(2);
    expect(counts('boss')).toBeGreaterThanOrEqual(1);
    expect(counts('ambience')).toBeGreaterThanOrEqual(2);
    expect(counts('stinger')).toBeGreaterThanOrEqual(1);
  });

  it('les morceaux de préparation et de boss tiennent la durée cible', () => {
    for (const track of TRACKS.filter((entry) => entry.slot === 'prep' || entry.slot === 'boss')) {
      expect(track.duration, track.id).toBeGreaterThanOrEqual(90);
    }
    // La seule piste sous 90 s est documentée dans docs/AUDIO.md.
    const short = TRACKS.filter((track) => track.slot !== 'stinger' && track.slot !== 'ambience' && track.duration < 90);
    expect(short.map((track) => track.id)).toEqual(['wave_battle_7']);
  });

  it('trois styles complets, chacun avec préparation, vague et boss', () => {
    expect(STYLES).toHaveLength(3);
    for (const style of STYLES) {
      for (const id of [...style.prep, ...style.wave, ...style.boss]) {
        expect(trackById(id), `${style.id} → ${id}`).toBeTruthy();
      }
      expect(style.prep.length).toBeGreaterThan(0);
      expect(style.wave.length).toBeGreaterThan(0);
      expect(style.boss.length).toBeGreaterThan(0);
    }
  });

  it('les échantillons d’effets sont présents et libres', () => {
    for (const [key, entry] of Object.entries(SFX_FILES)) {
      expect(existsSync(`${root}/public/audio/sfx/${entry.file}`), key).toBe(true);
      expect(entry.licence, key).toMatch(/^CC0|^CC-BY/);
    }
  });

  it('les deux fichiers CC-BY sont crédités', () => {
    const credits = readFileSync(`${root}/CREDITS.md`, 'utf8');
    for (const track of TRACKS.filter((entry) => entry.licence.startsWith('CC-BY'))) {
      expect(credits, track.id).toContain(track.title);
    }
    expect(credits).toContain('Massive Horn');
  });

  it('le synthétiseur de musique a disparu du moteur', () => {
    const engine = readFileSync(`${root}/src/core/audio.ts`, 'utf8');
    expect(engine).not.toContain('scheduleStep');
    expect(engine).not.toContain('musicHit');
    expect(engine).toContain('music.attach');
  });

  it('la pièce ramassée est adoucie : filtre, gain et chaîne courts', () => {
    expect(COIN_MIX.volume).toBeLessThan(0.4);
    expect(COIN_MIX.lowpass).toBeGreaterThan(2000);
    expect(COIN_MIX.lowpass).toBeLessThan(6000);
    expect(COIN_MIX.maxChain).toBeLessThanOrEqual(10);
    expect(COIN_MIX.pitchStep).toBeLessThan(1.06);
    const engine = readFileSync(`${root}/src/core/audio.ts`, 'utf8');
    expect(engine).toContain('COIN_MIX.lowpass');
    expect(engine).toContain('COIN_MIX.chainFalloff');
  });

  it('le mixage demandé est câblé : 35 %, ducking, fondu de 2 s', () => {
    expect(MUSIC_VOLUME).toBeCloseTo(0.35);
    expect(CROSSFADE_SECONDS).toBe(2);
    expect(DUCK_RATIO).toBeGreaterThan(0);
    expect(DUCK_RATIO).toBeLessThan(1);
    const music = readFileSync(`${root}/src/audio/music.ts`, 'utf8');
    expect(music).toContain('linearRampToValueAtTime');
    expect(music).toContain('duck(');
    expect(music).toContain('.loop = true');
  });

  it('G9 — trois bus persistés, bornés et appliqués', () => {
    const engine = new AudioEngine();
    expect(engine.busVolumes()).toEqual(BUS_DEFAULT_VOLUMES);
    engine.setBusVolume('music', 2);
    engine.setBusVolume('sfx', -3);
    engine.setBusVolume('ambience', Number.NaN);
    expect(engine.busVolumes()).toEqual({ music: 1, sfx: 0, ambience: 0 });
    engine.setBusVolumes({ music: 0.25, ambience: 0.4 });
    expect(engine.busVolumes()).toEqual({ music: 0.25, sfx: 0, ambience: 0.4 });
    // A source gain is clamped before the per-source ceiling, unknown ids are
    // inert, and nothing needs an AudioContext to be safe.
    expect(() => engine.setSourceGain('forge', 4)).not.toThrow();
    expect(engine.sourceGain('forge')).toBe(1);
    expect(() => engine.setSourceGain('inconnu', 0.5)).not.toThrow();
    expect(engine.sourceGain('inconnu')).toBe(0.5);

    const fresh = createSave();
    expect(fresh.settings.musicVolume).toBe(BUS_DEFAULT_VOLUMES.music);
    expect(fresh.settings.sfxVolume).toBe(BUS_DEFAULT_VOLUMES.sfx);
    expect(fresh.settings.ambienceVolume).toBe(BUS_DEFAULT_VOLUMES.ambience);
    // Old save without the fields, then hand-edited out-of-range values.
    const old = normalizeSave({ settings: { sound: true } });
    expect(old.settings.musicVolume).toBe(BUS_DEFAULT_VOLUMES.music);
    const edited = normalizeSave({ settings: { musicVolume: 9, sfxVolume: -2, ambienceVolume: 'nope' } });
    expect(edited.settings.musicVolume).toBe(1);
    expect(edited.settings.sfxVolume).toBe(0);
    expect(edited.settings.ambienceVolume).toBe(BUS_DEFAULT_VOLUMES.ambience);
    // The engine exposes the same three buses under one global mute.
    const source = readFileSync(`${root}/src/core/audio.ts`, 'utf8');
    for (const bus of ['musicBus', 'sfxBus', 'ambienceBus']) expect(source).toContain(bus);
    expect(source).toContain('handleVisibility');
    expect(readFileSync(`${root}/src/audio/music.ts`, 'utf8')).toContain('ambienceBus');
  });

  it('G9 — l’onglet caché coupe le son et ne le relance pas sur une partie en pause', () => {
    const engine = new AudioEngine();
    expect(engine.visibilityState()).toEqual({ hidden: false, paused: false, suspendedForVisibility: false });
    engine.handleVisibility(true);
    expect(engine.visibilityState().hidden).toBe(true);
    engine.handleVisibility(false);
    expect(engine.visibilityState().hidden).toBe(false);
    // Paused first: returning to the tab must not resume audio.
    engine.setPaused(true);
    engine.handleVisibility(true);
    engine.handleVisibility(false);
    expect(engine.visibilityState()).toEqual({ hidden: false, paused: true, suspendedForVisibility: false });
    expect(() => engine.resume()).not.toThrow();
    engine.setPaused(false);
    expect(engine.isPaused).toBe(false);
  });

  it('G9 — la spatialisation décroît, s’annule au loin et ne produit jamais NaN', () => {
    expect(spatialGain(0, 0, 0, 0)).toBe(1);
    expect(spatialGain(10, 10, 10, 10)).toBe(1);
    let previous = 1;
    for (let distance = 0; distance <= 900; distance += 30) {
      const gain = spatialGain(0, 0, distance, 0);
      expect(Number.isFinite(gain), `distance ${distance}`).toBe(true);
      expect(gain).toBeGreaterThanOrEqual(0);
      expect(gain).toBeLessThanOrEqual(1);
      expect(gain).toBeLessThanOrEqual(previous + 1e-9);
      previous = gain;
    }
    expect(spatialGain(0, 0, 900, 0)).toBe(0);
    expect(spatialGain(0, 0, 2000, 0)).toBe(0);
    for (const gain of [
      spatialGain(Number.NaN, 0, 10, 0),
      spatialGain(0, 0, Number.POSITIVE_INFINITY, 0),
      spatialGain(0, 0, 10, 0, Number.NaN, 100),
      spatialGain(0, 0, 10, 0, 200, 100),
    ]) {
      expect(Number.isFinite(gain)).toBe(true);
    }
    // Every place has a real sample behind it, never a missing asset.
    expect(SPATIAL_SOURCES.length).toBeGreaterThanOrEqual(5);
    for (const source of SPATIAL_SOURCES) {
      expect(SFX_FILES[source.sample], source.id).toBeTruthy();
      expect(source.base).toBeGreaterThan(0);
      expect(source.base).toBeLessThan(0.25);
    }
    const engine = new AudioEngine();
    // Camera at the source keeps full volume; far away is silent for one-shots.
    expect(engine.playSpatial('build', 0, 0, 0, 0)).toBe(1);
    expect(engine.playSpatial('build', 0, 0, 5000, 0)).toBe(0);
  });

  it('le poids audio reste hors du chargement initial', () => {
    const total = TRACKS.reduce((sum, track) => sum + statSync(`${root}/public/audio/music/${track.file}`).size, 0);
    expect(total).toBeGreaterThan(5_000_000);
    // Servi à la demande : aucun de ces fichiers n'est importé par le bundle.
    const main = readFileSync(`${root}/src/main.ts`, 'utf8');
    expect(main).not.toContain("import './audio/music/");
  });
});

import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import {
  COIN_MIX,
  CROSSFADE_SECONDS,
  DUCK_RATIO,
  MUSIC_VOLUME,
  SFX_FILES,
  STYLES,
  TRACKS,
  trackById,
} from '../src/audio/manifest';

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

  it('le poids audio reste hors du chargement initial', () => {
    const total = TRACKS.reduce((sum, track) => sum + statSync(`${root}/public/audio/music/${track.file}`).size, 0);
    expect(total).toBeGreaterThan(5_000_000);
    // Servi à la demande : aucun de ces fichiers n'est importé par le bundle.
    const main = readFileSync(`${root}/src/main.ts`, 'utf8');
    expect(main).not.toContain("import './audio/music/");
  });
});

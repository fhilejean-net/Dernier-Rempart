import { describe, expect, it, vi } from 'vitest';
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
import { MusicDirector, PlaylistBag, playlistFor } from '../src/audio/music';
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

/** Chaîne de lecture : les morceaux se succèdent en fondu, sans revenir tout de suite au même. */
describe('enchaînement des morceaux', () => {
  it('chaque phase de chaque style propose au moins deux morceaux distincts', () => {
    for (const style of STYLES) {
      for (const state of ['prep', 'wave', 'boss'] as const) {
        const list = playlistFor(style.id, state);
        expect(list.length, `${style.id} ${state}`).toBeGreaterThanOrEqual(2);
        expect(new Set(list).size, `${style.id} ${state}`).toBe(list.length);
        for (const id of list) expect(trackById(id), `${style.id} ${state} → ${id}`).toBeTruthy();
      }
    }
  });

  it('le sac mélangé couvre toute la playlist et ne rejoue jamais le morceau courant', () => {
    const bag = new PlaylistBag();
    const playlist = ['a', 'b', 'c'];
    let seed = 0.37;
    const random = (): number => {
      seed = (seed * 9301 + 49297) % 233280 / 233280;
      return seed;
    };
    const draws: string[] = [];
    for (let i = 0; i < 9; i++) {
      const next = bag.next(playlist, draws[draws.length - 1] ?? null, random);
      expect(next).toBeTruthy();
      draws.push(next as string);
    }
    for (let i = 1; i < draws.length; i++) expect(draws[i], `rang ${i}`).not.toBe(draws[i - 1]);
    for (let i = 0; i < draws.length; i += playlist.length) {
      expect([...draws.slice(i, i + playlist.length)].sort(), `cycle ${i / playlist.length}`).toEqual(playlist);
    }
    // Un morceau préchargé puis abandonné revient en tête du sac, sans être sauté.
    const pair = new PlaylistBag();
    const two = ['a', 'b'];
    const first = pair.next(two, null, () => 0);
    const second = pair.next(two, first, () => 0);
    expect(second).not.toBe(first);
    pair.release(second as string);
    expect(pair.next(two, first, () => 0)).toBe(second);
  });
});

class FakeAudioParam {
  value = 1;
  events: { kind: 'set' | 'ramp' | 'cancel' | 'target'; value?: number; time: number }[] = [];

  setValueAtTime(value: number, time: number): void {
    this.value = value;
    this.events.push({ kind: 'set', value, time });
  }

  linearRampToValueAtTime(value: number, time: number): void {
    this.value = value;
    this.events.push({ kind: 'ramp', value, time });
  }

  cancelScheduledValues(time: number): void {
    this.events.push({ kind: 'cancel', time });
  }

  setTargetAtTime(value: number, time: number, _tau: number): void {
    this.value = value;
    this.events.push({ kind: 'target', value, time });
  }
}

class FakeGainNode {
  gain = new FakeAudioParam();
  outputs: unknown[] = [];
  disconnected = false;

  connect(node: unknown): unknown {
    this.outputs.push(node);
    return node;
  }

  disconnect(): void {
    this.disconnected = true;
  }
}

class FakeBufferSource {
  buffer: (AudioBuffer & { file?: string }) | null = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  onended: (() => void) | null = null;
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  outputs: unknown[] = [];

  connect(node: unknown): unknown {
    this.outputs.push(node);
    return node;
  }

  start(when = 0): void {
    this.startedAt = when;
  }

  stop(when = 0): void {
    this.stoppedAt = when;
  }
}

class FakeAudioContext {
  currentTime = 0;
  state: AudioContextState = 'running';
  sources: FakeBufferSource[] = [];
  gains: FakeGainNode[] = [];
  private listeners = new Map<string, (() => void)[]>();

  createGain(): FakeGainNode {
    const gain = new FakeGainNode();
    this.gains.push(gain);
    return gain;
  }

  createBufferSource(): FakeBufferSource {
    const source = new FakeBufferSource();
    this.sources.push(source);
    return source;
  }

  decodeAudioData(data: ArrayBuffer): Promise<AudioBuffer & { file: string }> {
    const url = new TextDecoder().decode(data);
    const file = url.split('/').pop() ?? 'unknown';
    // 60 s pour la musique, 20 s pour l'ambiance : assez long pour un fondu de 2 s.
    const duration = file.startsWith('amb_') ? 20 : 60;
    return Promise.resolve({ duration, file } as unknown as AudioBuffer & { file: string });
  }

  addEventListener(type: string, listener: () => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  dispatchState(state: AudioContextState): void {
    this.state = state;
    for (const listener of this.listeners.get('statechange') ?? []) listener();
  }
}

async function flushMicrotasks(turns = 20): Promise<void> {
  for (let i = 0; i < turns; i++) await Promise.resolve();
}

function musicSources(ctx: FakeAudioContext): FakeBufferSource[] {
  return ctx.sources.filter((source) => !source.buffer?.file?.startsWith('amb_'));
}

function voiceGain(source: FakeBufferSource): FakeGainNode {
  return source.outputs[0] as FakeGainNode;
}

function stubAudioFetch(): void {
  vi.stubGlobal('fetch', async (input: unknown) => {
    const url = String(input);
    return {
      ok: true,
      arrayBuffer: async () => new TextEncoder().encode(url).buffer as ArrayBuffer,
    } as unknown as Response;
  });
}

describe('lecture en fondu et rotation', () => {
  it('précharge le suivant et le fait démarrer 2 s avant la fin, sans jamais rejouer le même', async () => {
    vi.useFakeTimers();
    stubAudioFetch();
    try {
      const ctx = new FakeAudioContext();
      const destination = new FakeGainNode();
      const director = new MusicDirector(() => 0.25);
      director.attach(ctx as unknown as AudioContext, destination as unknown as AudioNode);
      await flushMicrotasks();
      const first = director.status().track;
      expect(first).toBeTruthy();
      expect(playlistFor('menestrel', 'prep')).toContain(first);
      expect(musicSources(ctx)).toHaveLength(1);
      expect(musicSources(ctx)[0].loop).toBe(true);
      const order: string[] = [first as string];
      // Durée simulée : 60 s. Le fondu doit donc démarrer à 58, 116, 174…
      for (let step = 1; step <= 4; step++) {
        ctx.currentTime = step * 58;
        vi.advanceTimersByTime(58_000);
        await flushMicrotasks(4);
        const sources = musicSources(ctx);
        expect(sources, `morceau ${step}`).toHaveLength(step + 1);
        const previous = sources[step - 1];
        const incoming = sources[step];
        expect(previous.stoppedAt).toBeCloseTo(step * 58 + 2.05, 5);
        const previousGain = voiceGain(previous).gain.events;
        expect(previousGain[previousGain.length - 1]).toMatchObject({ kind: 'ramp', value: 0.0001, time: step * 58 + 2 });
        expect(incoming.startedAt).toBeCloseTo(step * 58, 5);
        const incomingGain = voiceGain(incoming).gain.events;
        expect(incomingGain[0]).toMatchObject({ kind: 'set', value: 0.0001, time: step * 58 });
        expect(incomingGain[1]).toMatchObject({ kind: 'ramp', time: step * 58 + 2 });
        const next = director.status().track as string;
        expect(order[order.length - 1]).not.toBe(next);
        order.push(next);
      }
      expect(order.slice(0, 2).sort()).toEqual([...playlistFor('menestrel', 'prep')].sort());
      expect(order[2]).toBe(order[0]);
      expect(order[3]).toBe(order[1]);
      expect(order[4]).toBe(order[0]);
    } finally {
      vi.clearAllTimers();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('change de phase ou de style en fondu immédiat, avec un autre morceau', async () => {
    vi.useFakeTimers();
    stubAudioFetch();
    try {
      const ctx = new FakeAudioContext();
      const destination = new FakeGainNode();
      const director = new MusicDirector(() => 0.25);
      director.attach(ctx as unknown as AudioContext, destination as unknown as AudioNode);
      await flushMicrotasks();
      const before = director.status().track as string;
      ctx.currentTime = 10;
      await director.enter('wave');
      const waveTrack = director.status().track as string;
      expect(waveTrack).not.toBe(before);
      expect(playlistFor('menestrel', 'wave')).toContain(waveTrack);
      const sources = musicSources(ctx);
      expect(sources).toHaveLength(2);
      expect(sources[0].stoppedAt).toBeCloseTo(12.05, 5);
      expect(sources[1].startedAt).toBe(10);
      const waveGain = voiceGain(sources[1]).gain.events;
      expect(waveGain[waveGain.length - 1]).toMatchObject({ kind: 'ramp', time: 12 });

      director.setStyle('tambours');
      await flushMicrotasks();
      expect(director.status().style).toBe('tambours');
      const tamboursTrack = director.status().track as string;
      expect(tamboursTrack).not.toBe(waveTrack);
      expect(playlistFor('tambours', 'wave')).toContain(tamboursTrack);

      // Un combat de boss ouvre sur sa piste dédiée, puis varie s'il dure.
      await director.enter('boss');
      expect(director.status().track).toBe('boss_epic_battle');
      ctx.currentTime = 68;
      vi.advanceTimersByTime(58_000);
      await flushMicrotasks(4);
      expect(director.status().track).toBe('wave_determined_pursuit');
    } finally {
      vi.clearAllTimers();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('un changement de phase annulé remet le morceau tiré dans la rotation', async () => {
    vi.useFakeTimers();
    stubAudioFetch();
    try {
      const ctx = new FakeAudioContext();
      const destination = new FakeGainNode();
      const director = new MusicDirector(() => 0.25);
      director.attach(ctx as unknown as AudioContext, destination as unknown as AudioNode);
      await flushMicrotasks();
      ctx.currentTime = 10;
      // Deux entrées rapprochées en vague : la première est remplacée par la seconde.
      const first = director.enter('wave');
      const second = director.enter('wave');
      await Promise.all([first, second]);
      await flushMicrotasks();
      expect(director.status().track).toBe('wave_battle_7');
      // Le morceau tiré par la première entrée (Determined Pursuit) n'est pas sauté :
      // il revient juste après, à la fin de Wave Battle 7 commencée à 10 s.
      ctx.currentTime = 68;
      vi.advanceTimersByTime(58_000);
      await flushMicrotasks(4);
      expect(director.status().track).toBe('wave_determined_pursuit');
    } finally {
      vi.clearAllTimers();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('réessaie un autre morceau quand le préchargement échoue', async () => {
    vi.useFakeTimers();
    let failedOnce = false;
    vi.stubGlobal('fetch', async (input: unknown) => {
      const url = String(input);
      if (url.includes('prep_old_tower_inn.mp3') && !failedOnce) {
        failedOnce = true;
        return { ok: false, arrayBuffer: async () => new ArrayBuffer(0) } as unknown as Response;
      }
      return {
        ok: true,
        arrayBuffer: async () => new TextEncoder().encode(url).buffer as ArrayBuffer,
      } as unknown as Response;
    });
    try {
      const ctx = new FakeAudioContext();
      const destination = new FakeGainNode();
      const director = new MusicDirector(() => 0.25);
      director.attach(ctx as unknown as AudioContext, destination as unknown as AudioNode);
      await flushMicrotasks();
      expect(director.status().track).toBe('prep_bards_tale');
      // Le préchargement de Old Tower Inn a échoué : la boucle continue sur place.
      ctx.currentTime = 58;
      vi.advanceTimersByTime(58_000);
      await flushMicrotasks();
      expect(musicSources(ctx)).toHaveLength(1);
      expect(director.status().track).toBe('prep_bards_tale');
      // 8 s plus tard, le préchargement est retenté et prend le relais en fondu.
      ctx.currentTime = 66;
      vi.advanceTimersByTime(8_000);
      await flushMicrotasks();
      vi.advanceTimersByTime(1);
      await flushMicrotasks();
      expect(director.status().track).toBe('prep_old_tower_inn');
      const sources = musicSources(ctx);
      expect(sources).toHaveLength(2);
      expect(sources[1].startedAt).toBe(66);
      expect(sources[1].loop).toBe(true);
    } finally {
      vi.clearAllTimers();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('le ducking partage un gain dédié et le mute coupe le bus musique', async () => {
    vi.useFakeTimers();
    stubAudioFetch();
    try {
      const ctx = new FakeAudioContext();
      const destination = new FakeGainNode();
      const director = new MusicDirector(() => 0.25);
      director.attach(ctx as unknown as AudioContext, destination as unknown as AudioNode);
      await flushMicrotasks();
      const bus = ctx.gains[0];
      const duck = ctx.gains[1];
      ctx.currentTime = 5;
      director.duck(0.5, 0.35);
      expect(
        duck.gain.events.some((e) => e.kind === 'ramp' && typeof e.value === 'number' && Math.abs(e.value - 0.775) < 1e-9 && Math.abs(e.time - 5.08) < 1e-9),
      ).toBe(true);
      expect(duck.gain.events.some((e) => e.kind === 'ramp' && e.value === 1 && Math.abs(e.time - 5.7) < 1e-9)).toBe(true);
      director.setMuted(true);
      expect(bus.gain.value).toBe(0);
      director.setMuted(false);
      expect(bus.gain.value).toBeCloseTo(MUSIC_VOLUME);
    } finally {
      vi.clearAllTimers();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('garde le bon délai quand le contexte audio a été suspendu', async () => {
    vi.useFakeTimers();
    stubAudioFetch();
    try {
      const ctx = new FakeAudioContext();
      const destination = new FakeGainNode();
      const director = new MusicDirector(() => 0.25);
      director.attach(ctx as unknown as AudioContext, destination as unknown as AudioNode);
      await flushMicrotasks();
      const before = director.status().track;
      ctx.currentTime = 10;
      ctx.dispatchState('suspended');
      vi.advanceTimersByTime(58_000);
      await flushMicrotasks(4);
      // Le minuteur a expiré pendant la suspension : aucun fondu n'a été lancé.
      expect(musicSources(ctx)).toHaveLength(1);
      expect(director.status().track).toBe(before);
      // Au retour, le délai est recalculé sur l'horloge audio (58 - 10 = 48 s).
      ctx.dispatchState('running');
      ctx.currentTime = 57;
      vi.advanceTimersByTime(47_000);
      await flushMicrotasks(4);
      expect(musicSources(ctx)).toHaveLength(1);
      ctx.currentTime = 58;
      vi.advanceTimersByTime(1_000);
      await flushMicrotasks(4);
      const sources = musicSources(ctx);
      expect(sources).toHaveLength(2);
      expect(sources[1].startedAt).toBe(58);
      expect(director.status().track).not.toBe(before);
    } finally {
      vi.clearAllTimers();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});

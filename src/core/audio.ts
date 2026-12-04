// Sound: recorded CC0 samples and recorded music tracks (D5), decoded with
// WebAudio after the first gesture. WebAudio is kept only for mixing, ducking
// and the coin pitch ladder; the old synthesised score is gone.

export type SoundName =
  | 'coin'
  | 'hit'
  | 'crit'
  | 'shoot'
  | 'stone'
  | 'build'
  | 'upgrade'
  | 'levelup'
  | 'boss'
  | 'victory'
  | 'defeat'
  | 'click'
  | 'error'
  | 'chest'
  | 'explosion'
  | 'heal'
  | 'skill'
  | 'summon'
  | 'soldier'
  | 'coinBig';

import { music, type MusicState } from '../audio/music';
import {
  BUS_DEFAULT_VOLUMES,
  COIN_MIX,
  SFX_FILES,
  spatialSourceById,
  type AudioBus,
  type MusicStyle,
} from '../audio/manifest';
import { clamp01, spatialGain } from '../audio/spatial';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private volumes: Record<AudioBus, number> = { ...BUS_DEFAULT_VOLUMES };
  private muted = false;
  private started = false;
  private paused = false;
  private tabHidden = false;
  private suspendedForVisibility = false;
  private coinChain = 0;
  private coinChainAt = 0;
  private samples = new Map<string, AudioBuffer>();
  /** G9: normalised 0..1 gain per place, multiplied by the source's base. */
  private sourceGains = new Map<string, number>();
  private spatialNodes = new Map<string, GainNode>();

  get enabled(): boolean {
    return this.started && !this.muted;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !this.paused && !this.tabHidden) void this.ctx.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted || this.paused ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
      // Three independent buses, all under the global mute/pause master.
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.volumes.music;
      this.musicBus.connect(this.master);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = this.volumes.sfx;
      this.sfxBus.connect(this.master);
      this.ambienceBus = this.ctx.createGain();
      this.ambienceBus.gain.value = this.volumes.ambience;
      this.ambienceBus.connect(this.master);
      this.started = true;
      music.attach(this.ctx, this.musicBus, this.ambienceBus);
      this.loadSamples();
    } catch {
      this.ctx = null;
    }
  }

  /** G9 — one slider per bus; values are clamped to 0..1. */
  setBusVolume(bus: AudioBus, value: number): void {
    const level = clamp01(value);
    this.volumes[bus] = level;
    const node = bus === 'music' ? this.musicBus : bus === 'sfx' ? this.sfxBus : this.ambienceBus;
    if (node && this.ctx) node.gain.setTargetAtTime(level, this.ctx.currentTime, 0.05);
  }

  /** Apply the persisted save values in one call. */
  setBusVolumes(values: Partial<Record<AudioBus, number>>): void {
    for (const bus of ['music', 'sfx', 'ambience'] as AudioBus[]) {
      if (values[bus] !== undefined) this.setBusVolume(bus, values[bus] as number);
    }
  }

  busVolumes(): Record<AudioBus, number> {
    return { ...this.volumes };
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    music.setMuted(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted || this.paused ? 0 : 0.55, this.ctx.currentTime, 0.03);
    }
  }

  /**
   * E5: the pause menu fades music and ambience to silence instead of cutting
   * them; resuming ramps the same master back over a quarter second.
   */
  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const target = paused || this.muted || this.tabHidden ? 0.0001 : 0.55;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(target, now, 0.18);
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    // A paused game or a hidden tab must stay silent even if the UI asks for
    // audio again: two independent reasons for silence.
    if (this.paused || this.tabHidden) return;
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /**
   * G9 — the tab losing focus cuts the sound; coming back restores the state
   * from before, but never resumes audio for a game that is still paused.
   */
  handleVisibility(hidden: boolean): void {
    this.tabHidden = hidden;
    if (hidden) {
      this.suspendedForVisibility = !!this.ctx && this.ctx.state === 'running';
      this.suspend();
      return;
    }
    if (this.paused) return;
    if (this.suspendedForVisibility) {
      this.suspendedForVisibility = false;
      this.resume();
    }
  }

  /** Read by tests and diagnostics; no audio hardware needed. */
  visibilityState(): { hidden: boolean; paused: boolean; suspendedForVisibility: boolean } {
    return { hidden: this.tabHidden, paused: this.paused, suspendedForVisibility: this.suspendedForVisibility };
  }

  /**
   * G9 — per-place gain. `0..1` before the source's own base level; drives a
   * looping texture built from an existing sample. Safe to call every frame.
   */
  setSourceGain(id: string, gain: number): void {
    const level = clamp01(gain);
    this.sourceGains.set(id, level);
    const def = spatialSourceById(id);
    if (!def) return;
    const node = this.ensureSpatialSource(id);
    if (node && this.ctx) node.gain.setTargetAtTime(level * def.base, this.ctx.currentTime, 0.15);
  }

  sourceGain(id: string): number {
    return this.sourceGains.get(id) ?? 0;
  }

  private ensureSpatialSource(id: string): GainNode | null {
    const existing = this.spatialNodes.get(id);
    if (existing) return existing;
    const def = spatialSourceById(id);
    if (!def || !this.ctx || !this.sfxBus) return null;
    const entry = SFX_FILES[def.sample];
    const buffer = entry ? this.samples.get(entry.file) : undefined;
    // Samples load after the first gesture: the next setSourceGain retries.
    if (!buffer) return null;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = def.rate;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = def.lowpass;
    filter.Q.value = 0.6;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.sfxBus);
    source.start();
    this.spatialNodes.set(id, gain);
    return gain;
  }

  private refreshSpatialGains(): void {
    for (const [id, level] of this.sourceGains) {
      const def = spatialSourceById(id);
      if (!def) continue;
      const node = this.ensureSpatialSource(id);
      if (node && this.ctx) node.gain.setTargetAtTime(level * def.base, this.ctx.currentTime, 0.15);
    }
  }

  /** A one-shot placed in the world: volume follows the camera distance. */
  playSpatial(
    name: SoundName,
    cameraX: number,
    cameraY: number,
    sourceX: number,
    sourceY: number,
    opts: { pitch?: number; volume?: number; refDistance?: number; maxDistance?: number } = {},
  ): number {
    const gain = spatialGain(cameraX, cameraY, sourceX, sourceY, opts.refDistance, opts.maxDistance);
    if (gain > 0.02) this.play(name, { pitch: opts.pitch, volume: (opts.volume ?? 1) * gain });
    return gain;
  }

  private loadSamples(): void {
    if (!this.ctx) return;
    for (const entry of Object.values(SFX_FILES)) {
      void fetch(`${import.meta.env.BASE_URL}audio/sfx/${entry.file}`)
        .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error('missing'))))
        .then((data) => this.ctx!.decodeAudioData(data))
        .then((buffer) => {
          this.samples.set(entry.file, buffer);
          this.refreshSpatialGains();
        })
        .catch(() => undefined);
    }
  }

  /** Plays a recorded sample; returns false so the caller can fall back. */
  private sample(
    key: keyof typeof SFX_FILES,
    opts: { rate?: number; volume?: number; duck?: number; lowpass?: number } = {},
  ): boolean {
    const entry = SFX_FILES[key];
    const buffer = entry ? this.samples.get(entry.file) : undefined;
    if (!buffer || !this.ctx || !this.master) return false;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = Math.max(0.4, Math.min(3, opts.rate ?? 1));
    const gain = this.ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1.5, opts.volume ?? 1));
    // Optional tone filter: a bright recorded pickup can be tamed without
    // replacing it with a synthesised blip.
    if (opts.lowpass) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = Math.max(400, Math.min(12000, opts.lowpass));
      filter.Q.value = 0.7;
      source.connect(filter).connect(gain);
    } else {
      source.connect(gain);
    }
    gain.connect(this.sfxBus ?? this.master);
    source.start();
    if (opts.duck) music.duck(opts.duck);
    return true;
  }

  setMusicStyle(style: MusicStyle): void {
    music.setStyle(style);
  }

  setMusicState(state: MusicState): void {
    void music.enter(state);
  }

  setNight(night: boolean): void {
    music.setNight(night);
  }

  musicStatus(): ReturnType<typeof music.status> {
    return music.status();
  }

  private tone(
    freq: number,
    duration: number,
    opts: { type?: OscillatorType; vol?: number; attack?: number; slide?: number; dest?: AudioNode } = {},
  ): void {
    if (!this.ctx || !this.master) return;
    if (!Number.isFinite(freq) || !Number.isFinite(duration) || duration <= 0) return;
    const safeVol = opts.vol !== undefined && Number.isFinite(opts.vol) ? opts.vol : 0.12;
    const safeAttack = opts.attack !== undefined && Number.isFinite(opts.attack) ? opts.attack : 0.005;
    const safeSlide = opts.slide !== undefined && Number.isFinite(opts.slide) && opts.slide > 0 ? opts.slide : 0;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(Math.max(20, freq), t);
    if (safeSlide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * safeSlide), t + duration);
    const vol = Math.max(0.0001, safeVol);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + Math.max(0.001, safeAttack));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(opts.dest ?? this.sfxBus ?? this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private noise(duration: number, vol = 0.1, filter = 1200, type: BiquadFilterType = 'lowpass'): void {
    if (!this.ctx || !this.master) return;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const safeDuration = Math.min(2, Math.max(0.01, duration));
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * safeDuration);
    const buffer = this.ctx.createBuffer(1, Math.max(1, len), this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = type;
    bp.frequency.value = Number.isFinite(filter) ? Math.max(40, Math.min(12000, filter)) : 1200;
    const g = this.ctx.createGain();
    g.gain.value = Number.isFinite(vol) ? Math.max(0, Math.min(0.5, vol)) : 0.1;
    src.connect(bp).connect(g).connect(this.sfxBus ?? this.master);
    src.start(t);
  }

  play(name: SoundName, opts: { pitch?: number; volume?: number } = {}): void {
    if (!this.started || this.muted || !this.ctx || this.tabHidden) return;
    if (this.ctx.state === 'suspended') return;
    const pitch = opts.pitch !== undefined && Number.isFinite(opts.pitch) ? Math.max(0.25, Math.min(4, opts.pitch)) : 1;
    const v = opts.volume !== undefined && Number.isFinite(opts.volume) ? Math.max(0, Math.min(2, opts.volume)) : 1;
    switch (name) {
      case 'coin': {
        const now = performance.now();
        if (now - this.coinChainAt < 350) this.coinChain = Math.min(this.coinChain + 1, COIN_MIX.maxChain);
        else this.coinChain = 0;
        this.coinChainAt = now;
        // Recorded coin, low-passed and pitched by a short chain: the one
        // synthesiser the brief keeps for the pickup ladder. A long chain used
        // to climb into a sharp whistle, which is what hurt on headphones.
        const chain = this.coinChain;
        const sample = this.sample('coin', {
          rate: pitch * Math.pow(COIN_MIX.pitchStep, chain),
          volume: COIN_MIX.volume * v * Math.pow(COIN_MIX.chainFalloff, chain),
          lowpass: COIN_MIX.lowpass,
        });
        if (sample) break;
        this.tone(940 * pitch, 0.085, { type: 'sine', vol: 0.05 * v, slide: 1.2 });
        break;
      }
      case 'coinBig':
        this.tone(880, 0.14, { type: 'triangle', vol: 0.12, slide: 1.5 });
        this.tone(1320, 0.18, { type: 'sine', vol: 0.08, slide: 1.2 });
        break;
      case 'hit':
        if (this.sample('impact', { rate: (0.85 + Math.random() * 0.25) * pitch, volume: 0.5 * v, duck: 0.45 })) break;
        this.tone(150 * pitch, 0.08, { type: 'square', vol: 0.05 * v, slide: 0.5 });
        break;
      case 'crit':
        if (this.sample('swordHeavy', { rate: (0.9 + Math.random() * 0.2) * pitch, volume: 0.55 * v, duck: 0.5 })) break;
        this.tone(220 * pitch, 0.1, { type: 'sawtooth', vol: 0.07 * v, slide: 0.4 });
        break;
      case 'shoot':
        // A real whip/loose sample pitched up: closer to a bowstring than the
        // old sine sweep.
        if (this.sample('sword', { rate: 1.9 * pitch, volume: 0.35 * v })) break;
        this.tone(760 * pitch, 0.05, { type: 'triangle', vol: 0.035 * v, slide: 1.8 });
        break;
      case 'stone':
        if (this.sample('hammer', { rate: 0.8, volume: 0.5 * v })) break;
        this.tone(90, 0.18, { type: 'sine', vol: 0.1 * v, slide: 0.6 });
        break;
      case 'build':
        if (this.sample('hammer', { rate: 0.95 + Math.random() * 0.1, volume: 0.6 * v, duck: 0.35 })) break;
        this.tone(120, 0.16, { type: 'sine', vol: 0.11 * v, slide: 0.55 });
        break;
      case 'upgrade':
        [523, 659, 784].forEach((f, i) =>
          setTimeout(() => this.tone(f, 0.18, { type: 'triangle', vol: 0.09 * v }), i * 70),
        );
        break;
      case 'levelup':
        [523, 659, 784, 1046].forEach((f, i) =>
          setTimeout(() => this.tone(f, 0.25, { type: 'triangle', vol: 0.1 * v }), i * 85),
        );
        break;
      case 'boss':
        if (this.sample('horn', { rate: 1, volume: 0.55, duck: 0.6 })) break;
        this.tone(70, 0.7, { type: 'sawtooth', vol: 0.1, slide: 0.6 });
        break;
      case 'victory':
        [523, 659, 784, 1046, 1318].forEach((f, i) =>
          setTimeout(() => this.tone(f, 0.3, { type: 'triangle', vol: 0.1 * v }), i * 110),
        );
        break;
      case 'defeat':
        [392, 330, 262, 196].forEach((f, i) =>
          setTimeout(() => this.tone(f, 0.4, { type: 'sine', vol: 0.1 * v }), i * 150),
        );
        break;
      case 'click':
        if (this.sample('click', { volume: 0.4 })) break;
        this.tone(520, 0.04, { type: 'square', vol: 0.025 });
        break;
      case 'error':
        this.tone(200, 0.12, { type: 'square', vol: 0.05, slide: 0.8 });
        this.tone(160, 0.16, { type: 'square', vol: 0.04, slide: 0.8 });
        break;
      case 'chest':
        [784, 988, 1175, 1568].forEach((f, i) =>
          setTimeout(() => this.tone(f, 0.24, { type: 'sine', vol: 0.08 }), i * 90),
        );
        break;
      case 'explosion':
        this.noise(0.32, 0.13 * v, 520);
        this.tone(80, 0.28, { type: 'sine', vol: 0.09 * v, slide: 0.4 });
        break;
      case 'heal':
        this.tone(660, 0.2, { type: 'sine', vol: 0.06, slide: 1.5 });
        break;
      case 'skill':
        this.tone(330, 0.16, { type: 'sawtooth', vol: 0.05, slide: 2 });
        break;
      case 'summon':
        this.tone(110, 0.3, { type: 'sine', vol: 0.06, slide: 1.9 });
        break;
      case 'soldier':
        this.tone(440, 0.06, { type: 'square', vol: 0.02 });
        break;
    }
  }

  vibrate(pattern: number | number[]): void {
    if (!this.started) return;
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch {
      /* ignored */
    }
  }

  /** Kept for the frame loop: the recorded score needs no per-frame scheduling. */
  update(_dt: number): void {}
}

export const audio = new AudioEngine();

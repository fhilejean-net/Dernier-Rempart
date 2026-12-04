import {
  AMBIENCE_VOLUME,
  CROSSFADE_SECONDS,
  DUCK_RATIO,
  MUSIC_VOLUME,
  STYLES,
  trackById,
  type MusicStyle,
  type MusicSlot,
  type Track,
} from './manifest';

export type MusicState = 'prep' | 'wave' | 'boss';

const BASE = import.meta.env.BASE_URL;

/**
 * Recorded score, crossfaded, ducked under the effects and loaded only after
 * the first gesture. One looping AudioBufferSourceNode per layer; a 2 s gain
 * ramp swaps them, so there is no hole between prep, wave and boss.
 */
export class MusicDirector {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  /** G9 — ambience has its own bus, so it has its own slider. */
  private ambienceBus: AudioNode | null = null;
  private state: MusicState = 'prep';
  private style: MusicStyle = 'menestrel';
  private current: { id: string; source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private ambience: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private pending = new Map<string, Promise<AudioBuffer | null>>();
  private muted = false;
  private night = false;
  private duckUntil = 0;

  attach(ctx: AudioContext, destination: AudioNode, ambienceDestination?: AudioNode): void {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = this.muted ? 0 : MUSIC_VOLUME;
    this.bus.connect(destination);
    this.ambienceBus = ambienceDestination ?? destination;
    void this.enter(this.state, true);
    void this.loadAmbience();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.bus && this.ctx) this.bus.gain.setTargetAtTime(muted ? 0 : MUSIC_VOLUME, this.ctx.currentTime, 0.08);
  }

  setStyle(style: MusicStyle): void {
    if (this.style === style) return;
    this.style = style;
    void this.enter(this.state, false);
  }

  get currentStyle(): MusicStyle {
    return this.style;
  }

  setNight(night: boolean): void {
    if (this.night === night) return;
    this.night = night;
    void this.loadAmbience();
  }

  /** Crossfades into the state's playlist. */
  async enter(state: MusicState, immediate = false): Promise<void> {
    this.state = state;
    if (!this.ctx || !this.bus) return;
    const style = STYLES.find((entry) => entry.id === this.style) ?? STYLES[0];
    const list = state === 'prep' ? style.prep : state === 'wave' ? style.wave : style.boss;
    const id = list[Math.floor(Math.random() * list.length)];
    const buffer = await this.load(id);
    if (!buffer || !this.ctx || !this.bus) return;
    if (this.current?.id === id) return;
    const now = this.ctx.currentTime;
    const fade = immediate ? 0.05 : CROSSFADE_SECONDS;
    if (this.current) {
      const old = this.current;
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setValueAtTime(old.gain.gain.value, now);
      old.gain.gain.linearRampToValueAtTime(0.0001, now + fade);
      try {
        old.source.stop(now + fade + 0.05);
      } catch {
        /* already stopped */
      }
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = 0;
    source.loopEnd = buffer.duration;
    const level = Math.max(0.05, trackById(id)?.gain ?? 1);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(immediate ? level : 0.0001, now);
    if (!immediate) gain.gain.linearRampToValueAtTime(level, now + fade);
    source.connect(gain).connect(this.bus);
    source.start(now);
    this.current = { id, source, gain };
  }

  /** Ducks the music under a loud effect, then recovers. */
  duck(depth = 0.5, seconds = 0.35): void {
    if (!this.ctx || !this.current) return;
    const now = this.ctx.currentTime;
    const until = now + seconds;
    if (until < this.duckUntil) return;
    this.duckUntil = until;
    const gain = this.current.gain.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    const level = Math.max(0.05, trackById(this.current.id)?.gain ?? 1);
    gain.linearRampToValueAtTime(Math.max(0.03, level * (1 - depth * DUCK_RATIO)), now + 0.08);
    gain.linearRampToValueAtTime(level, now + seconds + 0.35);
  }

  private async load(id: string): Promise<AudioBuffer | null> {
    const existing = this.buffers.get(id);
    if (existing) return existing;
    const track = trackById(id);
    if (!track || !this.ctx) return null;
    const inFlight = this.pending.get(id);
    if (inFlight) return inFlight;
    const request = (async () => {
      try {
        const response = await fetch(`${BASE}audio/music/${track.file}`);
        if (!response.ok) return null;
        const data = await response.arrayBuffer();
        const buffer = await this.ctx!.decodeAudioData(data);
        this.buffers.set(id, buffer);
        return buffer;
      } catch {
        return null;
      }
    })();
    this.pending.set(id, request);
    return request;
  }

  /** Day birds or night crickets, under the score. */
  private async loadAmbience(): Promise<void> {
    if (!this.ctx || !this.bus) return;
    const track: Track | undefined = trackById(this.night ? 'amb_night_crickets' : 'amb_day_birds');
    if (!track) return;
    const buffer = await this.load(track.id);
    if (!buffer || !this.ctx || !this.bus) return;
    const now = this.ctx.currentTime;
    if (this.ambience) {
      const old = this.ambience;
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.linearRampToValueAtTime(0.0001, now + 2);
      try {
        old.source.stop(now + 2.1);
      } catch {
        /* already stopped */
      }
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(AMBIENCE_VOLUME, now + 2);
    source.connect(gain).connect(this.ambienceBus ?? this.bus);
    source.start(now);
    this.ambience = { source, gain };
  }

  /** For the debug page and tests: what is playing and what is cached. */
  status(): { state: MusicState; style: MusicStyle; track: string | null; loaded: number } {
    return { state: this.state, style: this.style, track: this.current?.id ?? null, loaded: this.buffers.size };
  }
}

export const music = new MusicDirector();

export function isMusicSlot(value: string): value is MusicSlot {
  return ['prep', 'wave', 'boss', 'ambience', 'stinger'].includes(value);
}

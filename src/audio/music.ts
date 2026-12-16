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
const SILENCE = 0.0001;
/** A timer may fire a hair early; starting the crossfade 250 ms early is inaudible. */
const EARLY_TOLERANCE = 0.25;
/** After a failed prefetch, try another track once in a while instead of looping forever. */
const RETRY_DELAY_MS = 8000;

export function playlistFor(style: MusicStyle, state: MusicState): string[] {
  const entry = STYLES.find((item) => item.id === style) ?? STYLES[0];
  return state === 'prep' ? entry.prep : state === 'wave' ? entry.wave : entry.boss;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/**
 * Shuffled bag for one playlist: every track plays once before any comes back,
 * and the next draw never equals the track that is already playing. `release`
 * puts a prefetched track back at the front when a phase or style change makes
 * it wait for the next visit instead of being skipped.
 */
export class PlaylistBag {
  private remaining: string[] = [];

  next(playlist: string[], avoid?: string | null, random: () => number = Math.random): string | null {
    if (!playlist.length) return null;
    this.remaining = this.remaining.filter((id) => playlist.includes(id));
    if (avoid && this.remaining.length && this.remaining.every((id) => id === avoid)) this.remaining = [];
    if (avoid && this.remaining[0] === avoid) {
      const other = this.remaining.findIndex((id, index) => index > 0 && id !== avoid);
      if (other > 0) {
        [this.remaining[0], this.remaining[other]] = [this.remaining[other], this.remaining[0]];
      } else {
        this.remaining = [];
      }
    }
    if (!this.remaining.length) {
      this.remaining = shuffle([...playlist], random);
      if (avoid && this.remaining.length > 1 && this.remaining[0] === avoid) {
        const bound = this.remaining.length - 1;
        const pick = Math.min(bound, 1 + Math.floor(random() * bound));
        [this.remaining[0], this.remaining[pick]] = [this.remaining[pick], this.remaining[0]];
      }
    }
    return this.remaining.shift() ?? null;
  }

  release(id: string): void {
    if (!this.remaining.includes(id)) this.remaining.unshift(id);
  }
}

interface Voice {
  id: string;
  source: AudioBufferSourceNode;
  gain: GainNode;
  endsAt: number;
}

interface PreparedTrack {
  id: string;
  key: string;
  buffer: AudioBuffer | null;
  ready: Promise<AudioBuffer | null>;
}

/**
 * Recorded score, crossfaded, ducked under the effects and loaded only after
 * the first gesture. Each phase cycles through a shuffled bag of its playlist:
 * the next track is prefetched, starts 2 s before the current one ends, and
 * the two gains cross over so there is never a silent gap or a hard cut. A
 * state or style change crossfades at once and returns the prefetched track to
 * its bag so the rotation keeps its variety.
 */
export class MusicDirector {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private duckGain: GainNode | null = null;
  /** G9 — ambience has its own bus, so it has its own slider. */
  private ambienceBus: AudioNode | null = null;
  private state: MusicState = 'prep';
  private style: MusicStyle = 'menestrel';
  private current: Voice | null = null;
  private ambience: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private pending = new Map<string, Promise<AudioBuffer | null>>();
  private bags = new Map<string, PlaylistBag>();
  private prepared: PreparedTrack | null = null;
  private advanceTimer: ReturnType<typeof setTimeout> | null = null;
  private waiting: PreparedTrack | null = null;
  private enterToken = 0;
  private muted = false;
  private night = false;
  private duckUntil = 0;

  constructor(private readonly random: () => number = Math.random) {}

  private readonly onStateChange = (): void => {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (!this.current || !this.prepared) return;
    if (this.advanceTimer !== null || this.waiting === this.prepared) return;
    this.scheduleAdvance();
  };

  attach(ctx: AudioContext, destination: AudioNode, ambienceDestination?: AudioNode): void {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = this.muted ? 0 : MUSIC_VOLUME;
    this.bus.connect(destination);
    this.duckGain = ctx.createGain();
    this.duckGain.connect(this.bus);
    this.ambienceBus = ambienceDestination ?? destination;
    ctx.addEventListener('statechange', this.onStateChange);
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

  /** Crossfades into the next track of the state's playlist. */
  async enter(state: MusicState, immediate = false): Promise<void> {
    const previous = this.state;
    this.state = state;
    if (!this.ctx || !this.bus) return;
    const token = ++this.enterToken;
    const key = this.playlistKey();
    // Stop the pending end-of-track handoff and keep its prefetched track for
    // the next time this playlist plays.
    this.clearAdvance(true);
    const avoid = this.current?.id ?? null;
    // A boss fight opens on its dedicated track; the bag then varies the
    // rotation inside a long fight. The opener is not drawn from the bag, so a
    // cancelled enter has nothing to return.
    const playlist = playlistFor(this.style, state);
    const opener = state === 'boss' && (previous !== 'boss' || immediate) ? playlist[0] : undefined;
    const lead = opener && opener !== avoid ? opener : null;
    const id = lead ?? this.pickTrack(state, this.style, avoid);
    if (!id) {
      if (this.current) this.armAdvance(this.current);
      return;
    }
    const buffer = await this.load(id);
    if (token !== this.enterToken) {
      // A newer phase or style change won: return the unused draw to its bag
      // so the rotation does not skip that track.
      if (!lead) this.bags.get(key)?.release(id);
      return;
    }
    if (!this.ctx || !this.bus) return;
    if (!buffer) {
      if (this.current) {
        if (!this.prepared) this.armAdvance(this.current);
      } else {
        this.scheduleEnterRetry();
      }
      return;
    }
    if (this.current?.id === id) {
      if (!this.prepared) this.armAdvance(this.current);
      return;
    }
    this.startVoice(id, buffer, immediate);
  }

  /** Ducks the music under a loud effect, then recovers. */
  duck(depth = 0.5, seconds = 0.35): void {
    if (!this.ctx || !this.current || !this.duckGain) return;
    const now = this.ctx.currentTime;
    const until = now + seconds;
    if (until < this.duckUntil) return;
    this.duckUntil = until;
    const gain = this.duckGain.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    const floor = Math.max(0.03, 1 - depth * DUCK_RATIO);
    gain.linearRampToValueAtTime(floor, now + 0.08);
    gain.linearRampToValueAtTime(1, now + seconds + 0.35);
  }

  private playlistKey(): string {
    return `${this.style}:${this.state}`;
  }

  private pickTrack(state: MusicState, style: MusicStyle, avoid: string | null): string | null {
    const key = `${style}:${state}`;
    let bag = this.bags.get(key);
    if (!bag) {
      bag = new PlaylistBag();
      this.bags.set(key, bag);
    }
    return bag.next(playlistFor(style, state), avoid, this.random);
  }

  private startVoice(id: string, buffer: AudioBuffer, immediate: boolean): void {
    if (!this.ctx || !this.bus) return;
    this.enterToken += 1;
    this.clearAdvance(false);
    const now = this.ctx.currentTime;
    const fade = immediate ? 0.05 : CROSSFADE_SECONDS;
    if (this.current) this.fadeVoiceOut(this.current, now, fade);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = 0;
    source.loopEnd = buffer.duration;
    const level = Math.max(0.05, trackById(id)?.gain ?? 1);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(immediate ? level : SILENCE, now);
    if (!immediate) gain.gain.linearRampToValueAtTime(level, now + fade);
    source.connect(gain).connect(this.duckGain ?? this.bus);
    source.start(now);
    const voice: Voice = {
      id,
      source,
      gain,
      endsAt: now + buffer.duration,
    };
    this.current = voice;
    this.armAdvance(voice);
  }

  private fadeVoiceOut(voice: Voice, now: number, fade: number): void {
    const gain = voice.gain.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(Math.max(SILENCE, gain.value), now);
    gain.linearRampToValueAtTime(SILENCE, now + fade);
    try {
      voice.source.stop(now + fade + 0.05);
    } catch {
      /* already stopped */
    }
    voice.source.onended = () => {
      try {
        voice.gain.disconnect();
      } catch {
        /* already disconnected */
      }
    };
  }

  /** Picks and prefetches the next track, then times the end-of-track fade. */
  private armAdvance(voice: Voice): void {
    if (!this.ctx || this.current !== voice) return;
    this.clearAdvance(true);
    const key = this.playlistKey();
    const id = this.pickTrack(this.state, this.style, voice.id);
    if (!id) return;
    const ready = this.load(id);
    const prepared: PreparedTrack = { id, key, buffer: null, ready };
    this.prepared = prepared;
    void ready.then((buffer) => {
      if (this.prepared === prepared) prepared.buffer = buffer;
    });
    this.scheduleAdvance();
  }

  private scheduleAdvance(): void {
    if (this.advanceTimer !== null) {
      clearTimeout(this.advanceTimer);
      this.advanceTimer = null;
    }
    if (!this.ctx || !this.current || !this.prepared || this.ctx.state !== 'running') return;
    const voice = this.current;
    const prepared = this.prepared;
    const switchAt = voice.endsAt - CROSSFADE_SECONDS;
    const delay = Math.max(0, (switchAt - this.ctx.currentTime) * 1000);
    this.advanceTimer = setTimeout(() => {
      void this.advance(voice, prepared);
    }, delay);
  }

  private clearAdvance(release: boolean): void {
    if (this.advanceTimer !== null) {
      clearTimeout(this.advanceTimer);
      this.advanceTimer = null;
    }
    this.waiting = null;
    const prepared = this.prepared;
    this.prepared = null;
    if (release && prepared) this.bags.get(prepared.key)?.release(prepared.id);
  }

  /** No track has started yet (first download failed): try again shortly. */
  private scheduleEnterRetry(): void {
    if (this.advanceTimer !== null) clearTimeout(this.advanceTimer);
    this.advanceTimer = setTimeout(() => {
      this.advanceTimer = null;
      void this.enter(this.state, false);
    }, RETRY_DELAY_MS);
  }

  /** The end-of-track prefetch failed: keep the current loop and try another track. */
  private scheduleAdvanceRetry(voice: Voice): void {
    if (this.advanceTimer !== null) clearTimeout(this.advanceTimer);
    this.advanceTimer = setTimeout(() => {
      this.advanceTimer = null;
      if (this.current === voice && !this.prepared) this.armAdvance(voice);
    }, RETRY_DELAY_MS);
  }

  private async advance(voice: Voice, prepared: PreparedTrack): Promise<void> {
    if (this.current !== voice || this.prepared !== prepared || !this.ctx) return;
    this.advanceTimer = null;
    if (this.ctx.state !== 'running') return;
    const switchAt = voice.endsAt - CROSSFADE_SECONDS;
    if (this.ctx.currentTime < switchAt - EARLY_TOLERANCE) {
      this.scheduleAdvance();
      return;
    }
    let buffer = prepared.buffer;
    if (!buffer) {
      this.waiting = prepared;
      try {
        buffer = await prepared.ready;
      } catch {
        buffer = null;
      } finally {
        if (this.waiting === prepared) this.waiting = null;
      }
      if (this.current !== voice || this.prepared !== prepared || !this.ctx) return;
    }
    if (!buffer) {
      // The download failed: keep the current loop rather than cut to silence,
      // and retry with another track so the game never stays on one forever.
      this.prepared = null;
      this.scheduleAdvanceRetry(voice);
      return;
    }
    this.prepared = null;
    this.startVoice(prepared.id, buffer, false);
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
    void request.then(() => {
      if (this.pending.get(id) === request) this.pending.delete(id);
    });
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
      old.gain.gain.linearRampToValueAtTime(SILENCE, now + 2);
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
    gain.gain.setValueAtTime(SILENCE, now);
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

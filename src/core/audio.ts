// Fully synthesised audio: no external files, no network requests.
// Everything starts after the first user gesture (browser autoplay rules).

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

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private muted = false;
  private started = false;
  private musicTimer = 0;
  private step = 0;
  private nextNote = 0;
  private bpm = 78;
  private coinChain = 0;
  private coinChainAt = 0;
  private nodename = 0;
  /** 0 = gong/lute, 1 = bass, 2 = drums, 3 = brass. */
  private stage = 0;

  get enabled(): boolean {
    return this.started && !this.muted;
  }

  init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.2;
      this.musicGain.connect(this.master);
      this.started = true;
      this.nextNote = this.ctx.currentTime + 0.2;
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.03);
    }
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.ctx) this.nextNote = Math.max(this.nextNote, this.ctx.currentTime + 0.1);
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
    osc.connect(gain).connect(opts.dest ?? this.master);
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
    src.connect(bp).connect(g).connect(this.master);
    src.start(t);
  }

  play(name: SoundName, opts: { pitch?: number; volume?: number } = {}): void {
    if (!this.started || this.muted || !this.ctx) return;
    if (this.ctx.state === 'suspended') return;
    const pitch = opts.pitch !== undefined && Number.isFinite(opts.pitch) ? Math.max(0.25, Math.min(4, opts.pitch)) : 1;
    const v = opts.volume !== undefined && Number.isFinite(opts.volume) ? Math.max(0, Math.min(2, opts.volume)) : 1;
    switch (name) {
      case 'coin': {
        const now = performance.now();
        if (now - this.coinChainAt < 350) this.coinChain = Math.min(this.coinChain + 1, 14);
        else this.coinChain = 0;
        this.coinChainAt = now;
        const p = pitch * Math.pow(1.045, this.coinChain);
        this.tone(1180 * p, 0.09, { type: 'triangle', vol: 0.075 * v, slide: 1.35 });
        this.tone(1760 * p, 0.06, { type: 'sine', vol: 0.04 * v });
        break;
      }
      case 'coinBig':
        this.tone(880, 0.14, { type: 'triangle', vol: 0.12, slide: 1.5 });
        this.tone(1320, 0.18, { type: 'sine', vol: 0.08, slide: 1.2 });
        break;
      case 'hit':
        this.tone(150 * pitch, 0.08, { type: 'square', vol: 0.05 * v, slide: 0.5 });
        this.noise(0.05, 0.03 * v, 900);
        break;
      case 'crit':
        this.tone(220 * pitch, 0.1, { type: 'sawtooth', vol: 0.07 * v, slide: 0.4 });
        this.noise(0.09, 0.05 * v, 2400, 'highpass');
        break;
      case 'shoot':
        this.tone(760 * pitch, 0.05, { type: 'triangle', vol: 0.035 * v, slide: 1.8 });
        break;
      case 'stone':
        this.tone(90, 0.18, { type: 'sine', vol: 0.1 * v, slide: 0.6 });
        this.noise(0.12, 0.05 * v, 400);
        break;
      case 'build':
        this.tone(120, 0.16, { type: 'sine', vol: 0.11 * v, slide: 0.55 });
        this.noise(0.18, 0.06 * v, 700);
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
        this.tone(70, 0.7, { type: 'sawtooth', vol: 0.1, slide: 0.6 });
        this.tone(105, 0.6, { type: 'square', vol: 0.05, slide: 0.8 });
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

  /** The score thickens as the base grows, like the ad's layered music. */
  setStage(stage: number): void {
    this.stage = Math.max(0, Math.min(3, Math.floor(stage)));
  }

  /** Schedules the procedural score; call every frame with the frame time. */
  update(_dt: number): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.nextNote < now) this.nextNote = now + 0.05;
    const stepDur = 60 / this.bpm / 2;
    while (this.nextNote < now + 0.35) {
      this.scheduleStep(this.step, this.nextNote);
      this.step = (this.step + 1) % 128;
      this.nextNote += stepDur;
    }
  }

  private scheduleStep(step: number, time: number): void {
    if (!this.ctx || !this.musicGain) return;
    const bar = Math.floor(step / 8) % 4;
    const progressions = [
      [0, 3, 7, 10], // Dm
      [10, 14, 17, 22], // Bb
      [5, 9, 12, 17], // F
      [7, 11, 14, 19], // C
    ];
    const chord = progressions[bar];
    const beat = step % 8;
    const base = 146.83; // D3
    const note = chord[beat % 4];
    const freq = base * Math.pow(2, note / 12);
    this.musicNote(freq, 0.32, 'triangle', 0.05, time);
    if (this.stage >= 1 && beat === 0) this.musicNote(freq / 2, 1.1, 'sine', 0.07, time);
    if (beat === 4) this.musicNote(base * Math.pow(2, chord[2] / 12) / 2, 0.6, 'sine', 0.035, time);
    if (step % 16 === 0) this.musicNote(freq * 2, 0.5, 'sine', 0.025, time);
    if (this.stage >= 2) {
      if (step % 2 === 0) this.musicHit(time, step % 4 === 0 ? 1 : 0.6);
    } else if (step % 4 === 2) {
      this.musicHit(time, 0.7);
    }
    if (this.stage >= 3 && step % 8 === 0) {
      this.musicNote(base * Math.pow(2, (chord[2] + 12) / 12), 1.4, 'sawtooth', 0.02, time);
    }
    // sparse melody every other bar
    if (step % 8 === 6) {
      const mel = chord[Math.floor(step / 8) % chord.length];
      this.musicNote(base * Math.pow(2, ((mel ?? 0) + 12) / 12), 0.22, 'triangle', 0.025, time);
    }
  }

  private musicNote(freq: number, dur: number, type: OscillatorType, vol: number, time: number): void {
    if (!this.ctx || !this.musicGain) return;
    if (!Number.isFinite(freq) || !Number.isFinite(dur) || !Number.isFinite(vol) || !Number.isFinite(time)) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = Math.max(20, Math.min(8000, freq));
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(Math.max(0.0001, vol), time + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.05, dur));
    osc.connect(gain).connect(this.musicGain);
    osc.start(Math.max(0, time));
    osc.stop(Math.max(0, time) + Math.max(0.05, dur) + 0.02);
  }

  private musicHit(time: number, power = 1): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(90, time);
    osc.frequency.exponentialRampToValueAtTime(40, time + 0.08);
    gain.gain.setValueAtTime(0.035 * power, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
    osc.connect(gain).connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.14);
  }
}

export const audio = new AudioEngine();

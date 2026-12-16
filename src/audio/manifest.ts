/**
 * The recorded soundtrack (D5). Every file is a real recording, downloaded
 * from OpenGameArt, and every licence allows redistribution in this public
 * repository: CC0 for all but the battle-march stinger and the horn (CC-BY,
 * credited in CREDITS.md). No synthesised music is left.
 *
 * Measurements come from scripts/audio-tools.py (miniaudio + numpy); they are
 * copied here so the debug page can show them without a network round trip.
 */

export type MusicSlot = 'prep' | 'wave' | 'boss' | 'ambience' | 'stinger';
export type MusicStyle = 'menestrel' | 'tambours' | 'solennel';

export interface Track {
  id: string;
  file: string;
  title: string;
  author: string;
  licence: string;
  licenceUrl: string;
  source: string;
  slot: MusicSlot;
  /** Seconds, measured. */
  duration: number;
  /** Beats per minute, estimated by onset autocorrelation. */
  bpm: number;
  /** Integrated RMS in dBFS, measured. */
  rms: number;
  /** Per-track trim so the boss does not jump 10 dB above the prep. */
  gain: number;
  loop: boolean;
  note?: string;
}

const OGA = 'https://opengameart.org/content';

export const TRACKS: Track[] = [
  {
    id: 'prep_old_tower_inn',
    file: 'prep_old_tower_inn.mp3',
    title: "The Old Tower Inn",
    author: 'RandomMind',
    licence: 'CC0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: `${OGA}/medieval-the-old-tower-inn`,
    slot: 'prep',
    duration: 105.5,
    bpm: 57,
    rms: -21.4,
    gain: 1.4,
    loop: true,
  },
  {
    id: 'prep_bards_tale',
    file: 'prep_bards_tale.mp3',
    title: "The Bard's Tale",
    author: 'RandomMind',
    licence: 'CC0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: `${OGA}/medieval-the-bards-tale`,
    slot: 'prep',
    duration: 158.6,
    bpm: 110,
    rms: -22.0,
    gain: 1.26,
    loop: true,
  },
  {
    id: 'prep_kings_feast',
    file: 'prep_kings_feast.mp3',
    title: "King's Feast",
    author: 'RandomMind',
    licence: 'CC0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: `${OGA}/medieval-kings-feast`,
    slot: 'prep',
    duration: 130.2,
    bpm: 72,
    rms: -17.9,
    gain: 0.89,
    loop: true,
  },
  {
    id: 'wave_determined_pursuit',
    file: 'wave_determined_pursuit.mp3',
    title: 'Determined Pursuit',
    author: 'Emma_MA',
    licence: 'CC0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: `${OGA}/determined-pursuit-epic-orchestra-loop`,
    slot: 'wave',
    duration: 111.1,
    bpm: 162,
    rms: -17.1,
    gain: 0.82,
    loop: true,
    note: 'Tension orchestrale, percussions ; le BPM estimé est doublé (81 réel).',
  },
  {
    id: 'wave_battle_7',
    file: 'wave_battle_7.mp3',
    title: 'Medieval: Battle',
    author: 'RandomMind',
    licence: 'CC0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: `${OGA}/medieval-battle`,
    slot: 'wave',
    duration: 78.9,
    bpm: 106,
    rms: -17.2,
    gain: 0.83,
    loop: true,
    note: 'Sous la cible de 90 s : boucle sans couture, donc utilisable, mais à toi de trancher.',
  },
  {
    id: 'boss_epic_battle',
    file: 'boss_epic_battle.mp3',
    title: 'Epic Boss Battle',
    author: 'SubspaceAudio (Juhani Junkala)',
    licence: 'CC0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: `${OGA}/boss-battle-music`,
    slot: 'boss',
    duration: 123.5,
    bpm: 172,
    rms: -10.8,
    gain: 0.36,
    loop: true,
    note: 'Boucle conçue pour tourner sans coupure (172 = 86 × 2).',
  },
  {
    id: 'amb_day_birds',
    file: 'amb_day_birds.mp3',
    title: 'Birds and Wind',
    author: 'Spring Spring',
    licence: 'CC0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: `${OGA}/birds-and-wind-ambient-birds-wind-and-synth`,
    slot: 'ambience',
    duration: 83.8,
    bpm: 0,
    rms: -35.4,
    gain: 0.5,
    loop: true,
  },
  {
    id: 'amb_night_crickets',
    file: 'amb_night_crickets.mp3',
    title: 'Crickets Ambient Noise',
    author: 'Wolfgang_',
    licence: 'CC0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: `${OGA}/crickets-ambient-noise-loopable`,
    slot: 'ambience',
    duration: 23.0,
    bpm: 0,
    rms: -36.9,
    gain: 0.5,
    loop: true,
  },
  {
    id: 'stinger_battle_march',
    file: 'stinger_battle_march.mp3',
    title: 'Battle March',
    author: 'PlayOnLoop',
    licence: 'CC-BY 3.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/3.0/',
    source: `${OGA}/battle-march-epic-orchestral-music-loop`,
    slot: 'stinger',
    duration: 11.4,
    bpm: 85,
    rms: -17.8,
    gain: 0.87,
    loop: false,
  },
];

export interface StyleDefinition {
  id: MusicStyle;
  label: string;
  description: string;
  prep: string[];
  wave: string[];
  boss: string[];
}

/**
 * Three moods, each a complete playlist. Persisted in the save. Every phase
 * lists at least two tracks, so the shuffled rotation in `MusicDirector` can
 * always move to a different track. In `boss`, the first entry opens each boss
 * fight; the rest of the list feeds the rotation when the fight runs long.
 */
export const STYLES: StyleDefinition[] = [
  {
    id: 'menestrel',
    label: 'Ménestrel',
    description: 'Luth et tavernes : la cour avant la bataille.',
    prep: ['prep_old_tower_inn', 'prep_bards_tale'],
    wave: ['wave_battle_7', 'wave_determined_pursuit'],
    boss: ['boss_epic_battle', 'wave_determined_pursuit'],
  },
  {
    id: 'tambours',
    label: 'Tambours',
    description: 'Percussions et cordes tendues, plus martial.',
    prep: ['prep_kings_feast', 'prep_bards_tale'],
    wave: ['wave_determined_pursuit', 'wave_battle_7'],
    boss: ['boss_epic_battle', 'wave_determined_pursuit'],
  },
  {
    id: 'solennel',
    label: 'Solennel',
    description: 'Cuivres et chœurs, pour une cour de pierre.',
    prep: ['prep_kings_feast', 'prep_old_tower_inn'],
    wave: ['wave_determined_pursuit', 'wave_battle_7'],
    boss: ['boss_epic_battle', 'wave_determined_pursuit'],
  },
];

/**
 * Coin pickup mix. The recorded sample is a bright metal ring: at 0.55 gain
 * with a long pitch ladder it hurt on headphones. A 3.6 kHz lowpass removes
 * the fizz, 0.32 gain keeps it under the music, and short chains fade instead
 * of climbing into a whistle.
 */
export const COIN_MIX = {
  volume: 0.32,
  lowpass: 3600,
  pitchStep: 1.035,
  chainFalloff: 0.97,
  maxChain: 8,
} as const;

export const MUSIC_VOLUME = 0.35;
export const CROSSFADE_SECONDS = 2;
export const DUCK_RATIO = 0.45;
export const AMBIENCE_VOLUME = 0.12;

/**
 * G9 — three independent volume buses, persisted in the save. The defaults
 * keep the recorded score under the effects and the ambience well below both.
 */
export type AudioBus = 'music' | 'sfx' | 'ambience';

export const BUS_DEFAULT_VOLUMES: Record<AudioBus, number> = {
  music: 0.8,
  sfx: 0.9,
  ambience: 0.7,
};

export const AUDIO_BUSES: AudioBus[] = ['music', 'sfx', 'ambience'];

export const SFX_FILES: Record<string, { file: string; licence: string; author: string }> = {
  sword: { file: 'sword_swing.wav', licence: 'CC0', author: 'artisticdude' },
  swordHeavy: { file: 'sword_heavy.wav', licence: 'CC0', author: 'artisticdude' },
  impact: { file: 'impact.wav', licence: 'CC0', author: 'artisticdude' },
  hammer: { file: 'build_hammer.wav', licence: 'CC0', author: 'artisticdude' },
  coin: { file: 'coin.wav', licence: 'CC0', author: 'artisticdude' },
  click: { file: 'click.wav', licence: 'CC0', author: 'artisticdude' },
  bossRoar: { file: 'boss_roar.wav', licence: 'CC0', author: 'artisticdude' },
  horn: { file: 'horn.mp3', licence: 'CC-BY 4.0', author: 'Visual Piano' },
};

/**
 * G9 — a signature for every place the player can stand. Each one reuses an
 * existing recorded sample (no new asset) slowed and filtered into a texture;
 * the engine only plays it while its spatial gain is above zero, so six quiet
 * loops cannot pile up.
 */
export interface SpatialSource {
  id: string;
  /** Key into SFX_FILES: the sample is looped, not re-recorded. */
  sample: string;
  label: string;
  rate: number;
  lowpass: number;
  /** Ceiling before the distance falloff is applied. */
  base: number;
}

export const SPATIAL_SOURCES: SpatialSource[] = [
  { id: 'forge', sample: 'hammer', label: 'Forge', rate: 0.55, lowpass: 780, base: 0.16 },
  { id: 'pit', sample: 'bossRoar', label: 'Fosse', rate: 0.32, lowpass: 420, base: 0.14 },
  { id: 'training', sample: 'sword', label: 'Entraînement', rate: 0.5, lowpass: 1300, base: 0.1 },
  { id: 'mill', sample: 'hammer', label: 'Moulin', rate: 0.22, lowpass: 480, base: 0.09 },
  { id: 'barracks', sample: 'horn', label: 'Caserne', rate: 0.45, lowpass: 900, base: 0.07 },
];

export function spatialSourceById(id: string): SpatialSource | undefined {
  return SPATIAL_SOURCES.find((source) => source.id === id);
}

export function trackById(id: string): Track | undefined {
  return TRACKS.find((track) => track.id === id);
}

export function styleById(id: string | undefined): StyleDefinition {
  return STYLES.find((style) => style.id === id) ?? STYLES[0];
}

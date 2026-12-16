/**
 * Seasons and hours of the day.
 *
 * Pure functions: the renderer, the HUD, the audio bridge and the tests all
 * read the same clock and the same palette, so the displayed hour can never
 * disagree with the light on the map. No DOM or THREE import here.
 */

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherKind = 'petals' | 'pollen' | 'leaves' | 'snow';
export type DayPart = 'dawn' | 'morning' | 'noon' | 'afternoon' | 'dusk' | 'night';

export const SEASON_CYCLE: readonly SeasonId[] = ['spring', 'summer', 'autumn', 'winter'];
/** Each season lasts three waves: waves 1–3 spring, 4–6 summer, 7–9 autumn, 10–12 winter. */
export const WAVES_PER_SEASON = 3;

export function seasonOf(wave: number): SeasonId {
  const w = Math.max(1, Math.floor(Number.isFinite(wave) ? wave : 1));
  return SEASON_CYCLE[Math.floor((w - 1) / WAVES_PER_SEASON) % SEASON_CYCLE.length];
}

/** Real seconds for one full 24 h day in game. Slower than a wave, faster than a campaign. */
export const DAY_SECONDS = 480;
/** The game opens on a warm late afternoon, then rolls into dusk and night. */
export const START_HOUR = 16;

export function hourAt(playSeconds: number): number {
  const seconds = Number.isFinite(playSeconds) ? Math.max(0, playSeconds) : 0;
  const hour = (START_HOUR + (seconds / DAY_SECONDS) * 24) % 24;
  return hour < 0 ? hour + 24 : hour;
}

export function formatClock(hour: number): string {
  const wrapped = ((Number.isFinite(hour) ? hour : 0) % 24 + 24) % 24;
  const total = Math.floor(wrapped * 60 + 1e-6) % (24 * 60);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function dayPartOf(hour: number): DayPart {
  const h = ((Number.isFinite(hour) ? hour : 0) % 24 + 24) % 24;
  if (h >= 5 && h < 7.5) return 'dawn';
  if (h >= 7.5 && h < 12) return 'morning';
  if (h >= 12 && h < 14) return 'noon';
  if (h >= 14 && h < 18) return 'afternoon';
  if (h >= 18 && h < 21) return 'dusk';
  return 'night';
}

export const DAY_PART_ORDER: readonly DayPart[] = ['dawn', 'morning', 'noon', 'afternoon', 'dusk', 'night'];

// ————— Light and sky —————

export interface Lighting {
  sun: number;
  sunH: number;
  sunS: number;
  sunL: number;
  hemi: number;
  hemiSky: number;
  hemiGround: number;
  ambient: number;
  ambientColor: number;
  fill: number;
  fillColor: number;
  rim: number;
  rimColor: number;
  skyTop: number;
  skyHorizon: number;
  skyWarm: number;
  fog: number;
  background: number;
  disc: number;
  /** 0 in full daylight, 1 in deep night. Drives torches, halos and windows. */
  dark: number;
  exposure: number;
}

type Key = Lighting & { hour: number };

export function mixHex(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

const NIGHT: Omit<Key, 'hour'> = {
  sun: 0.78,
  sunH: 0.61,
  sunS: 0.26,
  sunL: 0.66,
  hemi: 0.72,
  hemiSky: 0x4f6a99,
  hemiGround: 0x2b3347,
  ambient: 0.24,
  ambientColor: 0x4c6088,
  fill: 0.46,
  fillColor: 0x6f93cc,
  rim: 0.78,
  rimColor: 0x9dbdf0,
  skyTop: 0x101f3a,
  skyHorizon: 0x2a4169,
  skyWarm: 0x9db8ea,
  fog: 0x263a58,
  background: 0x182a45,
  disc: 0xe9f1ff,
  dark: 1,
  exposure: 1.42,
};

/**
 * Anchors of the day. 16:00 reproduces the golden-hour values the game shipped
 * with, so the opening frame keeps its palette while the clock moves on.
 */
const KEYS: Key[] = [
  { hour: 0, ...NIGHT },
  { hour: 4.6, ...NIGHT },
  {
    hour: 6.0,
    sun: 1.45,
    sunH: 0.058,
    sunS: 0.62,
    sunL: 0.58,
    hemi: 0.72,
    hemiSky: 0x5f7198,
    hemiGround: 0x36313a,
    ambient: 0.24,
    ambientColor: 0x4a5068,
    fill: 0.38,
    fillColor: 0x6f86b8,
    rim: 0.65,
    rimColor: 0x9ca8d0,
    skyTop: 0x243b62,
    skyHorizon: 0xe59d7e,
    skyWarm: 0xffc190,
    fog: 0xb08983,
    background: 0x4f546a,
    disc: 0xffc79c,
    dark: 0.58,
    exposure: 1.4,
  },
  {
    hour: 8.2,
    sun: 2.4,
    sunH: 0.09,
    sunS: 0.46,
    sunL: 0.66,
    hemi: 0.98,
    hemiSky: 0x8caaca,
    hemiGround: 0x4d4638,
    ambient: 0.3,
    ambientColor: 0x4c5768,
    fill: 0.5,
    fillColor: 0x6f93c4,
    rim: 0.62,
    rimColor: 0x9db9dd,
    skyTop: 0x366589,
    skyHorizon: 0xe9d0aa,
    skyWarm: 0xffe1b6,
    fog: 0xc7c8b5,
    background: 0x7b9296,
    disc: 0xffe0b2,
    dark: 0,
    exposure: 1.42,
  },
  {
    hour: 12.5,
    sun: 2.72,
    sunH: 0.11,
    sunS: 0.34,
    sunL: 0.7,
    hemi: 1.08,
    hemiSky: 0x98bada,
    hemiGround: 0x5a5243,
    ambient: 0.33,
    ambientColor: 0x525e70,
    fill: 0.52,
    fillColor: 0x7599c8,
    rim: 0.6,
    rimColor: 0x9dbde0,
    skyTop: 0x3e77a6,
    skyHorizon: 0xcadfe2,
    skyWarm: 0xfff1d0,
    fog: 0xcbdad7,
    background: 0x84a6b4,
    disc: 0xfff1cc,
    dark: 0,
    exposure: 1.42,
  },
  {
    hour: 16.0,
    sun: 2.4,
    sunH: 0.078,
    sunS: 0.56,
    sunL: 0.64,
    hemi: 0.99,
    hemiSky: 0x8ea6c2,
    hemiGround: 0x4a4131,
    ambient: 0.3,
    ambientColor: 0x4c5666,
    fill: 0.5,
    fillColor: 0x6f93c4,
    rim: 0.62,
    rimColor: 0x9db9dd,
    skyTop: 0x314f63,
    skyHorizon: 0xe2b183,
    skyWarm: 0xffd39b,
    fog: 0xc2b294,
    background: 0x6d7f80,
    disc: 0xffd6a0,
    dark: 0.04,
    exposure: 1.42,
  },
  {
    hour: 18.5,
    sun: 1.4,
    sunH: 0.045,
    sunS: 0.66,
    sunL: 0.56,
    hemi: 0.74,
    hemiSky: 0x737fa8,
    hemiGround: 0x34323d,
    ambient: 0.25,
    ambientColor: 0x454d66,
    fill: 0.55,
    fillColor: 0x6f8fc9,
    rim: 0.82,
    rimColor: 0x9db0dc,
    skyTop: 0x232f58,
    skyHorizon: 0xe48764,
    skyWarm: 0xffa46c,
    fog: 0x90787c,
    background: 0x3e425d,
    disc: 0xff9c64,
    dark: 0.58,
    exposure: 1.4,
  },
  { hour: 20.8, ...NIGHT },
];

function smooth(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function hueMix(a: number, b: number, t: number): number {
  let delta = ((b - a + 1.5) % 1) - 0.5;
  if (delta < -0.5) delta += 1;
  const out = (a + delta * t) % 1;
  return out < 0 ? out + 1 : out;
}

export function lightingAt(hour: number): Lighting {
  const h = ((Number.isFinite(hour) ? hour : 0) % 24 + 24) % 24;
  let a = KEYS[KEYS.length - 1];
  let b = KEYS[0];
  let t = 0;
  if (h >= KEYS[0].hour && h <= KEYS[KEYS.length - 1].hour) {
    for (let i = 0; i < KEYS.length - 1; i++) {
      if (h >= KEYS[i].hour && h <= KEYS[i + 1].hour) {
        a = KEYS[i];
        b = KEYS[i + 1];
        t = smooth((h - a.hour) / Math.max(1e-6, b.hour - a.hour));
        break;
      }
    }
  } else {
    // Wrap around midnight: last key of the evening → first key of the night.
    a = KEYS[KEYS.length - 1];
    b = KEYS[0];
    const span = 24 - a.hour + b.hour;
    const elapsed = h >= a.hour ? h - a.hour : 24 - a.hour + h;
    t = smooth(elapsed / Math.max(1e-6, span));
  }
  return {
    sun: a.sun + (b.sun - a.sun) * t,
    sunH: hueMix(a.sunH, b.sunH, t),
    sunS: a.sunS + (b.sunS - a.sunS) * t,
    sunL: a.sunL + (b.sunL - a.sunL) * t,
    hemi: a.hemi + (b.hemi - a.hemi) * t,
    hemiSky: mixHex(a.hemiSky, b.hemiSky, t),
    hemiGround: mixHex(a.hemiGround, b.hemiGround, t),
    ambient: a.ambient + (b.ambient - a.ambient) * t,
    ambientColor: mixHex(a.ambientColor, b.ambientColor, t),
    fill: a.fill + (b.fill - a.fill) * t,
    fillColor: mixHex(a.fillColor, b.fillColor, t),
    rim: a.rim + (b.rim - a.rim) * t,
    rimColor: mixHex(a.rimColor, b.rimColor, t),
    skyTop: mixHex(a.skyTop, b.skyTop, t),
    skyHorizon: mixHex(a.skyHorizon, b.skyHorizon, t),
    skyWarm: mixHex(a.skyWarm, b.skyWarm, t),
    fog: mixHex(a.fog, b.fog, t),
    background: mixHex(a.background, b.background, t),
    disc: mixHex(a.disc, b.disc, t),
    dark: a.dark + (b.dark - a.dark) * t,
    exposure: a.exposure + (b.exposure - a.exposure) * t,
  };
}

// ————— Seasons —————

export interface SeasonLight {
  sun: number;
  hemi: number;
  ambient: number;
  fogTint: number;
  fogMix: number;
  skyTint: number;
  skyMix: number;
}

export interface SeasonDef {
  id: SeasonId;
  /** Multiplier applied to the PBR grass colour in the meadow shader. */
  groundTint: [number, number, number];
  /** 0..1 snow cover blended over the ground. */
  snow: number;
  /** Shared leaf materials (forest belt, reeds, bushes). */
  leavesDark: number;
  leaves: number;
  /** GLB foliage tints. */
  broadleaf: number;
  conifer: number;
  bush: number;
  meadowGrass: number;
  tuftDark: number;
  tuftLight: number;
  flowers: number[];
  flowerDensity: number;
  weather: WeatherKind;
  light: SeasonLight;
}

const SEASONS: Record<SeasonId, SeasonDef> = {
  // Opening palette: the tint stays exactly the shipped golden-hour meadow.
  spring: {
    id: 'spring',
    groundTint: [1.3, 1.13, 0.875],
    snow: 0,
    leavesDark: 0x3c7a3d,
    leaves: 0x5d9c4d,
    broadleaf: 0xb9ec92,
    conifer: 0x77b07b,
    bush: 0x8fd07a,
    meadowGrass: 0xa5e08a,
    tuftDark: 0x3f9c5e,
    tuftLight: 0x9be2a4,
    flowers: [0xffd84a, 0xff9ec2, 0xf6f0dc, 0xd8b7ff, 0xffb3c9],
    flowerDensity: 1,
    weather: 'petals',
    light: { sun: 1, hemi: 1, ambient: 1, fogTint: 0xc2b294, fogMix: 0, skyTint: 0x314f63, skyMix: 0 },
  },
  summer: {
    id: 'summer',
    groundTint: [1.25, 1.19, 0.8],
    snow: 0,
    leavesDark: 0x2f6b35,
    leaves: 0x4a8c3d,
    broadleaf: 0x93d96c,
    conifer: 0x55935a,
    bush: 0x6fb255,
    meadowGrass: 0x9adf80,
    tuftDark: 0x2f8c54,
    tuftLight: 0x86db93,
    flowers: [0xffe147, 0xff7b5c, 0xff9ec2, 0xc9a7ff, 0xfff1d0],
    flowerDensity: 1,
    weather: 'pollen',
    light: { sun: 1.05, hemi: 1.04, ambient: 1.02, fogTint: 0xd2d8c0, fogMix: 0.12, skyTint: 0x3a789d, skyMix: 0.12 },
  },
  autumn: {
    id: 'autumn',
    groundTint: [1.46, 1.03, 0.62],
    snow: 0,
    leavesDark: 0xa85f2a,
    leaves: 0xcf8434,
    broadleaf: 0xf5a23c,
    conifer: 0x8a7a3e,
    bush: 0xd17f36,
    meadowGrass: 0xd99a4a,
    tuftDark: 0x9a7b38,
    tuftLight: 0xd9b35a,
    flowers: [0xffa63d, 0xe36f3a, 0xffd27a, 0xc9583c],
    flowerDensity: 0.65,
    weather: 'leaves',
    light: { sun: 0.97, hemi: 0.95, ambient: 0.98, fogTint: 0xd9b48b, fogMix: 0.22, skyTint: 0x4a5a6e, skyMix: 0.12 },
  },
  winter: {
    id: 'winter',
    groundTint: [0.97, 1.04, 1.1],
    snow: 0.56,
    leavesDark: 0x7f9a9e,
    leaves: 0xa4bcc0,
    broadleaf: 0xe4eef0,
    conifer: 0xb0c9ce,
    bush: 0xbfd2d5,
    meadowGrass: 0xcfdfe3,
    tuftDark: 0xaebcc0,
    tuftLight: 0xe4edf0,
    flowers: [],
    flowerDensity: 0,
    weather: 'snow',
    light: { sun: 0.84, hemi: 0.94, ambient: 0.98, fogTint: 0xd4e0e8, fogMix: 0.32, skyTint: 0x6e8fae, skyMix: 0.22 },
  },
};

/**
 * Season look for a chapter. The Frozen Lands stay frosted all year: the snow
 * thins in summer but never turns into a green meadow.
 */
export function seasonDef(season: SeasonId, chapter = 1): SeasonDef {
  const base = SEASONS[season];
  if (chapter !== 5) return base;
  const thaw = season === 'winter' ? 0.84 : season === 'summer' ? 0.44 : 0.56;
  return {
    ...base,
    snow: Math.max(base.snow, thaw),
    broadleaf: mixHex(base.broadleaf, 0xdfeaec, 0.6),
    conifer: mixHex(base.conifer, 0xc7dade, 0.6),
    bush: mixHex(base.bush, 0xd2e0e3, 0.55),
    meadowGrass: mixHex(base.meadowGrass, 0xcfdfe3, 0.55),
    tuftDark: mixHex(base.tuftDark, 0xb9c8cc, 0.6),
    tuftLight: mixHex(base.tuftLight, 0xe4edef, 0.6),
    flowers: [],
    flowerDensity: 0,
    weather: season === 'summer' ? 'pollen' : 'snow',
    light: {
      sun: base.light.sun * (season === 'summer' ? 1 : 0.94),
      hemi: base.light.hemi * 1.05,
      ambient: base.light.ambient * 1.03,
      fogTint: 0xd6e3ea,
      fogMix: Math.max(base.light.fogMix, 0.26),
      skyTint: 0x7c98b0,
      skyMix: Math.max(base.light.skyMix, 0.18),
    },
  };
}

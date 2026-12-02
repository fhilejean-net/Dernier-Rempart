import type { L10n, WaveSpecial } from '../types';

export interface ChapterDef {
  index: number;
  name: L10n;
  subtitle: L10n;
  boss: string;
  pool: string[];
  palette: {
    grass: string;
    grass2: string;
    dirt: string;
    path: string;
    accent: string;
    sky: string;
    deco: string;
  };
  specials: Record<number, { special: WaveSpecial; title: L10n }>;
  intro: L10n;
}

export const CHAPTERS: ChapterDef[] = [
  {
    index: 1,
    name: { fr: 'Les Plaines', en: 'The Plains' },
    subtitle: { fr: 'Bandes de pillards et loups affamés', en: 'Raider bands and hungry wolves' },
    boss: 'chef_bande',
    pool: ['bandit', 'bandit', 'pillard', 'loup'],
    palette: {
      grass: '#8fc067',
      grass2: '#79ac52',
      dirt: '#c49a66',
      path: '#d4b487',
      accent: '#f0cf74',
      sky: '#a8d8e8',
      deco: '#4f7a3a',
    },
    specials: {
      5: { special: 'horde', title: { fr: 'La ruée des pillards', en: 'The Raider Rush' } },
      8: { special: 'horde', title: { fr: 'La marée des pillards', en: 'The Raider Tide' } },
      9: { special: 'fog', title: { fr: 'Nuit sans lune', en: 'Moonless Night' } },
    },
    intro: {
      fr: 'Les plaines du royaume sont envahies. Bâtissez, défendez, prospérez.',
      en: 'The realm’s plains are overrun. Build, defend, prosper.',
    },
  },
  {
    index: 2,
    name: { fr: 'La Forêt maudite', en: 'The Cursed Forest' },
    subtitle: { fr: 'Gobelins, trolls et araignées tissent leur toile', en: 'Goblins, trolls and spiders weave their web' },
    boss: 'ogre',
    pool: ['gobelin', 'troll', 'araignee', 'gobelin', 'bandit'],
    palette: {
      grass: '#4f7c4a',
      grass2: '#3f6a3c',
      dirt: '#8a6b4c',
      path: '#a8895f',
      accent: '#b7d95a',
      sky: '#7fa7a0',
      deco: '#2f5230',
    },
    specials: {
      5: { special: 'fog', title: { fr: 'Brouillard de la forêt', en: 'Forest Mist' } },
      8: { special: 'horde', title: { fr: 'L’essaim grouillant', en: 'The Swarming Hive' } },
    },
    intro: {
      fr: 'Les arbres murmurent. Les gobelins ont pris les sentiers.',
      en: 'The trees whisper. Goblins have taken the paths.',
    },
  },
  {
    index: 3,
    name: { fr: 'Le Marais', en: 'The Marsh' },
    subtitle: { fr: 'Squelettes et nécromanciens dans la brume', en: 'Skeletons and necromancers in the mist' },
    boss: 'liche',
    pool: ['squelette', 'necromancien', 'crapaud', 'squelette'],
    palette: {
      grass: '#6c7a4e',
      grass2: '#57633f',
      dirt: '#6d6347',
      path: '#8c8262',
      accent: '#9ed9b2',
      sky: '#8a9f9a',
      deco: '#3c4a35',
    },
    specials: {
      5: { special: 'fog', title: { fr: 'Brume putride', en: 'Putrid Mist' } },
      8: { special: 'horde', title: { fr: 'La marée d’os', en: 'The Bone Tide' } },
    },
    intro: {
      fr: 'La brume se lève. Les morts ne dorment pas au marais.',
      en: 'The mist rises. The dead do not sleep in the marsh.',
    },
  },
  {
    index: 4,
    name: { fr: 'Les Montagnes', en: 'The Mountains' },
    subtitle: { fr: 'Orcs, béliers et griffons descendent des cimes', en: 'Orcs, rams and griffins descend from the peaks' },
    boss: 'seigneur_guerre',
    pool: ['orc', 'belier', 'griffon', 'catapulte', 'orc'],
    palette: {
      grass: '#8a8d7c',
      grass2: '#747767',
      dirt: '#9b8567',
      path: '#b3a084',
      accent: '#c9b28e',
      sky: '#9db3c4',
      deco: '#5a5b50',
    },
    specials: {
      5: { special: 'storm', title: { fr: 'L’orage des cimes', en: 'Storm of the Peaks' } },
      8: { special: 'horde', title: { fr: 'La charge des orcs', en: 'The Orc Charge' } },
    },
    intro: {
      fr: 'Le tonnerre gronde. Les béliers frappent aux portes.',
      en: 'Thunder rolls. Rams batter at the gates.',
    },
  },
  {
    index: 5,
    name: { fr: 'Les Terres gelées', en: 'The Frozen Lands' },
    subtitle: { fr: 'Chevaliers noirs, spectres et yétis', en: 'Black knights, wraiths and yetis' },
    boss: 'dragon',
    pool: ['chevalier_noir', 'spectre', 'yeti', 'chevalier_noir', 'griffon'],
    palette: {
      grass: '#c3d8df',
      grass2: '#aec7d1',
      dirt: '#b9c3c9',
      path: '#dbe7ec',
      accent: '#9fd8ec',
      sky: '#cfe6f2',
      deco: '#7f9aa8',
    },
    specials: {
      5: { special: 'storm', title: { fr: 'Blizzard hurlant', en: 'Howling Blizzard' } },
      8: { special: 'horde', title: { fr: 'L’armée des ombres', en: 'Army of Shadows' } },
    },
    intro: {
      fr: 'Le froid mord. Le dernier rempart tiendra-t-il ?',
      en: 'The cold bites. Will the last rampart hold?',
    },
  },
];

export function chapterOf(wave: number): number {
  return Math.min(5, Math.floor((Math.max(1, wave) - 1) / 10) + 1);
}

export function isBossWave(wave: number): boolean {
  return wave % 10 === 0;
}

export function chapterDef(wave: number): ChapterDef {
  return CHAPTERS[chapterOf(wave) - 1];
}

export function waveTitle(wave: number): L10n | null {
  if (wave > 50) return { fr: 'Mode infini', en: 'Endless Mode' };
  const ch = chapterOf(wave);
  const local = ((wave - 1) % 10) + 1;
  const special = CHAPTERS[ch - 1].specials[local];
  if (special) return special.title;
  if (isBossWave(wave)) {
    return {
      fr: `Boss : ${CHAPTERS[ch - 1].name.fr}`,
      en: `Boss: ${CHAPTERS[ch - 1].name.en}`,
    };
  }
  return null;
}

/**
 * One consistent stroke-icon set for the whole HUD.
 *
 * The old interface used colour emoji from the data tables. They rendered as
 * different illustration styles on every device and were the loudest "childish"
 * cue left after the 3D pass. Every glyph is now a 24×24 stroke path that
 * inherits currentColor, so a single CSS rule controls weight and colour.
 */

export type IconName =
  | 'archery' | 'target' | 'flame' | 'wheel' | 'burst' | 'bomb' | 'bricks'
  | 'swords' | 'pit' | 'spark' | 'bolt' | 'snow' | 'hammer' | 'cross'
  | 'wheat' | 'pick' | 'scales' | 'mug' | 'horse' | 'tower' | 'crown'
  | 'skull' | 'menu' | 'close' | 'gear' | 'expand' | 'coin' | 'check'
  | 'star' | 'gift' | 'dash' | 'lock' | 'heal' | 'heart' | 'arrowRight'
  | 'hourglass' | 'refresh' | 'shield' | 'flag' | 'tree' | 'drop';

const PATHS: Record<IconName, string> = {
  archery: '<path d="M5 19 19 5"/><path d="M15 5h4v4"/><path d="M17 9l-2-2"/><path d="M7 13a6 6 0 0 0 4 4"/><path d="M9 18l-3 1 1-3"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/>',
  flame: '<path d="M12 3c3 4 6 5.5 6 9a6 6 0 0 1-12 0c0-2 1-3.5 2.5-5C9 8.5 10 7 10 5c.9.6 1.6 1.4 2 3 .5-1.6.5-3.2 0-5Z"/>',
  wheel: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 4v6M12 14v6M4 12h6M14 12h6M6.3 6.3l4.2 4.2M13.5 13.5l4.2 4.2M17.7 6.3l-4.2 4.2M10.5 13.5l-4.2 4.2"/>',
  burst: '<path d="M12 3l2.2 5.2L19 6l-2.4 4.8L22 12l-5.4 1.2L19 18l-4.8-2.2L12 21l-2.2-5.2L5 18l2.4-4.8L2 12l5.4-1.2L5 6l4.8 2.2Z"/>',
  bomb: '<circle cx="11" cy="14" r="6"/><path d="M16 9l2-2M18 7l2-2M20 5l.5-1M17 4l1 1M10 4v2M8 2l1 1.5"/>',
  bricks: '<path d="M3 6h18v12H3z"/><path d="M3 12h18M9 6v6M15 12v6"/>',
  swords: '<path d="M4 20l6-6M14 10l6-6M16 4h4v4M4 4h4v4L4 12M20 20l-4-4"/><path d="M9 15l-2-2M15 9l2 2"/>',
  pit: '<ellipse cx="12" cy="14" rx="8" ry="5"/><path d="M4 14c0 2.5 3.6 4.5 8 4.5s8-2 8-4.5"/><path d="M8 6l1.5 3M16 6l-1.5 3"/>',
  spark: '<path d="M12 2l2 7 7 2-7 2-2 7-2-7-7-2 7-2Z"/>',
  bolt: '<path d="M13 2 5 14h6l-1 8 9-13h-6Z"/>',
  snow: '<path d="M12 2v20M3 7l18 10M21 7 3 17M9 4l3 3 3-3M9 20l3-3 3 3M4.5 10.5 8 12l-1.5 3M19.5 10.5 16 12l1.5 3"/>',
  hammer: '<path d="M14 4l6 6-3 3-6-6z"/><path d="M11 9 4 16l4 4 7-7"/>',
  cross: '<path d="M12 3v18M6 9h12"/>',
  wheat: '<path d="M12 21V9"/><path d="M12 12c-3 0-5-2-5-5 3 0 5 2 5 5ZM12 12c3 0 5-2 5-5-3 0-5 2-5 5ZM12 17c-3 0-5-2-5-5 3 0 5 2 5 5ZM12 17c3 0 5-2 5-5-3 0-5 2-5 5Z"/>',
  pick: '<path d="M4 20 17 7"/><path d="M6 4c5 0 10 2 14 6-4-1-8-1-11 1"/><path d="M8 6c1 3 1 6 0 9"/>',
  scales: '<path d="M12 3v18M5 21h14M4 7h16M7 7l-3 6h6ZM17 7l-3 6h6Z"/><path d="M4 13a3 3 0 0 0 6 0M14 13a3 3 0 0 0 6 0"/>',
  mug: '<path d="M5 7h10v9a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4Z"/><path d="M15 9h2a3 3 0 0 1 0 6h-2"/><path d="M8 3v2M11 3v2M8 12h6"/>',
  horse: '<path d="M4 20v-5l3-2 1-4 3-4 3 1 2 3 3 2v3l-2 1v5"/><path d="M8 9 4 7l2-2 3 1"/><circle cx="15" cy="7" r=".6"/>',
  tower: '<path d="M5 21V6h3V3h3v3h2V3h3v3h3v15"/><path d="M9 21v-5h6v5M9 9h6v3H9z"/>',
  crown: '<path d="M3 8l4 4 5-6 5 6 4-4-2 11H5Z"/><path d="M5 21h14"/>',
  skull: '<path d="M12 3a7 7 0 0 0-7 7c0 3 2 4.5 2 7h10c0-2.5 2-4 2-7a7 7 0 0 0-7-7Z"/><circle cx="9" cy="11" r="1.3"/><circle cx="15" cy="11" r="1.3"/><path d="M11 17v3M13 17v3"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  coin: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.2"/><path d="M12 8v8"/>',
  check: '<path d="M4 12.5 9.5 18 20 6.5"/>',
  star: '<path d="M12 3l2.7 5.9 6.3.7-4.8 4.3 1.4 6.1-5.6-3.2L6.4 20l1.4-6.1L3 9.6l6.3-.7Z"/>',
  gift: '<path d="M4 10h16v10H4zM12 10v10M4 7h16v3H4z"/><path d="M12 7c-3 0-4-1-4-2.5S9 2 10 3s2 4 2 4Zm0 0c3 0 4-1 4-2.5S15 2 14 3s-2 4-2 4Z"/>',
  dash: '<path d="M3 12h8M6 7h8M6 17h8M14 9l4 3-4 3"/>',
  lock: '<path d="M6 11h12v9H6z"/><path d="M9 11V8a3 3 0 0 1 6 0v3"/>',
  heal: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z"/>',
  heart: '<path d="M12 20S4 14.5 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 5.5-8 11-8 11Z"/>',
  arrowRight: '<path d="M4 12h15M14 6l6 6-6 6"/>',
  hourglass: '<path d="M6 3h12M6 21h12M7 3c0 5 5 5 5 9s-5 4-5 9M17 3c0 5-5 5-5 9s5 4 5 9"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2 6"/><path d="M20 5v6h-6"/>',
  shield: '<path d="M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6Z"/><path d="M9 12l2 2 4-4"/>',
  flag: '<path d="M6 21V4"/><path d="M6 4h11l-2 4 2 4H6"/>',
  tree: '<path d="M12 3 6 12h3l-3 5h12l-3-5h3Z"/><path d="M12 17v4"/>',
  drop: '<path d="M12 3s6 6.5 6 10a6 6 0 0 1-12 0c0-3.5 6-10 6-10Z"/>',
};

/** Emoji/symbols the data tables still carry, mapped to the icon set. */
const GLYPHS: Record<string, IconName> = {
  '🏹': 'archery', '🎯': 'target', '🔥': 'flame', '🛞': 'wheel', '💥': 'burst',
  '🧨': 'bomb', '🧱': 'bricks', '⚔️': 'swords', '⚔': 'swords', '🕳️': 'pit',
  '🕳': 'pit', '✦': 'spark', '⚡': 'bolt', '❄️': 'snow', '❄': 'snow',
  '🔨': 'hammer', '✝': 'cross', '🌾': 'wheat', '⛏': 'pick', '⛏️': 'pick',
  '⚖': 'scales', '⚖️': 'scales', '🍺': 'mug', '🐴': 'horse', '♜': 'tower',
  '♛': 'crown', '☠': 'skull', '☰': 'menu', '✕': 'close', '×': 'close',
  '⚙': 'gear', '⚙️': 'gear', '⛶': 'expand', '◉': 'coin', '✓': 'check',
  '★': 'star', '🎁': 'gift', '💨': 'dash', '🔒': 'lock', '✚': 'heal',
  '❤': 'heart', '❤️': 'heart', '→': 'arrowRight', '⏳': 'hourglass',
  '↻': 'refresh', '🛡': 'shield', '🛡️': 'shield', '🚩': 'flag', '🌳': 'tree',
  '💧': 'drop', '💦': 'drop',
};

export function icon(name: IconName, className = 'ui-ico'): string {
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;
}

/**
 * Renders whatever the data tables carry: a known emoji becomes a stroke icon,
 * an unknown glyph is kept as text (never as a colour emoji we cannot draw).
 */
export function iconFor(glyph: string, className = 'ui-ico'): string {
  const name = GLYPHS[glyph.trim()];
  if (name) return icon(name, className);
  if (/^[A-Za-z0-9 +.%/-]{1,3}$/.test(glyph)) return `<span class="${className}-text">${glyph}</span>`;
  return `<span class="${className}-text">${glyph}</span>`;
}

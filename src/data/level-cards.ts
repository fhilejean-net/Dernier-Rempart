import type { CardId, CardKind, L10n, LevelCard } from '../types';

/**
 * The powers offered between waves.
 *
 * The old pool held five cards, and three random picks out of five repeated
 * the same trio almost every level-up. This catalogue is dealt from a shuffled
 * bag instead: every card is offered once before any card returns, so the
 * player really chooses between different powers, and the deck is large enough
 * that two level-ups in a row never look the same.
 *
 * Every id here has a live effect in `game/world.ts` or `game/game.ts`; a card
 * with no effect would be a lie on the panel.
 */
const card = (
  id: CardId,
  kind: CardKind,
  icon: string,
  fr: string,
  en: string,
  descFr: string,
  descEn: string,
): LevelCard => ({
  id,
  kind,
  icon,
  name: { fr, en },
  desc: { fr: descFr, en: descEn },
});

export const LEVEL_CARDS: LevelCard[] = [
  // ——— Attack ———
  card('damage', 'attack', 'swords', 'Lame lourde', 'Heavy Blade', '+25 % de dégâts. Cumulable.', '+25% damage. Stacks.'),
  card('rate', 'attack', 'bolt', 'Poigne vive', 'Quick Grip', '+18 % de cadence d’attaque. Cumulable.', '+18% attack speed. Stacks.'),
  card('crit', 'attack', 'star', 'Œil du faucon', 'Hawk Eye', '+10 % de critique et +25 % de dégâts critiques.', '+10% crit chance and +25% crit damage.'),
  card('execution', 'attack', 'skull', 'Bourreau', 'Executioner', '+35 % de dégâts contre les ennemis sous 40 % de PV.', '+35% damage to enemies below 40% HP.'),
  card('cleave', 'attack', 'burst', 'Frappe large', 'Wide Blow', 'Chaque coup blesse aussi les ennemis proches (35 %).', 'Every hit also wounds nearby enemies (35%).'),
  card('lightning', 'attack', 'bolt', 'Éclair en chaîne', 'Chain Lightning', 'Chaque coup foudroie deux ennemis proches.', 'Every hit arcs to two nearby enemies.'),
  card('aura', 'attack', 'spark', 'Aura tranchante', 'Razor Aura', 'Les ennemis proches saignent en continu.', 'Nearby enemies bleed continuously.'),
  card('frost', 'attack', 'snow', 'Souffle de givre', 'Frost Breath', 'Les coups ralentissent les ennemis de 25 % pendant 2 s.', 'Hits slow enemies by 25% for 2 s.'),

  // ——— Defence ———
  card('armor', 'defense', 'bricks', 'Peau de pierre', 'Stone Skin', '-8 % de dégâts subis (jusqu’à -60 %).', '-8% damage taken (up to -60%).'),
  card('thorns', 'defense', 'shield', 'Épines de fer', 'Iron Thorns', 'Les ennemis proches subissent 20 % de votre attaque quand vous êtes blessé.', 'Nearby enemies take 20% of your attack when you are hit.'),
  card('regen', 'defense', 'heal', 'Second souffle', 'Second Wind', '+1,2 PV par seconde.', '+1.2 HP per second.'),
  card('ward', 'defense', 'shield', 'Garde runique', 'Runic Ward', 'Un bouclier de 45 PV se reforme toutes les 12 s.', 'A 45 HP shield reforms every 12 s.'),
  card('lifesteal', 'defense', 'drop', 'Soif de sang', 'Bloodthirst', 'Soigne 3 % des dégâts infligés.', 'Heals 3% of damage dealt.'),
  card('killHeal', 'defense', 'heart', 'Festin de guerre', 'War Feast', '+4 PV par ennemi tué.', '+4 HP per enemy killed.'),

  // ——— Utility ———
  card('magnet', 'utility', 'coin', 'Aimant à pièces', 'Coin Magnet', 'La portée de ramassage des pièces augmente de 90 %.', 'Coin pickup range is 90% larger.'),
  card('greed', 'utility', 'mug', 'Pillage', 'Plunder', '+15 % de pièces ramassées.', '+15% coins collected.'),
  card('scholar', 'utility', 'hourglass', 'Instinct de chasseur', 'Hunter’s Instinct', '+15 % d’XP.', '+15% XP.'),
  card('range', 'utility', 'archery', 'Allonge', 'Long Reach', '+12 % de portée d’attaque.', '+12% attack range.'),
  card('dash', 'utility', 'dash', 'Pas léger', 'Light Step', 'Esquive 25 % plus rapide à recharger.', 'Dodge recharges 25% faster.'),
  card('frenzy', 'utility', 'flame', 'Furie montante', 'Rising Fury', 'Frénésie plus souvent et plus longue (2 s).', 'Frenzy triggers sooner and lasts 2 s longer.'),
  card('speed', 'utility', 'horse', 'Bottes de vent', 'Wind Boots', '+6 % de vitesse de déplacement.', '+6% movement speed.'),
];

export const CARD_BY_ID: Record<CardId, LevelCard> = Object.fromEntries(
  LEVEL_CARDS.map((entry) => [entry.id, entry]),
) as Record<CardId, LevelCard>;

export const CARD_KIND_LABEL: Record<CardKind, L10n> = {
  attack: { fr: 'Attaque', en: 'Attack' },
  defense: { fr: 'Défense', en: 'Defence' },
  utility: { fr: 'Utilité', en: 'Utility' },
};

/**
 * Deal `count` distinct cards from a bag.
 *
 * The bag is shuffled once per cycle: every card comes out exactly once before
 * the deck is refilled. `bag` is mutated (cards pop from the end), so the game
 * keeps the state between level-ups.
 */
export function dealCards(bag: CardId[], count = 3): CardId[] {
  const out: CardId[] = [];
  let guard = 0;
  while (out.length < count && guard < LEVEL_CARDS.length * 4) {
    guard++;
    if (bag.length === 0) {
      const ids = LEVEL_CARDS.map((entry) => entry.id);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      bag.push(...ids);
    }
    const id = bag.pop();
    if (!id || out.includes(id)) continue;
    out.push(id);
  }
  return out;
}

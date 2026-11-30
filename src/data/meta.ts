import type { L10n, SaveData } from '../types';

const N = (fr: string, en: string): L10n => ({ fr, en });

export interface AchievementDef {
  id: string;
  name: L10n;
  desc: L10n;
  stat: AchievementStat;
  goal: number;
  reward: number;
  icon: string;
}

export type AchievementStat =
  | 'kills'
  | 'waves'
  | 'bosses'
  | 'coinsEarned'
  | 'builds'
  | 'prestiges'
  | 'maxCombo'
  | 'dungeon'
  | 'bestWave'
  | 'heroLevel'
  | 'relicsOwned'
  | 'upgrades'
  | 'playtime'
  | 'chests'
  | 'dailyStreak';

const A = (
  id: string,
  fr: string,
  en: string,
  descFr: string,
  descEn: string,
  stat: AchievementStat,
  goal: number,
  reward: number,
  icon: string,
): AchievementDef => ({ id, name: N(fr, en), desc: N(descFr, descEn), stat, goal, reward, icon });

/** 56 achievements. */
export const ACHIEVEMENTS: AchievementDef[] = [
  A('k10', 'Premiers coups', 'First Blood', 'Vaincre 10 ennemis.', 'Defeat 10 enemies.', 'kills', 10, 30, '⚔'),
  A('k50', 'Garde montante', 'Rising Guard', 'Vaincre 50 ennemis.', 'Defeat 50 enemies.', 'kills', 50, 80, '⚔'),
  A('k250', 'Boucherie', 'Butchery', 'Vaincre 250 ennemis.', 'Defeat 250 enemies.', 'kills', 250, 200, '⚔'),
  A('k1000', 'Moisson', 'Harvest', 'Vaincre 1 000 ennemis.', 'Defeat 1,000 enemies.', 'kills', 1000, 500, '⚔'),
  A('k5000', 'Légende vivante', 'Living Legend', 'Vaincre 5 000 ennemis.', 'Defeat 5,000 enemies.', 'kills', 5000, 1500, '⚔'),
  A('k20000', 'Fléau des rois', 'Bane of Kings', 'Vaincre 20 000 ennemis.', 'Defeat 20,000 enemies.', 'kills', 20000, 4000, '⚔'),
  A('k100000', 'Marée de fer', 'Iron Tide', 'Vaincre 100 000 ennemis.', 'Defeat 100,000 enemies.', 'kills', 100000, 10000, '☠'),
  A('w1', 'Première vague', 'First Wave', 'Repousser une vague.', 'Repel one wave.', 'waves', 1, 25, '🌊'),
  A('w5', 'Rythme trouvé', 'Finding Rhythm', 'Repousser 5 vagues.', 'Repel 5 waves.', 'waves', 5, 70, '🌊'),
  A('w10', 'Chapitre I', 'Chapter I', 'Repousser 10 vagues.', 'Repel 10 waves.', 'waves', 10, 150, '🌊'),
  A('w20', 'Chapitre II', 'Chapter II', 'Repousser 20 vagues.', 'Repel 20 waves.', 'waves', 20, 300, '🌊'),
  A('w30', 'Chapitre III', 'Chapter III', 'Repousser 30 vagues.', 'Repel 30 waves.', 'waves', 30, 600, '🌊'),
  A('w40', 'Chapitre IV', 'Chapter IV', 'Repousser 40 vagues.', 'Repel 40 waves.', 'waves', 40, 900, '🌊'),
  A('w50', 'Chapitre V', 'Chapter V', 'Repousser 50 vagues.', 'Repel 50 waves.', 'waves', 50, 1800, '🏆'),
  A('w60', 'Infini', 'Endless', 'Atteindre la vague 60.', 'Reach wave 60.', 'bestWave', 60, 2200, '∞'),
  A('w80', 'Sans fin', 'Unending', 'Atteindre la vague 80.', 'Reach wave 80.', 'bestWave', 80, 3500, '∞'),
  A('w100', 'Centurion', 'Centurion', 'Atteindre la vague 100.', 'Reach wave 100.', 'bestWave', 100, 6000, '∞'),
  A('b1', 'Premier boss', 'First Boss', 'Vaincre un boss.', 'Defeat a boss.', 'bosses', 1, 100, '☠'),
  A('b5', 'Chasseur de boss', 'Boss Hunter', 'Vaincre 5 boss.', 'Defeat 5 bosses.', 'bosses', 5, 350, '☠'),
  A('b15', 'Tueur de rois', 'Kingslayer', 'Vaincre 15 boss.', 'Defeat 15 bosses.', 'bosses', 15, 900, '☠'),
  A('b40', 'Mythe', 'Myth', 'Vaincre 40 boss.', 'Defeat 40 bosses.', 'bosses', 40, 2500, '☠'),
  A('c100', 'Bourse pleine', 'Full Purse', 'Amasser 100 pièces.', 'Amass 100 coins.', 'coinsEarned', 100, 20, '◉'),
  A('c1000', 'Petite fortune', 'Small Fortune', 'Amasser 1 000 pièces.', 'Amass 1,000 coins.', 'coinsEarned', 1000, 60, '◉'),
  A('c10000', 'Trésor de guerre', 'War Chest', 'Amasser 10 000 pièces.', 'Amass 10,000 coins.', 'coinsEarned', 10000, 200, '◉'),
  A('c100000', 'Magnat', 'Tycoon', 'Amasser 100 000 pièces.', 'Amass 100,000 coins.', 'coinsEarned', 100000, 700, '◉'),
  A('c1000000', 'Banque royale', 'Royal Bank', 'Amasser 1 000 000 de pièces.', 'Amass 1,000,000 coins.', 'coinsEarned', 1000000, 2000, '◉'),
  A('bld1', 'Première pierre', 'First Stone', 'Construire un bâtiment.', 'Build a building.', 'builds', 1, 20, '🏗'),
  A('bld10', 'Bâtisseur', 'Builder', 'Construire 10 bâtiments.', 'Build 10 buildings.', 'builds', 10, 70, '🏗'),
  A('bld25', 'Architecte', 'Architect', 'Construire 25 bâtiments.', 'Build 25 buildings.', 'builds', 25, 160, '🏗'),
  A('bld60', 'Grand œuvre', 'Great Work', 'Construire 60 bâtiments.', 'Build 60 buildings.', 'builds', 60, 400, '🏗'),
  A('up1', 'Première amélioration', 'First Upgrade', 'Améliorer un bâtiment.', 'Upgrade a building.', 'upgrades', 1, 25, '⬆'),
  A('up25', 'Perfectionniste', 'Perfectionist', 'Améliorer 25 fois.', 'Upgrade 25 times.', 'upgrades', 25, 140, '⬆'),
  A('up100', 'Maître d’œuvre', 'Master Builder', 'Améliorer 100 fois.', 'Upgrade 100 times.', 'upgrades', 100, 500, '⬆'),
  A('d2', 'Hameau', 'Hamlet', 'Donjon niveau 2.', 'Dungeon level 2.', 'dungeon', 2, 40, '♜'),
  A('d4', 'Village', 'Village', 'Donjon niveau 4.', 'Dungeon level 4.', 'dungeon', 4, 120, '♜'),
  A('d6', 'Fort', 'Fort', 'Donjon niveau 6.', 'Dungeon level 6.', 'dungeon', 6, 300, '♜'),
  A('d8', 'Château', 'Castle', 'Donjon niveau 8.', 'Dungeon level 8.', 'dungeon', 8, 700, '♜'),
  A('d10', 'Forteresse', 'Fortress', 'Donjon niveau 10.', 'Dungeon level 10.', 'dungeon', 10, 2000, '♜'),
  A('h5', 'Apprenti', 'Apprentice', 'Atteindre le niveau de héros 5.', 'Reach hero level 5.', 'heroLevel', 5, 50, '★'),
  A('h10', 'Vétéran', 'Veteran', 'Atteindre le niveau de héros 10.', 'Reach hero level 10.', 'heroLevel', 10, 120, '★'),
  A('h20', 'Champion', 'Champion', 'Atteindre le niveau de héros 20.', 'Reach hero level 20.', 'heroLevel', 20, 400, '★'),
  A('h40', 'Élu', 'Chosen', 'Atteindre le niveau de héros 40.', 'Reach hero level 40.', 'heroLevel', 40, 1500, '★'),
  A('combo25', 'Combo 25', '25 Combo', 'Réaliser un combo de 25.', 'Reach a 25 combo.', 'maxCombo', 25, 60, '✹'),
  A('combo100', 'Combo 100', '100 Combo', 'Réaliser un combo de 100.', 'Reach a 100 combo.', 'maxCombo', 100, 240, '✹'),
  A('combo300', 'Combo 300', '300 Combo', 'Réaliser un combo de 300.', 'Reach a 300 combo.', 'maxCombo', 300, 800, '✹'),
  A('rel1', 'Première relique', 'First Relic', 'Obtenir une relique.', 'Obtain a relic.', 'relicsOwned', 1, 40, '◆'),
  A('rel10', 'Collectionneur', 'Collector', 'Obtenir 10 reliques.', 'Obtain 10 relics.', 'relicsOwned', 10, 250, '◆'),
  A('rel28', 'Complet', 'Complete Set', 'Obtenir les 28 reliques.', 'Obtain all 28 relics.', 'relicsOwned', 28, 2000, '◆'),
  A('p1', 'Renaissance', 'Rebirth', 'Effectuer une Renaissance.', 'Perform a Rebirth.', 'prestiges', 1, 300, '♛'),
  A('p5', 'Éternel recommencement', 'Eternal Return', 'Effectuer 5 Renaissances.', 'Perform 5 Rebirths.', 'prestiges', 5, 1500, '♛'),
  A('time1', 'Une heure au front', 'One Hour at the Front', 'Jouer 1 heure.', 'Play for 1 hour.', 'playtime', 3600, 100, '⏳'),
  A('time10', 'Dix heures', 'Ten Hours', 'Jouer 10 heures.', 'Play for 10 hours.', 'playtime', 36000, 600, '⏳'),
  A('chest1', 'Butin!', 'Loot!', 'Ouvrir un coffre.', 'Open a chest.', 'chests', 1, 30, '🎁'),
  A('chest25', 'Chasseur de trésors', 'Treasure Hunter', 'Ouvrir 25 coffres.', 'Open 25 chests.', 'chests', 25, 400, '🎁'),
  A('daily3', 'Fidèle', 'Loyal', '3 jours de connexion d’affilée.', '3-day login streak.', 'dailyStreak', 3, 150, '📅'),
  A('daily7', 'Habitué', 'Regular', '7 jours de connexion d’affilée.', '7-day login streak.', 'dailyStreak', 7, 400, '📅'),
];

export function achievementValue(save: SaveData, stat: AchievementStat): number {
  switch (stat) {
    case 'relicsOwned':
      return Object.keys(save.relics).filter((id) => (save.relics[id] ?? 0) > 0).length;
    case 'upgrades':
      return save.flags.upgrades ? Number(save.flags.upgrades) : 0;
    case 'chests':
      return save.flags.chests ? Number(save.flags.chests) : 0;
    case 'dailyStreak':
      return save.daily.streak;
    default:
      return Number(save.stats[stat as keyof typeof save.stats] ?? 0);
  }
}

// ——— Daily quests ———
export interface QuestDef {
  id: string;
  name: L10n;
  desc: L10n;
  stat: 'kills' | 'waves' | 'builds' | 'coins' | 'upgrades' | 'bosses';
  goals: number[];
  coins: number;
  crowns: number;
}

export const QUESTS: QuestDef[] = [
  { id: 'q_kills', name: N('Nettoyage', 'Cleanup'), desc: N('Vaincre {n} ennemis.', 'Defeat {n} enemies.'), stat: 'kills', goals: [120, 200, 320], coins: 220, crowns: 0 },
  { id: 'q_waves', name: N('Tenir le front', 'Hold the Line'), desc: N('Repousser {n} vagues.', 'Repel {n} waves.'), stat: 'waves', goals: [3, 4, 5], coins: 260, crowns: 0 },
  { id: 'q_builds', name: N('Bâtisseur du jour', 'Builder of the Day'), desc: N('Construire ou améliorer {n} fois.', 'Build or upgrade {n} times.'), stat: 'builds', goals: [4, 6, 8], coins: 240, crowns: 0 },
  { id: 'q_coins', name: N('Collecte', 'Collection'), desc: N('Ramasser {n} pièces.', 'Collect {n} coins.'), stat: 'coins', goals: [500, 900, 1500], coins: 200, crowns: 0 },
  { id: 'q_upgrades', name: N('Artisanat', 'Craftwork'), desc: N('Améliorer un bâtiment {n} fois.', 'Upgrade a building {n} times.'), stat: 'upgrades', goals: [3, 5, 7], coins: 250, crowns: 1 },
  { id: 'q_boss', name: N('Chasse au boss', 'Boss Hunt'), desc: N('Vaincre {n} boss.', 'Defeat {n} boss.'), stat: 'bosses', goals: [1, 1, 2], coins: 400, crowns: 1 },
];

export const DAILY_REWARDS = [120, 180, 260, 360, 500, 700, 1000];

// ——— Crown shop (permanent bonuses) ———
export interface CrownUpgrade {
  id: string;
  name: L10n;
  desc: L10n;
  icon: string;
  cost: number;
  growth: number;
  max: number;
  effect: { key: string; value: number };
}

export const CROWN_UPGRADES: CrownUpgrade[] = [
  { id: 'might', name: N('Puissance royale', 'Royal Might'), desc: N('+15 % de dégâts permanents par rang.', '+15% permanent damage per rank.'), icon: '⚔', cost: 2, growth: 1.6, max: 10, effect: { key: 'damage', value: 0.15 } },
  { id: 'fortune', name: N('Trésor de couronne', 'Crown Treasure'), desc: N('+20 % de pièces par rang.', '+20% coins per rank.'), icon: '◉', cost: 2, growth: 1.6, max: 10, effect: { key: 'coin', value: 0.2 } },
  { id: 'vigor', name: N('Vigueur du sang', 'Blood Vigour'), desc: N('+15 % de PV par rang.', '+15% HP per rank.'), icon: '❤', cost: 2, growth: 1.55, max: 10, effect: { key: 'hp', value: 0.15 } },
  { id: 'industry', name: N('Économie du royaume', 'Realm Economy'), desc: N('+20 % de production par rang.', '+20% production per rank.'), icon: '⚒', cost: 3, growth: 1.6, max: 8, effect: { key: 'production', value: 0.2 } },
  { id: 'purse', name: N('Bourse de départ', 'Starting Purse'), desc: N('+150 pièces au départ par rang.', '+150 starting coins per rank.'), icon: '👛', cost: 2, growth: 1.5, max: 8, effect: { key: 'startCoins', value: 150 } },
  { id: 'lode', name: N('Aimant royal', 'Royal Lodestone'), desc: N('+25 d’aimant par rang.', '+25 magnet per rank.'), icon: '🧲', cost: 2, growth: 1.5, max: 8, effect: { key: 'magnet', value: 25 } },
  { id: 'wisdom', name: N('Sagesse', 'Wisdom'), desc: N('+15 % d’XP par rang.', '+15% XP per rank.'), icon: '★', cost: 3, growth: 1.6, max: 8, effect: { key: 'xp', value: 0.15 } },
  { id: 'luck', name: N('Faveur des dieux', 'Favour of the Gods'), desc: N('+8 % de chance de relique par rang.', '+8% relic chance per rank.'), icon: '🎁', cost: 4, growth: 1.7, max: 5, effect: { key: 'luck', value: 0.08 } },
];

export interface SkinDef {
  id: string;
  name: L10n;
  desc: L10n;
  cost: number;
  color: string;
  accent: string;
}

export const SKINS: SkinDef[] = [
  { id: 'azure', name: N('Héritier d’azur', 'Azure Heir'), desc: N('Bleu royal et or.', 'Royal blue and gold.'), cost: 0, color: '#3f6fa8', accent: '#f0d58a' },
  { id: 'ash', name: N('Chevalier de cendre', 'Ash Knight'), desc: N('Gris fumée et braise.', 'Smoke grey and ember.'), cost: 6, color: '#5d5f66', accent: '#e28a3c' },
  { id: 'blood', name: N('Sang-dragon', 'Dragonblood'), desc: N('Cramoisi et or noir.', 'Crimson and black gold.'), cost: 9, color: '#8f2f38', accent: '#e8b24f' },
  { id: 'frost', name: N('Chevalier de givre', 'Frost Knight'), desc: N('Glace pâle et argent.', 'Pale ice and silver.'), cost: 12, color: '#5a8fa8', accent: '#d6f2ff' },
  { id: 'gold', name: N('Roi d’or', 'Golden King'), desc: N('Or massif et pourpre.', 'Solid gold and purple.'), cost: 20, color: '#c99a34', accent: '#f6e5a8' },
  { id: 'shadow', name: N('Ombre du rempart', 'Rampart Shadow'), desc: N('Violet nocturne et vert spectral.', 'Night violet and spectral green.'), cost: 28, color: '#463a63', accent: '#7ef0c0' },
];

export interface ChestReward {
  coins: number;
  crowns: number;
  relic: boolean;
  relicChance: number;
}

export function chestReward(tier: number, wave: number, luck: number): ChestReward {
  const base = 60 * Math.pow(1.16, wave - 1) * (1 + tier * 0.6);
  const chances = [0.22, 0.4, 0.65, 0.9];
  return {
    coins: Math.round(base),
    crowns: tier >= 2 ? 1 : 0,
    relic: Math.random() < chances[Math.min(3, tier + luck)],
    relicChance: chances[Math.min(3, tier)],
  };
}

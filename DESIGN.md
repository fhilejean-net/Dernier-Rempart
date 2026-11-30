# Dernier Rempart — carnet de conception

Ce document explique les décisions prises pour transformer la boucle « tycoon + défense de vagues » en jeu complet, original et jouable sur téléphone comme sur ordinateur. Toutes les valeurs citées vivent dans `src/data/` et peuvent être rééquilibrées sans toucher à la simulation.

## 1. Intention et originalité

Le plaisir visé est celui du **grand nettoyage** : voir arriver des dizaines puis des centaines d'ennemis, les faucher, ramasser un tapis de pièces et transformer visiblement sa base. La boucle de préparation doit être aussi agréable que le combat : construire est un geste physique (rester sur un emplacement), pas un menu comptable.

Tout le contenu est original : **Dernier Rempart**, ses bâtiments, héros, chapitres, reliques, textes, formes et sons ont été créés pour ce projet. Aucun nom, visuel ou son de Kingshot, Thronefall ou d'un autre jeu n'est utilisé. L'inspiration se limite à des mécaniques de genre (vagues, construction par présence, auto-attaque).

## 2. Boucle et rythme

| Phase | Durée / règle | Décision |
| --- | --- | --- |
| Préparation | 25 s, décompte | Lancer tôt donne `3 pièces × secondes restantes` ; le joueur peut couper l'attente. |
| Vague | 1 à 4 directions | Les ennemis apparaissent selon un planning déterministe (`buildSpawnQueue`), avec renforts échelonnés. |
| Butin | Permanent | Pièces aimantées vers le héros ; les bâtiments économiques produisent des tas à collecter. |
| Récompense | Fin de vague | Butin + récompense de vague + coffre éventuel (30 % + chance) + relique éventuelle. |
| Défaite | Donjon à 0 | Bâtiments réparés, 50 % des pièces de la vague conservées, conseil, rejeu immédiat. |
| Renaissance | Vague 30+ | Réinitialise royaume/Donjon/vague/pièces ; garde héros, équipement, reliques, succès, couronnes. |

Objectifs de rythme testés : première construction possible en quelques secondes (75 pièces de départ, tour d'archers à 50), Donjon 2 à 500 pièces et vague 4, premier boss à la vague 10. La courbe complète est prévue pour 8–10 h, mais n'a pas été validée par une campagne de playtest de cette durée (voir limites).

## 3. Construction par présence

- Le héros doit rester à moins de **62 px** d'un emplacement ; le plus proche devient actif.
- Un achat démarre automatiquement si les pièces suffisent : coût débité, pièces qui volent, anneau qui se remplit (1,7 s construction, 2,1 s amélioration, 1,3 s réparation).
- La progression ralentit à 40 % si le héros marche et s'arrête s'il quitte l'emplacement. Les constructions déjà payées restent en attente.
- **Rester sur place enchaîne les améliorations** tant que le joueur a les pièces. C'est assumé : c'est le « pilote automatique » du tycoon, et le joueur reprend la main en bougeant. Les pièces dépensées ne sont jamais perdues en cas de rechargement : `pendingBuilds` est remboursé au chargement.
- Les emplacements libres (`kind: 'free'`) ouvrent un menu radial ; les autres imposent un type de bâtiment, ce qui rend la carte lisible et les choix stratégiques.
- Un embranchement (deux spécialisations) est proposé aux paliers 3 et 4 des tours, avec des statistiques et un dessin différents.

## 4. Économie

| Élément | Formule / valeur |
| --- | --- |
| Coût de construction | `baseCost × 1,7^(Donjon−1)` |
| Amélioration de bâtiment | `baseCost × 1,5^palier × 1,7^(Donjon−1)` |
| Récompense de vague | `30 × 1,17^(vague−1)` (boss × 2,4) |
| Donjon suivant | `500 × 2,65^(niveau−1)` |
| PV du Donjon | `1200 × 1,75^(niveau−1)` |
| Vague requise Donjon | `4 + 5 × (niveau−1)` |
| Défaite | 50 % des pièces ramassées pendant la vague |
| Hors-ligne | 50 % de la production, plafonné à 8 h |
| Renaissance | `⌊(meilleureVague−10)^1,25 / 5⌋ + 3×boss + 2×Donjon` couronnes |

Les nombres sont formatés en K/M/B/T. Les pièces au sol valent 1 × multiplicateurs (marché, talents, reliques, couronnes). Les bâtiments économiques produisent un revenu passif **et** des tas de pièces à ramasser : le joueur doit bouger pour encaisser, ce qui entretient le geste central.

## 5. Donjon et carte

Dix niveaux : camp de tentes, palissade, hameau, village fortifié, bourg, fort de pierre, citadelle, château, grand château, forteresse royale. Chaque niveau :

- change le dessin du Donjon et le décor du sol (chemins, jardins, bannières) ;
- agrandit la carte (`900 + 58 × (niveau−1)` unités) et le nombre d'emplacements utilisables ;
- débloque des bâtiments (mine au 2, caserne/marché au 3, siège/pièges/chapelle au 4, forge/jardin au 5, mage/taverne au 6, écurie au 7, fontaine/statue au 8) ;
- augmente les PV et le nombre d'emplacements de reliques (3 → 6).

## 6. Bâtiments, paliers et skins

Chaque définition de bâtiment contient ses noms de paliers FR/EN et ses statistiques par palier. Les fonctions de dessin (`buildingDefense.ts`, `buildingEconomy.ts`, `buildingDeco.ts`) changent la **silhouette** : matériaux, hauteur, toits, créneaux, drapeaux, torches, animaux, particules. Un palier n'est jamais un simple filtre de couleur.

- 5 paliers pour la majorité, 3 pour murs/pièges.
- Les tours proposent deux branches aux paliers 3 et 4 (par exemple baliste mono-cible ou tour de feu de zone).
- Les sprite sheets ne sont pas chargées : chaque variante est dessinée une fois puis mise en cache par clé `type|palier|branche`.
- Une amélioration déclenche poussière, flash, texte « Niveau N ! », son et vibration.

## 7. Héros et méta-progression

- **Chevalier** (mêlée, robuste) au départ, **Archère** et **Mage** débloqués par la campagne. Chaque héros a une portée, une cadence, des PV et une compétence propres.
- 8 statistiques × 20 niveaux : dégâts, cadence, PV, vitesse, aimant, bonus de pièces, régénération, critique.
- 5 équipements × 8 paliers, **visibles sur le sprite** (arme, casque, armure, bouclier/carquois, monture). L'équipement est partagé entre les héros pour éviter la multiplication des grinds.
- 4 compétences actives par héros, débloquées par niveau, avec cooldown tactile.
- 3 branches de talents (Guerre, Fortune, Commandement), 1 point par niveau, respec gratuit.
- 28 reliques, 3 à 6 équipées selon le Donjon, doublons fusionnés en rang. Les reliques sont obtenues via boss et coffres, avec une rareté pondérée.
- 56 succès et 6 quêtes journalières (3 tirées par jour) pour donner un objectif constant sans mécanique de pression.

## 8. Vagues, ennemis et boss

- Budget de menace : `7 + 2,6×vague + 0,04×vague²`, multiplié par 1,55 pour les hordes et 0,7 pour les boss.
- PV ennemis ×1,12 par vague, dégâts ×1,105, avec un facteur de chapitre ×1,35.
- Un boss vaut 15 à 25 fois un ennemi de base et possède une barre de vie dédiée.
- Cinq chapitres : plaines (bandits, pillards, loups), forêt maudite (gobelins, trolls, araignées), marais (squelettes, nécromanciens, crapauds), montagnes (orcs, béliers, catapultes, griffons), terres gelées (chevaliers noirs, spectres, yétis, dragon).
- Comportements : mêlée, rapide, tank, distance, siège (priorité aux bâtiments), volant (ignore les murs), kamikaze, invocateur, boss.
- Vagues scriptées : horde (garantie 200+ combattants aux vagues tardives), brouillard, orage. Les élites ont une aura et des stats renforcées.
- Au-delà de 50, le générateur continue ; le meilleur score reste local (pas de serveur).

## 9. Direction artistique et audio

- Cartoon médiéval « chibi », contours épais, vue de dessus avec légère perspective, palettes par chapitre, ombres au sol.
- Tout est dessiné en Canvas 2D par des primitives et des courbes, puis mis en cache. Les icônes PWA sont générées en PNG par `scripts/gen-icons.mjs` avec `zlib`.
- Audio 100 % WebAudio : bruits synthétisés (pièces, coups, upgrades, boss, victoire), musique procédurale simple, démarrage après le premier geste utilisateur, bouton muet et option effets réduits.
- Lisibilité : contours, ombres, tailles minimales, HUD contrasté, labels d'emplacements proches du héros uniquement, culling des entités hors écran.

## 10. Contrôles et mobile

- Clavier : ZQSD/WASD/flèches (AZERTY natif), Espace, 1–4, Échap.
- Tactile : joystick virtuel flottant, boutons ≥ 44 px, pause automatique quand l'onglet est masqué, vibration optionnelle.
- Portrait prioritaire ; paysage supporté avec HUD compact. `touch-action: none`, safe-area iOS, `100dvh`, pas de zoom/scroll/sélection, plein écran.
- Interface HTML/CSS au-dessus du Canvas : elle reste nette à tous les DPR, accessible au lecteur d'écran pour les boutons, et n'interfère pas avec le joystick.

## 11. Technique et performances

- **TypeScript + Vite**, Canvas 2D sans moteur externe (justification dans le README).
- Boucle : simulation à pas fixe 60 Hz avec accumulateur et rattrapage plafonné à 5 pas ; rendu au temps réel ; `dt` plafonné ; DPR ≤ 2.
- Pooling des ennemis, pièces, projectiles et particules ; spatial hash pour les collisions ; culling dans la caméra ; tri par `y` ; sprites pré-rendus.
- Qualité adaptative : si les FPS passent sous le seuil, le nombre de particules baisse ; réglage auto/haut/bas dans les options.
- Sauvegarde versionnée + migration + export/import + repli mémoire ; remboursement des constructions interrompues.
- PWA : manifest, icônes, service worker avec cache versionné et mise à jour propre. Le jeu fonctionne hors-ligne après le premier chargement.
- i18n : dictionnaire unique FR/EN, `t()` avec interpolation, `check:i18n` en CI.

## 12. Vérifications effectuées

- `npm run build` : TypeScript strict + build Vite.
- `npm test` : 21 tests Vitest (économie, coûts, hors-ligne, prestige, normalisation/export de sauvegarde, générateur sur 50 vagues, boss, directions, hordes, i18n).
- `npm run check:i18n` : 263 clés, aucune clé littérale manquante ni dupliquée.
- Tests manuels dans le navigateur : chargement desktop 1024×768 et mobile 390×844, déplacement clavier, construction par présence, amélioration visible, vague 1 avec 10 ennemis tués, récompense, modale de royaume, absence d'erreur console hors requête de manifeste bloquée par le proxy de prévisualisation.
- Le smoke test Playwright est fourni (`tests/e2e/smoke.spec.ts`) ; il vérifie les deux viewports, une construction et une vague.

## 13. Limites connues

- L'équilibrage n'a pas été validé par 8–10 h de playtest humain. Les courbes sont centralisées et testées, mais des ajustements de coûts/HP restent probables.
- Le mode infini n'a pas de classement en ligne : le score est local, conformément à la contrainte « aucune requête externe ».
- Pas de sauvegarde cloud ni de compte : la progression vit dans le navigateur et s'exporte par code.
- Les constructions en cours ne sont pas reprises après rechargement (elles sont remboursées) ; seuls les bâtiments terminés sont persistés.
- La musique procédurale est volontairement simple (nappe/percussions synthétisées) pour rester légère.
- Le service worker ne s'active qu'en production ; en développement, le navigateur sert les modules Vite.
- Les tests Playwright nécessitent l'installation du navigateur Chromium (`npx playwright install chromium`) et ne sont pas exécutés par le workflow Pages.

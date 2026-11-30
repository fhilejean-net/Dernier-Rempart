# Dernier Rempart — carnet de conception

Ce document explique les décisions prises pour transformer la boucle « tycoon + défense de vagues » en jeu complet, original et jouable sur téléphone comme sur ordinateur. Toutes les valeurs citées vivent dans `src/data/` et peuvent être rééquilibrées sans toucher à la simulation.

## 1. Intention et originalité

Le plaisir visé est celui du **grand nettoyage** : voir arriver des dizaines puis des centaines d'ennemis, les faucher, ramasser un tapis de pièces et transformer visiblement sa base. La boucle de préparation doit être aussi agréable que le combat : construire est un geste physique (rester sur un emplacement), pas un menu comptable.

Tout le contenu est original : **Dernier Rempart**, ses bâtiments, héros, chapitres, reliques, textes, formes et sons ont été créés pour ce projet. Aucun nom, visuel ou son de Kingshot, Thronefall ou d'un autre jeu n'est utilisé. L'inspiration se limite à des mécaniques de genre (vagues, construction par présence, auto-attaque).

## 2. Boucle et rythme

| Phase | Durée / règle | Décision |
| --- | --- | --- |
| Préparation | 60 s au départ, 38 s ensuite | Lancer tôt donne `3 pièces × secondes restantes`. La vague 1 attend la première construction (ou 60 s) : aucun compte à rebours stressant avant d'avoir bâti. |
| Vague | 1 à 4 directions | Une seule route jusqu'à la vague 5, la 2e à la 6, la 3e à la 16, la 4e à la 21, annoncée par un cor. Les ennemis apparaissent selon un planning déterministe et une approche lente. |
| Butin | Permanent | Pièces aimantées vers le héros ; les bâtiments économiques produisent des tas à collecter. |
| Récompense | Fin de vague | Butin + récompense de vague + coffre éventuel (30 % + chance) + relique éventuelle. |
| Défaite | Donjon à 0 | Bâtiments réparés, 50 % des pièces de la vague conservées, conseil, rejeu immédiat. |
| Renaissance | Vague 30+ | Réinitialise royaume/Donjon/vague/pièces ; garde héros, équipement, reliques, succès, couronnes. |

Objectifs de rythme : première construction possible en quelques secondes (75 pièces de départ, tour d'archers à 50), Donjon 2 à 500 pièces et vague 4, premier boss à la vague 10. Le bot déterministe (`npm run balance`, `scripts/balance-bot.ts`) joue la campagne en simulation accélérée et donne le meilleur temps théorique (sans temps de déplacement ni hésitation humaine) : Donjon 2 ~3 min, premier boss ~7 min, 50 vagues ~1 h 48. Ces temps sont une borne basse ; les 50 vagues actuelles ne permettent pas d'atteindre 8–10 h sans allonger artificiellement chaque vague. Le détail et les limites sont mesurés par le bot à chaque changement de données.

## 3. Construction par cercle (le geste de la pub)

Le clic et le menu radial ont été supprimés : **chaque cercle au sol est un bâtiment précis** et le seul geste est de s'y tenir.

- Un cercle fait **62 unités de rayon** (environ trois largeurs de héros), avec un bord net, une pulsation lente et un remplissage translucide.
- Couleurs : **doré** = achetable, **rouge** = pas assez de pièces, **vert** = chantier en cours, **bleu** = amélioration disponible.
- Au centre : la silhouette fantôme du bâtiment, son nom, son icône de catégorie, le coût (rouge si trop cher) et, pour une amélioration, le gain (« +30 % dégâts »).
- **Achat** : il faut rester quasi immobile **0,55 s** dans le cercle, puis un anneau se remplit pendant que les pièces volent vers le chantier. Les pièces ne sont débitées qu'à **100 %**. Sortir met le chantier en pause (progression et pièces conservées) ; revenir le reprend.
- **Anti-accident** : traverser un cercle en courant n'achète jamais (le dwell retombe à zéro). Un achat terminé désarme le cercle : il faut **sortir puis revenir** pour le palier suivant. Les gros achats (≥ 250 pièces) durent 1,5 s et vibrent.
- **Taper** un cercle ou un bâtiment ouvre uniquement une fiche (nom, niveau, stats, palier suivant). Le tap n'achète jamais, sauf si l'option « Confirmation d'achat » est activée (désactivée par défaut).
- **Progression** : seuls le premier cercle (poste de guet, au sud du Donjon, à 150 unités) est ouvert au départ. La ferme apparaît après la vague 1, la caserne après la vague 2, puis les autres suivent le niveau du Donjon. Les cercles sont espacés d'au moins 124 unités et aucun ne coupe la route d'invasion.
- **Espace** : la carte fait 1220 unités (+58 par niveau de Donjon) ; les emplacements sont placés en spirale relâchée autour du Donjon, la défense côté routes, l'économie à l'abri.

La boucle est testée sur la version publiée par `tests/e2e/live.spec.ts` : course à travers un cercle = rien, immobilité = construction, sortie/retour = palier suivant.

## 4. Économie

| Élément | Formule / valeur |
| --- | --- |
| Coût de construction | `baseCost × 1,7^(Donjon−1)` |
| Amélioration de bâtiment | `baseCost × 1,5^palier × 1,7^(Donjon−1)` |
| Récompense de vague | `65 × 1,14^(vague−1)` (boss × 2,4) |
| Donjon suivant | `500 × 1,9^(niveau−1)` |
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
- 5 équipements × 8 paliers, **visibles sur le sprite** (arme, casque, armure, bouclier/carquois, bottes). La monture a été retirée : le roi combat à pied, et l'ancien emplacement « monture » devient une paire de bottes qui donne vitesse et aimant. L'équipement est partagé entre les héros pour éviter la multiplication des grinds.
- 4 compétences actives par héros, débloquées par niveau, avec cooldown tactile.
- 3 branches de talents (Guerre, Fortune, Commandement), 1 point par niveau, respec gratuit.
- 28 reliques, 3 à 6 équipées selon le Donjon, doublons fusionnés en rang. Les reliques sont obtenues via boss et coffres, avec une rareté pondérée.
- 56 succès et 6 quêtes journalières (3 tirées par jour) pour donner un objectif constant sans mécanique de pression.

## 8. Vagues, ennemis et boss

- Budget de menace : `7 + 2,6×vague + 0,04×vague²`, multiplié par 1,55 pour les hordes et 0,7 pour les boss.
- PV ennemis ×1,04 par vague, dégâts ×1,065, avec un facteur de chapitre ×1,22. La croissance a été réduite après la campagne du bot : à ×1,12 les vagues 30+ devenaient infinissables avec les cinq paliers de bâtiments.
- Un boss vaut 15 à 25 fois un ennemi de base et possède une barre de vie dédiée.
- Cinq chapitres : plaines (bandits, pillards, loups), forêt maudite (gobelins, trolls, araignées), marais (squelettes, nécromanciens, crapauds), montagnes (orcs, béliers, catapultes, griffons), terres gelées (chevaliers noirs, spectres, yétis, dragon).
- Comportements : mêlée, rapide, tank, distance, siège (priorité aux bâtiments), volant (ignore les murs), kamikaze, invocateur, boss.
- Vagues scriptées : horde (60 combattants à la vague 5, 240 à la vague 50 ; leurs PV sont réduits à 35 % pour rester une marée de corps et non un mur de PV), brouillard, orage. Les élites ont une aura et des stats renforcées.
- Au-delà de 50, le générateur continue ; le meilleur score reste local (pas de serveur).

## 9. Direction artistique et audio

- 3D cartoon low-poly : caméra à 55°, FOV 35°, lumière chaude fixe (le cycle jour/nuit a été coupé), ombres douces, brouillard léger, herbe procédurale en petites touches, props low-poly, équipement visible et particules. Les icônes PWA sont générées en PNG par `scripts/gen-icons.mjs` avec `zlib`.
- Or et acier : sans environment map, un `metalness` élevé rendait la couronne noire. L'or est passé à `metalness 0,3` + émissive brune, et la couronne est un anneau de rayon 10,7 posé **autour** de la tête (10,4).
- Le roi est **à pied** : jambes, bottes, démarche, cape et épée au repos sont construits pour être lisibles à 55°. La monture a été supprimée (elle mangeait le visage du roi et n'apportait rien au geste de construction) ; les paliers de l'emplacement « monture » sont devenus des bottes.
- Le sol est une **prairie peinte en une seule texture** (dérive de teintes, touffes, fleurs, bord qui se fond dans le brouillard) + une tuile de détail multipliée dans le shader pour le grain au ras du sol. Les anciennes taches sombres en cercles et les tuiles répétées 80 fois ont disparu. Des touffes, fleurs, buissons et rochers instanciés cassent les grandes zones vides.
- La plateforme du Donjon a été aplatie (elle enterrait les jambes du héros) et son pavage reçoit des UV à l'échelle du monde, plus un anneau de terre battue teinté.
- Le fantôme de bâtiment s'efface quand le héros entre dans le cercle : la bannière de construction porte déjà le nom, et la tour translucide ne doit pas avaler le personnage.
- Le premier cercle est au sud du Donjon, à 150 unités, dans l'axe du roi ; la ferme s'ouvre après la vague 1 et la caserne après la vague 2.
- Audio 100 % WebAudio : bruits synthétisés (pièces, coups, upgrades, boss, victoire), musique procédurale simple, démarrage après le premier geste utilisateur, bouton muet et option effets réduits.
- Lisibilité : contours, ombres, tailles minimales, HUD contrasté, labels d'emplacements proches du héros uniquement, culling des entités hors écran.

## 10. Contrôles et mobile

- Clavier : ZQSD/WASD/flèches (AZERTY natif), Espace, 1–4, Échap.
- Tactile : joystick virtuel flottant, boutons ≥ 44 px, pause automatique quand l'onglet est masqué, vibration optionnelle.
- Portrait prioritaire ; paysage supporté avec HUD compact. `touch-action: none`, safe-area iOS, `100dvh`, pas de zoom/scroll/sélection, plein écran.
- Interface HTML/CSS au-dessus du Canvas : elle reste nette à tous les DPR, accessible au lecteur d'écran pour les boutons, et n'interfère pas avec le joystick.

## 11. Technique et performances

- **TypeScript + Vite + Three.js 0.180** pour le rendu 3D, sans framework UI. La logique de jeu reste indépendante du renderer (justification et architecture dans le README).
- Boucle : simulation à pas fixe 60 Hz avec accumulateur et rattrapage plafonné à 5 pas ; rendu au temps réel ; `dt` plafonné.
- Mobile : DPR plafonné à 1,5 (1,75 sur ordinateur), ombres 1024 et bloom désactivé sur pointeur tactile ; qualité auto 1 / 0,75 / 0,55 avec ombres et détails de matériaux adaptés.
- Les buffers d'instances vides (pièces, soldats, projectiles, particules, types d'ennemis) ne sont plus réenvoyés chaque frame ; la détection de mort est en O(n) au lieu de O(n²), et les cartes DOM ne sont réécrites que lorsqu'elles changent.
- Pooling des ennemis, pièces, projectiles et particules ; spatial hash pour les collisions ; culling dans la caméra ; tri par `y` ; sprites pré-rendus.
- Qualité adaptative : si les FPS passent sous le seuil, le nombre de particules baisse ; réglage auto/haut/bas dans les options.
- Sauvegarde versionnée + migration + export/import + repli mémoire ; remboursement des constructions interrompues.
- PWA : manifest, icônes, service worker avec cache versionné et mise à jour propre. Le jeu fonctionne hors-ligne après le premier chargement.
- i18n : dictionnaire unique FR/EN, `t()` avec interpolation, `check:i18n` en CI.

## 12. Vérifications effectuées

- `npm run build` : TypeScript strict + build Vite.
- `npm test` : 22 tests Vitest (économie, coûts, hors-ligne, prestige, normalisation/export de sauvegarde, générateur sur 50 vagues, boss, directions, hordes, i18n).
- `npm run check:i18n` : 301 clés, aucune clé littérale manquante ni dupliquée.
- Version publiée testée dans le navigateur cloud (30 novembre 2026) : 6 touches réelles + un glissement tactile, zéro erreur console, plus de 5 minutes de déplacement sans crash ; construction à l'arrêt, non-achat en courant, sortie/retour pour le palier 2 ; vague 1 à 3 ennemis et Donjon invulnérable avant la vague 4.
- `tests/e2e/live.spec.ts` rejoue ces gestes sur la version publiée (Chromium + WebKit, mobile + bureau) dans GitHub Actions ; il échoue sur toute erreur console ou tout crash.
- Passe « sol / héros à pied / HUD » (30 novembre 2026) : build, 22 tests et i18n verts ; captures `pass5-final.png`, `pass5-boss.png`, `pass5-hero3.png` regardées dans le navigateur cloud en qualité haute (prairie, plateforme, roi à pied, barre de boss à 62 %, PV ennemis). La fluidité mobile réelle n'a pas pu être mesurée (rendu logiciel du navigateur cloud).

## 13. Limites connues

- L'équilibrage n'a pas été validé par 8–10 h de playtest humain. Les courbes sont centralisées et testées, mais des ajustements de coûts/HP restent probables.
- Le rendu reste un diorama low-poly maison : lisible et coloré, mais encore loin de la finesse d'une pub Kingshot (personnages toujours procéduraux, pas de saisons animées). Le sol est nettement plus riche qu'avant (texture peinte + détail + fleurs + props) mais reste stylisé, pas photoréaliste.
- Le combat à 100+ ennemis et le boss n'ont pas été rejoués dans cette passe ; seules les vagues 1 à 3 et les tests unitaires de composition les couvrent.
- Le mode infini n'a pas de classement en ligne : le score est local, conformément à la contrainte « aucune requête externe ».
- Pas de sauvegarde cloud ni de compte : la progression vit dans le navigateur et s'exporte par code.
- Les constructions en cours ne sont pas reprises après rechargement (elles sont remboursées) ; seuls les bâtiments terminés sont persistés.
- La musique procédurale est volontairement simple (nappe/percussions synthétisées) pour rester légère.
- Le service worker ne s'active qu'en production ; en développement, le navigateur sert les modules Vite.
- Les tests Playwright locaux exigent Chromium ; la suite `test:live` tourne dans GitHub Actions après chaque déploiement (`e2e-live`).

## 14. Passe lumière, sol et démarche (30 novembre 2026)

La passe précédente avait corrigé la géométrie du sol, mais la scène restait surexposée et le pavage de la cour scintillait. Cette passe attaque les trois causes.

- **Lumière** : exposition ACES 1,18 → 0,98, soleil 2,6 → 1,8–2,0, hémisphérique 1,15 → 0,68, ambiante 0,22 → 0,13, remplissage 0,55 → 0,38, bloom 0,26/0,82 → 0,16/0,90. Le vert de la prairie ne se coupe plus en néon ; les faces à l'ombre restent lisibles grâce à un hémisphérique chaud et une ambiante légère, sans remonter l'ensemble. Vignette 0,26 pour cadrer.
- **Z-fighting** : toutes les surfaces plates (prairie, neige, place, rive, étang, lac, épaule, route, parvis) sont posées sur une échelle de hauteurs explicite et reçoivent un `polygonOffset` différent. La caméra passe de `near = 1` à `near = 20` : la précision du depth buffer est multipliée par 20 et les décalques cessent de clignoter au loin. Le pavage du Donjon (1,16) et son anneau de terre (1,08, rayon intérieur 114) ne se chevauchent plus ; la rampe du château et la douve sont séparées de la même façon.
- **Prairie** : texture peinte 2048 px, dérives réduites (3,5–12 % de la carte au lieu de 5–21 %), brins plus serrés ; le grain de détail est une texture 256 px de pixels isolés, échantillonnée à deux échelles premières entre elles, avec un fondu à 500–1200 unités. Les touffes passent de 5 cônes épais à 7 brins fins, plus sombres, et de 1000 à 720 exemplaires ; les fleurs de 40 à 26 groupes. Les fantômes de bâtiment passent de 0,22 à 0,17 d'opacité pour ne plus faire de grandes flaques pâles.
- **Démarche** : la cadence est lissée (`gait`), la phase continue d'avancer à l'arrêt pour finir le pas, les genoux se plient sur la moitié arrière du pas, le rebond du torse passe de 1,7 à 0,4 unité et les bras de 0,5 à 0,30/0,18 rad. L'attaque est un coup de poignet compact (1,1 rad) au lieu d'un moulin à 1,9 rad. La cape devient un panneau effilé avec ourlet doré et attaches, longueur 22–25 au lieu de 30–44 : elle ne traverse plus le sol et laisse voir les bottes. Les ennemis rebondissent de 1,1 unité au lieu de 2,5.
- **Vérification** : `npx tsc --noEmit`, `npm test` (22/22), `npm run build`, `check:i18n` ; captures bureau `pass6-final.png` et gros plans `pass6-hero.png` / `pass6-hero-back.png` regardées dans le navigateur cloud (qualité haute, zéro erreur de shader). Le z-fighting se juge sur image fixe par l'absence de rayures ; un scintillement temporel n'a pas pu être filmé. FPS téléphone et audio restent non mesurables ici.

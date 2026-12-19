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
- Le plot est un **anneau blanc en pointillés** avec un gros prix blanc et une pièce dorée, comme le panneau de chantier des pubs. Le prix passe au corail s'il est trop cher et l'anneau au vert menthe pendant le chantier.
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

- Clavier : ZQSD/WASD/flèches (AZERTY natif), Espace, 1–4, Échap, **Maj = esquive**.
- Tactile : joystick virtuel flottant, **bouton Esquive** ou double-tap, boutons ≥ 44 px, pause automatique quand l'onglet est masqué, vibration optionnelle.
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
- `npm run check:i18n` : 302 clés, aucune clé littérale manquante ni dupliquée.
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

## 15. Passe jouabilité, butin et décor vivant (1er décembre 2026)

La passe précédente avait corrigé la lumière et le z-fighting, mais la boucle restait passive : le héros subissait les paquets sans réponse, et le décor (bannières, tentes, auvents) était figé comme un diorama de musée. Cette passe ajoute une option défensive, paie le combo et anime tout le tissu.

- **Esquive universelle** : bouffée de 0,2 s à 760 unités/s dans la direction du stick (ou du regard), 1,35 s de recharge, 0,28 s d'invincibilité, poussière et onde de choc. Déclencheurs : Maj, double-tap ou bouton HUD « Esquive » ajouté sous les compétences (toujours visible, même avant le niveau 2). Le `dashTimer` était déjà utilisé par les compétences : un booléen `dashHit` sépare désormais le dash offensif (charge, dégâts de contact 1,6×) de l'esquive, qui ne blesse jamais. Testé au clavier : après 0,25 s, recharge à 1,18 s et invulnérabilité à 0,11 s.
- **Combo rémunérateur** : chaque kill au-delà de 4 ajoute +1 % de butin, plafonné à +50 %. Le HUD affiche `×N +X % ◉`. Tous les 25 kills, un tas de pièces bonus tombe aux pieds du roi. Le combo devient une raison de rester au contact au lieu d'attendre la horde à la porte.
- **Frappe qui pousse** : les coups de mêlée appliquent un knockback de 64 unités (34 pour les tanks, 18 pour les boss). Les ennemis ciblent le héros à 118 unités au lieu de 78 : le roi peut vraiment intercepter un groupe, et la poussée lui rend un pas.
- **Inertie courte** : la vitesse converge vers la consigne en ~1/17 s à l'accélération et ~1/13 s au freinage. Assez de poids pour ne pas glisser comme un curseur, assez court pour que l'esquive et les cercles de construction restent précis.
- **Vent sur tous les tissus** : un `onBeforeCompile` de matériau ajoute un balancement vertex (amplitude proportionnelle à la hauteur, phase liée à la position monde). Il s'applique aux bannières, tentes, auvents, étendards et à la cape du roi. Un seul objet uniforme (`windUniform`) est écrit par frame : aucun draw call, aucun calcul CPU par sommet. La cape utilise le mode « retombée » (amplitude selon la distance sous l'attache) pour rester un vêtement.
- **Détails de bâtiments** : colombages (`addTimberFrame`), débords de toit (`addEave`), fenêtres à volets et cibles d'entraînement en paille avec anneau rouge. Les bâtiments en plâtre (ferme, taverne, marché) gagnent une façade lisible à distance ; la caserne de pierre reçoit un débord.
- **Ennemis** : ombre de contact instanciée (un seul mesh, 360 places, plan dégradé) sous chaque combattant, écharpe de clan dans la couleur d'accent. La horde reste lisible quand la shadow map est coupée en basse qualité.
- **Ciel et poussière** : dôme de ciel en dégradé (shader, 1 draw call) au lieu d'un aplat, et 220 motes dorées animées entièrement dans le vertex shader (1 draw call), coupées sous 0,7 de qualité.
- **Prairie et lumière** : palette de base éclaircie (`#639343` / `#85ae59` au lieu de `#5d8c40` / `#7ba353`), exposition 0,96, soleil 1,95–2,0, hémisphérique 0,66. Les fenêtres et les feux respirent via `emissiveIntensity` (aucun recompilation de shader).
- **Ombres de nuages : testées puis retirées.** La grande plaque transparente produisait des rectangles visibles sur l'herbe (tuilage de la texture) et ajoutait un plein écran de fill rate. Le ciel et les motes suffisent ; la performance passe avant l'effet.
- **Performance** : +3 draw calls au total (ciel, motes, ombres de contact), aucun nouvel objet castant d'ombre, aucun tableau réalloué par frame. Les 9 matériaux de tissu partagent un seul programme (clé de cache par mode), les colombages sont fusionnés dans la géométrie existante.
- **Vérification** : `npx tsc --noEmit`, `npm test` (22/22), `npm run build`, `check:i18n` (302 clés). Captures `pass7-final.png` (bureau 1440×900, qualité haute) et `pass7-fight.png` (portrait, paquet autour du roi, combo ×24) regardées. Zéro erreur de shader ; seules des erreurs 403 du manifeste PWA du proxy de prévisualisation apparaissent. Le FPS téléphone, l'audio et un scintillement filmé restent hors de portée du navigateur cloud.

## 16. Passe cour, fort et frénésie (1er décembre 2026)

La passe précédente avait ajouté l'esquive et le combo, mais la première image du jeu restait plombée par un défaut de composition : le pavage du Donjon (rayon 113) et son anneau de terre (114–131) peignaient un disque brun de 262 unités de large, soit un tiers de l'écran, autour d'un fort en bois sombre. Le roi semblait posé sur un gâteau au chocolat.

- **La cour rend l'herbe à la prairie.** Pavage 113 → 66, anneau de terre 114–131 → 67–80, socle 124–132 → 66–72. Les 131 unités de décor plat disparaissent : le fort tient dans sa palissade (r = 76) et la prairie redevient la surface dominante. C'est le changement le plus visible de la passe, et il ne coûte rien.
- **Donjon niveau 1 reconstruit.** Le fût rond de 18 unités surmonté d'un cône de 23 lisait comme un champignon. Il devient une tour carrée à pans de bois (30 × 56) sur socle de pierre, avec balcon crénelé, toit d'ardoise à deux pignons croisés, faîtage doré, trois fenêtres à volets, cheminée et bannière. La tour dépasse enfin la palissade (42) au lieu de se cacher derrière.
- **Ardoise bleue dédiée.** `MAT.tileBlue` multiplie une texture de tuiles sombres : à 55°, les deux toits du fort devenaient des silhouettes noires. Un matériau d'ardoise sans texture (0x6f9bc9, flatShading) donne un bleu franc qui contraste avec le bois et l'herbe, et les deux toits se lisent du premier coup d'œil. La palissade passe du brun chocolat à un chêne chaud (0xa9744a).
- **Cour vivante.** Puits à toit de chaume, charrette, tonneaux et caisses : le fort est habité, pas un parterre de démonstration.
- **Chemins de camp.** Les quatre portes du fort sont reliées aux quatre portes de la palissade par des routes de terre (23 de large, 14 de chaussée) qui reprennent les matériaux des routes d'invasion. Elles structurent l'espace entre les 31 cercles de construction et donnent une raison visuelle aux quatre directions de vague.
- **Végétation dans la baille.** Les props étaient écartés dans un rayon de `0,36 × worldSize + 38`, soit 477 unités à 1220 : toute la baille (439) était stérile. Le calcul évite maintenant les 31 emplacements (même projection que `initSlots`, marge de 68), le rayon 104 du fort et les routes. Buissons 104, touffes 1150, fleurs 54 groupes, arbres rapprochés à 190–230 : le champ visible est enfin meublé sans jamais gêner un cercle.
- **Herbe mottée.** Deux motifs sinusoïdaux basse fréquence dans `vMapUv` ajoutent ±12 % de teinte et une pointe chaude au pré, sans échantillon de texture supplémentaire. Piège corrigé : `patch` est un mot réservé en GLSL ES ; le premier nom de variable faisait échouer la compilation du shader et rendait le sol blanc. Vérification faite via `renderer.info.programs` (zéro programme invalide), pas seulement à l'œil.
- **Frénésie.** À chaque palier de 25 kills, le roi entre 8 s en frénésie : +45 % de cadence, +18 % de vitesse, aura dorée au sol, onde de choc, fanfare et badge « FRÉNÉSIE 8s ». Le combo ne se contente plus de payer du butin, il change le combat : rester dans la horde devient une décision. La cadence et la vitesse sont appliquées dans `world.ts`, le minuteur et le déclenchement dans `game.ts`, l'aura dans `hero3d.ts` (un quad additif) et le badge dans le HUD.
- **Couronne lisible.** Bandeau 12,5, cinq pointes de 10,5 avec perles bleues, rubis frontal : la couronne est le repère du roi dans une foule de 300 corps, elle doit se voir de loin.
- **Lumière.** Exposition 0,96 → 1,0, hémisphérique 0,66 → 0,72, ambiante 0,12 → 0,15. Avec la cour rendue à l'herbe, les faces à l'ombre du fort et de la palissade viraient au noir.
- **Coût.** ~10 draw calls ajoutés (8 routes de camp, 1 maillage de buissons/arbres déjà instancié, 1 pour les touffes et fleurs), deux sinus par pixel de sol, aucune ombre supplémentaire, aucun objet castant d'ombre. Le rendu cloud reste à ~10 FPS (rendu logiciel) : la mesure réelle sur téléphone n'est pas disponible ici.
- **Vérification.** `npx tsc --noEmit`, `npm test` (22/22), `npm run build` (`index-DSU4rn_h.js`, `index-BamVfTox.css`), `check:i18n` (302 clés). Captures `pass8-final.png` (cour, fort, routes, végétation) et `pass8-frenzy.png` (badge ×25 + FRÉNÉSIE 8 s, aura dorée) regardées. Déclenchement de la frénésie vérifié dans le jeu : combo forcé à 24, un kill réel sur la vague 1, `combo = 25` et `frenzy = 8`.

## 17. Direction artistique « pub » (1er décembre 2026)

Les deux références fournies (une pub Kingshot, une pub Whiteout Survival) partagent la même recette, et ce n'est pas une affaire de détail : **un champ vert menthe presque plat, des bois clairs et ronds, un chemin crème, des prix blancs énormes et une foule de petits personnages**. Notre diorama était plus sombre, plus texturé et plus vide. Cette passe ne règle donc pas la géométrie : elle change la palette, les matériaux et la composition.

- **Le sol d'abord.** La prairie passe d'un olive `#639343` à un menthe `#4fc985`, avec des brins clairs `#79e0aa`. Le brouillard est repoussé à 1 800–4 200 : sur les pubs, l'herbe reste saturée jusqu'à l'horizon, alors que notre brume la délavait dès 600 unités. L'exposition monte à 1,06, le soleil à 1,82–2,1, l'hémisphérique à 0,86 et la vignette tombe à 0,12. Les dérives du sol sont réduites (44 taches à 0,04–0,08 d'alpha) parce que les grandes taches pâles lisaient comme de la peinture passée.
- **Les routes.** Le pavé gris texturé devient un sable crème (`#f4e2ba`) sans texture, avec un épaulement `#e0cba2`. C'est le contraste crème/menthe qui donne l'impression de propreté des pubs ; le gris, lui, tirait toute la scène vers la carte militaire.
- **Les palissades.** L'ancien mur plein de 42 unités avec pieux pointus formait une masse brune. Il devient une clôture de poteaux ronds de 24–30 unités, espacés, avec deux lisses et des chapeaux ronds : on voit l'herbe entre les pieux, exactement comme dans la pub Kingshot. Les matériaux texturés sont conservés mais teintés chêne clair (le bois garde son grain au lieu de devenir du plastique).
- **La cour.** Le pavage clonait le matériau de pavé et le teintait : comme sa texture est presque noire, le résultat restait brun. C'est maintenant un matériau plat sable (`#e7d3a8`), et l'anneau extérieur suit (`#d4bb8f`). Les socles de bâtiments passent aussi du brun à un crème (`#dcc79c`).
- **Le chantier.** Les cercles de construction étaient de gros anneaux jaunes avec une plaque brune. Ils deviennent un anneau blanc en pointillés (texture canvas 256 px, un seul mesh par plot) et un prix blanc de 24 px avec une pièce dorée, le nom en petite pastille. C'est l'élément le plus reconnaissable des pubs, et il rend le prix lisible d'un coup d'œil.
- **La foule.** Whiteout vend un camp vivant : on ajoute 14 villageois chibi (corps bleu, bras, jambes, tête, chapeau de paille) regroupés aux quatre portes, avec un balancement et une échelle variable. Tout est un seul `InstancedMesh` à couleurs par sommets : un draw call, aucune logique de jeu, aucun risque de collision.
- **La caméra.** Largeur cible 620 → 534 (portrait 430 → 372), hauteur 460 → 412, inclinaison 55° → 52°. Les pubs cadrent des objets gros et proches ; notre cadrage laissait trop de prairie vide autour du fort.
- **Détails.** Toit du Donjon : trois rangées de bardeaux par pan pour casser le prisme bleu. Flèche de vague bleu vif à liseré blanc. Ombres adoucies (`shadow.intensity = 0.72`), arbres éclaircis, chaume du portail réchauffé.
- **Coût et limites.** Un mesh instancié de villageois (+ son ombre), quelques dizaines de boîtes fusionnées, une texture canvas : aucun post-traitement, aucun objet castant d'ombre en plus. Les contours épais des pubs ne sont **pas** implémentés : un inverted hull doublerait les draw calls des bâtiments et un Sobel plein écran coûterait le budget 60 fps des téléphones. Le FPS réel sur téléphone reste non mesuré (le navigateur cloud rend en logiciel, ~10 FPS).
- **Vérification.** `npx tsc --noEmit`, `npm test` (22/22), `npm run build`, `check:i18n` (302 clés), zéro programme shader invalide (`renderer.info.programs`), captures `pass9-portrait.png`, `pass9-desktop.png` et gros plans de la clôture, du chantier et des villageois regardés.

## 18. Densité du camp, bulles et pièces (4e passe du 1er décembre 2026)

La passe 17 avait la bonne palette, mais la caméra révélait un camp vide : un anneau de gazon nu entre le fort et les tentes, des villageois muets et des pièces grosses comme des rondelles. Cette passe remplit le cadre sans ajouter de post-traitement.

- **Le décor de camp.** Les pubs remplissent chaque coin : rondins, caisses, tonneaux, clôtures. On place donc un anneau de props entre r 108 et r 205 — 7 piles de rondins (trois en bas, deux en haut), 9 caisses, 7 tonneaux à cercles, 6 souches et 8 segments de clôture à deux lisses dont un sur deux porte un fanion rouge. Tout passe par un `GeoBuilder` unique, donc 3–4 draw calls fusionnés par matériau, et par le même filtre que la végétation (`distanceToLanes`, routes de camp, 31 emplacements) : aucun prop ne coupe une route ni ne pousse dans un cercle de construction.
- **Plus de vie au sol.** Buissons 126, touffes 310, rochers 54, arbres 38 au chapitre 1. Ce sont des `InstancedMesh` existants : le coût est celui des instances, pas des draw calls.
- **Les bulles.** Whiteout vend un camp habité avec des bulles au-dessus des têtes. Six `div` blanches avec queue sont projetées au-dessus des villageois ; 2–3 s'affichent toutes les 2,4–4,2 s pendant ~3 s. Piège : `🪙` et `⚒️` n'existent pas dans la police du navigateur de test et sortaient en pastille grise ; la liste se limite à des emoji universels. Autre correction : deux bulles pouvaient viser le même villageois et se coller l'une à l'autre.
- **Les pièces.** Rayon 4,4 (au lieu de 3,2), épaisseur 1,5, or `#ffd35c`, métal 0,92, rugosité 0,18 et émission plus forte. Vérification : 14 pièces injectées près du roi font passer le compteur de 1,02 K à 1,09 K — elles sont rendues, attirées puis collectées.
- **La bande brune.** Sur le vert saturé, la vignette CSS (dégradé radial en 8 bits) se quantifiait en une bande horizontale brune au niveau du HUD. Test binaire : en cachant uniquement `#vignette`, la bande disparaît alors que tout le HUD reste affiché. Elle est donc désactivée (`opacity: 0`), ce qui rapproche aussi le rendu des pubs, qui n'ont pas de vignette.
- **Lumière.** Hémisphérique 0,9, ambiante 0,21, `shadow.intensity` 0,64 : les ombres du Donjon restent lisibles sans devenir des taches noires.
- **Caméra.** 352 / 458 de largeur cible : le fort occupe enfin le cadre au lieu de flotter au milieu d'une pelouse.
- **Coût et limites.** Le décor est fusionné, les bulles sont six nœuds DOM, les pièces réutilisent l'instanced mesh existant. Aucun post-traitement ajouté, aucune ombre supplémentaire en dehors du mesh de villageois. Le FPS réel sur téléphone reste non mesuré (rendu logiciel du navigateur cloud).
- **Vérification.** `npx tsc --noEmit`, `npm test` (22/22), `npm run build`, `check:i18n` (302 clés), zéro programme shader invalide ; captures `pass10-portrait.png` et `pass10-desktop.png` regardées ; compteur de bulles (6 créées, 2 visibles) et collecte des pièces vérifiés dans la page.

## 19. Échelle du roi et palette adulte (1er décembre 2026)

Le retour était précis : « le personnage principal est surdimensionné et les graphismes sont toujours trop enfants et trop clairs, saturés ». Deux causes distinctes, deux corrections distinctes.

- **Le roi n'était pas un problème de silhouette mais d'échelle.** Son rig culmine à 69 unités (couronne comprise) alors qu'un pillard en fait 42 : 1,65×, avec des épaules de 19 unités. `visual.scale` passe de 1,05 à 0,74, soit 47 unités — une tête de plus qu'un pillard. Le socle `baseY` suit (1,12 → 0,79) pour que les pieds restent sur le pavé, l'anneau de sélection descend de 24–30 à 18–23, l'arc d'attaque de 0,85 à 0,68 et l'aura de frénésie de 1,0 à 0,72 : sinon les effets contredisaient la nouvelle taille.
- **Les villageois étaient l'autre moitié du problème d'échelle.** À 0,64 ils mesuraient 11 unités, la hauteur d'un genou de palissade : le camp ressemblait à une maison de poupée. Ils passent à 1,25–1,43 (22–26 unités), sortent de la cour du Donjon (r 92–120 → 124–168) et s'écartent des routes (×0,13 → ×0,24) pour flanquer les portails au lieu de bloquer le passage du roi. Les bulles remontent de 30 à 36.
- **La couleur venait de trois réglages empilés.** Le vert menthe `#4fc985` était saturé à 68 %, l'exposition à 1,06 et le soleil à 1,82 avec une couleur très orange : empilés, ils donnaient ce vert « plastique ». La prairie descend à `#3f8a63` (saturation 54 %, luminosité 39 %), l'exposition à 0,93, le soleil à 1,46–1,56 avec une saturation HSL de 0,22 (quasi neutre), l'hémisphérique à 0,62 et l'ambiance à 0,15. Le ciel perd son cyan publicitaire (`#3fb3d6` → `#5d8b9c`), la brume son vert menthe (`#d9f0e2` → `#c2d0c2`).
- **La pierre et le bois suivent.** Routes `#f4e2ba` → `#d2c1a0`, socles `#dcc79c` → `#c2b085`, cour `#e7d3a8` → `#cbba96`, collines `#83c996` → `#4d7658`. Le contraste n'est plus crème/menthe mais sable/vert profond : la même propreté, sans l'effet bonbon.
- **Ce qui reste « cartoon ».** Les têtes chibi, les couronnes à pointes et les emoji des bulles sont le langage du jeu, pas un réglage : les changer demanderait de refaire tous les modèles. La passe s'arrête à l'échelle, à la lumière et à la palette.
- **Coût et vérification.** Aucun mesh, draw call, shader ni ombre ajoutés : seuls des scalaires et des couleurs changent, les textures de sol sont repeintes une fois. `npx tsc --noEmit`, `npm test` (22/22), `npm run build`, `check:i18n` ; captures `pass11-portrait.png`, `pass11-desktop.png` (1280×720) et `pass11-fight.png` (roi contre pillards) regardées.

## 20. Saisons, heures et lumières chaleureuses (16 décembre 2026)

Demande : « ajoute des saisons et des heures de la journée. ajoute aussi des lumières sur la map avec des halos chaleureux autour. c'est aussi le moment de faire briller ta torche. »

- **Horloge.** `src/render/environment.ts` est un module pur, sans DOM ni Three : une journée de jeu dure 480 s (1 h = 20 s) et démarre à 16:00, l'heure dorée d'origine. Six moments (aube, matin, midi, après-midi, crépuscule, nuit) sont nommés par `dayPartOf`. Le HUD ajoute une ligne compacte sous le numéro de vague (`saison · heure`, le moment étant masqué sous 700 px) ; le moment est aussi porté par la pastille de couleur. Le brouillard, le fond, le ciel (`uTop/uHorizon/uWarm`), le disque solaire/lunaire, les lumières et l'exposition suivent des keyframes : 16:00 reproduit exactement les valeurs de la passe précédente (soleil, hémisphérique, fill, rim, ciel, brouillard, exposition 1,42), puis le crépuscule (18:30) et la nuit (20:48) prennent le relais. La nuit garde un clair de lune bleu lisible (soleil 0,78, hémisphérique 0,72) au lieu d'écraser la scène en silhouettes. La direction du soleil ne bouge pas : les ombres et leur test de stabilité restent valables. L'horloge lit `envClock`, une horloge de jeu monotone de `Game` qui avance à chaque pas de simulation et n'est jamais remise à zéro par `saveNow()` (contrairement à `totalPlaytime`, remis à zéro toutes les 10 s, ce qui bloquait le jeu à 16:00). L'ambiance sonore jour/nuit existante est enfin appelée (`audio.setNight`).
- **Saisons.** `seasonOf(wave)` fait tourner printemps, été, automne, hiver toutes les 3 vagues. `seasonDef(saison, chapitre)` donne la teinte du sol et la couverture de neige (uniformes `uGrassTint` et `uSnow` du shader `pbr-meadow`, donc un seul programme compilé), les teintes des feuillages du kit et de la forêt, les touffes, les couleurs et la densité des fleurs. Les Terres gelées (chapitre 5) restent givrées toute l'année : neige atténuée en été, feuillages blanchis, aucune fleur.
- **Météo.** `weather.ts` est un seul `Points` shader (140 en mode réduit, 230 sinon, masqué sous 0,55 de qualité) centré sur la cible de caméra : pétales au printemps, pollen/lucioles en été (additif, scintillant la nuit), feuilles en automne, neige en hiver. Il remplace les anciennes poussières dorées (`motes`) : un seul draw pour l'air au lieu de deux. Tous les shaders commencent par `precision highp float;`.
- **Halos chaleureux.** `WarmLights` dessine en **un seul** appel instancié additif les halos en billboard autour des flammes, les flaques de lumière au sol et l'anneau doré du héros (`iFlat` choisit l'orientation et la chute) ; chaque ancre scintille et bat dans le shader. L'intensité des halos et flaques vaut `0,12 + 0,88 × nuit` : discrète l'après-midi, pleine au crépuscule et la nuit. La sonde de pénombre masque temporairement ce lot additif (`renderer.debugWarmLights(false)`) pendant ses trois lectures : les halos éclairent le même sol dans les deux images et ne font pas partie du bord d'ombre ; seuils inchangés, pénombre mesurée 2,57 px sur 13 lignes (limite 5 px). Les ancres sont la torche du héros, les bâtiments torche (rayon et taille croissants avec le palier), les forges, quatre braseros autour de la terrasse du Donjon, les torches des portes (Donjon ≥ 3) et celles des zones (entraînement ≥ 4, fosse). Les positions des torches de portes et de zones sont exportées par `ramparts.ts` et `zones.ts` et partagées avec les ancres, pour qu'un halo ne puisse pas se désolidariser de sa flamme. Les braseros réutilisent les matériaux du Donjon (`stoneDark`, `stone`) et les torches de portes le matériau `gold` déjà présent pour les drapeaux : zéro lot de matériau supplémentaire. Quatre `PointLight` sont réassignées aux plus grosses flammes, une cinquième éclaire le héros. L'émissivité des fenêtres, des feux et de la flamme des tours Torche monte avec la nuit.
- **La torche du héros.** Le roi porte une torche en **un seul** draw call : mât, panier, cerclage, bûche et les deux cônes de flamme partagent un matériau, colorés par sommets ; l'attribut `aTorchGlow` annule l'émission sur le bois et le fer et la garde sur la flamme, dont le vertex shader anime la respiration. Elle ne projette pas d'ombre (la mesure de pénombre du héros reste propre). Elle vit sur le groupe racine du héros, hors du modèle mesuré par l'audit d'échelle, les métriques et la planche studio : les tests du héros restent inchangés. Son ancre monde alimente le halo, la flaque et la `PointLight` du héros ; son anneau au sol est dessiné par le lot `WarmLights`.
- **Coût et vérification.** 10 tests unitaires ajoutés (`test/environment.test.ts` : rotation des saisons, horloge, formats, continuité de la lumière sur 24 h, gel du chapitre 5, horloge `envClock` qui survit à `saveNow()`). `npm run check` passe (44 fichiers, 240 tests, build) ; la porte `art-budget` passe en local (palette d'ouverture et village plein) ; `?debug=village` à 1280×720 en qualité haute mesure 142 appels et 290 001 triangles (l'ancienne scène en comptait 144) : les nuages de particules vides sont masqués, la torche et l'anneau du héros ne coûtent plus de draw dédié, les braseros et torches de portes n'ajoutent aucun matériau, et les halos, flaques et l'anneau tiennent en un appel. Sonde navigateur : après `saveNow()`, `totalPlaytime` retombe à 0 mais l'heure continue (16:15 → 16:23 en 3 s) ; le HUD affiche 185×23 px de texte lisible dans `.base-status`. Captures regardées : ouverture, crépuscule d'automne, nuit d'automne, d'été et d'hiver, midi d'hiver, HUD mobile et bureau. Les baselines visuelles nocturnes n'ont pas été régénérées dans cette passe (hors publication).

## 21. Murs continus, Fosse des Dalles et Circuit des Trois Maîtres (18 décembre 2026)

> Les valeurs de jeu de cette section (pose 3 s, fatigue 4,2/s, repos 9/s, ovation 15 %, 3–6 ennemis, repos de fosse 10 s) sont remplacées par celles de la section 22.

- **Murs du village.** Les remparts ne sont plus des panneaux posés entre des poteaux : chaque courtine est un ruban extrudé continu le long de `baileyWallRadius` (corps de pierre, plinthe sombre, parapet profilé, merlons trapézoïdaux), interrompu uniquement dans l'empreinte des tours de porte (`src/data/wall-shape.ts` : `wallGateCut`, `wallSpans`, `WALL_PIER_HALF`). Les tours rondes sont ancrées sur la même courbe, et les portes ont des piliers ronds, un arc de pierre, des merlons et une herse levée. En bois, la palissade est faite de rondins cylindriques jointifs à pointes coniques, reliés par deux lisses continues et des poteaux principaux. Un garde-corps court sur le chemin de ronde intérieur ; la douve suit la même découpe. Les arbres et rochers s'écartent de la bande des murs (`scenery.ts`). Les tests `test/wall-shape.test.ts` prouvent que chaque segment s'arrête dans le pilier d'une porte et que l'union des segments couvre tout le rempart.
- **Fosse des Dalles.** Trois dalles ardentes sont serties dans le sable aux positions de `pitTrapSpots()`. La dalle active s'illumine (anneau de sol orange, halo et lumière chaude) ; le héros l'arme en restant dessus 0,45 s, puis l'éruption inflige des dégâts de zone (rayon 82) et un recul aux combattants de la fosse sans jamais blesser le héros. Les kills (+12) et les éruptions (+26, +10 par combattant supplémentaire) remplissent la ferveur du public ; à 100, une **ovation** soigne le héros de 15 %, repousse et étourdit tous les combattants et verse une bourse plafonnée, puis la jauge retombe à zéro. La ferveur restante est convertie en pièces à la fin d'une manche gagnée. Toutes les trois manches, le dernier combattant est un **champion** (PV ×1,9, dégâts ×1,25, échelle ≥ 1,25) : c'est le « Duel du champion ». Le HUD affiche le nom de l'essai, la série, la ferveur et le temps, ou « Brasier ! » quand la dalle est armée. L'art de l'arène est refait : palissade de rondins continue, sol sable chaud, portail charpenté à tours rondes et toit de chaume, loges à bannières rouges, grilles de fer et braseros.
- **Circuit des Trois Maîtres.** Le terrain d'entraînement n'est plus un cercle statique : trois ateliers en triangle (`src/data/training-circuit.ts` : Force, Endurance, Vitesse) occupent le terrain. La séance démarre au centre (0,6 s immobile + choix du domaine), puis un seul atelier est illuminé (anneau de sol à la couleur du domaine, halo) ; le héros court jusqu'à lui et tient la pose 3 s (`trainingStationSeconds`). Bouger ou quitter l'atelier remet la pose à zéro sans arrêter la séance ; seul le fait de sortir du terrain, la vague imminente ou la fatigue (4,2 + 0,3 par niveau/s, repos 9/s) y met fin. Trois ateliers = un tour = +1 point dans le domaine choisi, dans la limite de `trainingCap`. Les six exercices de `training-poses.ts` suivent l'atelier et le tour (la pose du héros est pilotée par `exercise` et `time`). L'art du terrain est refait autour du circuit : anneaux de piste, trois pads colorés avec poteaux-fanions et braziers, salle en pierre à toit de chaume et clocheton (empreinte `trainingHallHalf` respectée, salles gagnées prolongeant le hall), porte charpentée à toit de chaume, dummies, poids, barre fixe, rondin, haies et cabestan.
- **Rendu et HUD.** Un seul `InstancedMesh` de marqueurs au sol porte l'anneau de l'atelier actif, celui de la dalle active (qui rétrécit avec l'armement) et l'onde d'éruption ; les ancres `zoneLights` ajoutent halo et flaque sur la dalle active (priorité 7) et l'atelier actif. Le HUD de zone, le modal de spécialité et les textes FR/EN expliquent le circuit et la ferveur. Vérification : `npm test` (250 tests), `npm run build`, `check:i18n`, `sim:flow`, budget artistique, captures regardées du village, des murs pierre/bois et des deux zones.

## 22. Fosse enchaînée, tours éclair et poternes (18 décembre 2026)

- **Fosse plus vivante.** Les manches s'enchaînent (repos 2,5 s au lieu de 10 s), l'entrée des combattants est une ruée courte (0,45 s + 0,05 s par combattant), et une manche aligne 4 à 8 adversaires choisis dans un pool élargi selon le chapitre (bandits, pillards, loups, gobelins, araignées, squelettes, nécromanciens — uniquement des corps qui tiennent entre les piliers, rayon ≤ `PIT_BODY_RADIUS`). Chaque gain de ferveur (kill, éruption) incrémente un **combo** (fenêtre 3,5 s, +12 % par cran, plafond +120 %, affiché dans le HUD et en texte flottant tous les 5 crans) ; le combo retombe après une pause. La dalle qui vient d'éclater **brûle** 2,4 s (`PIT_BURN_SECONDS`, rayon `PIT_BURN_RADIUS`, tick 0,4 s de 0,30 + 0,04 par niveau fois les dégâts du héros) et ne touche jamais le héros. L'éruption est chauffée par la ferveur (×1 à ×2). L'**ovation** soigne 18 %, relance la dalle suivante immédiatement (`trapCooldown = 0`) et seme une pluie de pièces `spawnCoinBurst`. Le **champion** vaincu donne +30 de ferveur (avec secousse et texte dédié). Le butin de manche (`pitLootMultiplier`) est inchangé.
- **Circuit plus nerveux.** Poses tenues 1,2 s, fatigue 3/s (+0,3 par niveau), repos 10/s. Un **chrono de tour** (`lapTime`) est affiché dans le HUD (« Tour x.x/5 s · Fatigue n % ») ; finir un tour sous `trainingLapParSeconds` (5 s, pour ~5,5 s de parcours normal) est un **tour éclair** : +1 point bonus (dans la limite de `trainingCap`, versé dans le même `+2` que le point de base) et des pièces (8 + 4 par niveau). Le prochain atelier est signalé par un marqueur au sol discret, et le chrono repart à zéro à chaque tour.
- **Ennemis bloqués à droite.** `laneTarget` ne saute plus le dernier tronçon vers la porte quand l'ennemi est seulement proche du nœud d'entrée (`nearNode < 46`) : il faut désormais dépasser 92 % de ce tronçon. Les ennemis glissent le long du rempart (`resolveBaileyMove`) et un combattant resté dehors sans route est guidé vers la bouche de la porte la plus proche (`nearestGateInsidePoint`, `outsideBailey`) ; tant qu'il est ainsi routé, il ne peut pas attaquer le Donjon à travers le mur. `isBaileyGateOpening` exige aussi que le corps soit du bon côté de la porte : le rayon opposé à chaque porte n'est plus un trou invisible dans le mur. L'entrée dans la fosse se termine vraiment dans l'ellipse (pas de saut latéral au coin du portail).
- **Code HTML dans les infobulles.** `updateBuildTip` sépare le texte échappé de l'action : l'icône de pièce reste du HTML fiable, les montants et libellés passent par `esc()`. Plus de balise `<span class="inline-coin">` affichée en texte lors d'une amélioration ou réparation.
- **Poternes et chemins.** Chaque zone a sa poterne dans l'enceinte, alignée sur l'axe donjon → zone (`zonePosterns` dans `src/data/bailey.ts`, source d'ancrage partagée `src/data/zone-anchors.ts`). `baileyGates` renvoie les 3 portes d'attaque puis les 2 poternes (clair ≥ 60 u) ; tours de porte, herses et torches suivent la liste. Deux chemins de terre fusionnés dans le maillage de la première route relient chaque poterne à la porte de son camp, sans draw call supplémentaire.
- **Vérification :** tests `lanes` (dernier tronçon), `assault` (60 ennemis bousculés devant la porte de droite entrent tous), `bailey` (poternes alignées, passage, bouche de porte), `bailey-passage`, `pit` (combo, brûlure, champion, cadence), `training` (tour éclair, plafond, tour lent), `i18n`, `build`, `sim:flow`, budget artistique et audit d'échelle.

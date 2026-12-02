# TODO — Refonte « comme les pubs Kingshot »

> **Passe B (courante).** Les sections T1-T9 ci-dessous décrivent la passe précédente et
> restent comme historique. La passe B fait foi : B1-B8.

## B1. Boucle addictive (priorité n°1)
- [x] `docs/AD_LOOP.md` : beat par beat, tableau d'écarts, corrections
- [x] `npm run sim:flow` : bot sans rendu, 10 min, timeline + résumé, bloquant en CI
- [x] 1er achat 2,8 s · 1re vague 6,5 s · 1er kill 12,4 s (cibles 8/15/25)
- [x] Événement positif toutes les 1,6 s max en vague (cible 2 s)
- [x] Achat abordable à ≤ 19,3 s sur 10 min (cible 20 s)
- [x] Escalade 3 / 6 / 12 / 25 / mini-boss + 40, horde de 80
- [x] Fauche : 80 ennemis en 20 s vers 5 min
- [x] Donjon 2 à ~2 min avec transformation
- [x] Révélation : 3 cercles maximum, un nouveau par achat
- [x] Cartes de niveau (pause 0,5 s, 3 choix, effet immédiat jusqu'au chapitre suivant)
- [x] Mini-bilan de 3 s et relance automatique
- [x] Fil lumineux permanent vers le cercle le moins cher abordable
- [ ] Capture `docs/screenshots/loop-cards.png` et `loop-hud.png` (passe B8)

## B2. Héros adulte, droit et bien assemblé
- [x] Cause racine : les os locaux du pack ne suivent pas l'axe du membre ;
  l'armure est calibrée sur l'os puis tournée (`rotation.z = PI/2`), l'épée est
  parentée à `lowerarm_r` avec son propre offset
- [x] Pack adulte Quaternius (1,81 m) remplaçant le chibi KayKit
- [x] Proportions : 6,07 têtes · verticalité 2,0° · pieds −0,18 · épée 6,99
- [x] 6,6 % de la hauteur d'écran (cible 6–7 %)
- [x] `tests/e2e/hero.spec.ts` écrit (seuils 5–8 têtes, 3°, pieds ±0,35, épée ≤ 8)
- [ ] `hero.spec.ts` exécuté : Playwright local bloqué (libglib manquant), seuls
  les jobs GitHub Actions peuvent le lancer
- [ ] `hero-sheet.png` régénéré avec l'armure finale (la planche actuelle montre
  l'ancienne cuirasse) — captures `hero-final5.png` à jour en attendant
- [x] Capture rapprochée `docs/screenshots/hero-final5.png`

## B3. Échelles cohérentes
- [x] `docs/SCALE.md` (1 héros = 1,0 H = 34,4 u)
- [x] Normalisation au chargement (`HEIGHT` / `FOOT` / `normalise`, étirement
  vertical + emprise plafonnée)
- [ ] Test automatique des boîtes englobantes (non écrit)
- [ ] Cercle = emprise vérifié pour les 31 parcelles (non mesuré)
- [x] Galerie `?debug=gallery&view=scale` + `docs/screenshots/scale-lineup.png`
- [x] Capture d'ensemble `docs/screenshots/map-overview.png`
- [ ] Donjon à 8–12 H (assumé à 5,5–7,1 H pour ne pas recouvrir les parcelles)

## B4. Enceinte autour du château et du village
- [x] Octogone (8 côtés) irrégulier autour du château et du village
- [ ] Fermes/mines volontairement dehors (non séparé : toutes les parcelles
  restent dans l'enceinte)
- [x] Croissance par niveau : rayon 0,60 → 0,71 × demi-carte, palissade →
  pierre → chemin de ronde (Donjon 7) + tours d'angle
- [x] Portes alignées aux quatre routes (rayon de la face, pas du cercle inscrit)
- [ ] Ennemis vers la porte/mur le plus proche et brèche locale (ils suivent
  encore la route de leur campement)
- [x] `docs/screenshots/enceinte-levels.png` (Donjon 1 vs 7)

## B5. Carte et routes
- [ ] Routes en splines densifiées : essayé (Catmull-Rom), **reverté** — les
  ennemis se bloquaient au 3e waypoint, la boucle B1 repassait au rouge
- [x] Tracé courbe existant (5 points par route) + portes recalées sur l'octogone
- [ ] Relief, rivière, pont, forêt, col (non ajoutés cette passe)
- [ ] 3 identités de route + composition ennemie dédiée (largeurs différentes
  seulement)
- [x] Ruban texturé + cailloux/herbe existants ; camp ennemi (tente, bannière,
  tonneau, caisse) à l'origine de chaque route
- [x] Écart latéral aléatoire existant, convergence vers les portes
- [ ] Tracé animé en préparation (le fil lumineux guide vers la parcelle, pas la route)
- [x] `docs/screenshots/map-overview.png`

## B6. Dégâts lisibles
- [ ] 4 états visuels de bâtiment (intact/abîmé/critique/ruine) — seul l'état
  ruine existe (`kitGhost`, reconstruction à moitié prix)
- [x] Barre de PV flottante pour les ennemis blessés (instanciée, ≤ 44)
- [ ] Barre de PV flottante pour les bâtiments
- [ ] Alerte + « ! » hors champ
- [ ] Réparation par villageois (la reconstruction est instantanée au clic)
- [x] Ruine « Reconstruire » à moitié prix
- [x] HUD « Bâtiments : x/y intacts »
- [ ] `docs/screenshots/damage-states.png` + test de différence

## B7. Le reste de la grille
- [ ] Foule par métier sur waypoints (désactivée : poses déformées)
- [ ] Animaux, fumées de cheminée, piles de ressources
- [x] Torches, bannières, feux de camp, villageois bakés existants
- [ ] Arbres/rochers harmonisés (encore deux styles)
- [ ] Normal map du sol branchée + densité en bordure

## B8. Validation et livraison
- [x] Grille 1-5 honnête + rapport final `docs/PASS_B_REPORT.md`
- [ ] Redéploiement même URL : push fait, build publié non confirmé (hash différent)
- [ ] CI verte : job `sim:flow` 600 s non attendu ; job live du déploiement précédent rouge
- [x] Rapport final (URL, preuves, captures, faiblesses, fichiers manuels)


Case cochée = **fait et vérifié** (test réel sur la version publiée + capture quand c'est visuel).
Détail des choix : [DESIGN.md](DESIGN.md). Preuves : [docs/screenshots/](docs/screenshots/).

## T1. Stabilité (le crash)
- [x] Entrées réelles testées sur https://fhilejean-net.github.io/Dernier-Rempart/ : ZQSD, WASD, flèches, glissement tactile
- [x] `window.onerror` + `unhandledrejection` + try/catch par tick + écran fatal avec « Recharger » (déjà en place, `__drLastError` vide après les tests)
- [x] 15 s clavier + joystick, zéro erreur console, déplacement réel, FPS — test `tests/e2e/live.spec.ts` sur la version publiée, Chromium + WebKit, mobile + bureau, dans GitHub Actions
- [x] 5+ minutes de déplacement continu clavier + tactile sans crash sur la version publiée

## T2. Construction et amélioration par cercle
- [x] Cercle rayon 54, bord net, pulsation, couleur selon l'état (or / rouge / vert / bleu)
- [x] Silhouette fantôme + nom + icône + coût (rouge si trop cher)
- [x] Immobilité 0,55 s puis anneau de progression et pièces qui volent
- [x] Pause en sortant, aucune pièce perdue, débit seulement à 100 %
- [x] Traverser en courant n'achète jamais ; sortir/revenir pour le palier suivant
- [x] Gros achats plus longs + vibration
- [x] Réglage « Confirmation d'achat »
- [x] Espacement des cercles, 1 seul au départ, puis ferme (vague 1), caserne (vague 2), reste au niveau du Donjon
- [x] Taper un bâtiment/cercle ouvre une fiche (jamais d'achat au tap)
- [x] Test sur la version publiée : course = 0 achat / 400 pièces ; immobilité = tour niveau 1 ; sortie/retour = niveau 2

## T3. Rythme des vagues
- [x] Vague 1 après la première construction ou 60 s
- [x] 1 seule direction vagues 1–5, 2e à la 6, 3e à la 16, 4e à la 21 (annonce + cor)
- [x] Vague 1 = 3 ennemis, courbe 5 / 8 / 15 / 40 à la vague 8 / 100+ au chapitre 2 (tests unitaires)
- [x] 60 s de préparation au départ, 38 s ensuite, bouton « Lancer la vague »
- [x] Héros KO 3 s (jamais mort), bâtiments réparés entre les vagues
- [x] Donjon **invulnérable** avant la vague 4 (plus de « 1 / 1200 »)
- [ ] Mesure chronométrée des 25 s d'approche de la vague 1 (données calculées, pas chronométrées à la main)
- [ ] Vague 1 tuée par le héros seul, sans construction (le test de soak a laissé le héros au coin de la carte)

## T4. Refonte graphique
- [x] Caméra 55°, FOV 35°, cadrage diorama (Donjon + cercle + roi) en portrait et paysage
- [x] Lumière chaude fixe, brouillard léger, vignette, palette saturée (cycle jour/nuit neutralisé)
- [x] Herbe procédurale propre, chemins de terre, props low-poly
- [x] Héros : roi chibi **à pied**, couronne dorée visible, cape rouge, épée, 8 paliers d'équipement (bottes)
- [x] Animations repos / marche / attaque / KO, poussière, ombre, anneau
- [x] **4 passes** de correction du héros avec captures sous 4 angles (`pass2-angle-*.png`, `pass4-*`)
- [x] Ennemis cartoon : grosse tête, petites jambes, yeux, couleurs distinctes
- [x] Poste de guet niveau 1 : vraie tour de pierre à toit rouge (plus un cabanon)
- [ ] Boss 3× avec couronne/cornes et barre de PV dédiés
- [ ] Modèles glTF CC0 de personnages + CREDITS (le décor utilise déjà des modèles CC0)
- [ ] 60 fps garantis sur mobile moyen de gamme avec 300 ennemis (mesure cloud non représentative)

## T5. Satisfaction et « juice »
- [x] Fauche : projection, hit-stop, tremblement, chiffres, particules, combo
- [x] Pièces : arc, rebond, aimantation, son qui monte, compteur
- [x] Construction : poussière, flash doré, changement de skin immédiat
- [x] Pluie de pièces et fanfare en fin de vague
- [x] Projectiles avec traînée, soldats avec lance et bouclier
- [x] Musique en couches (gong/luth → basse → tambours → cuivres) + cor de nouvelle route + mute
- [ ] Écoute critique du mix audio (non vérifiable dans le navigateur cloud sans son)

## T6. Les 3 premières minutes = la pub
- [x] Départ calme, un seul cercle visible dans l'axe du roi, pièces de départ suffisantes (75 pour 50)
- [x] Tutoriel sans mur de texte (pictos), flèche au sol vers le cercle
- [x] Ferme après la vague 1, caserne après la vague 2
- [ ] Chronologie exacte 0:05 / 1:00 / 2:30 / 3:00 de la pub (approximée par la progression, pas scénarisée à la seconde)
- [ ] Barre « prochain objectif » dédiée à 3:00

## T7. Qualité et livraison
- [x] Redéploiement sur la même URL GitHub Pages ; service worker avec prompt « nouvelle version »
- [x] Tests Playwright de la version publiée dans GitHub Actions (échec si crash ou erreur console)
- [x] Captures dans `docs/screenshots/` : héros 4 angles, cercle, tour, départ, soak
- [x] README, DESIGN.md, CREDITS.md, TODO.md à jour
- [x] Vérification finale sur l'URL publique au clavier et au tactile
- [ ] Captures « combat 100+ ennemis » et « bâtiment à 5 paliers » refaites dans cette passe

## Limites assumées de cette passe
- Le rendu est un diorama low-poly maison lisible et coloré, **pas encore au niveau de finesse d'une pub Kingshot**.
- Le combat à 100+ ennemis et les 5 paliers visuels n'ont pas été rejoués ici ; le HUD de boss a été vérifié en forçant la vague 10 (barre à 62 %).
- Le son n'a pas pu être écouté dans le navigateur cloud.

## T8. Sol, roi à pied, HUD et fluidité (passe du 30 novembre)
- [x] Sol repeint : une seule prairie peinte (dérive de teintes, touffes, fleurs), tuile de détail multipliée dans le shader, bord fondu dans le brouillard
- [x] Touffes d'herbe, fleurs, buissons et rochers instanciés (les GLB de buisson/herbe existaient mais n'étaient jamais placés)
- [x] Plateforme du Donjon aplatie (le héros n'a plus les jambes enterrées), pavage à UV corrects, anneau de terre battue teinté
- [x] Monture supprimée : roi à pied avec démarche, attaque, cape, couronne, bottes à 8 paliers ; portrait 2D mis à jour
- [x] Fantôme de bâtiment masqué quand le héros est dans le cercle (plus de tour translucide sur le roi)
- [x] HUD : barre d'objectif masquée quand elle est atteinte ou hors préparation, doublon label/carte supprimé, compétence verrouillée compacte
- [x] HUD ennemis : barre de boss fixe sous la barre du haut (nom + PV), barres de PV instanciées sur les ennemis blessés proches (44 max)
- [x] Fluidité : DPR plafonné sur mobile, ombres/bloom adaptés, buffers d'instances vides non réenvoyés, morts d'ennemis en O(n), écritures DOM mises en cache
- [x] Vérifié : `npm run build`, 22 tests, `check:i18n`, captures haute qualité regardées (prairie, roi, barre de boss, PV ennemis)
- [ ] Mesure FPS sur un téléphone réel (le navigateur cloud rend en logiciel : ~10 FPS non représentatifs)
- [ ] Écoute critique du mix audio (toujours impossible dans le navigateur cloud sans son)

## T9. Lumière, sol et démarche (2e passe du 30 novembre)
- [x] Exposition ACES 1,18 → 0,98, soleil 2,6 → 1,8–2,0, hémisphérique 1,15 → 0,68, ambiante 0,22 → 0,13, bloom 0,26 → 0,16 : fini le vert néon et les blancs brûlés
- [x] Décalques de sol sur une échelle de hauteurs explicite + `polygonOffset` (neige, place, rive, étang, lac, épaule, route, parvis) et plan proche de la caméra à 20 : le pavage de la cour ne clignote plus
- [x] Pavage du Donjon (1,16) et anneau de terre (1,08, rayon intérieur 114) séparés ; rampe du château et douve idem
- [x] Prairie 2048 px, dérives plus petites, brins resserrés ; grain de détail fin à deux échelles avec fondu à distance
- [x] Touffes d'herbe plus fines et plus sombres (720), fleurs réduites (26 groupes), fantômes de bâtiment à 0,17 d'opacité
- [x] Démarche du roi adoucie : cadence lissée, rebond 0,4 au lieu de 1,7, genoux, bras 0,30/0,18 ; attaque compacte ; cape effilée avec liseré doré qui laisse voir les bottes
- [x] Ennemis : rebond réduit de 2,5 à 1,1, ruée d'attaque et écrasement de coup atténués
- [x] Vérifié : `npx tsc --noEmit`, 22 tests, `npm run build`, `check:i18n`, captures `pass6-final.png` (bureau), `pass6-hero.png` (face) et `pass6-hero-back.png` (cape/dos) regardées en qualité haute, zéro erreur de shader
- [ ] Mesure FPS sur téléphone réel et écoute audio (non disponibles dans le navigateur cloud)

## T10. Jouabilité, butin et décor vivant (1er décembre 2026)
- [x] Esquive universelle : Maj, double-tap ou bouton HUD « Esquive » ; 1,35 s de recharge, 0,28 s d'invincibilité, poussière et onde de choc
- [x] Le dash de charge reste offensif : les dégâts de contact sont séparés (`dashHit`) et une esquive ne blesse plus les ennemis traversés
- [x] Combo rémunérateur : +1 % de butin par kill au-delà de 4, plafonné à +50 %, affiché dans le HUD ; palier de 25 kills = tas de pièces bonus
- [x] Frappe qui pousse : knockback 64 (34 tank, 18 boss) ; aggro des ennemis sur le héros 78 → 118
- [x] Inertie courte du roi : accélération 17/s, arrêt 13/s (réactif sans glisser)
- [x] Tissus animés par shader : bannières, tentes, auvents, cape et étendards flottent avec un seul uniforme partagé, sans draw call supplémentaire
- [x] Bâtiments : colombages, débords de toit, fenêtres à volets et cibles d'entraînement lisibles (ferme, taverne, marché, forge, caserne)
- [x] Ennemis : ombre de contact instanciée sous chaque combattant + écharpe de clan dans la couleur d'accent
- [x] Ciel en dégradé, poussière dorée en shader (coupée sous 0,7 de qualité), fenêtres et feux qui respirent
- [x] Prairie plus claire et saturée, exposition 0,96, soleil 1,95, hémisphérique 0,66
- [x] Ombres de nuages testées puis retirées : elles produisaient des rectangles visibles sur la pelouse et coûtaient du fill rate
- [x] Vérifié : `npx tsc --noEmit`, 22 tests, `npm run build`, `check:i18n` (302 clés), captures `pass7-final.png` (1440×900) et `pass7-fight.png` (mobile, combo ×24) regardées, zéro erreur de shader, esquive testée au clavier (recharge 1,18 s après 0,25 s)
- [x] Test live « Entrées réelles » : les deux attentes de construction sondent l'état (25 s) au lieu d'un délai fixe, car le rendu logiciel CI (~10 FPS) fait tourner le jeu au ralenti (dt plafonné à 50 ms) et 4,5 s ne suffisaient plus
- [ ] FPS sur téléphone réel, écoute du mix audio et scintillement filmé : toujours non mesurables dans le navigateur cloud

## T11. Cour, fort et frénésie (2e passe du 1er décembre 2026)
- [x] **La cour ne mange plus l'écran** : le pavage du Donjon passe de 113 à 66 unités de rayon et l'anneau de terre de 114–131 à 67–80. L'ancien disque brun de 262 unités de large couvrait un tiers de l'image ; la prairie revient autour du fort.
- [x] **Donjon niveau 1 reconstruit** : tour carrée à pans de bois (30 × 56) sur socle de pierre, toit d'ardoise bleue à deux pignons croisés avec faîtage doré, balcon crénelé, trois fenêtres à volets, cheminée et bannière. L'ancien fût rond à chapeau conique ressemblait à un champignon.
- [x] Toits du hall et du Donjon en ardoise bleue dédiée (le `tileBlue` texturé rendait noir à 55°) ; palissade éclaircie en chêne chaud.
- [x] **Cour vivante** : puits à toit de chaume, charrette, tonneaux et caisses dans l'enceinte.
- [x] **Chemins de camp** : les quatre portes du fort rejoignent les quatre portes de la palissade par des routes de terre plus étroites, avec épaulement et ondulation.
- [x] **Végétation dans la baille** : les props étaient exclus dans un rayon de `0,36 × taille + 38` (477 unités), soit toute la baille. Ils évitent maintenant les 31 emplacements de construction calculés comme dans `initSlots`, le rayon du fort (104) et les routes : buissons 78 → 104, touffes d'herbe 720 → 1150, fleurs 26 → 54 groupes, arbres rapprochés à 190–230.
- [x] **Herbe plus vivante** : deux motifs basse fréquence ajoutés au shader du pré (±12 % de teinte et une touche chaude). Aucun échantillon de texture ni draw call supplémentaire. Piège corrigé : `patch` est un mot réservé GLSL ES, le premier jet cassait tout le shader (herbe blanche).
- [x] **Frénésie de combo** : à 25, 50, 75… kills, 8 s de +45 % de cadence et +18 % de vitesse, aura dorée sous le roi, onde de choc, fanfare et badge « FRÉNÉSIE 8s » dans le HUD. Le combo change désormais la façon de combattre, pas seulement le butin.
- [x] Couronne du roi agrandie (bandeau 12,5, cinq pointes de 10,5, perles bleues, rubis) pour rester lisible à la caméra de jeu.
- [x] Exposition 0,96 → 1,0, hémisphérique 0,66 → 0,72, ambiante 0,12 → 0,15 : les faces à l'ombre du fort ne sont plus noires.
- [x] Vérifié : `npx tsc --noEmit`, `npm test` (22/22), `npm run build`, `check:i18n` (302 clés), **zéro programme shader invalide** (`renderer.info.programs`), captures `pass8-final.png` et `pass8-frenzy.png` regardées, déclenchement de la frénésie vérifié en direct (combo 24 → kill → combo 25, `frenzy = 8`).
- [ ] FPS sur téléphone réel : le navigateur cloud rend en logiciel (~10 FPS non représentatifs) ; le coût ajouté est de ~10 draw calls (routes, végétation instanciée) et de deux sinus par pixel de sol, sans nouvelle ombre.
- [ ] Écoute du mix audio et scintillement filmé : toujours hors de portée ici.

## T12. Direction artistique « pub » (3e passe du 1er décembre 2026)
- [x] **Prairie menthe** : palette `#4fc985` / `#79e0aa`, brouillard repoussé de 600–2 400 à 1 800–4 200 (le champ reste saturé jusqu'aux collines), exposition 1,06, soleil 1,82–2,1, hémisphérique 0,86, vignette 0,12. Le vert olive terne devient le vert franc des pubs.
- [x] **Chemins crème** : les routes quittent le pavé gris pour un sable clair `#f4e2ba` avec épaulement `#e0cba2`. C'est le contraste crème/menthe qui donne l'impression de propreté.
- [x] **Palissades chunky** : poteaux ronds espacés (24–30 de haut) avec deux lisses et chapeaux ronds, au lieu du mur plein de 42 à pieux pointus. On voit l'herbe entre les pieux, comme dans la pub Kingshot.
- [x] **Bois clair texturé** : `innerWood` / `innerDark` / `innerThatch` sont des clones teintés des matériaux existants, pas des aplats : le grain et les normales restent, le brun chocolat devient un chêne chaud.
- [x] **Cour crème** : le pavage clonait une texture presque noire, il restait donc brun malgré la teinte. Matériau plat sable `#e7d3a8`, anneau `#d4bb8f`, socles de bâtiments `#dcc79c` au lieu de la terre brune.
- [x] **Chantier façon pub** : anneau blanc en pointillés (texture canvas, un mesh par plot) + prix blanc de 24 px avec pièce dorée + nom en pastille, au lieu de l'anneau jaune et de la plaque brune.
- [x] **Flèche de vague** bleu vif à liseré blanc, au lieu du badge brun.
- [x] **Villageois** : 14 chibi instanciés (corps bleu, bras, jambes, tête, chapeau de paille) regroupés aux quatre portes, balancement et échelles variées. Un seul draw call, aucune logique de jeu.
- [x] **Caméra resserrée** : largeur cible 620 → 534 (portrait 430 → 372), hauteur 460 → 412, inclinaison 55° → 52°.
- [x] **Finition** : ombres adoucies (`shadow.intensity = 0,72`), mottle du sol ±12 % → ±5,5 %, arbres éclaircis, trois rangées de bardeaux par pan du toit du Donjon, chaume du portail réchauffé.
- [x] Vérifié : `npx tsc --noEmit`, `npm test` (22/22), `npm run build` (`index-DtyGr6My.js`), `check:i18n` (302 clés), **zéro programme shader invalide**, captures `pass9-portrait.png`, `pass9-desktop.png` et gros plans (clôture, chantier, villageois) regardés.
- [ ] FPS sur téléphone réel, audio et scintillement filmé : toujours non mesurables ici. Coût : +1 mesh instancié et son ombre, quelques dizaines de boîtes fusionnées, une texture 256 px, aucun post-traitement.
- [ ] Contours épais des pubs non implémentés : un inverted hull doublerait les draw calls des bâtiments, un Sobel plein écran mangerait le budget 60 fps des téléphones.

## T13. Densité du camp, bulles et pièces (4e passe du 1er décembre 2026)
- [x] **Décor de camp** : 7 piles de rondins (3 + 2), 9 caisses, 7 tonneaux, 6 souches et 8 segments de clôture avec fanions rouges, placés en anneau (r 108–205) autour du fort. Le placement réutilise `distanceToLanes`, les routes de camp et l'exclusion des 31 emplacements : rien ne pousse sur une route ni dans un cercle.
- [x] **Densité douce** : buissons 104 → 126, touffes 260 → 310, rochers 44 → 54, arbres 30 → 38 (chapitre 1). Tout est instancié, aucun draw call par objet.
- [x] **Bulles de villageois** : 6 bulles DOM blanches avec queue, 2–3 visibles toutes les 2,4–4,2 s pendant 2,6–4 s, projetées au-dessus d'un villageois. Piège corrigé : 🪙 et ⚒️ s'affichaient en pastille grise sur la police du navigateur, remplacés par des emoji universels ; deux bulles pouvaient aussi choisir le même villageois et se superposer.
- [x] **Pièces** : rayon 3,2 → 4,4, épaisseur 1,1 → 1,5, or plus clair (`#ffd35c`) et émissif plus fort. Vérifié en poussant 14 pièces dans le jeu : le compteur passe de 1,02 K à 1,09 K, donc elles sont bien rendues puis ramassées.
- [x] **Vignette supprimée** : sur le vert menthe, son dégradé 8 bits sortait en **bande brune horizontale** au niveau du HUD. Preuve par test : HUD visible + vignette cachée = bande absente ; tout le reste affiché.
- [x] **Lumière plus douce** : hémisphérique 0,84–0,9, ambiante 0,21, `shadow.intensity` 0,64 : les ombres du Donjon ne sont plus des taches noires.
- [x] **Caméra** : largeur cible portrait 372 → 352, bureau 482 → 458, pour des silhouettes plus grosses, proches des pubs.
- [x] Vérifié : `npx tsc --noEmit`, `npm test` (22/22), `npm run build`, `check:i18n` (302 clés), zéro programme shader invalide, captures `pass10-portrait.png` et `pass10-desktop.png` regardées, bulles comptées (6 créées, 2 visibles), bande brune éliminée.
- [ ] FPS téléphone réel, audio et scintillement filmé : toujours non mesurables ici. Coût : 3–4 draw calls fusionnés pour le décor, 6 nœuds DOM, une texture canvas de plot et un mesh instancié de villageois.

## T14. Échelle du roi et palette adulte (5e passe du 1er décembre 2026)
- [x] **Roi à l'échelle** : le rig faisait 1,65× la taille d'un pillard (69 unités contre 42). `visual.scale` 1,05 → 0,74 le ramène à 47 unités, une tête au-dessus d'un pillard ; le socle (`baseY`) suit de 1,12 à 0,79 pour garder les pieds sur le pavé, et l'anneau de sélection (18–23), l'arc d'attaque (échelle 0,68) et l'aura de frénésie (0,72) sont réduits d'autant.
- [x] **Palette profonde** : prairie `#4fc985` → `#3f8a63` (brins `#56a075`, sec `#86996a`), fleurs désaturées et presque deux fois moins nombreuses, bord du champ assombri (alpha 0,16 → 0,24).
- [x] **Lumière** : exposition 1,06 → 0,93, soleil 1,82 → 1,46–1,56 et couleur quasi neutre (saturation HSL 0,60 → 0,22), hémisphérique 0,84 → 0,62 (ciel froid, sol `#6d8560`), ambiante 0,21 → 0,15, remplissage 0,42 → 0,30.
- [x] **Ciel et brume** : ciel `#3fb3d6`/`#e9f8e8` → `#5d8b9c`/`#d2dccf`, halo solaire 0,26 → 0,14, brume `#d9f0e2` → `#c2d0c2`, fond `#8fa79b`.
- [x] **Pierre et bois** : routes crème `#f4e2ba` → sable `#d2c1a0`, terre `#b6a07a`, socles de bâtiment `#c2b085`, cour `#cbba96`, anneau `#b4a17b` ; collines `#83c996`/`#a6dbac` → `#4d7658`/`#6e9379`.
- [x] **Villageois adultes** : échelle 0,64 → 1,25–1,43 (ils faisaient hauteur de genou face à la palissade), rayon 92–120 → 124–168 pour sortir de la cour du Donjon, et écartement ×0,13 → ×0,24 pour flanquer la route au lieu de bloquer le passage ; bulles projetées à 30 → 36.
- [x] **Détails** : pièces `#e8b64a` et émission 0,38, poussière dorée plus rare et plus neutre, anneau du roi `#dcb56a` à 0,50.
- [x] Vérifié : `npx tsc --noEmit`, `npm test` (22/22), `npm run build`, `check:i18n`, captures `pass11-portrait.png`, `pass11-desktop.png` (1280×720) et `pass11-fight.png` (roi contre pillards) regardées.
- [ ] FPS téléphone réel, audio et scintillement filmé : toujours non mesurables ici. Aucun coût ajouté : mêmes meshes, mêmes lumières, aucune ombre supplémentaire.

## T15. Vrais assets, palette mesurée et budgets (2 décembre 2026)

Passes A0–A8 demandées par le client. Rapport honnête :
[`docs/ART_REVIEW.md`](docs/ART_REVIEW.md).

### A0 — fiche de style
- [x] `docs/ART_BIBLE.md` : cadrage, échelles, k-means, ombres, listes
  « à reproduire / à ne pas reproduire »
- [x] `scripts/measure-art.mjs` + `docs/art/measurements.json`
- [x] `docs/art/montage.png` régénéré avec la capture pass22
- [x] Mesures de la passe : L 0,370 · S 0,327 · herbe H 103° S 0,36 V 0,39

### A1 — vrais assets 3D
- [x] KayKit Medieval Hexagon (kit unique, atlas 1K, meshopt) :
  château, tours, murailles, maisons, tentes, barils, caisses, clôtures,
  arbres, rochers, bannières
- [x] KayKit Adventurers + Skeletons, Quaternius Wolf
- [x] `scripts/build-assets.mjs` reproductible, `public/models/kaykit/` 2,26 Mo
- [x] Licences dans CREDITS.md (CC0 / OFL)
- [x] Donjon : 10 paliers par échelle + tours + murailles + porte + bannières
- [ ] Arbres/rochers encore Kenney (deuxième style)

### A2 — héros et ennemis
- [x] Chevalier à pied casqué (visage cartoon masqué), cape sombre, épée
- [x] 20 types d'ennemis mappés sur 4 corps + loup, teintes par archétype
- [x] 40 skinned max + foule instanciée par pose bakée
- [x] Clips repos / marche / course / attaque / mort / KO
- [ ] Proportions adultes : le pack reste trapu (heaume ~3,5 têtes)
- [ ] Araignées/dragons mappés sur le loup, à remplacer par de vrais modèles

### A3 — monde et lumière
- [x] Sol PBR 3 textures + splat map + routes texturées (herbe H 103°)
- [x] Golden hour basse, ombres longues, contre-jour froid, brouillard chaud
- [x] Une seule ombre (soleil), 4 torches ponctuelles au crépuscule
- [x] Dithering, tone mapping ACES, étalonnage canvas fixe
- [ ] Normale/rugosité du sol non branchées (feuilles absentes)
- [ ] Profondeur de champ et collines de fond

### A4 — camp vivant (partiel)
- [x] 3 tentes, puits, clôtures, barils, caisses, charrette autour du Donjon
- [x] Torches, bannières, feux de camp (scenery), anneau et flèche d'objectif
- [ ] Villageois par métier : pose bakée déformée → foule désactivée
- [ ] Fumée de cheminée, animaux, piles de ressources qui grossissent

### A5 — UI sobre
- [x] Bois / cuir / parchemin / or mat, Cinzel OFL embarquée
- [x] 43 icônes SVG, emoji retirés de `ui.ts` / `panels.ts`
- [x] Plots lisibles : pointillés blancs, prix, nom, état
- [ ] Portraits de HUD encore illustratifs (à remplacer par des bustes SVG)

### A6 — fun (déjà en place, non rejoué ici)
- [x] Esquive, frénésie, combo, hit-stop, knockback, poussière/étincelles
- [ ] Rejouer 15 minutes et corriger les moments ennuyeux (non fait cette passe)

### A7 — performance
- [x] `__drMeasure()` scène seule + overlay `?debug=1` avec FPS/calls/tris
- [x] Test `tests/e2e/art-budget.spec.ts` : ≤ 150 calls, ≤ 300 k tris,
  palette et poids `dist/` ≤ 12 Mo ; branché dans GitHub Actions
- [x] Mesuré : **86 calls · 177 957 tris · 38 textures · dist 6,7 Mo**
- [ ] FPS téléphone réel (rendu cloud logiciel non représentatif)

### A8 — validation
- [x] Captures portrait 390 × 844 et bureau 1280 × 720 (pass22)
- [x] Montage avec les deux références
- [x] Grille 1–5 honnête (moyenne 3,1 ; 3 critères sous 4)
- [x] README, CREDITS, ART_BIBLE, ART_REVIEW, TODO à jour
- [ ] Redéploiement + CI verte : déclenchés par le push, à vérifier ensuite

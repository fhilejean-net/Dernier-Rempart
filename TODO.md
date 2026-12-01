# TODO — Refonte « comme les pubs Kingshot »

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

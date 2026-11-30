# TODO — Refonte « comme les pubs Kingshot »

Case cochée = livré **et** vérifié sur la version déployée (test réel + capture).
Le détail des choix est dans [DESIGN.md](DESIGN.md).

## T1. Stabilité (le crash)
- [ ] Reproduire les entrées réelles (ZQSD, WASD, flèches, souris, tactile) sur la version publique
- [ ] `window.onerror` + `unhandledrejection` + try/catch par tick + écran d'erreur avec « Recharger »
- [ ] Test Playwright 15 s clavier + joystick, 0 erreur console, déplacement réel, FPS — Chromium/WebKit, mobile/bureau, dans GitHub Actions
- [ ] Test 5 minutes de déplacement sans crash

## T2. Construction et amélioration par cercle
- [x] Cercle large, net, pulsation, couleur selon l'état (or / rouge / vert / bleu)
- [x] Silhouette fantôme + nom + icône + coût (rouge si trop cher)
- [x] Immobilité ~0,5 s puis anneau de progression et pièces qui volent
- [x] Pause en sortant, aucune pièce perdue, achat seulement à 100 %
- [x] Traverser en courant n'achète jamais ; sortir/revenir pour le palier suivant
- [x] Gros achats plus longs + vibration
- [x] Réglage « Confirmation d'achat »
- [x] Espacement des cercles, 3 cercles au début puis déblocage progressif
- [x] Taper un bâtiment/cercle ouvre une fiche (jamais d'achat au tap)
- [ ] Test automatisé traversée / immobilité / palier suivant sur la version publique

## T3. Rythme des vagues
- [x] Vague 1 après la première construction ou 60 s
- [x] 1 seule direction vagues 1–5, 2e à la 6, 3e à la 16, 4e au chapitre 3
- [x] Vague 1 = 3 ennemis lents (≤ 40 % de la vitesse du héros), ≥ 25 s de trajet
- [x] Courbe 3 / 5 / 8 / 15 / mini-horde 40 à la vague 8 / 100+ au chapitre 2
- [x] Vague 1 tuable par le héros seul, sans construction
- [x] 60 s de préparation au début, 30–40 s ensuite, bouton « Lancer la vague »
- [x] Héros jamais mort (KO 3 s), bâtiments réparés entre les vagues, Donjon protégé avant la vague 4

## T4. Refonte graphique
- [x] Caméra ~55°, FOV 35°, plus proche, suit le héros
- [x] Lumière chaude, brouillard léger, vignette douce, palette saturée
- [ ] Diorama, herbe en patches, chemin de terre, props low-poly
- [x] Héros : petit roi chibi à cheval, couronne, cape rouge, épée, 8 paliers d'équipement
- [x] Animations repos / galop / attaque / KO, poussière, ombre, anneau
- [ ] 3 passes de critique du héros sur captures 4 angles
- [x] Ennemis cartoon : grosse tête, petites jambes, yeux expressifs, couleurs distinctes
- [ ] Boss 3×, couronne/cornes, barre de PV
- [ ] Modèles glTF CC0 si utiles + CREDITS.md
- [ ] 60 fps mobile avec 300 ennemis, qualité auto

## T5. Satisfaction et « juice »
- [x] Fauche : projection, hit-stop, tremblement, chiffres, particules, combo
- [x] Pièces : arc, rebond, aimantation, son qui monte, compteur
- [x] Construction : poussière, flash doré, « Niveau 2 ! », changement de skin immédiat
- [ ] Projectiles avec traînée, impacts, soldats en file
- [ ] Fin de vague : pluie de pièces et fanfare ; changement de saison
- [ ] Musique en couches + cor de vague + mute

## T6. Les 3 premières minutes = la pub
- [x] Départ calme, 3 cercles, pièces de départ suffisantes, flèche au sol
- [ ] Premier achat à 10 pièces, tour fantôme
- [ ] 2e cercle à 1:00, palier 2 à 1:30, vague 2 à 2:00, caserne à 2:30
- [ ] Barre « prochain objectif » à 3:00

## T7. Qualité et livraison
- [ ] Redéploiement GitHub Pages + service worker « nouvelle version »
- [ ] Playwright dans GitHub Actions, échec si crash ou erreur console
- [ ] Captures dans docs/screenshots/ (héros, bâtiment 5 paliers, cercle, combat 100+, mobile/bureau)
- [ ] README, DESIGN.md, CREDITS.md, TODO.md à jour
- [ ] Vérification finale sur l'URL publique (clavier + tactile)

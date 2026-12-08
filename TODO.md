# TODO — lot du 8 décembre 2026 (90 min)

Départ 07:17:38Z, échéance 08:47:38Z. `[x]` fait et poussé, `[~]` partiel, `[ ]` reporté.

## Lot 1 — mobile et accroche

- [x] Job téléphone rouge : cause trouvée (`chromium-mobile-full` exécutait la spec de stabilité,
      dont les seuils sont des pixels dessinés à 1280×720 : 82 290 pixels utiles sur 390×844 au lieu
      des 100 000 exigés). La spec reste au bureau Chromium/WebKit, le téléphone garde chargement,
      vague et entrées réelles, et devient **bloquant** (`deploy` dépend de `mobile`).
- [x] CI bloquante ramenée sous 10 min : l'échelle (10,25 min) et les paliers (3,47 min) passent dans
      `.github/workflows/nightly.yml`, avec le bot 3 h, les baselines visuelles et les entrées longues.
      Les 5 tests de stabilité sont une seule exécution. **Aucun seuil baissé.**
- [x] Premier kill : 23,5 s avec appui après le premier achat, 44,8 s sans appui (vague auto à 30 s).
      La bague d'apparition ne bouge pas, les 3 bandits de la vague 1 chargent (`openingPace` 2,9).
      Portes bloquantes dans `sim:flow` pour les deux cas. Les vagues 2+ gardent ≥ 25 s de marche.
      **Écart assumé** : la vague 1 reste ~9 s hors champ au lieu de 25 s (exigence d'accroche).
- [x] Pièces près du héros (3,6 s sans pièce mesuré) et cercle de la prochaine construction
      (guide + anneau) : déjà présents, mesurés par le bot.

## Lot 2 — visible et utile

- [x] États de dégâts : 4 états distincts, barre de PV seulement si abîmé, alerte « ! » au bord,
      réparation visible par les villageois, ruine à moitié prix — déjà en place (C2/C5),
      `tests/e2e/damage.spec.ts` reste la preuve.
- [x] Anneau de portée de toutes les défenses + anneau pointillé du palier suivant avec « 12 → 15 ».
      La caserne montre ses 460 u (constante partagée avec `updateSoldiers`). 5 tests unitaires.
- [x] Pause : `tests/e2e/robustness.spec.ts` — 5 s réelles figées en pleine vague, menu et décompte
      de 3 s ; captures dans `test-results/` (artefact CI).
- [ ] Villageois au travail, pièces mécaniques P4+, écran titre : non vérifiés cette session
      (présents dans le code d'après les passes précédentes, pas de preuve regardée ici).

## Lot 3 — non commencé

- [ ] Gaucher/droitier, tailles de texte, daltonien.
- [ ] Mini-carte repliable.
- [ ] Bot 3 h / 3 profils, correction du filet de sécurité à 21 vagues (job nocturne prêt).
- [ ] Partie jouée en vidéo + planche de 12 images.

## Hygiène

- [x] `docs/screenshots` : 139 Mo / 222 PNG → 6 PNG de preuve (~10 Mo avec les webp d'art).
      Les captures de preuve vivent désormais dans les artefacts CI (`docs/screenshots/README.md`).

## Notes

- La CI bloquante : checks (tsc, unités, i18n, build, poids, budget de rendu) → e2e bureau,
  WebKit, téléphone, entrées 15 s, sim:flow → publication → version en ligne.
- Déplacé en nocturne, sans bloquer : échelle (6 viewports), paliers, baselines visuelles,
  bot d'équilibrage 3 h, scénarios d'entrées longues WebKit/téléphone.

## État à la fin du lot (08:47Z)

- [x] Téléphone bloquant : **vert** et bloquant sur `9a26d23` en ligne.
- [x] WebKit complet **vert** avec la spec de stabilité fusionnée (une seule exécution).
- [x] Pause : test vert en local (53 s), décompte de 3 s réelles visible, deux captures dans l'artefact.
- [x] Villageois au travail et pièces mécaniques P4+ animées : faits et testés (voir plus haut).
- [ ] Écran titre (logo, Continuer / Nouvelle partie + confirmation / Réglages / Crédits, fond animé,
      barre de chargement réelle) : **non commencé**. Il touche au démarrage que tous les e2e attendent ;
      à faire dans un lot dédié, avec les tests de démarrage adaptés.
- [ ] Lot 3 entier (accessibilité, mini-carte, bot 3 h, partie filmée).
- Note police : dans la VM cloud, les trois @font-face passent en `error` alors que les .ttf
  se chargent en 200 et se décodent via FontFace. Les captures de cette VM n'affichent donc aucun
  texte. À reproduire sur une machine réelle avant de conclure à un bug de production.
- [x] Villageois au travail : 14 villageois instanciés (1 draw call), quatre métiers (bûcheron ouest,
      fermier est, mineur sud, forgeron nord), boucles de waypoints fermées et pause au poste avec
      l'outil qui monte et descend. `test/villagers.test.ts` (5 tests) : rôles, boucles sur le terrain,
      déplacement réel sur 2 s, posture de travail.
- [x] Pièces mécaniques P4+ animées : cabestan séparé du mesh fusionné (1 draw call), rotation réelle
      dans le renderer. `test/gears.test.ts` (4 tests) retrouve l'instance via `userData.animated`,
      vérifie qu'elle n'est pas fusionnée et tourne de ~1,8 rad en 2 s. Budget de rendu inchangé au
      palier testé (P4+ seulement).

## Lot du 8 décembre, 2e passe

- [x] A1 dégâts : l'enceinte (mur, porte, tours) a 4 états **de géométrie** (tours tombées, porte
      abaissée, bannières disparues, décombres) et non une teinte ; les bâtiments critiques/ruines
      fument et brûlent en particules mutualisées. Test `test/damage-state.test.ts` (seuils 75/40/0),
      galerie 12 cellules déjà testée, planche de contact dans l'artefact CI. Barre de PV conditionnelle,
      alerte « ! », réparation visible, ruine à moitié prix et « Bâtiments : x/y intacts » existaient déjà.

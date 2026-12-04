# TODO — passes F0 → F13 + G (retours joueur)

> Règle : une case n'est cochée que si le code **et** la preuve (test, mesure
> ou capture regardée) sont dans le dépôt. `[~]` = implémenté, preuve
> incomplète ou cible en échec. Rien n'est coché sur la foi d'un ancien run.

## F0. Preuves et portes
- [x] `version.json` et liens CI vérifiés après chaque push (`scripts/verify-live.mjs`).
- [~] CI : tests, build, poids, échelle, paliers, e2e. Les nouveaux e2e
  robustesse (G1/G8) sont écrits mais pas encore branchés dans le workflow.
- [x] Baselines visuelles : 6 états × 3 viewports, comparaison 640 px,
  tolérance 3 % de pixels, `npm run baselines:update` /
  `npm run visuals`. 18 fichiers régénérés sur le build G, **18/18 vertes**
  (4 décembre 2026).
- [ ] Gates `visuals`, `balance:check`, `normalize:audio` dans la CI :
  `balance:check` échoue encore 2 cibles (voir G7), donc il n'est pas
  branché en bloquant.

## F1. Le jeu montre ce qu'il promet
- [x] **F1a** 6 exercices autoriaux distincts (`training-poses.ts`), appliqués
  après le mixer sur les os du héros, 12 poses testées par exercice
  (`test/training-poses.test.ts`, 5 tests). Planche `training-anim.png`
  regardée : les 6 poses sont lisibles et différentes.
- [x] **F1b** Fosse : aucun décor haut dans 1,5× l'arène, caméra resserrée
  (zoom 0,92). `fosse-niveaux.png` regardée : 6 ennemis, hauteur écran
  **5,7–5,8 %** (cible ≥ 4 %) aux niveaux 1, 3 et 5.
- [x] **F1c** `chatelets-ponts.png` regardée : châtelet et pont intacts puis
  endommagés (pierre assombrie, planches cassées, débris). Caméra de scène
  réelle, pas de studio.
- [~] **F1d** `pause-menu.png` et `pause-countdown.png` regardées et lisibles.
  Le test e2e « monde figé 5 s pendant la pause » n'est pas encore écrit.
- [~] **F1e** Flood-fill 2 H : `test/corridors.test.ts` vert, chaque cercle
  relié au Donjon et aux portes, ≥ 45 % de surface libre au Donjon 10.
  Placement corrigé, bâtiments jamais déplacés pour faire passer le test.
- [~] **F1f** Quatre états de dégâts + barre PV + ruine à moitié prix + réparation
  par les villageois : galerie `damage-states.png` et e2e `damage.spec.ts`.
  L'alerte « bâtiment attaqué hors champ » et les villageois au travail
  instanciés ne sont pas ajoutés.

## F2. Flux de partie
- [ ] **F2.1** Pièces mécaniques animées P4+ : le nœud `building_watermill_wheel_blue`
  n'est pas retrouvé dans le village construit ; animation non livrée.
- [~] **F2.2** Le Donjon reste dans l'axe de la porte des paliers ; pas de
  capture dédiée cette passe.
- [x] **F2.3** Premier compte à rebours de 30 s avec « Lancer maintenant »,
  jamais ensuite (`prepLeft = min(…, 30)`, `test/prep.test.ts` vert).
- [x] **F2.4** `sim:flow` vérifie la préparation initiale de 30 s et tape
  « Lancer maintenant ». Run déterministe du 4 décembre : **TOUT PASSE**
  (événement positif 0,9 s, achat abordable 43,6 s, premier kill 26,3 s).
  La cible souple « achat abordable ≤ 20 s » reste à 43,6 s (G7).

## G1 → G10
- [x] **G1** Silhouette X-ray : un InstancedMesh (1 draw call), raycast réel
  contre remparts, Donjon et groupes de bâtiments ; le héros, les boss et les
  élites sont contourés dès qu'ils sont masqués, les combattants ordinaires
  seulement près d'un bâtiment. Audit 20 positions exposé
  (`__drVisibilityAudit`), e2e `robustness.spec.ts` (seuil 90 %) écrit.
  La végétation n'est pas encore dans les occluders du raycast.
- [~] **G2** Sursaut de caméra de 3 s après une amélioration du Donjon,
  sautable au premier tap (`playDonjonCinematic`/`skipCinematic`). Le récap de
  chapitre de 4 s et la séquence d'ouverture complète manquent.
- [~] **G3** Boss : 3 phases (66 %/33 %), renforts une fois par phase,
  telegraphs sol/cône de 0,8 s réellement esquivables, vulnérabilité 2,2 s
  (+50 % de dégâts), relique garantie. Tests `test/boss.test.ts` (6). Le TTK
  60–120 s n'est pas mesuré et l'intro ≤ 2 s n'est pas ajoutée.
- [ ] **G4** Non fait.
- [ ] **G5** Non fait.
- [ ] **G6** Non fait.
- [~] **G7** `balance-bot` 3 profils, `docs/BALANCE.md`, cibles CI. Résultats :
  fosse 2,6 % (≤ 35 %), Donjon 2 en 5,2 min, Donjon 5 en 42 min,
  **Donjon 10 non atteint en 12 h**, **série max 153 défaites (vague 40)**.
  Filet +25 % après 3 défaites présent mais insuffisant. Gate non branché.
- [~] **G8** Perte de contexte WebGL : pause + message + reprise, e2e écrit.
  Économie d'énergie automatique (batterie ≤ 20 % non branchée, onglet
  caché) : politique pure testée (`test/power.test.ts`), pixel ratio 0,72.
  Les e2e CPU ×4 et fuite mémoire ne sont pas faits.
- [x] **G9** Bus musique/sfx/ambiance persistés, gain spatial, pause à
  l'onglet caché, `docs/audio-loudness.json`, 13 tests audio. La mesure de
  loudness ffmpeg n'a pas pu tourner (ffmpeg absent).
- [ ] **G10** Non fait.

## Passe G — retours joueur (4 décembre 2026)
- [x] **G-Murs** L'enceinte ne se traverse plus. Une seule fonction pure,
  `baileyWallRadius()` (`src/data/bailey.ts`), donne le tracé exact du rempart
  au rendu et à la simulation ; le héros (rayon 12) et les ennemis (0,65 ×
  leur rayon) sont repoussés, seules les portes laissent passer. 5 tests
  d'enceinte + anti-tunneling (`test/bailey.test.ts`). La palissade de la fosse
  a son propre portique partagé (`src/data/pit.ts`, ±8,5 u de centre, bord du
  corps à 21,5 u) et le test vérifie que les six combattants passent dedans.
- [x] **G-Portée** Cercle d'attaque de la tour affiché quand le héros est dans
  son cercle : `src/game/defense-range.ts`, anneau doré au vrai
  `buildingStats(...).range`, 4 tests ; capture `g-defense-range.png`
  regardée (anneau centré sur la tour).
- [x] **G-Pièces** Le terrain d'entraînement est un hall de pierre dont chaque
  salle est gagnée en nettoyant une manche de fosse (max 4) ; une amélioration
  exige une salle. `test/training-rooms.test.ts` (5), capture
  `g-training-rooms.png` regardée (hall + deux chambres à 3 pièces).
- [x] **G-Spawn** Les ennemis naissent derrière le camp de rassemblement, dans
  deux volutes de brume, et grandissent de 0,05 à 1 en 0,8 s ; les combattants
  de fosse entrent par la porte +Z. `spawnT` + test.
- [x] **G-Rivière** La rivière rejoint les deux bords de la carte, avec étangs
  de source et roseaux ; le pont est sur l'axe radial de la porte, les routes
  sont coupées des deux côtés. Captures `g-river.png` regardées.
- [x] **G-Échelle** Bâti à 2,6–3,05 H (les tours font près de trois fois le
  roi), emprises +10 %, plafond des tours 0,88 × Donjon 1 ; le Donjon reste
  le plus haut. `npm run check:scale` sur les 6 viewports, `test/scale.test.ts`.
- [x] **G-Rythme** `sim:flow` rejouable (graine fixe) : TOUT PASSE, événement
  positif 0,9 s, premier kill 26,3 s. Les pièces ambiantes sont posées au sol
  (collecte immédiate) et la vague n'a plus de trou entre deux groupes.

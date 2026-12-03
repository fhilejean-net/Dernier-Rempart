# TODO — passe E0 → E9

> Règle : une case n'est cochée que si le code **et** la preuve (test, mesure
> ou capture regardée) sont présents dans le dépôt. `[~]` = implémenté mais
> preuve ou porte incomplète. Les cases ouvertes sont des manques assumés.

## E0. Outils de vérification
- [x] Polices libres embarquées pour que les captures soient lisibles :
  `src/ui/fonts/NotoSans-Regular.ttf`, `NotoSans-Bold.ttf`, `Cinzel.ttf`,
  licences OFL, `@font-face` dans `src/style.css`.
- [x] `window.__sceneAudit()` renvoie les hauteurs en H, les emprises
  (`footMin`/`footMax`) et les boîtes projetées (`heroScreen`,
  `donjonScreen`, `pctW`/`pctH`) — `src/render/renderer.ts`,
  `src/render/scene-audit.ts`.
- [x] `framingIssues()` expose les violations de cadrage.
- [x] `check:scale` couvre les **6** viewports, bloque sur les hauteurs,
  emprises, cadrage et hiérarchie, et écrit les 12 captures
  `docs/screenshots/scale-audit-<viewport>.png` / `-donjon1.png`.
- [x] Dernier `scale-audit.json` vert : 24 états, 0 écart, 0 problème de
  cadrage ; arbres ≤ 3,03 H, murs ≤ 1,85 H (relevé du 3 décembre 2026).
- [ ] Vérifier sur capture que HUD, prix et chiffres de dégâts sont lisibles
  avec les polices embarquées (aucune capture E0 récente regardée).

## E1. Cadrage caméra
- [x] Caméra « contain » : la dimension la plus contraignante décide du zoom
  (`src/render/renderer.ts`), cible paysage 640 u de haut, portrait 360 u de
  large.
- [x] Zoom manuel borné ×0,7–×1,4 (molette et pincement).
- [x] Fondu d'occlusion conservé pour les bâtiments qui masquent le héros.
- [x] Relevé complet des 6 viewports : héros 6,0–6,2 %H paysage / 9,8 %W
  portrait, Donjon 12,2–15,2 %H, `framingIssues()` vide partout.
- [x] `check:scale` bloquant en CI (voir E0/E9), vert sur le run 72.

## E2. Hiérarchie des tailles et place dans la forteresse
- [x] Table unique `src/data/building-scale.ts` (hauteurs/emprises en H,
  `buildRadiusFor`, `MAX_BUILD_RADIUS`) consommée par le kit, le jeu et
  l'audit.
- [x] Donjon 3,4 → 4,6 H, emprise 3,0 → 4,4 H, cour proportionnelle
  (`donjonHeight`, `donjonFootprint`, `courtRadius` dans `balance.ts`).
- [x] Enveloppe de croissance dans les bornes : `GROWTH` ≤ ±6 %,
  `FOOT_STEP` ≤ ±9,2 % par palier.
- [x] Tours ≤ 2,3 H et arbres ≈2–3 H dans les tables ; audit vert (arbres
  2,03–3,03 H, murs 1,78–1,85 H, aucune tour au-dessus du Donjon).
- [x] Tests bloquants de hiérarchie : `test/scale.test.ts` (Donjon 3,4–4,6 H,
  tours ≤ 0,7 × Donjon 1, emprises et volumes bornés).
- [x] Tests de placement : `test/scale.test.ts` (≥ 45 % de surface libre à
  Donjon 10, cercles = emprise + marge) et `test/gates.test.ts` /
  `test/lanes.test.ts` pour les couloirs et portes.
- [x] Les 6 viewports ont leurs captures Donjon 1 et Donjon 10 en village
  plein (12 fichiers), produites avec la vraie caméra.
- [x] Les 12 captures ont été relues ; arbres et murs sont dans le budget,
  E2 mesuré et vert.

## E3. Paliers agressifs et technologiques
- [x] `src/render/three/tierDetails.ts` : 8 pièces cumulatives par type,
  étiquetées `aggressive`/`techno`, vocabulaire distinct par bâtiment.
- [x] Ajouts structurels P2–P5 dans `kit.ts` (palissade, tour d'annexe,
  poteaux, seconde aile) + pièces à 1,35 ×.
- [x] `npm run check:tiers` : studio neutre, différence mesurable sur au
  moins un axe (IoU ≤ 0,88, ≥ 8 % des pixels de l'empreinte, ou
  luminance −2 %), luminance non montante ; 57 comparaisons sur
  12 bâtiments + Donjon, 0 écart le 3 décembre 2026. Les 18 planches
  incluent six décors plafonnés à P3, hors porte des cinq paliers.
- [x] `docs/TIERS.md` : pièces par bâtiment et par palier, étiquettes,
  ajouts structurels, limites.
- [x] Porte visuelle relancée en entier (12 bâtiments + Donjon, 57
  comparaisons) après les derniers correctifs ; planches à jour.
- [x] Coquille « Piecs de boisage » corrigée en « Pièces de boisage »
  (`tierDetails.ts`, mine P3).
- [ ] Animation des pièces mécaniques à partir de P4 : les pièces de palier
  sont fusionnées dans le mesh statique ; seules les zones (`zones.ts`) ont
  `userData.spin`/`bob`. Écart ouvert par rapport à E3.5.

## E4. Plus de temps entre les manches
- [x] `prepSecondsFor(wave)` : 90 s vagues 1–5, 100 s 6–20, 120 s 21+
  (`src/data/balance.ts`).
- [x] Constantes d'alerte T-15 / T-5, gel pendant achat, reprise : présentes
  dans `BALANCE` et `game.ts` (à confirmer par test).
- [x] `sim:flow` mis à jour (90/100/120 s, cibles de rythme) et vert :
  premier achat 3,2 s, première vague 17,4 s, collecte ≤ 3,5 s hors vague.
  Les zones restent couvertes par leurs tests unitaires, pas par le bot.
  Le prochain achat abordable peut dépasser 20 s (34,9 s, SOFT) : suivi.
- [x] Tests : compte à rebours gelé pendant un achat et en pause ; alertes
  T-15/T-5 ; premier bâtiment qui lance la manche 1 à 14 s ;
  `test/prep.test.ts` vert (6 tests).
- [x] Preuve d'action utile : `sim:flow` mesure 3,2 s avant le premier achat
  et 3,5 s maximum sans pièce à ramasser.

## E5. Pause
- [x] `game.pauseGame()` / `resumeGame()` avec `resumeIn = 3`
  (`src/game/game.ts`), `audio.setPaused()` avec fondu.
- [x] Bouton pause ≥ 44 px, touches P/Échap, menu Reprendre / Réglages /
  Aide / Recommencer la vague / Quitter (`src/ui/ui.ts`, `index.html`,
  `src/style.css`).
- [x] Pause automatique à la perte de focus (logique conservée).
- [x] Test des 5 s de pause en pleine vague (`test/pause.test.ts`) : positions,
  PV, timers et pièces identiques, reprise après 3 s.
- [x] Une seule voie appelle `pauseGame()` (`ui.ts`, phases prep/wave) ; les
  modales de récompense/défaite ne le rappellent pas.

## E6. Zone d'entraînement
- [x] `src/game/field-zones.ts` : placement hors enceinte, dwell 0,6 s,
  exercices, gains toutes les 12 s, fatigue, plafond, éjection à 5 s de la
  vague, 5 niveaux, déblocage vague 2.
- [x] `src/render/three/zones.ts` : terrain, mannequins, râtelier, haltères,
  bannière, pièces animées ; `renderer.syncZones` et zoom ×1,15.
- [x] Entrées HUD / i18n et action « domaine » (`ui.ts`, `i18n.ts`).
- [x] Tests unitaires (`test/training.test.ts`) : verrouillage, activation
  après 0,6 s immobile, gain après 12 s, plafond, fatigue, éjection, domaine.
- [~] Capture `docs/screenshots/training-anim.png` : la zone et la séance
  sont visibles (plus de modale), mais les six exercices ne sont pas
  distincts sur la planche. À refaire.

## E7. Fosse à ennemis
- [x] `field-zones.ts` : arène, manches de 3–6 ennemis, butin ~35 % d'une
  vague avec -10 % par manche, KO sans perte, coffre tous les 5, fermeture
  5 s avant la vague, 5 niveaux, déblocage vague 4 ou Donjon 2.
- [x] `zones.ts` : herse, palissade, torches, bannière, pièces mobiles.
- [x] Ennemis de fosse confinés et ciblant le héros (`world.ts`, `Enemy.pit`).
- [x] Tests (`test/pit.test.ts`) : ennemis confinés, butin seulement en
  manche, fermeture avant vague, plafond, KO sans perte.
- [~] Capture `docs/screenshots/fosse-niveaux.png` : présente (niveaux 1,
  3, 5, manche active), mais les ennemis restent peu lisibles derrière la
  végétation et la caméra large.

## E8. Répartition de l'assaut, châtelets, ponts
- [x] Contournement d'un bâtiment bloquant puis attaque après 2 s
  (`Enemy.blockT`, `world.ts`) ; routage multi-chemins existant.
- [x] Châtelets aux portes : deux piliers, linteau, herse, hauteur ≤ 2 H
  (`src/render/three/ramparts.ts`).
- [x] Vrais ponts : tablier, garde-corps, culées, route arrêtée aux berges
  (`ramparts.ts`, `scenery.ts`) ; `test/gates.test.ts` et
  `test/lanes.test.ts` verts lors du dernier passage.
- [x] Test « 30 ennemis sur route bloquée » : `test/assault.test.ts`
  (≥ 70 % atteignent la porte en < 40 s, immobilité continue mesurée,
  pas d'échantillonnage toutes les 3 s ni de crédit pour une attaque sur
  le seul bâtiment bloqueur).
- [ ] Captures de contrôle des châtelets et des ponts avec la vraie caméra.

## E9. CI et validation honnête
- [x] Jobs « entrées réelles 15 s » et « WebKit complet » bloquants : verts
  sur le run 72 (commit `f7e9599`), sans `continue-on-error`.
- [x] `npm run check:tiers` et `check:scale` branchés comme étapes
  bloquantes du job `checks` ; les 6 viewports sont couverts (24 états).
- [x] Budgets mesurés en village plein : **106 draw calls / 213 485
  triangles** (test art-budget, 3 décembre 2026), sous 150 / 300 000.
- [x] Rapport final : `docs/PASS_E_REPORT.md` (URL, hash, run, grille,
  captures, faiblesses).
- [x] Redéploiement final : `version.json` en ligne = **`f7e9599`**, run
  CI 72 (47161896678) entièrement vert, tous les jobs.

---

## Preuves existantes à réutiliser

- `test/gates.test.ts`, `test/lanes.test.ts`, `test/buildings.test.ts`,
  `test/camera.test.ts`, `test/merge.test.ts` : base historique (passe D).
- `docs/screenshots/` : `scale-audit-*` (6 viewports, 12 captures),
  `tiers-*` (18 planches), `damage-states.png`, `pass-d-*.png`.
- `docs/pass-d-tiers.json`, `docs/screenshots/scale-audit.json`.

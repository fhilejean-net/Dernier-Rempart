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
- [~] Dernier `scale-audit.json` non vert : arbres 3,13–3,16 H > 3,05 H et
  mur 2,03 H > 2 H sur `village`/`wave60`. Correctifs code à faire.
- [ ] Vérifier sur capture que HUD, prix et chiffres de dégâts sont lisibles
  avec les polices embarquées (aucune capture E0 récente regardée).

## E1. Cadrage caméra
- [x] Caméra « contain » : la dimension la plus contraignante décide du zoom
  (`src/render/renderer.ts`), cible paysage 640 u de haut, portrait 360 u de
  large.
- [x] Zoom manuel borné ×0,7–×1,4 (molette et pincement).
- [x] Fondu d'occlusion conservé pour les bâtiments qui masquent le héros.
- [~] Dernier relevé local 1280×720 : héros 6,22 % de la hauteur, Donjon
  12,34 %, `framingIssues()` vide. Pas encore re-mesuré sur les 6 viewports.
- [ ] `check:scale` bloquant en CI (voir E0/E9).

## E2. Hiérarchie des tailles et place dans la forteresse
- [x] Table unique `src/data/building-scale.ts` (hauteurs/emprises en H,
  `buildRadiusFor`, `MAX_BUILD_RADIUS`) consommée par le kit, le jeu et
  l'audit.
- [x] Donjon 3,4 → 4,6 H, emprise 3,0 → 4,4 H, cour proportionnelle
  (`donjonHeight`, `donjonFootprint`, `courtRadius` dans `balance.ts`).
- [x] Enveloppe de croissance dans les bornes : `GROWTH` ≤ ±6 %,
  `FOOT_STEP` ≤ ±9,2 % par palier.
- [~] Tours ≤ 2,3 H et arbres ≈2–3 H dans les tables ; l'audit relève encore
  des arbres à 3,13–3,16 H et un mur à 2,03 H. À corriger avant E2 vert.
- [ ] Tests bloquants de hiérarchie (aucun bâtiment/tour/arbre plus haut que
  le Donjon courant ; tour ≤ 0,7 × Donjon 1 ; boîte projetée de tour <
  Donjon) : **à écrire**.
- [ ] Tests de placement : ≥ 45 % de surface libre à Donjon 10 + tous les
  paliers max ; couloir ≥ 2 H vers Donjon et portes ; cercles = emprise +
  marge. **À écrire**.
- [x] Les 6 viewports ont leurs captures Donjon 1 et Donjon 10 en village
  plein (12 fichiers), produites avec la vraie caméra.
- [ ] Regarder les 12 captures et corriger les arbres/murs hors budget avant
  de considérer E2 comme prouvé.

## E3. Paliers agressifs et technologiques
- [x] `src/render/three/tierDetails.ts` : 8 pièces cumulatives par type,
  étiquetées `aggressive`/`techno`, vocabulaire distinct par bâtiment.
- [x] Ajouts structurels P2–P5 dans `kit.ts` (palissade, tour d'annexe,
  poteaux, seconde aile) + pièces à 1,35 ×.
- [x] `npm run check:tiers` : studio neutre, différence mesurable sur au
  moins un axe (IoU ≤ 0,88, ≥ 8 % de pixels, ou luminance −2 %), luminance
  non montante ; planches `docs/screenshots/tiers-<type>.png` (18 types) et
  rapport `pass-e-tiers.json` (57 comparaisons, 0 écart le 3 décembre 2026).
- [x] `docs/TIERS.md` : pièces par bâtiment et par palier, étiquettes,
  ajouts structurels, limites.
- [x] Porte visuelle relancée en entier (12 bâtiments + Donjon, 57
  comparaisons) après les derniers correctifs ; planches à jour.
- [ ] Coquille « Piecs de boisage » dans `tierDetails.ts` (mine P3).
- [ ] Animation des pièces mécaniques à partir de P4 : les pièces de palier
  sont fusionnées dans le mesh statique ; seules les zones (`zones.ts`) ont
  `userData.spin`/`bob`. Écart ouvert par rapport à E3.5.

## E4. Plus de temps entre les manches
- [x] `prepSecondsFor(wave)` : 90 s vagues 1–5, 100 s 6–20, 120 s 21+
  (`src/data/balance.ts`).
- [x] Constantes d'alerte T-15 / T-5, gel pendant achat, reprise : présentes
  dans `BALANCE` et `game.ts` (à confirmer par test).
- [ ] `sim:flow` n'est pas mis à jour avec les nouvelles durées ni avec les
  deux zones : il ne peut pas encore échouer sur « > 15 s sans action
  possible ».
- [ ] Tests : compte à rebours gelé pendant un achat et en pause ; alertes
  T-15/T-5 ; bonus de lancement proportionnel au temps restant.
- [ ] Preuve qu'il existe une action utile toutes les 10 s et un achat
  abordable ≤ 20 s en début de partie.

## E5. Pause
- [x] `game.pauseGame()` / `resumeGame()` avec `resumeIn = 3`
  (`src/game/game.ts`), `audio.setPaused()` avec fondu.
- [x] Bouton pause ≥ 44 px, touches P/Échap, menu Reprendre / Réglages /
  Aide / Recommencer la vague / Quitter (`src/ui/ui.ts`, `index.html`,
  `src/style.css`).
- [x] Pause automatique à la perte de focus (logique conservée).
- [ ] Test des 5 s de pause en pleine vague : positions, PV et timers
  strictement identiques, aucune pièce gagnée/perdue, reprise propre.
- [ ] Vérifier que les modales de récompense/défaite n'appellent pas
  `pauseGame()` alors que la partie est déjà figée.

## E6. Zone d'entraînement
- [x] `src/game/field-zones.ts` : placement hors enceinte, dwell 0,6 s,
  exercices, gains toutes les 12 s, fatigue, plafond, éjection à 5 s de la
  vague, 5 niveaux, déblocage vague 2.
- [x] `src/render/three/zones.ts` : terrain, mannequins, râtelier, haltères,
  bannière, pièces animées ; `renderer.syncZones` et zoom ×1,15.
- [x] Entrées HUD / i18n et action « domaine » (`ui.ts`, `i18n.ts`).
- [ ] Tests unitaires/e2e : pas de gain en bougeant, gain après N secondes,
  plafond, éjection à la vague, état sauvegardé.
- [ ] Contact sheet `docs/screenshots/training-anim.png` (6 exercices) :
  absente.

## E7. Fosse à ennemis
- [x] `field-zones.ts` : arène, manches de 3–6 ennemis, butin ~35 % d'une
  vague avec -10 % par manche, KO sans perte, coffre tous les 5, fermeture
  5 s avant la vague, 5 niveaux, déblocage vague 4 ou Donjon 2.
- [x] `zones.ts` : herse, palissade, torches, bannière, pièces mobiles.
- [x] Ennemis de fosse confinés et ciblant le héros (`world.ts`, `Enemy.pit`).
- [ ] Tests : aucun ennemi hors arène, pas de butin hors manche, fermeture
  avant vague, plafond de gain, KO sans perte.
- [ ] Capture `docs/screenshots/fosse-niveaux.png` (niveaux 1, 3, 5) :
  absente.

## E8. Répartition de l'assaut, châtelets, ponts
- [x] Contournement d'un bâtiment bloquant puis attaque après 2 s
  (`Enemy.blockT`, `world.ts`) ; routage multi-chemins existant.
- [x] Châtelets aux portes : deux piliers, linteau, herse, hauteur ≤ 2 H
  (`src/render/three/ramparts.ts`).
- [x] Vrais ponts : tablier, garde-corps, culées, route arrêtée aux berges
  (`ramparts.ts`, `scenery.ts`) ; `test/gates.test.ts` et
  `test/lanes.test.ts` verts lors du dernier passage.
- [ ] Test « 30 ennemis sur route bloquée » : ≥ 70 % atteignent/attaquent
  l'enceinte en < 40 s, aucune file > 8 immobiles > 3 s. **À écrire.**
- [ ] Captures de contrôle des châtelets et des ponts avec la vraie caméra.

## E9. CI et validation honnête
- [~] Jobs « entrées réelles 15 s » et « WebKit complet » : le drapeau
  `continue-on-error` est retiré et les libellés « informatif » corrigés
  dans `.github/workflows/deploy.yml` ; ils restent à valider sur un run
  réellement vert.
- [x] `npm run check:tiers` ajouté aux scripts ; `check:scale` et
  `check:tiers` sont branchés comme étapes bloquantes du job `checks`
  (workflow), sous réserve que `check:scale` couvre bien les 6 viewports.
- [ ] Grille 1–5 avec preuve par critère (cadrage, hiérarchie, place,
  paliers, préparation, pause, entraînement, fosse, assaut, performance,
  CI) : **à écrire** dans un rapport final.
- [ ] Budgets ≤ 150 draw calls / ≤ 300 000 triangles mesurés avec
  `renderer.info` en village plein : les ajouts de paliers et les zones
  n'ont pas encore été re-mesurés ; risque identifié.
- [ ] Rapport final : URL, hash de version, lien du run CI, grille, liste
  des captures, faiblesses restantes.
- [ ] Redéploiement final et version affichée vérifiée en ligne.

---

## Preuves existantes à réutiliser

- `test/gates.test.ts`, `test/lanes.test.ts`, `test/buildings.test.ts`,
  `test/camera.test.ts`, `test/merge.test.ts` : base historique (passe D).
- `docs/screenshots/` : `scale-audit-*` (4), `tiers-*` (18 planches),
  `damage-states.png`, `pass-d-*.png`.
- `docs/pass-d-tiers.json`, `docs/screenshots/scale-audit.json`.

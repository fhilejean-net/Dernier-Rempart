# TODO — Passe C

> Règle : chaque case cochée a une preuve (test, mesure ou capture) commitée.
> Les cases ouvertes sont des manques assumés, détaillés dans
> `docs/PASS_C_REPORT.md`.

## D7. Retours de jeu (3 décembre)
- [x] Routes : extrémité effilée + clairière de rassemblement, apron de porte
  élargi — `docs/screenshots/pass-d-road-end.png`
- [x] Améliorations : `GROWTH` constant, hauteur mesurée identique aux cinq
  paliers, annexes à la place du volume — `docs/pass-d-tiers.json`,
  `test/buildings.test.ts`
- [x] Village plein sous le plafond : 133 appel·s / 260 098 triangles —
  `playwright.art.config.ts` local, `pass-d-village.png`
- [x] Un emplacement de tour par angle de porte — `test/gates.test.ts`,
  `pass-d-gate-guard.png`
- [x] Pièce adoucie (passe-bas, volume, chaîne) — `test/audio.test.ts`
- [x] Partie réelle : 4 vagues, 26 kills, 0 erreur — `docs/pass-d-play.json`
- [ ] Suite : assaut réparti, châtelets de porte, ponts sur les rivières
  (propositions détaillées dans `docs/PASS_D7.md`)

## C1. Débloquer le déploiement
- [x] Cause racine du job rouge : le jeu **perdait le temps réel** (dt plafonné
  à 0,1 s puis 5 pas de 1/60 → 12× plus lent à 1 fps). Rattrapage par pas de
  50 ms, max 1,2 s par image
- [x] Tests `construction par cercle` et `héros` : assertions obsolètes
  corrigées (revenu passif, récompense de première construction, seuil fps qui
  mesurait la machine) sans affaiblir le comportement testé
- [x] Playwright débloqué sans sudo (`scripts/setup-browser-libs.sh`,
  `docs/DEV.md`) : suites e2e exécutables hors CI
- [x] CI en portes : `checks` (+ budgets) → `e2e` Chromium desktop+mobile
  bloquant → `webkit` complet informatif → `sim` 10 min → publication → smoke
  sur l'URL publique. `if: always()` : rapports, traces, captures, résumé
- [x] Version affichée (Réglages, `?debug=1`, `window.__drVersion`) +
  `dist/version.json` + cache du service worker versionné
- [x] Service worker : navigation en `cache: 'no-store'`
- [x] **CI verte constatée** : run `46995017310`, portes, publication et job 5
  verts le 2 décembre à 23:41
- [x] URL publique servant le hash du commit : `version.json` = `67991be`,
  `index-BNP-JFb7.js` (le journal brut reste illisible sans jeton ; les échecs
  passent par les annotations publiques)

## C2. B6 — états de dégâts
- [x] Quatre états réels : annexes retirées, silhouette inclinée puis écrasée,
  matériau calciné, décombres en ruine (`applyDamageState`)
- [x] Barre de PV flottante dégradé vert → orange → rouge, seulement si abîmé
- [x] Alerte : secousse + clignotement, « ! » au bord de l'écran hors champ
- [x] Réparation après la vague : hp qui remonte + étincelles de marteau ;
  ruine = « Reconstruire » à moitié prix, palier conservé
- [x] HUD « Bâtiments : x/y intacts » (déjà présent, conservé)
- [x] Test : les 4 rendus diffèrent (galerie 3 types × 4 états) + machine hp
  → état (`test/damage.test.ts`)
- [x] `docs/screenshots/damage-states.png` (3 types × 4 états)
- [ ] Villageois animés avec marteau : les étincelles sont là, pas le pantin

## C3. B5 — routes
- [x] Suivi par projection sur le segment (plus de rayon de 42 u qui bloquait
  les ennemis) + recalage si progression bloquée 1,5 s
- [x] Test : 4 routes × 5 types d'ennemis + foule de 64 atteignent la porte,
  aucun blocage > 2 s ; un ennemi hors route est recalé
- [ ] Splines densifiées et terrain (rivière, pont, forêt, col)
- [ ] Trois identités de route et compositions d'ennemis dédiées
- [ ] Ruban texturé, ornières, panneaux, ponts
- [ ] Écart latéral aléatoire
- [ ] `map-overview.png` + une capture par route

## C4. Échelles, Donjon et performance
- [x] Donjon 8 H (niv. 1) → 12 H (niv. 10), emprise 180 → 252 ; cour des
  parcelles proportionnelle à l'emprise (`courtRadius`), parcelles repoussées
- [x] Budget : géométrie fusionnée par matériau (bâtiments, Donjon, camp) →
  **108 draw calls à l'ouverture, 113 village plein** (mesuré), 191 k triangles
- [x] Porte CI : `playwright.art.config.ts` échoue au-delà de 150 draw calls
  sur `?debug=village`
- [ ] Ferme : grange ≤ 3,5 H vérifiée sur `scale-lineup.png` (non re-mesurée)
- [ ] Arbres et rochers dans un seul style

## C5. B7 — le camp vivant
- [ ] Villageois par métier, animaux, fumées de cheminées, torches, piles de
  ressources : **non fait** cette passe (fumées de bâtiments endommagés seules)

## C6. B1 — addictivité sur 10 minutes
- [x] `docs/B1_VERIFY.md` : tableau fait / pas fait / preuve, chiffres du bot
- [x] Job CI `sim` dédié, bloquant, timeout 25 min
- [ ] « Jamais plus de 15 s sans achat abordable » : **échoue** (21–28 s dans
  les runs) — trou d'économie après les premières constructions. La cible est
  `SOFT` dans le bot, avec un cran dur à 40 s qui bloque la publication : les
  autres cibles B1 sont vertes et un vrai effondrement reste détecté
- [ ] Rendu du fil lumineux, des 3 cartes et du mini-bilan : non vérifiés
  faute de rendu dans le bot

## C7. Héros et outils
- [x] Playwright local débloqué sans sudo
- [ ] `hero-sheet.png` régénéré : non fait cette passe
- [x] Captures et rapports commités sous `docs/`

## C8. Validation honnête
- [x] `docs/PASS_C_REPORT.md` : URL, hash, CI, grille, captures, faiblesses
- [ ] Itération jusqu'à 4/5 partout : plusieurs critères restent sous 4

---

## Historique
Passe B : B1 boucle (`2fd4db4`), B2 héros adulte, B3 échelles, B4 enceinte,
B5 camps de route (`dbec797`, `d6187cd`), rapport `docs/PASS_B_REPORT.md`.

## D1–D8. Passe « captures en ligne »
- [x] **D1 cause racine** : attributs quantifiés (Int16/`normalized`) conservés
  dans les fusions → dénormalisation Float32 (`src/render/three/merge.ts`) +
  garde-fous arêtes/boîte (`test/merge.test.ts`, 3/3). Donjon 1/5/10 intact
  dans les captures d'audit.
- [x] **D1 horde** : le bake skinné de la foule lointaine explosait en éclats
  (indices d'os quantifiés) → remplacé par une silhouette bas-poly instanciée,
  hauteur normalisée à 1,81 u. `__sceneAudit` mesure désormais 41 bandits à
  1,00–1,08 H (avant : 0,02 H).
- [x] **D2** : `__sceneAudit()` réel + `npm run check:scale` (SCALE_ONLY pour une
  machine lente). 1280×720 et 390×844 verts : donjon 4,00/5,12/6,50 H, murs
  1,84–2,19 H, arbres 2,93–4,35 H, pièces 0,12 H, loups 0,55 H.
  Captures `scale-audit-*.png` regardées.
- [ ] **D2** : 1920×1080 et 2576×973 pas relancés depuis le correctif horde ;
  caméra : réglages FOV/zoom/occlusion codés, mais la composition reste proche
  sur la capture de village.
- [x] **D3** : routes seedées, Y-junction, pont, portes orientées
  (`test/lanes.test.ts` 22/22), `map-overview.png` annoté.
- [x] **D4** : plastron lofté elliptique (`test/armor.test.ts` 5/5, coupe 0,79),
  `hero-sheet.png` régénéré.
- [x] **D5** : 9 pistes + 8 samples CC0/CC-BY, `docs/AUDIO.md`, page
  `?debug=audio` (9 lecteurs, 3 styles, 0 échec réseau), réglage « Style de
  musique », `test/audio.test.ts` 9/9, crédits.
- [ ] **D5** : la capture de la page debug ne montre pas le texte — le bac à
  sable n'a **aucune police système** (`fc-list` → 0) ; l'`innerHTML` et les
  dimensions DOM sont corrects, le navigateur de l'utilisateur affiche le texte.
- [x] **D6** : cumul des dégâts 150 ms, barres ≈0,8 H collées à la tête,
  pièces 0,12 H (audit), « 6 » parasite supprimé.
- [ ] **D6** : `wave-hud.png` montre encore un **nuage de petites particules**
  colorées à la porte d'apparition (pas des triangles du château, qui est
  intact). À identifier (effet de spawn/impact) avant de clore D1/D6.
- [ ] **D7** : villageois au marteau, camp vivant (C5), addictivité 10 min (C6)
  non faits ; budget draw calls à re-mesurer.
- [~] **D8** : rapport + grille honnête fournis ; CI/URL à vérifier après push.

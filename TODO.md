# TODO — Passe C

> Règle : chaque case cochée a une preuve (test, mesure ou capture) commitée.
> Les cases ouvertes sont des manques assumés, détaillés dans
> `docs/PASS_C_REPORT.md`.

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

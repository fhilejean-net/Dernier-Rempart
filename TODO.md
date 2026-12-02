# TODO — Passe C

> Objectif : que le jeu ressemble aux pubs Kingshot/Whiteout, avec un
> déploiement fiable, des dégâts lisibles, de vraies routes et un camp vivant.
> Règle : chaque case cochée a une preuve (test, capture ou mesure) commitée.

## C1. Débloquer le déploiement
- [x] Playwright débloqué en local : 20 bibliothèques Ubuntu extraites dans un
  préfixe utilisateur (pas de sudo), `LD_LIBRARY_PATH` documenté dans
  `docs/DEV.md` ; les suites e2e tournent enfin hors CI
- [x] Cause racine du job rouge trouvée : le jeu **perdait le temps réel**.
  La boucle plafonnait `dt` à 0,1 s puis 5 pas de 1/60 : à 1 fps (rendu
  logiciel), la simulation avançait 12× trop lentement, donc la construction
  n'atteignait jamais 100 % dans les 25 s du test. Rattrapage par pas de 50 ms
  (max 1,2 s par image) : le jeu tient le temps réel dès ~1 fps
- [x] Test `construction par cercle` : assertions obsolètes corrigées
  (revenu passif, récompense de première construction, phase de préparation
  tenue ouverte) sans affaiblir le comportement testé
- [x] Test héros : la vitesse de simulation remplace le seuil « > 5 fps », qui
  mesurait la machine et non le jeu
- [x] CI reconstruite en 4 portes bloquantes : 1 vérifications + build,
  2 e2e Chromium/WebKit mobile+bureau sur `npm run preview` **avant**
  publication, 3 bot `sim:flow` 10 min, 4 publication, 5 smoke sur l'URL
  publique. `if: always()` : rapport HTML, traces, captures et résumé lisible
- [x] Erreurs console imprimées dans le journal du job (`[console]`,
  `[pageerror]`)
- [x] Version affichée : hash court + date de build dans Réglages, dans
  l'overlay `?debug=1` (`#debug-version`) et dans `window.__drVersion`
- [x] `dist/version.json` + nom de cache du service worker versionnés par build
- [x] Service worker : navigation en `cache: 'no-store'` (l'ancien `index.html`
  ne peut plus épingler l'ancien bundle)
- [x] e2e locaux verts sur le build : 4/4 (chromium desktop) —
  `npx playwright test -c playwright.build.config.ts`
- [ ] CI verte constatée sur GitHub Actions après poussée
- [ ] URL publique servant le hash du commit (job 5)

## C2. B6 — états de dégâts lisibles
- [ ] Quatre états (intact / abîmé / critique / ruine) par bâtiment, mur,
  porte et tour, par variantes de pièces + feu/fumée instanciés
- [ ] Barre de PV flottante dégradé vert → orange → rouge, seulement si abîmé
- [ ] Alerte : clignotement, secousse, « ! » au bord de l'écran hors champ
- [ ] Réparation visible par les villageois (marteau, étincelles) ; ruine =
  cercle « Reconstruire » à moitié prix, palier conservé
- [ ] HUD « Bâtiments : x/y intacts »
- [ ] `docs/screenshots/damage-states.png` + test « les 4 rendus diffèrent »

## C3. B5 — routes vraiment travaillées
- [ ] Suivi par abscisse curviligne + recalage si progression bloquée > 1,5 s
- [ ] Test : chaque route × chaque ennemi atteint la porte, foules 60+
- [ ] Splines sinueuses passant par rivière/pont, forêt, col rocheux
- [ ] Trois identités de route et compositions d'ennemis dédiées
- [ ] Ruban texturé, ornières, cailloux, panneaux, ponts
- [ ] Rythme d'ouverture 1→5 / 6 / 16 / chapitre 3
- [ ] Écart latéral aléatoire (pas de file indienne)
- [ ] `map-overview.png` + une capture par route

## C4. Échelles, Donjon et performance
- [ ] Donjon 8–12 H ; parcelles repoussées vers l'extérieur, pas le Donjon
  rétréci
- [ ] Ferme : champs bas, grange ≤ 3,5 H, vérifié dans SCALE.md et sur
  `scale-lineup.png`
- [ ] Village plein < 150 draw calls (mesure avant/après, échec CI au-delà)
- [ ] Arbres et rochers dans un seul style

## C5. B7 — le camp vivant
- [ ] Villageois par métier sur boucles de waypoints, outils animés
- [ ] Animaux, fumées de cheminées, torches, piles de ressources
- [ ] Décor dense en bordure, normal map du sol branchée

## C6. B1 — addictivité vérifiée sur 10 minutes
- [ ] `sim:flow` 600 s en job CI dédié, bloquant
- [ ] Tableau fait / pas fait / preuve pour chaque point de B1
- [ ] Combler les manques constatés

## C7. Héros et outils
- [ ] `hero-sheet.png` régénéré (face, profil, dos, 3/4, dessus ; repos,
  marche, attaque, KO)
- [x] Playwright local débloqué sans sudo
- [ ] Toutes les captures et rapports commités sous `docs/`

## C8. Validation honnête
- [ ] Grille 1–5 avec preuve par critère, itération tant qu'un critère < 4
- [ ] Rapport final : URL, hash affiché, CI verte, grille, captures, faiblesses

---

## Passe B (historique)

B1 boucle addictive, B2 héros adulte, B3 échelles, B4 enceinte octogonale,
B5 camps de route : livrés dans `2fd4db4`, `dbec797`, `d6187cd` et documentés
dans `docs/AD_LOOP.md`, `docs/SCALE.md` et `docs/PASS_B_REPORT.md`.
B6, B7 et la vérification 10 min restaient ouverts : ils deviennent C2, C5
et C6 ici.

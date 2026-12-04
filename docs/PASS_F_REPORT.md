# Passe F — rapport final

## Version en ligne

| | |
| --- | --- |
| URL | <https://fhilejean-net.github.io/Dernier-Rempart/> |
| Dernière version publique | **`f7e9599`** (passe E), run 72 vert |
| Commit de code de cette passe | `5df939f` (`main`) |
| Run CI de la passe F | [run 75 · 47359825919](https://github.com/fhilejean-net/Dernier-Rempart/actions/runs/47359825919) — en cours au moment d'écrire |
| **EN LIGNE : non** | la publication est bloquée par `sim:flow` (2 cibles de rythme), donc `version.json` sert encore `f7e9599` |

## Ce qui est livré

**Preuves de jeu.** Les six exercices d'entraînement sont désormais six poses
réellement différentes, appliquées après le mixer sur les os du héros
(`training-poses.ts`, 5 tests, 12 poses par exercice). La planche
`docs/screenshots/training-anim.png` a été regardée : frappes, pompes, squats,
tractions, course et port de pierre se distinguent. La fosse a été resserrée
et nettoyée : 6 ennemis, **5,7–5,8 % de hauteur d'écran** aux niveaux 1, 3 et 5
(cible ≥ 4 %). Les châtelets et le pont ont été capturés intacts puis
endommagés avec la vraie caméra du jeu.

**Silhouette X-ray (G1).** Un seul `InstancedMesh` trace un contour sobre
quand un bâtiment masque le héros, un boss ou une élite ; les combattants
ordinaires ne sont contourés que près d'un bâtiment. L'occlusion est un
raycast réel contre les remparts, le Donjon et les groupes de bâtiments, pas
une liste de positions. L'e2e `robustness.spec.ts` place le héros derrière le
Donjon et vingt combattants en vue : le héros doit être marqué, et le ratio de
cibles lisibles doit rester ≥ 90 %. Les deux tests e2e ont été rejoués
localement (2/2).

**Boss (G3).** Trois phases à 66 % et 33 %, renforts une fois par phase,
deux attaques annoncées au sol (cercle et cône) avec 0,8 s de wind-up
réellement esquivables, 2,2 s de vulnérabilité à +50 % de dégâts, relique
garantie. Les cinq boss convoquent les renforts de leur chapitre (le lich
utilise son invocation dédiée). `test/boss.test.ts` couvre les seuils et la
géométrie d'esquive.

**Résilience (G8).** Une perte de contexte WebGL met la partie en pause,
affiche un message explicite et reprend à la restauration ; l'e2e le pilote
avec `WEBGL_lose_context`. La politique d'économie d'énergie (onglet caché,
batterie ≤ 20 % non branchée) est pure et testée ; le rendu tombe à 72 % de
pixels. La séquence de 3 s après une amélioration du Donjon existe et se
saute au premier tap (G2, partiel).

**Audio (G9).** Bus musique/sfx/ambiance persistés, gain spatial, silence à
l'onglet caché, 13 tests.

## Portes mesurées localement

| Porte | Résultat | Preuve |
| --- | --- | --- |
| Tests unitaires | **132 tests / 23 fichiers, 0 échec** | `npx vitest run` |
| TypeScript + build | OK | `npx tsc --noEmit`, `npm run build` |
| Baselines visuelles | **18 captures** (6 états × 3 viewports) régénérées sur le build final | `docs/visual-baselines/` |
| Comparaison visuelle | **18/18 vertes** (3 viewports) | `npm run visuals` |
| e2e G1/G8 | **2/2 verts** (Chromium bureau) | `npx playwright test -c playwright.build.config.ts --project=chromium-desktop tests/e2e/robustness.spec.ts` |
| Fosse | 6 ennemis, **5,7–5,8 %H**, zoom 0,92 | `fosse-niveaux.png` |
| Entraînement | 6 exercices distincts | `training-anim.png`, `test/training-poses.test.ts` |
| Châtelets / pont | intacts + endommagés | `chatelets-ponts.png` |
| Pause / décompte | lisibles | `pause-menu.png`, `pause-countdown.png` |
| Corridors 2 H | chaque cercle relié au Donjon et aux portes, ≥ 45 % libre | `test/corridors.test.ts` |
| Balance 3 profils | fosse 2,6 %, Donjon 2 en 5,2 min, Donjon 5 en 42 min | `docs/BALANCE.md` |
| Balance — cibles | **2 échecs** : Donjon 10 non atteint en 12 h, série max 153 défaites (vague 40) | `docs/BALANCE.md` |

## Grille 1–5

| Critère | Note | Preuve / réserve |
| --- | ---: | --- |
| F0 Preuves et portes | 3 | Baselines et captures réelles ; gates balance/visuels pas branchés en bloquant. |
| F1 Le jeu montre ses promesses | 3 | F1a/F1b/F1c solides, F1d e2e manquant, F1f partiel. |
| F2 Flux de partie | 2 | Compte à rebours 30 s et `sim:flow` pilote le vrai flux ; pièces animées non livrées, deux cibles de rythme échouent. |
| G1 Lisibilité du héros | 4 | X-ray + 20 combattants + héros masqué marqué, e2e vert ; végétation absente des occluders. |
| G2 Séquences | 2 | Sursaut Donjon 3 s sautable (le modal ne le couvre plus) ; récap de chapitre 4 s absent. |
| G3 Boss | 3 | Phases, renforts, telegraphs, vulnérabilité, relique ; TTK non mesuré, intro absente. |
| G4 | 1 | Non fait. |
| G5 | 1 | Non fait. |
| G6 | 1 | Non fait. |
| G7 Équilibrage | 2 | Mesures et doc réels ; deux cibles échouent, gate non branché. |
| G8 Résilience | 3 | Contexte WebGL + politique d'énergie ; CPU ×4 et fuite mémoire non testés. |
| G9 Audio | 4 | Bus, spatial, doc de loudness ; mesure ffmpeg non exécutée (ffmpeg absent). |
| G10 | 1 | Non fait. |
| F13 Rapport et grille | 3 | Ce rapport, captures et chiffres réels ; plusieurs manques assumés. |

## Faiblesses assumées

1. Le bot plafonne au Donjon 9 en 12 h et perd 153 fois de suite la vague 40 :
   la cible « Donjon 10 en 6–15 h » et « aucune vague infranchissable » ne
   passent pas. Le filet de +25 % après trois défaites ne suffit pas ; il faut
   retravailler le boss de chapitre 4, pas affaiblir le test.
2. G4, G5, G6 et G10 n'ont pas été commencés.
3. Le récapitulatif de chapitre (G2) et les pièces mécaniques animées (F2.1)
   manquent : le nœud de roue n'est pas retrouvé dans le village construit.
4. `sim:flow` échoue deux cibles de rythme : événement positif à 2,9 s
   (barre 2 s) et achat abordable à 48,6 s (barre 45 s). La boucle reste
   jouable, mais ces deux mesures ne passent pas.
5. La galerie `damage-states.png` date d'une passe antérieure ; elle n'a pas
   été régénérée sur ce build.
6. La végétation n'entre pas encore dans les occluders du X-ray, et la
   restauration WebGL réelle n'est pas rejouable sous SwiftShader : seul le
   repli (message + rechargement) est couvert par l'e2e.

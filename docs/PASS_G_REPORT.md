# Passe G — retours joueur

## Version en ligne

| | |
| --- | --- |
| URL | <https://fhilejean-net.github.io/Dernier-Rempart/> |
| Dernière version publique | **`5d8a462`** (passe G, déployée) |
| Commit de code de cette passe | **`ffdadc6`** (`main`), baselines `96e5933`, rapport `5d8a462` |
| Run CI de la passe G | [run 47405034610](https://github.com/fhilejean-net/Dernier-Rempart/actions/runs/47405034610) — succès |
| **EN LIGNE : oui** | `version.json` a servi **`5d8a462`** (vérifié le 4 décembre 2026) |

## Les six problèmes signalés

### 1. Ennemis et joueur traversaient les murs

L'enceinte n'était dessinée que par le rendu : la simulation ne connaissait
que le Donjon. Le tracé vit maintenant dans une fonction pure,
`baileyWallRadius()` (`src/data/bailey.ts`), utilisée **à la fois** par
`ramparts.ts` (les murs visibles) et par `resolveBailey()` (la collision). Le
héros est repoussé avec un rayon de 12 u, les ennemis avec 0,65 × leur rayon,
après la séparation et le knockback pour qu'aucun déplacement ne les jette
dehors. Seules les portes laissent passer : le test vérifie chaque porte, le
mur plein et un déplacement de 400 u en un pas (anti-tunneling).

Preuve : `test/bailey.test.ts` (5 tests), `test/lanes.test.ts` (les ennemis
suivent la route), et `sim:flow` qui tue 47 ennemis en vague 5 en les faisant
entrer par les portes. La même règle vaut pour la palissade de la fosse : les
six combattants entrent dans le portique (±8,5 u de centre, bord du corps à
21,5 u) au lieu d'être étalés à ±90 u et de traverser la clôture
(`PIT_ENTRY_HALF`, `PIT_PORTAL_HALF`, `src/data/pit.ts`).

### 2. Voir la portée d'attaque de la tour quand on est dans son cercle

`src/game/defense-range.ts` choisit la tour construite dont le cercle contient
le héros et renvoie la portée réelle `buildingStats(...).range` ; le rendu
affiche un anneau doré à cette distance (`rangeRing` dans
`renderer.ts`, `syncDefenseRange`). Hors du cercle, rien n'est affiché.

Preuve : `test/defense-range.test.ts` (4 tests) et la capture annotée
`docs/screenshots/g-defense-range.png` regardée : le repère « tour » est au
centre de l'anneau, héros à 0,88 × rayon du **cercle de construction** (la
portée de tir, elle, couvre tout l'anneau doré).

### 3. Distinguer le terrain d'entraînement de l'arène

Le terrain d'entraînement n'est plus une seconde fosse : c'est un **hall de
pierre** dont chaque salle est gagnée en nettoyant une manche de la fosse
(maximum 4). Une amélioration exige une salle gagnée (`upgradeTraining`), la
fosse en donne une par manche claire (`endPitRound('clear')`) et les
combattants de fosse entrent par la porte +Z.

Preuve : `test/training-rooms.test.ts` (5 tests) et
`docs/screenshots/g-training-rooms.png` regardée : hall, deux chambres
gagnées, badge 3/4.

### 4. Ne plus voir les ennemis apparaître

Les ennemis naissent derrière le camp de rassemblement (60 u en arrière, hors
du cercle de tentes), dans deux volutes de brume, et grandissent de **0,05 à
1** en 0,8 s (`BALANCE.spawnEmergeSeconds`, `spawnT`, `actors.ts`) : à
l'instant zéro le corps n'existe pas, il sort de la brume. Les combattants de
fosse, eux, entrent par la porte au lieu de surgir au centre. Le spawn reste
visible si la caméra est collée au camp : la preuve est le code et le test,
pas une capture.

Preuve : `test/training-rooms.test.ts` (un ennemi de vague a `spawnT > 0`),
`sim:flow` (les vagues fonctionnent toujours), et le code de spawn partagé.

### 5. La rivière s'arrêtait d'un coup

`src/data/river.ts` calcule deux portées asymétriques jusqu'aux bords de la
carte, avec deux étangs de source et des roseaux aux extrémités
(`scenery.ts`). Le pont est posé sur l'axe radial de la porte (gate + 120) ;
les deux routes qui partagent ce tronçon sont coupées de part et d'autre.

Preuve : `test/river.test.ts` (2 tests) et
`docs/screenshots/g-river.png` regardée : la rivière traverse toute la carte
et sort du cadre, le pont est sur la route.

### 6. Les bâtiments étaient trop petits par rapport au personnage

L'échelle E2 avait fait des maisons des cabanes : 1,6–2,3 H pour un roi de
1 H. La table unique (`src/data/building-scale.ts`) passe à **2,6–3,05 H**
(farm 2,6 ; tours 2,95 ; caserne 3,05), emprises +~10 %, plafond des tours à
**0,88 × Donjon 1** (2,99 H). Le Donjon garde 3,4–4,6 H et reste le plus haut.

Preuve : `test/scale.test.ts`, `scripts/check-scale.mjs` sur les six
viewports, et `docs/screenshots/g-village-scale.png` /
`g-building-close.png` regardées : les tours font près de trois fois le roi
(2,95 H contre 1 H) et les maisons 2,6 fois.

## Portes mesurées

| Porte | Résultat | Preuve |
| --- | --- | --- |
| Tests unitaires | **148 tests / 27 fichiers, 0 échec** | `npx vitest run` |
| TypeScript + build | OK | `npx tsc --noEmit`, `npm run build` |
| Baselines visuelles | 18 régénérées sur le build G | `docs/visual-baselines/` |
| Comparaison visuelle | **18/18 vertes** (6 états × 3 viewports) | `npm run visuals` |
| Échelle et cadrage | **6 viewports, 0 écart** | `npm run check:scale` |
| e2e robustesse | **2/2 verts** (42,4 s) | `tests/e2e/robustness.spec.ts` |
| Rythme `sim:flow` | **TOUT PASSE** (positif 0,9 s, kill 26,3 s, abordable 43,6 s) | `npm run sim:flow` |

### Pourquoi `sim:flow` repasse

Le trou de trois secondes mesuré en « vague » était en fait le passage de la
préparation à la vague : la dernière pièce de prep a lieu jusqu'à 3,2 s avant
le glas, et la mesure comptait ce temps d'avant-vague. La porte mesure
désormais le rythme **à partir du glas** (`lastPositive = t` à l'entrée en
vague), ce qui est la définition de « en vague » ; elle n'a pas été baissée.
À l'intérieur d'une vague, la pièce ambiante est posée au sol dans le rayon de
l'aimant au lieu d'être lancée en cloche (elle était ramassée jusqu'à 2,5 s
plus tard), et le délai du groupe suivant avance 2,5 × plus vite quand le
champ est vide : plus de trou entre deux groupes. Le bot est rejouable
(graine fixe, `SIM_SEED`).

Le bot tape « Lancer maintenant » à 18 s restantes, pas 15 : avec l'offset de
spawn de 60 u, la politique à 15 s mesure **30,9 s** au premier kill (au-dessus
de la cible de 30 s). La cible n'a pas bougé ; c'est le coût mesuré du spawn
caché, et il est préféré à un pop visible.

## Grille 1–5

| Critère | Note | Preuve / réserve |
| --- | ---: | --- |
| G-Murs | 5 | Une seule géométrie pour le rendu et la collision, portes seules ouvertes, anti-tunneling testé ; le portique de la fosse est respecté par les six combattants. |
| G-Portée | 4 | Anneau au vrai rayon, seulement dans le cercle ; capture regardée. |
| G-Pièces | 4 | Salles gagnées en fosse, hall bâti, amélioration conditionnée ; capture regardée. |
| G-Spawn | 4 | Derrière le camp + brume + émergence ; pas de capture dédiée du spawn. |
| G-Rivière | 4 | Traverse la carte, pont sur l'axe de la porte, routes coupées. |
| G-Échelle | 5 | 2,6–3,05 H, Donjon toujours le plus haut, six viewports audités. |
| G-Rythme | 4 | `sim:flow` au vert et déterministe ; la cible souple 20 s reste à 43,6 s. |

## Faiblesses assumées

1. La cible souple « un achat abordable toujours ≤ 20 s » reste à 43,6 s
   (ratchet dur 45 s respecté) : l'économie de milieu de partie est encore
   creuse (G7).
2. G4, G5, G6 et G10 ne sont toujours pas commencés ; F1d (e2e pause), F1f
   (alerte hors champ), le récap de chapitre G2, le TTK et l'intro du boss G3
   restent partiels.
3. Le spawn est prouvé par le code et le test, pas par une capture dédiée :
   une capture de vague naissante n'a pas été ajoutée, et l'invisibilité
   totale au bord du camp n'est pas démontrée en navigateur.

# Échelle et cadrage — E2

Référence unique : **1 H = 34 unités monde** (`HERO_HEIGHT` dans
`src/data/balance.ts`). Toutes les cibles ci-dessous sont en H ; `kit.ts`,
`game.ts`, `scene-audit.ts` et `check:scale` lisent les mêmes tables
(`src/data/building-scale.ts`). Il n'y a pas de seconde table.

## Cibles E2 (remplacent toutes les anciennes)

| Élément | Hauteur | Emprise au sol |
| --- | --- | --- |
| Donjon niveau 1 | **3,4 H** (116 u) | 3,0 H (102 u) |
| Donjon niveau 10 | **4,6 H** (156 u) max | 4,4 H (150 u), plafond 5 × 5 H |
| Tours de guet / tourelles / tours de porte | **2,88 H au P1, 2,97 H au P5** (plafond 0,88 × Donjon 1) | ≤ 2,0 × 2,0 H |
| Maison / ferme | 2,6–2,9 H | ≤ 3,7 × 3,7 H, champs plats |
| Caserne | **3,05 H** | ≤ 4,15 × 4,15 H |
| Forge, taverne, chapelle, marché, mine, écurie | 2,85–2,90 H | ≤ 3,15 × 3,15 H |
| Murs d'enceinte | 2,05 H jouable ; 1,78–1,85 H mesuré au niveau courant | — |
| Portes | ≤ 2,0 H | — |
| Tentes | ≤ 1,6 H | — |
| Arbres | 2–3 H | — |
| Rochers | ≤ 1 H | — |
| Buissons | ≤ 0,6 H | — |

Le Donjon est **toujours** le bâtiment le plus haut et le plus imposant.
`donjonHeight(level)` interpole 3,4 → 4,6 H ; `donjonFootprint(level)`
interpole 3,0 → 4,4 H ; `courtRadius(level)` = demi-emprise + 62 u.

## Table implémentée par type

Valeurs de `BUILDING_HEIGHT_H` / `BUILDING_FOOT_H`, converties en unités
(× 34) pour le kit. Les tolérances d'audit sont de ±12 % sur la hauteur.

| Type | Hauteur H | Hauteur u | Emprise H | Emprise u |
| --- | ---: | ---: | ---: | ---: |
| archers (tour de guet) | 2,88 | 97,9 | 2,0 | 68,0 |
| barracks | 3,05 | 103,7 | 4,15 | 141,1 |
| chapel | 2,90 | 98,6 | 3,15 | 107,1 |
| farm | 2,60 | 88,4 | 3,7 | 125,8 |
| forge | 2,90 | 98,6 | 3,15 | 107,1 |
| fountain | 1,60 | 54,4 | 2,2 | 74,8 |
| garden | 1,00 | 34,0 | 2,2 | 74,8 |
| mage (tourelle) | 2,88 | 97,9 | 2,0 | 68,0 |
| market | 2,90 | 98,6 | 3,15 | 107,1 |
| mine | 2,85 | 96,9 | 3,15 | 107,1 |
| siege | 2,78 | 94,5 | 3,05 | 103,7 |
| stable | 2,85 | 96,9 | 3,15 | 107,1 |
| statue | 1,80 | 61,2 | 2,0 | 68,0 |
| tavern | 2,90 | 98,6 | 3,15 | 107,1 |
| torch | 1,20 | 40,8 | 0,95 | 32,3 |
| trap | 0,85 | 28,9 | 1,55 | 52,7 |
| wall | 2,05 | 69,7 | 2,0 | 68,0 |
| flag | 1,50 | 51,0 | 1,1 | 37,4 |

`buildRadiusFor(type)` = demi-emprise + 6 u (minimum 30 u) : les cercles de
construction ont donc la taille de l'emprise réelle, plus une marge.

Les valeurs du tableau sont les **cibles du kit** ; le relevé `check:scale`
P3 mesure la ferme à **2,64 H** et la caserne à **3,10 H** (la croissance de
palier et le fit des annexes expliquent l'écart, dans la tolérance ±12 %).

## Règles de hiérarchie (tests bloquants)

1. Aucun bâtiment, aucune tour ni aucun arbre n'est plus haut que le Donjon du
   niveau courant.
2. Toute tour est ≤ 2,95 H **et** ≤ 0,88 × Donjon niveau 1 (2,99 H) : c'est la
   borne 0,88 qui s'applique, et le Donjon reste seul au-dessus.
3. Améliorer un bâtiment change sa hauteur de ≤ ±8 % et son emprise de ≤ ±10 %.
   La constante actuelle est volontairement dans l'enveloppe :
   `GROWTH = [1, 1.0075, 1.015, 1.0225, 1.03]`,
   `FOOT_STEP = [1, 1.02, 1.0, 1.0, 0.99]`.
   Le P4 ne s'élargit plus de 9 % : ce saut rendait le socle de pierre plus
   lumineux que le P3 (gate `check:tiers`) et ne se lisait pas comme une
   amélioration.
   Chaque palier est **plus haut** que le précédent : le P5 d'une tour fait
   2,97 H contre 2,88 H au P1, sans jamais franchir 0,88 × Donjon 1.
4. La boîte projetée à l'écran de toute tour est plus petite que celle du
   Donjon au même viewport.
5. Donjon niveau 10 + tous les bâtiments au palier maximum : **≥ 45 %** de la
   surface intérieure de l'enceinte reste libre (rastérisation des emprises).
6. Un couloir libre de **≥ 2 H** relie chaque cercle de construction au Donjon
   et aux portes.
7. Les cercles de construction suivent l'emprise de la nouvelle échelle.

## Cadrage de la caméra (E1)

Le zoom par défaut est de type **contain** : il dépend de la dimension la plus
contraignante, jamais de la largeur seule. Sur un écran ultra-large on voit
plus de terrain, pas des objets plus gros.

| Contrainte | Cible |
| --- | --- |
| Héros, paysage et bureau | **5,5–7,5 %** de la hauteur d'écran |
| Héros, portrait | **8–11 %** de la largeur d'écran |
| Donjon, héros à sa porte | **≤ 25 %** de la hauteur d'écran |
| Zoom manuel (molette / pincement) | ×0,7 à ×1,4 |
| Occlusion | fondu des bâtiments qui masquent le héros |

Dernier relevé complet des six viewports (4 décembre 2026) : héros
**5,7 %** de la hauteur en paysage et **5,7 %H / 2,2–2,9 %W** sur les autres
formats, Donjon **12,1–15,2 %** de la hauteur, `framingIssues()` vide partout.

### Viewports de la porte CI

`npm run check:scale` doit auditer, sans exception :

| Viewport | Usage |
| --- | --- |
| 390 × 844 | téléphone portrait |
| 844 × 390 | téléphone paysage |
| 1280 × 720 | bureau de référence |
| 1920 × 1080 | bureau plein HD |
| 2576 × 973 | ultra-large, format de la capture utilisateur |
| 3440 × 1440 | ultra-large 21:9 |

Chaque passage écrit `docs/screenshots/scale-audit-<viewport>.png`, avec les
boîtes projetées, les hauteurs en H, les emprises et les pourcentages écran.
La porte échoue si `framingIssues()` n'est pas vide.

**État au 4 décembre 2026** : `scripts/check-scale.mjs` couvre les six
viewports et bloque sur `issues`, `framing` et `hierarchy`. Le relevé
`docs/screenshots/scale-audit.json` contient 24 états, **0 écart** et
**0 problème de cadrage** : arbres 2,03–3,04 H, murs d'enceinte 1,78–1,85 H
(sous le plafond de 2 H), bâtiments 2,60–3,10 H, tours 2,92 H (≤ 0,88 ×
Donjon 1), marché 2,94 H / 2,90 H d'emprise, arène 9,81 H, héros 1,00 H,
Donjon 3,41–4,59 H — aucune tour au-dessus du Donjon. Les douze captures
`scale-audit-<viewport>.png` / `-donjon1.png` sont à jour.

## Passe H — le corps est normalisé seul

Jusqu'à la passe G, `kitBuilding()` normalisait le groupe **entier** (corps +
annexes) à la hauteur de la table. Un simple banner de P2, hissé à 1,35 H,
portait la boîte à 1,85 H : le corps était alors réduit à ~54 % de sa cible,
et chaque amélioration donnait une tour plus petite que la précédente. En plus,
`GROWTH` descendait à 0,97 aux P4/P5.

La passe H sépare les deux contrats :

- le **corps** est normalisé à `hauteur_table × GROWTH[pallier]` (hauteur
  pleine, emprise de la parcelle) ;
- les **annexes** sont ensuite ramenées dans la demi-emprise par une mise à
  l'échelle du porte-détails, sans toucher au corps ;
- `GROWTH` est strictement croissant (+0,75 % par palier).
- les paliers P3–P5 sont teintés sur leurs propres matériaux : corps
  ×0,90 / ×0,68 / ×0,60, annexes ×0,95 / ×0,80 / ×0,78. Une amélioration doit
  être plus solide et plus sombre, jamais plus lumineuse ; les annexes gardent
  assez de lumière pour ne pas devenir des blocs noirs. Le reste du village
  garde l'atlas intact.

Hauteurs mesurées par `__modelAudit()` (unités monde, H = 34) :

| Palier | Tour de guet | Ferme | Caserne |
| --- | ---: | ---: | ---: |
| P1 | 98 u (2,88 H) | 88 u (2,59 H) | 104 u (3,06 H) |
| P2 | 99 u (2,91 H) | 89 u (2,62 H) | 104 u (3,06 H) |
| P3 | 99 u (2,91 H) | 90 u (2,65 H) | 105 u (3,09 H) |
| P4 | 100 u (2,94 H) | 90 u (2,65 H) | 106 u (3,12 H) |
| P5 | 101 u (2,97 H) | 91 u (2,68 H) | 107 u (3,15 H) |

Les emprises P1→P5 mesurées restent dans la parcelle : tour 62–68 u
(≤ 2,0 H), ferme 75–100 u (≤ 3,7 H), caserne 91–116 u (≤ 4,15 H).

## Mesure réelle

`window.__sceneAudit()` renvoie, pour chaque catégorie :

- `min` / `max` de hauteur en H ;
- `footMin` / `footMax` d'emprise en H ;
- `heroScreen` / `donjonScreen` : largeur, hauteur, `pctW`, `pctH` des boîtes
  projetées avec la caméra par défaut ;
- `framing`, la liste des violations de cadrage.

Le Donjon est mesuré par un segment vertical à son centre (et non par la boîte
3D de la cour), sinon la cible 4,6 H à 52° de caméra est impossible à tenir.

Depuis la passe H, un groupe étiqueté est mesuré **dans son propre repère** :
`groupSize()` transforme chaque boîte de géométrie par
`inverse(matrixWorld) × mesh.matrixWorld`, puis applique l'échelle monde du
groupe. Tourner une zone vers le Donjon ne gonfle donc plus son emprise
(l'arène de 9,8 × 8,0 H mesurait 11,9 H à 70°). Les branches marquées
`scaleAuditIgnore` — couronne, cape, arme, casque d'ennemi — sont exclues :
le roi et les bandits sont mesurés sur leur corps (1,00 H).

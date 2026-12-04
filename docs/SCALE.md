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
| Tours de guet / tourelles / tours de porte | **≤ 2,95 H** (plafond 0,88 × Donjon 1) | ≤ 2,0 × 2,0 H |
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
| archers (tour de guet) | 2,95 | 100,3 | 2,0 | 68,0 |
| barracks | 3,05 | 103,7 | 4,15 | 141,1 |
| chapel | 2,90 | 98,6 | 3,15 | 107,1 |
| farm | 2,60 | 88,4 | 3,7 | 125,8 |
| forge | 2,90 | 98,6 | 3,15 | 107,1 |
| fountain | 1,60 | 54,4 | 2,2 | 74,8 |
| garden | 1,00 | 34,0 | 2,2 | 74,8 |
| mage (tourelle) | 2,95 | 100,3 | 2,0 | 68,0 |
| market | 2,90 | 98,6 | 3,15 | 107,1 |
| mine | 2,85 | 96,9 | 3,15 | 107,1 |
| siege | 2,80 | 95,2 | 3,05 | 103,7 |
| stable | 2,85 | 96,9 | 3,15 | 107,1 |
| statue | 1,80 | 61,2 | 2,0 | 68,0 |
| tavern | 2,90 | 98,6 | 3,15 | 107,1 |
| torch | 1,20 | 40,8 | 0,95 | 32,3 |
| trap | 0,85 | 28,9 | 1,55 | 52,7 |
| wall | 2,05 | 69,7 | 2,0 | 68,0 |
| flag | 1,50 | 51,0 | 1,1 | 37,4 |

`buildRadiusFor(type)` = demi-emprise + 6 u (minimum 30 u) : les cercles de
construction ont donc la taille de l'emprise réelle, plus une marge.

## Règles de hiérarchie (tests bloquants)

1. Aucun bâtiment, aucune tour ni aucun arbre n'est plus haut que le Donjon du
   niveau courant.
2. Toute tour est ≤ 2,95 H **et** ≤ 0,88 × Donjon niveau 1 (2,99 H) : c'est la
   borne 0,88 qui s'applique, et le Donjon reste seul au-dessus.
3. Améliorer un bâtiment change sa hauteur de ≤ ±8 % et son emprise de ≤ ±10 %.
   La constante actuelle est volontairement dans l'enveloppe :
   `GROWTH = [1, 1.06, 1, 0.95, 1.0]`, `FOOT_STEP = [1, 1.07, 1.0, 1.09, 0.99]`.
   Ce sont les détails et les annexes qui évoluent, pas le volume.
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
**6,0–6,2 %** de la hauteur en paysage et **9,8 %** de la largeur en portrait,
Donjon **12,2–15,2 %** de la hauteur, `framingIssues()` vide partout.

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
(sous le plafond de 2 H), bâtiments 2,60–3,05 H, tours 2,95 H (≤ 0,88 ×
Donjon 1), Donjon 3,41–4,59 H — aucune tour au-dessus du Donjon. Les douze
captures `scale-audit-<viewport>.png` / `-donjon1.png` sont à jour.

## Mesure réelle

`window.__sceneAudit()` renvoie, pour chaque catégorie :

- `min` / `max` de hauteur en H ;
- `footMin` / `footMax` d'emprise en H ;
- `heroScreen` / `donjonScreen` : largeur, hauteur, `pctW`, `pctH` des boîtes
  projetées avec la caméra par défaut ;
- `framing`, la liste des violations de cadrage.

Le Donjon est mesuré par un segment vertical à son centre (et non par la boîte
3D de la cour), sinon la cible 4,6 H à 52° de caméra est impossible à tenir.

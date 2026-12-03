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
| Tours de guet / tourelles / tours de porte | **≤ 2,3 H** | ≤ 1,8 × 1,8 H |
| Maison | 1,6–1,9 H | — |
| Ferme / grange | ≤ 2,0 H | ≤ 3,5 × 3,5 H, champs plats |
| Caserne | ≤ 2,4 H | ≤ 4 × 3 H |
| Forge, taverne, chapelle, marché | ≤ 2,2 H | ≤ 3 × 3 H |
| Murs d'enceinte | 1,3–1,6 H | — |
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
| archers (tour de guet) | 2,20 | 74,8 | 1,8 | 61,2 |
| barracks | 2,30 | 78,2 | 3,8 | 129,2 |
| chapel | 2,20 | 74,8 | 2,9 | 98,6 |
| farm | 1,90 | 64,6 | 3,4 | 115,6 |
| forge | 2,10 | 71,4 | 2,9 | 98,6 |
| fountain | 1,35 | 45,9 | 2,0 | 68,0 |
| garden | 0,90 | 30,6 | 2,0 | 68,0 |
| mage (tourelle) | 2,25 | 76,5 | 1,8 | 61,2 |
| market | 2,10 | 71,4 | 2,9 | 98,6 |
| mine | 2,10 | 71,4 | 2,9 | 98,6 |
| siege | 2,00 | 68,0 | 2,8 | 95,2 |
| stable | 2,00 | 68,0 | 2,9 | 98,6 |
| statue | 1,50 | 51,0 | 1,8 | 61,2 |
| tavern | 2,10 | 71,4 | 2,9 | 98,6 |
| torch | 1,00 | 34,0 | 0,9 | 30,6 |
| trap | 0,75 | 25,5 | 1,4 | 47,6 |
| wall | 1,50 | 51,0 | 1,8 | 61,2 |
| flag | 1,25 | 42,5 | 1,0 | 34,0 |

`buildRadiusFor(type)` = demi-emprise + 6 u (minimum 30 u) : les cercles de
construction ont donc la taille de l'emprise réelle, plus une marge.

## Règles de hiérarchie (tests bloquants)

1. Aucun bâtiment, aucune tour ni aucun arbre n'est plus haut que le Donjon du
   niveau courant.
2. Toute tour est ≤ 2,3 H **et** ≤ 0,7 × Donjon niveau 1 (2,38 H) : c'est la
   borne 2,3 H qui s'applique.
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

Dernier relevé local avec la vraie caméra (`?debug=village`, 1280 × 720,
`window.__sceneAudit()`) : héros **6,22 %** de la hauteur, Donjon **12,34 %**,
`framingIssues()` vide. Ces valeurs sont à re-mesurer sur les six viewports
avant de clore E1.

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

**État actuel** : `scripts/check-scale.mjs` couvre bien les six viewports et
bloque sur `issues`, `framing` et `hierarchy`. Les douze captures
(`scale-audit-<viewport>.png` et `-donjon1.png`) existent. Le dernier relevé
(`docs/screenshots/scale-audit.json`) n'est toutefois **pas vert** : arbres à
3,13–3,16 H pour un plafond de 3,05 H dans le script, et mur d'enceinte à
2,03 H sur les états `village`/`wave60`. Ces deux écarts sont à corriger dans
le code avant de déclarer E1/E2 verts.

## Mesure réelle

`window.__sceneAudit()` renvoie, pour chaque catégorie :

- `min` / `max` de hauteur en H ;
- `footMin` / `footMax` d'emprise en H ;
- `heroScreen` / `donjonScreen` : largeur, hauteur, `pctW`, `pctH` des boîtes
  projetées avec la caméra par défaut ;
- `framing`, la liste des violations de cadrage.

Le Donjon est mesuré par un segment vertical à son centre (et non par la boîte
3D de la cour), sinon la cible 4,6 H à 52° de caméra est impossible à tenir.

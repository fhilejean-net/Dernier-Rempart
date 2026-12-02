# Échelle du monde — 1 H = un héros

Référence unique : **1 H = hauteur du héros au sol = 34,4 unités monde**
(1,81 m, 6,07 têtes). Tout le reste est exprimé en H pour que le château, les
maisons et les remparts restent cohérents quand le Donjon grandit.

Mesures du héros (`window.__drHero()`, rendu 1280 × 720) :

| Mesure | Valeur | Cible |
| --- | --- | --- |
| Hauteur | 34,40 u | — |
| Têtes | 6,07 | ≥ 5 |
| Verticalité | 2,0° | ≤ 3° |
| Pieds au sol | −0,18 u | ± 1 cm |
| Épée / main | 6,99 u | ≤ 8 |
| Hauteur à l'écran | 6,6 % | 6–7 % |

## Normalisation au chargement

`src/render/three/kit.ts` porte deux tables, `HEIGHT` et `FOOT`, et un
`normalise(root, hauteur, emprise)` appelé sur chaque bâtiment assemblé :

1. le groupe est mesuré (`Box3`) ;
2. `scale.y = hauteur cible / hauteur mesurée` ;
3. `scale.x = scale.z = min(scale.y, emprise / largeur)` — un bâtiment peut donc
   être étiré verticalement sans déborder de sa parcelle ;
4. le groupe est recentré et posé à `y = 0` pour que le cercle de construction
   corresponde à son emprise au sol.

Le Donjon utilise la même mesure, avec une cible de 190 → 244 u selon le niveau
et une emprise plafonnée à 180 u pour ne pas avaler les parcelles voisines
(les trois premières sont à 150 u du château).

## Table implémentée

| Type | Hauteur | Emprise max |
| --- | --- | --- |
| Ferme | 2,6 H (88 u) | 118 u |
| Maison / écurie / marché / forge / taverne | 2,8–3,2 H (95–109 u) | 108–126 u |
| Caserne | 3,8 H (129 u) | 140 u |
| Chapelle / mage | 3,4–3,5 H (116–119 u) | 116–118 u |
| Tour de garde (parcelle `wall`) | 3,4 H (116 u) | 92 u |
| Donjon | 5,5–7,1 H (190–244 u) | 180 u |
| Palissade (Donjon 1–3) | 1,3 H (43–46 u) | — |
| Muraille pierre (Donjon 4+) | 1,9–2,3 H (64–78 u) | — |
| Portes | ~2,9 H (96 u) | 36–48 u |

Multiplicateur de palier : `[0,8, 0,9, 1, 1,08, 1,16]`. Une ferme de palier 5
reste donc sous 3 H, une caserne sous 4,4 H.

## Écarts assumés

- **Donjon 5,5–7,1 H** au lieu de 8–12 H : à 8 H le kit actuel occupe ~250 u de
  large et recouvre les parcelles d'ouverture (150 u). Le château reste 2× plus
  haut qu'une caserne et domine la silhouette ; passer à 8 H demande de
  réorganiser les 31 parcelles, pas seulement une échelle.
- Arbres, rochers et ennemis ne sont pas encore normalisés par cette table.
- L'emprise réelle des bâtiments de kit n'est pas testée automatiquement : le
  test de boîtes englobantes prévu en B3 n'a pas été écrit, seule la galerie
  permet de la vérifier à l'œil.

## Galerie

`?debug=gallery&view=scale` place les 11 bâtiments types, leurs libellés et un
repère rouge de 34 u (1 H) sur un plateau au-dessus de la carte, brouillard
coupé. Capture : `docs/screenshots/scale-lineup.png`.

```bash
# vérification visuelle locale
npx vite --host 0.0.0.0
# puis /?debug=gallery&view=scale
```

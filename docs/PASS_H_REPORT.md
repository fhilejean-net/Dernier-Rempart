# Passe H — tailles cohérentes, sorties de camp

Trois demandes : réarranger la taille de tous les bâtiments pour qu'elle reste
cohérente d'un palier à l'autre, donner une sortie au camp d'entraînement et à
l'arène, et connecter les murs du camp.

## 1. Les tours ne rétrécissent plus en s'améliorant

**Cause.** `kitBuilding()` normalisait le groupe **entier**. Dès le P2, la
bannière de guerre était hissée à 1,35 H : la boîte mesurée faisait 1,85 H et
le corps de la tour était réduit à ~54 % de sa hauteur cible. En plus,
`GROWTH` descendait à 0,97 aux P4/P5. Une tour de guet P1 mesurait 2,95 H, une
P2 ~1,6 H.

**Correctif.**

- `normalise()` ne mesure plus que le **corps** ; les annexes sont ensuite
  ramenées dans la demi-emprise (mise à l'échelle du porte-détails), ce qui
  laisse le corps à sa hauteur pleine.
- Toutes les pièces ajoutées par palier sont authored sous la ligne de toit
  (bannière ≤ 0,96 H, cheminée 0,9 H, flèche de rempart 1,0 H, etc.) : plus
  aucune annexe ne dépasse le corps et ne fausse la mesure.
- `GROWTH = [1, 1.0075, 1.015, 1.0225, 1.03]` : chaque palier est plus haut de
  0,75 %, le P5 fait +3 % (dans l'enveloppe ±8 %).
- Les tables tours passent à 2,88 H (archers, mage) et 2,78 H (siège) pour que
  le P5 (2,97 H) reste sous le plafond 0,88 × Donjon 1 = 2,99 H.

**Preuves.** `docs/screenshots/h-tower-tiers.png` (P1→P5 + pôle 1 H) et
`h-house-tiers.png` ; `__modelAudit()` : tour 98→101 u, ferme 88→91 u, caserne
104→107 u, emprises 62–68 / 75–100 / 91–116 u — toutes dans leur parcelle.

## 2. Une sortie pour le camp et une pour l'arène

- **Camp d'entraînement** : palissade continue (poteaux + deux lisses), portique
  à deux poteaux, linteau à 1,29 H sous face (un roi de 1 H avec sa couronne
  passe ; l'ancienne barre à 0,85 H a été supprimée), toiture de chaume, panneau
  et chemin de terre de 38 u vers le Donjon. La zone est tournée pour que sa
  porte (+Z local) regarde le Donjon.
- **Arène** : la palissade est reliée au châtelet par des lisses de retour ; la
  herse est dessinée **levée** (bas des barreaux à 1,37 H) et la poutre de
  porte a été remontée à 1,55 H : plus rien ne barre le passage à 1 H, couronne
  comprise. Une approche de terre de 26 u sort du portique. La porte regarde
  aussi le Donjon.
- **Conséquence simulation** : les combattants de fosse ne partent plus d'une
  ligne +Y codée en dur ; `pitEntryPoint()` calcule la ligne de rassemblement
  **du bon côté de la porte** (+Z local, côté Donjon), et
  `pitClamp()`/`pitLocalPoint()` appliquent l'ellipse tournée. Les tests
  vérifient que le corps entier passe entre les piliers et que la trajectoire
  vers le centre traverse le plan de la herse à l'intérieur de l'ouverture.

**Preuves.** `docs/screenshots/h-training-gate.png` (camp de **base**, sans
salle gagnée : enceinte continue, portique, chemin, hall derrière) et
`h-arena-gate.png` (palissade continue, châtelet, herse levée, chemin).

## 3. Les murs du camp sont connectés

`palisade()` construit désormais des lisses entre chaque paire de poteaux
voisins (deux hauteurs), saute la travée de la porte et accepte un prédicat de
`skip` : au camp, la portion qui traversait le hall et ses salles gagnées est
retirée, et la palissade se termine contre les murs latéraux du bâtiment. La
découpe est dérivée de l'emprise réelle (`1,3 H` pour le hall de base, jusqu'à
`3,325 H` avec quatre salles), pas d'une constante plus large. Les deux derniers
poteaux sont reliés au châtelet et au hall (`returns`). Les anciens arcs de tore
flottants du terrain d'entraînement ont disparu ; l'enceinte se lit fermée tout
au tour, y compris au niveau 1.

## Vérifications

| Contrôle | Résultat |
| --- | --- |
| `npx tsc --noEmit` | OK |
| `npx vitest run` | **151 tests / 27 fichiers** |
| `npm run build` | OK |
| `npm run check:scale` | **OK** — 6 viewports × 4 états, 0 écart |
| `npm run check:tiers` | **OK** — 57 comparaisons, 0 écart |
| `npm run visuals` | **OK** — 18 captures / 3 viewports |
| `npm run check:i18n` | OK — 339 clés |
| `npm run sim:flow` | **TOUT PASSE** (une cible SOFT non bloquante) |
| Captures H | 4 captures regardées après le fit |

Tests ajoutés : fenêtre de scène par palier et monotonie de `GROWTH`
(`test/scale.test.ts`), ligne d'entrée de fosse calculée depuis l'axe de la
porte et corps dans le portique (`test/training-rooms.test.ts`), clamps
d'arène en repère tourné et traversée réelle de la porte par `game.update`
(`test/pit.test.ts`).

## 4. Ce que l'audit de scène a révélé en plus

`check:scale` mesurait les groupes par leur AABB **monde**. Deux défauts en
sortaient :

- Les parcelles **intactes** (`mergeIntact`) étaient fusionnées **avant**
  `normalise()` ; les deux porte-détails étaient déjà vides, la mesure
  retournait tôt et le village dessinait les modèles bruts (marché 5,9 H au
  lieu de 2,9 H). Le fit est maintenant appliqué **avant** la fusion, et les
  détails fusionnés conservent leur échelle.
- Une zone tournée vers le Donjon voyait son AABB de rotation comptée comme
  une emprise : l'arène de 9,8 × 8,0 H mesurait 11,9 H à 70°. `groupSize()`
  mesure désormais le groupe **dans son repère**, puis applique son échelle
  monde ; l'orientation n'est plus une taille. Les couronnes, capes, armes et
  casques d'ennemis sont exclus de la mesure du corps (le roi est à 1,00 H).

L'approche de l'arène a aussi été raccourcie à 26 u : la dalle de 46 u sortait
assez loin pour pousser l'AABB au-delà du plafond de 10,2 H.

Une fois le corps dessiné à sa vraie hauteur, le P4 n'était plus réduit par
ses annexes et paraissait plus lumineux que le P3 (`check:tiers`). Le P4 ne
gagne plus 9 % d'emprise, et les paliers P3–P5 teintent leurs propres
matériaux (×0,90 / ×0,68 / ×0,60) : chaque amélioration reste plus sombre.

**Conséquence mesurée** : `check:scale` passe sur les **6 viewports × 4 états**,
0 écart. Bâtiments 2,64–3,10 H, tours 2,92 H, marché 2,94 H / 2,90 H d'emprise,
arène 9,81 H, héros 1,00 H, ennemis 1,00–1,08 H.

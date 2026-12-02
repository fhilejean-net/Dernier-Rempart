# Auto-évaluation honnête — passe « vrais assets » (2 décembre 2026)

Preuves : [`docs/art/montage.png`](art/montage.png) (Kingshot / Whiteout /
Dernier Rempart au même cadrage), [`docs/screenshots/pass22-portrait.png`](../screenshots/pass22-portrait.png),
[`docs/screenshots/pass22-desktop.png`](../screenshots/pass22-desktop.png).
Mesures : `tests/e2e/art-budget.spec.ts` + `node scripts/measure-art.mjs`.

## Grille 1–5

| Critère | Note | Preuve / ce qui la justifie |
|---|---|---|
| Lisibilité des silhouettes | **4** | Château, tours, tentes, clôtures, barils et le chevalier se lisent séparément à 390 px ; la route et l'anneau de chantier mènent l'œil. Le héros reste petit mais identifiable à sa cape sombre et son heaume clair. |
| Proportions adultes | **2** | Le pack Adventurers reste trapu : le heaume fermé fait ~3,5 têtes malgré le masquage du visage en dessin animé. Aucun personnage de village fiable n'a pu être gardé (pose bakée déformée), donc pas de foule adulte à comparer. |
| Respect des plages de couleur | **5** | Mesuré sur la capture 390 × 844, HUD exclu : L **0,370** (cible 0,30–0,50), S **0,327** (≤ 0,35) ; herbe H **103°** (80–105), S **0,36** (0,35–0,50), V **0,39** (0,38–0,52). Le test CI échoue hors plage. |
| Qualité des matériaux | **3** | Sol PBR herbe/terre/roche par splat, normale et rugosité ; pierre, bois et tuiles Poly Haven ; atlas unique désaturé. Mais les modèles restent low-poly à facettes et la normale du sol n'est pas branchée (voir limites). |
| Lumière | **4** | Golden hour basse (soleil 2,3–2,5, ombres longues), hémisphérique bleutée + fill froid, contre-jour froid sans ombre, brouillard chaud, exposition 1,42 + étalonnage canvas (saturation 0,78 / luminosité 1,34). Aucun pixel noir bouché sur le centre de l'image. |
| Densité du décor | **3** | Trois tentes, un puits, clôtures, barils, caisses, charrette, anneau de chantier et tours de pierre autour du Donjon. Le fond reste une pelouse vide sur les bords et aucune foule ne l'habite. |
| Cohérence entre assets | **4** | Bâtiments, tentes et props viennent du même atlas KayKit ; les personnages partagent le même squelette ; seuls les arbres/rochers encore Kenney trahissent un second style. |
| Ressemblance de finition avec les pubs | **2** | La composition et la palette s'en rapprochent, mais la finesse (modèles low-poly, foule absente, pas de profondeur de champ, herbe uniforme) reste loin d'un visuel Kingshot/Whiteout. |

**Moyenne : 3,1 / 5.** Trois critères restent sous 4 : proportions adultes,
qualité des matériaux, finition. La cible « tout ≥ 4 » n'est **pas atteinte** ;
le dire est plus utile que de la déclarer.

## Ce qui a réellement changé (structurel, pas des curseurs)

- Tous les bâtiments, murs, tentes, props et personnages sont des **glTF CC0**
  (KayKit Medieval Hexagon, Adventurers, Skeletons, Quaternius Wolf), compilés
  en un atlas 1K + meshopt : `public/models/kaykit/` = 2,26 Mo.
- Le code ne construit plus ni château, ni tour, ni maison, ni combattant : il
  assemble des pièces (`kitBuilding`, `kitDonjon`) et anime de vrais squelettes
  (40 skinned max + foule instanciée par pose bakée).
- Sol : shader PBR 3 textures + splat map, route texturée, herbe teinte
  **H 103°** au lieu du menthe H 136° ; l'ancien disque de cour noir a été
  supprimé au profit d'une petite aire de gravier.
- Lumière : golden hour basse + contre-jour froid + brouillard chaud ; la
  bascule crépuscule allume les torches.
- UI : bois/cuir/parchemin, Cinzel OFL, 43 icônes SVG, zéro emoji.

## Budgets mesurés (scène seule, sans shadow map ni post)

| Budget | Valeur | Plafond |
|---|---|---|
| Draw calls | **86** | 150 |
| Triangles | **177 957** | 300 000 |
| Textures | 38 (≈ 22 Mo GPU) | 64 Mo |
| Poids `dist/` | **6,7 Mo** | 12 Mo |

Mesuré par `window.__drMeasure()` (passage scène seul) dans le navigateur
cloud ; le test Playwright CI refait la mesure et échoue au-delà.

## Ce qui reste faible, sans détour

1. **Le pack de personnages est chibi.** Le heaume et les épaules sont trop
   gros ; masquer le visage et le panache aide, mais ne transforme pas un
   Adventurers en chevalier semi-réaliste. Il faut un pack à proportions
   adultes (Quaternius Universal Animation Library + Ultimate Modular Men, ou
   équivalent) et un vrai pipeline de fusion de peau.
2. **Pas de villageois.** La pose bakée du pack se déforme (silhouettes en
   tonneau) ; la foule a été désactivée plutôt que de laisser des gnomes.
   A4 n'est donc pas terminé : il manque les métiers, la fumée et les animaux.
3. **Herbe uniforme.** La texture PBR est branchée mais la carte de normale du
   sol est nulle (`ground.grassNormal` non chargée) ; le pré reste un tapis
   plat à moyenne distance.
4. **Arbres/rochers encore Kenney** : deuxième style, silhouettes rondes.
5. **Profondeur de champ absente** ; les pubs floutent l'arrière-plan.
6. **Le château reste un jouet bleu** malgré la désaturation : toits trop
   saturés et volumétrie simple.

## Fichiers à fournir manuellement

Aucun : tous les packs listés ont été téléchargés et sont dans `assets-src/`.
Si un pack adulte (Quaternius Modular Men / Universal Animation Library) doit
être ajouté, déposer le `.glb` ou le `.zip` dans `assets-src/quaternius/` ;
`scripts/build-assets.mjs` n'accepte aujourd'hui que les dossiers KayKit et
`Wolf.glb` — le script devra être étendu pour ce nouveau pack.

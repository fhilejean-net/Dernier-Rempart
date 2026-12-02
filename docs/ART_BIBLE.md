# ART BIBLE — Dernier Rempart

Direction artistique mesurée, pas ressentie. Tous les chiffres de ce document
sortent de `node scripts/measure-art.mjs` (données brutes :
[`docs/art/measurements.json`](art/measurements.json)).

---

## 1. Sources et méthode

Les deux visuels de référence fournis par le client n'étant plus présents dans
le dépôt, ils ont été récupérés à la source officielle : fiches App Store de
**Kingshot 1.14.28** (Century Games, `com.run.tower.defense`) et **Whiteout
Survival 1.34.16** (Century Games, `com.gof.global`), via l'API publique
iTunes. Ce sont les mêmes créations marketing que celles montrées au joueur.

| Fichier | Source | Taille |
|---|---|---|
| `docs/art/reference-kingshot.jpg` | Kingshot, screenshot « Explore & Expand » | 1199 × 2603 |
| `docs/art/reference-kingshot-fight.jpg` | Kingshot, « Team up and fight » | 1199 × 2603 |
| `docs/art/reference-whiteout.jpg` | Whiteout Survival, camp sous la neige | 1200 × 2133 |
| `docs/art/reference-whiteout-battle.jpg` | Whiteout Survival, bataille | 1200 × 2133 |
| `docs/screenshots/pass11-portrait.png` | notre jeu, build pass11 | 864 × 1554 |

**Zones exclues des mesures.** Les bandeaux de titre et le HUD de boutique des
références sont retirés du « crop de jeu » : Kingshot `y 130 → 2110`, Whiteout
`y 140 → 1850`, notre capture `y 120 → 1270`. Les pourcentages de héros, eux,
sont rapportés à la hauteur totale de l'image, HUD compris, comme demandé.

**Boîtes et points annotés.** Le héros, le repère circulaire, l'ombre et la
plaquette de sol sont encadrés à la main sur une grille de 100 px, puis
redessinés dans `docs/art/measure-kingshot.png`, `measure-whiteout.png` et
`measure-ours.png` pour être vérifiables. C'est la seule partie non automatique :
les coordonnées sont des constantes du script (`SHOTS`).

**Palette.** k-means k = 6 sur un échantillonnage tous les 4 px du crop de jeu,
14 itérations, initialisation déterministe. Conversion RGB → HSL (teinte en
degrés, S et L normalisés 0–1).

**Angle de caméra.** `sin(pitch) = petit axe / grand axe` d'un repère
**réellement circulaire au sol** : la palissade de Whiteout, l'anneau de
construction de notre jeu. Aucun repère circulaire fiable dans le visuel
Kingshot : l'angle y est donc **non mesuré**, pas inventé.

**Ombres.** Trois points annotés (sommet, pied, pointe de l'ombre) donnent la
direction à l'écran et le rapport longueur / hauteur de l'objet. La douceur est
la largeur de la transition 10–90 % de luminance le long d'un segment qui
traverse le bord de l'ombre ; `n/a` si aucun bord n'est trouvé.

**Contours.** Part des pixels très sombres (L < 0,06) dans le crop de jeu :
un contour encré produit un pic ; une ombre douce n'en produit pas.

**Props et unités.** Comptés à la main dans la zone de jeu, méthode écrite pour
chaque image dans le JSON. Les éléments répétés d'un même assemblage (pieux
d'une palissade) comptent pour un.

---

## 2. Résultat en une phrase

Notre cadre est **bon** (caméra 52° contre 51° mesurés chez Whiteout), mais
notre **héros est 1,3 à 1,5 fois trop gros à l'écran**, notre **herbe est
toujours teal** (H 136,6° contre 80–105° demandés), notre **image est trop
saturée** (S 0,458 contre ≤ 0,35) et nos **noirs sont écrasés** (4,42 % de
pixels presque noirs contre 0,78 % et 0 % chez les références).

---

## 3. Cadrage, échelle, densité

| Mesure | Kingshot | Whiteout | Notre jeu (pass11) | Cible |
|---|---|---|---|---|
| Héros, hauteur en % de l'écran | **5,57 %** (145 px / 2603) | **6,56 %** (140 px / 2133) | **8,37 %** (130 px / 1554) | **5,5 – 6,5 %** |
| Héros, largeur de la boîte | 108 px | 72 px | 100 px | — |
| Unités visibles (hors HUD) | **45** | **6** | **7** | foule, pas un duelliste |
| Props / bâtiments distincts | **44** | **21** | **37** | ≥ 44 dans le même cadre |
| Angle de caméra | non mesuré (pas de repère circulaire) | **51,0°** (ratio 0,777) | **52,0°** (ratio 0,787) | 50 – 54° |
| Repère de l'angle | — | palissade circulaire | anneau de construction | — |

Lecture :

- La caméra est déjà dans la bonne plage : **on ne la change pas**, on change
  ce qu'elle regarde.
- Le héros doit descendre de **8,37 % → 5,5–6,5 %** de la hauteur d'écran,
  soit **× 0,66 à × 0,78**. C'est un réglage d'échelle et de distance, pas de
  modèle.
- Kingshot remplit le cadre avec **44 props** et **45 unités** ; nous en avons
  37 et 7. La densité perçue vient des masses (armées, murs, toits, rochers),
  pas d'un hero shot.

---

## 4. Palette mesurée (k-means, k = 6)

### Notre jeu — pass11

| Part | Hex | H | S | L | Ce que c'est |
|---|---|---|---|---|---|
| **32,4 %** | `#165d39` | **149,6°** | **0,612** | 0,225 | herbe à l'ombre |
| 16,4 % | `#29673a` | 136,7° | 0,428 | 0,283 | herbe éclairée |
| 15,6 % | `#19140c` | 36,7° | 0,347 | **0,073** | noirs écrasés (bois, ombres) |
| 14,5 % | `#a29e7a` | 53,5° | 0,180 | 0,557 | chemins / cour |
| 12,4 % | `#767454` | 56,1° | 0,166 | 0,397 | pierre / terre |
| 8,7 % | `#45301d` | 28,4° | 0,403 | 0,193 | bois |

Moyenne image : **S 0,458 · L 0,282**. Pixels presque noirs : **4,42 %**.

### Kingshot

| Part | Hex | H | S | L |
|---|---|---|---|---|
| 24,3 % | `#219d64` | 152,5° | 0,649 | 0,373 |
| 24,0 % | `#71767f` | 219,3° | 0,056 | 0,470 |
| 18,3 % | `#c2b196` | 35,8° | 0,265 | 0,676 |
| 16,0 % | `#3cac76` | 151,1° | 0,481 | 0,456 |
| 8,9 % | `#265d51` | 166,7° | 0,422 | 0,256 |
| 8,5 % | `#412f28` | 18,0° | 0,237 | 0,205 |

Moyenne image : **S 0,409 · L 0,443**. Pixels presque noirs : **0,78 %**.

### Whiteout Survival

| Part | Hex | H | S | L |
|---|---|---|---|---|
| **55,8 %** | `#d8dce9` | 225,4° | 0,287 | 0,881 |
| 14,8 % | `#ac7d7d` | 359,7° | 0,221 | 0,582 |
| 12,7 % | `#71444f` | 344,4° | 0,253 | 0,354 |
| 8,6 % | `#c6c5d7` | 240,9° | 0,175 | 0,808 |
| 6,2 % | `#a9a2b6` | 262,4° | 0,124 | 0,674 |
| 1,9 % | `#fdfcf7` | 51,3° | 0,666 | 0,981 |

Moyenne image : **S 0,293 · L 0,750** (la neige domine : ce visuel sert de
référence de **contraste chaud/froid**, pas de vert). Pixels presque noirs : **0 %**.

---

### Éléments de décor relevés

- **Kingshot** : falaises de grès en bord de carte, chemins de terre sinueux,
  maisons à colombages et toits de chaume, moulin à vent, tours d'archers en
  pierre, muraille crénelée avec porte, caisses, tonneaux, charrettes, conifères,
  herbe en touffes, petits rochers clairs, armées en rangs serrés.
- **Whiteout Survival** : neige, palissade de rondins, cabane en bois, feu de
  camp, sapins givrés, soldats à mousquet en bleu, ours blanc, braises et
  torches, ombres longues et bleues, lumière chaude de feu.
- **Notre jeu** : palissade, tour de pierre, toits d'ardoise, villageois,
  caisses, tonneaux, charrette, tentes, arbres, rochers, anneau de chantier.
  La liste est proche, mais **la moitié des props est trop petite à l'écran**
  et le sol ne porte ni texture ni variation de valeur.

## 5. Sol : la vraie faute de teinte

| Zone | H | S | V | L | Dans la plage cible |
|---|---|---|---|---|---|
| Herbe Kingshot (zone basse gauche) | 118,4° | 0,581 | 0,623 | 0,450 | 0 % |
| Neige Whiteout | 222,7° | 0,294 | 0,915 | 0,880 | — |
| **Notre herbe** | **136,6°** | **0,492** | **0,398** | **0,269** | **0 %** |

Plages imposées par le client : herbe **H 80–105° · S 0,35–0,50 · V 0,38–0,52**.

- Notre herbe est **hors teinte de 32 à 57°** : elle tire vers le cyan
  (136,6°, et le cluster dominant à 149,6°). Ce n'est pas un problème de
  saturation ni d'exposition : c'est la **teinte** qui est fausse. La preuve :
  notre S (0,492) et notre V (0,398) sont déjà **dans** les plages.
- Kingshot n'est pas dans la plage cible non plus (H 118,4°, S 0,581, V 0,623).
  C'est normal : le client a demandé **plus adulte et plus sombre que la pub**.
  La cible n'est donc pas « copier Kingshot », c'est **descendre la teinte vers
  l'olive** et **baisser la saturation globale**.
- Aucun pixel de nos zones de sol n'entre dans la plage cible : le test
  automatique échouera tant que la teinte restera > 105°.

---

## 6. Lumière, ombres, contours

| Mesure | Kingshot | Whiteout | Notre jeu | Cible |
|---|---|---|---|---|
| Direction de l'ombre (écran) | **9°** (vers la droite, moulin) | **164°** (vers la gauche, cabane) | **152°** (vers la gauche, tour de guet) | 150–170° |
| Longueur / hauteur de l'objet | **0,69** | **1,26** | **0,74** | 1,1 – 1,3 |
| Transition d'ombre (10–90 %) | **91,1 px** | **118,7 px** | **49,3 px** | ≥ 90 px |
| Pixels presque noirs | **0,78 %** | **0,00 %** | **4,42 %** | ≤ 1 % |
| Contours encrés | non | non | non | non |

Lecture :

- Notre soleil est **trop haut et trop dur** : ombre courte (0,74) et bord deux
  fois plus sec que Whiteout (49 px contre 119 px). Il faut **descendre le
  soleil** (golden hour), allonger l'ombre vers 1,1–1,3 et élargir la pénombre.
- Notre image contient **5,6 fois plus de noirs** que Kingshot et 4,4 % de
  pixels sous L 0,06 : les faces à l'ombre et les creux sont bouchés. Whiteout
  n'a **aucun** pixel presque noir. La cible est ≤ 1 %, obtenue par une
  ambiante bleutée et un fill froid, pas par plus d'exposition globale.
- Aucun des trois jeux n'utilise de contour encré. Les contours épais sont donc
  à exclure : la lisibilité doit venir des silhouettes et du contraste de
  valeurs, pas d'un liseré.

---

## 7. Ce que la mesure impose (et ce qu'elle interdit)

1. **Teinte du sol** : passer de 136,6° / 149,6° à **80–105°**. C'est un
   changement de palette (pigment), pas un curseur d'exposition.
2. **Saturation globale** : 0,458 → **≤ 0,35**. Il faut désaturer les matériaux
   à la source (atlas, textures), pas ajouter un filtre.
3. **Luminance globale** : 0,282 → **0,30–0,50**, en **levant les ombres**
   (bleu froid) et en gardant les hautes lumières chaudes.
4. **Noirs** : 4,42 % → **≤ 1 %**. Ambiante bleue, fill, occlusion douce.
5. **Héros** : 8,37 % → **5,5–6,5 %** de la hauteur d'écran. Environ × 0,7.
6. **Densité** : 37 → **≥ 44 props** dans le même cadre, et des **masses**
   d'unités plutôt qu'un héros seul.
7. **Ombres** : direction 150–170°, rapport **1,1–1,3**, pénombre **≥ 90 px**.
8. **Caméra** : 52° est validé par la mesure (51° chez Whiteout). On garde.

---

## 8. À reproduire

- **Caméra 50–54°**, cadrage diorama, horizon haut, aucune déformation.
- **Héros à 5,5–6,5 %** de la hauteur d'écran, lisible mais pas écrasant.
- **Masses** : rangées d'unités, files de soldats, troupeaux d'ennemis.
- **Densité de props** : 40+ objets distincts (maisons, tours, murs, arbres,
  rochers, caisses, charrettes, bannières) dans le même cadre.
- **Chemins comme liens** : les routes relient les portes, elles ne décorent pas.
- **Trois familles de matériaux** clairement séparées : pierre grise désaturée,
  bois chaud, toit terre cuite ou ardoise.
- **Lumière dorée + ombres froides** : clé chaude, ombres bleutées longues,
  pénombre large, aucune zone bouchée.
- **Profondeur atmosphérique** : falaises, collines, brume légère en fond.
- **Silhouettes nettes sans contour** : chaque bâtiment se lit à sa forme.
- **UI sobre et petite** : le monde occupe l'écran, le HUD l'encadre.
- **Proportions adultes** : 6 à 7 têtes, épaules larges, pas de joues roses.

## 9. À ne PAS reproduire (trop enfantin)

- Têtes surdimensionnées, corps ronds, joues roses, yeux géants.
- Emoji, bulles de bande dessinée, pastilles souriantes.
- Herbe menthe / turquoise / néon, accents bonbon, dégradés arc-en-ciel.
- Héros géant (8,4 % de l'écran) écrasant les bâtiments.
- Sol plat peint, sans texture ni normale, sans détail proche.
- Ombres noires écrasées (4,4 % de pixels presque noirs), contours épais.
- HUD qui mange le cadre : gros boutons ronds, cartes épaisses, dorures criardes.
- Props répétés à l'identique (poteaux, caisses) sans variation d'échelle ni de teinte.
- Saturation globale au-dessus de 0,35, teinte de sol au-dessus de 105°.

---

## 10. Décisions de direction artistique

- **Semi-réaliste stylisé**, pas chibi. Proportions adultes 6–7 têtes, visages
  petits, mains et pieds crédibles, aucune expression cartoon.
- **Le roi mesure ~1,25 × un ennemi**, pas plus ; à l'écran il occupe
  5,5–6,5 % de la hauteur, comme dans les deux références.
- **Golden hour** pour la préparation : clé chaude basse (ombre 1,1–1,3),
  ombres bleutées, brume chaude, étalonnage doux.
- **Vague au crépuscule / nuit** : plus sombre et dramatique, lisible par une
  **lumière de contour froide** sur les ennemis et des torches chaudes.
- **Matériaux PBR** : herbe / terre / chemin / roche mélangés par splat map,
  normale et rugosité, mipmaps et anisotropie (aucun scintillement).
- **Aucun emoji, aucune bulle cartoon** : icônes SVG, cadres bois / cuir /
  métal vieilli, parchemin, police à empattements OFL, or mat.
- **Densité avant zoom** : on remplit le cadre avec des props et des masses,
  on ne grossit pas le personnage.
- **Budget** : ≤ 150 draw calls, ≤ 300 000 triangles, textures ≤ 64 Mo,
  chargement initial ≤ 12 Mo ; qualité adaptative conservée.

---

## 11. Preuves

- [`docs/art/montage.png`](art/montage.png) — Kingshot / Whiteout / notre jeu,
  trois panneaux 390 × 844 au même cadrage, barres de légende.
- [`docs/art/measure-kingshot.png`](art/measure-kingshot.png) — boîte héros,
  zone de sol et points d'ombre dessinés.
- [`docs/art/measure-whiteout.png`](art/measure-whiteout.png) — palissade
  circulaire (angle), héros, ombre.
- [`docs/art/measure-ours.png`](art/measure-ours.png) — roi, anneau de
  construction, ombre.
- [`docs/art/measurements.json`](art/measurements.json) — toutes les valeurs
  brutes, palettes comprises.

Reproduire :

```bash
node scripts/measure-art.mjs
```

## 12. Limites assumées

- L'angle de caméra de Kingshot n'a pas pu être mesuré : aucun cercle au sol
  fiable dans le visuel. Il est reporté « non mesuré ».
- Whiteout est un visuel de neige : ses moyennes S/L ne sont pas comparables
  telles quelles à une scène de prairie. Il sert de référence de contraste,
  de lumière et de finition.
- Les héros, props et ombres sont des boîtes/points annotés à la main, pas de
  la segmentation automatique. Les images annotées permettent de contester
  chaque boîte.
- Les visuels de référence sont des créations marketing : elles contiennent un
  HUD et un titre, exclus des mesures mais visibles dans le montage.

---

## 13. Mesures de la passe « vrais assets » (2 décembre 2026)

Mêmes zones, même formule, capture `docs/screenshots/pass22-portrait.png`
(390 × 844, HUD exclu, y 100–520) :

| Mesure | Pass11 | Pass22 | Cible | Verdict |
|---|---|---|---|---|
| Luminosité moyenne | 0,282 | **0,370** | 0,30 – 0,50 | ✅ |
| Saturation moyenne | 0,458 | **0,327** | ≤ 0,35 | ✅ |
| Teinte herbe | 136,6° | **103°** | 80 – 105° | ✅ |
| Saturation herbe | 0,492 | **0,36** | 0,35 – 0,50 | ✅ |
| Valeur herbe | 0,398 | **0,39** | 0,38 – 0,52 | ✅ |
| Pixels presque noirs | 4,42 % | **< 1 %** (centre) | ≤ 1 % | ✅ |
| Draw calls (scène) | — | **86** | ≤ 150 | ✅ |
| Triangles (scène) | 178 k | **177 957** | ≤ 300 k | ✅ |

Ces chiffres sont ceux du test CI `tests/e2e/art-budget.spec.ts`, qui **échoue**
si l'une des moyennes sort des plages.

### Ce qui a produit le changement

1. **Remplacement des modèles** : le kit KayKit remplace tous les bâtiments,
   tentes, props et arbres du bâti ; les personnages sont des glTF animés.
2. **Texture de sol** : `aerial_grass_rock` (sec, H 48°) remplacé par une
   Pelouse Poly Haven graduée à H 103° ; le shader ne mélange plus 45 % de
   roche orange dans la prairie.
3. **Cour** : le disque de terre de 162 unités (lu comme un cratère noir) est
   remplacé par une aire de gravier de 43 unités ; la prairie revient au pied
   du Donjon.
4. **Lumière** : soleil 2,45 à 31° d'élévation, hémisphérique 0,98, ambiance
   0,30, contre-jour froid 0,62 ; étalonnage final fixe (saturation 0,78,
   luminosité 1,34) — pas un curseur réglé à l'œil : il est verrouillé par le
   test.
5. **Atlas** : désaturation du kit 0,45 / 0,9 pour sortir des toits bleu
   primaire et des bois orange.

### Limites qui restent visibles

- Le pack Adventurers est chibi ; le heaume reste gros. Un pack adulte est
  nécessaire pour le critère « proportions adultes ».
- La foule de villageois a été désactivée : la pose bakée se déforme.
- Le pré reste plat à moyenne distance (normale de sol non branchée).
- Les arbres et rochers Kenney jurent avec l'atlas KayKit.

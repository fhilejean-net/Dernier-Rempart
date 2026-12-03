# Passe D7 — retours de jeu du 3 décembre

Quatre retours précis, puis une vraie partie. Chaque point a une preuve
committée dans `docs/` ou `test/`.

## 1. Les chemins ne s'arrêtent plus net

Le ruban de route s'effile sur les derniers mètres (`roadGeometry(...,
taperWorld)`) et chaque arrivée ennemie se termine sur une clairière de
rassemblement : disque de sable, tentes et fanions. L'apron de porte a aussi été
élargi pour que la route entre dans l'enceinte au lieu de buter contre elle.

Preuve : `docs/screenshots/pass-d-road-end.png` (l'extrémité se referme en
clairière ronde, plus de coupure rectiligne), `pass-d-gate-guard.png`.

## 2. Améliorer ne grossit plus

`GROWTH` est passé de `[0,8 ; 0,9 ; 1 ; 1,08 ; 1,16]` à `[1 ; 1 ; 1 ; 1 ; 1]`.
Les paliers gagnent des **détails** et non du volume :

- palier 2 : terrasse de pierre ;
- palier 3 : aile latérale ;
- palier 4 : parapet ;
- palier 5 : seconde aile et second fanion.

Les offsets sont restés sous 0,4 H pour ne pas empiéter sur la cour. L'aile
utilise `building_home_A_blue` : la variante B embarque un arbre dont la
texture de feuillage est un masque alpha, qui devenait un buisson de bruit
noir et blanc une fois fusionné dans la parcelle. Même problème pour les tours
du kit (Donjon niveau 2+ et palier 5) : elles portaient ce feuillage et se
voyaient de loin comme un nuage coloré. Elles sont remplacées par des remparts
et une seconde aile ; le château du niveau 10 reste propre.

Preuve : `docs/pass-d-tiers.json` mesure les trois bâtiments à chaque palier :
la **hauteur ne bouge pas** (archers 146,2 ; taverne 98,6 ; ferme 78,2 du
niveau 1 au niveau 5), seules les annexes ajoutent quelques unités de largeur.
`test/buildings.test.ts` vérifie l'amplitude de `GROWTH` et le fait que chaque
palier tient dans sa parcelle ; `docs/pass-d-audit.json` ne signale aucun
modèle hors bornes (Donjon 1→10, archers 1→5).

## 3. Une tour par porte

`gateGuardPoints()` crée un emplacement par angle de porte réel (les routes
ouest fusionnent, `gateAngles` déduplique), à 79–95 u de la porte, hors des
routes et hors des trois cercles de l'annonce. Ces emplacements sont toujours
déverrouillés et `GATE_GUARD_KIND = 'archers'` : chacun offre une tour.

Preuve : `test/gates.test.ts` (3 tests, donjons 1/2/5/10),
`docs/screenshots/pass-d-gate-guard.png` (rond et fantôme de tour à la porte).

## Budget de rendu

Les emplacements de porte et les clairières de rassemblement ajoutaient des
appels de dessin ; le village plein est passé au-dessus du plafond de 150.
Trois regroupements gardent la même image :

- un bâtiment intact (corps + annexes, même atlas) tient en **un seul mesh** ;
  les états de dégâts gardent leurs deux holders pour retirer les annexes ;
- chaque route est cuite en deux meshes (terre + sable) au lieu de cinq, et le
  merge reste **par route** pour que le frustum culling continue de travailler ;
- le disque lumineux des cercles est cuit dans la texture du rond pointillé ;
- le fantôme d'une tour de porte n'apparaît qu'à l'approche (300 u).

Mesure locale sur `?debug=village` (34 parcelles, Donjon 10, palier 3) :
**133 appels, 260 098 triangles** ; la porte CI `playwright.art.config.ts`
passe, et les captures `pass-d-village.png` / `pass-d-gate-guard.png` sont
identiques après ces regroupements.

## 4. Pièce plus douce

`COIN_MIX` : volume 0,32, passe-bas 3,6 kHz, `pitchStep` 1,035, falloff 0,97,
chaîne limitée à 8 pièces. `AudioEngine.sample()` accepte un filtre passe-bas
optionnel, les autres sons sont inchangés.

Preuve : test dans `test/audio.test.ts` (10 tests), page `?debug=audio`.

## Partie réelle

`docs/pass-d-play.json` : 4 vagues jouées au clavier, 26 ennemis tués, 2
bâtiments construits, 0 erreur console. Captures `pass-d-play-1..4.png`.

Constats de la partie :

1. les vagues s'empilent en file indienne derrière le premier bâtiment posé sur
   la route ; à la vague 4, 14 ennemis faisaient la queue au pont et le Donjon
   était encore à 1200/1200 PV ;
2. la porte reste une simple brèche dans la palissade, sans châtelet ;
3. les routes traversent les rivières sur un ruban de sable plat, sans pont.

## Trois améliorations proposées

1. **Répartir l'assaut** : faire diverger les ennemis vers plusieurs brèches
   (ou contourner un bâtiment qui bloque) et donner un rôle aux archers
   ennemis, pour que le Donjon soit réellement menacé.
2. **Des châtelets aux portes** : deux tours et un linteau à chaque arrivée,
   ce qui cadre aussi le nouvel emplacement de garde.
3. **De vrais ponts** : tablier bois, garde-corps et culées à chaque traversée
   de rivière, avec le sable qui s'arrête aux berges.

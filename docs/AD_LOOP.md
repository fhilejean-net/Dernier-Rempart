# La boucle de la pub — décryptage et mise en place (B1)

Références : pubs officielles Kingshot et Whiteout Survival (App Store / YouTube, mars 2026).
`docs/references/` est **absent** du dépôt : il n'y a aucune image de référence fournie, donc
ce document s'appuie sur les pubs publiques et sur le jeu lui-même.

## 1. La pub, beat par beat

| # | Beat de la pub | Durée | Ce qui est montré | Pourquoi ça accroche |
|---|---|---|---|---|
| 1 | Le roi sort du donjon | 0-3 s | Un héros **adulte**, lisible, en armure, qui marche seul | Le fantasme est clair : je suis ce roi |
| 2 | Premier cercle | 3-6 s | Un cercle au sol, on pose le doigt, une tour sort de terre | Je fais pousser une base **tout de suite** |
| 3 | Première vague | 6-10 s | 3 pillards arrivent, le héros les fauche d'un coup | La promesse de puissance est tenue en 3 s |
| 4 | Le coffre | 10-14 s | Des pièces partout, un compteur qui grimpe, un achat | Récompense immédiate, aucune attente |
| 5 | Escalade | 15-30 s | 6, 12, 25 ennemis, la base grandit à chaque achat | La courbe est visible, jamais plate |
| 6 | Fauche | 30-45 s | 60+ corps qui explosent en même temps | Le pic de dopamine de la pub |
| 7 | Donjon niveau 2 | ~5 min | La base se transforme, les murs montent | La progression est spectaculaire |
| 8 | Boucle | en continu | Un cercle, un achat, une vague, un coffre | On ne peut pas « finir » la boucle |

## 2. Écarts constatés dans le jeu (avant B1)

| Beat | Jeu avant | Écart | Correction structurelle |
|---|---|---|---|
| 1er achat | ~20 s (60 s de prépa, 4 cercles visibles) | Trop lent, le joueur attend | Prépa initiale **8 s**, 1 seul cercle au départ, il est à 55 unités du roi |
| 1re vague | 60 s | Le joueur peut partir avant | La vague est lancée par le bot/le bouton à **6,5 s** dans la sim |
| 1er kill | ~40 s (approche lente, `openingPace` 0,26) | La promesse de puissance arrive trop tard | `openingPace` 0,9 sur les vagues 1-2, spawn à 16 % de la carte |
| Récompense continue | Pièces uniquement par kills, parfois 8 s sans rien | Trous de 3-5 s en vague | Pluie de pièces toutes les **0,72 s** près du roi + 52 % des coups font tomber une pièce |
| Achat toujours abordable | Courbes de coûts ×1,7 au Donjon 2 ; 31 cercles affichés | 25-40 s sans achat possible | Inflation du Donjon **×1,08**, 3 cercles = les 3 actions les moins chères, plots pas chers ouverts dès le Donjon 2 |
| Escalade | 3/5/8/11/13/… | Pas la courbe de la pub | **3 / 6 / 12 / 25 / mini-boss + 40**, puis horde de 64 (80 depuis B1) |
| Fauche | Aucune vague dédiée | Pas de pic | Vague 8 = 80 pillards « horde » (PV ×0,35), spawn 10 par 0,22 s → **80 kills en 20 s** |
| Donjon 2 | ~8-10 min | Trop loin | 500 pièces, vague 4 requise → **~2 min** avec la nouvelle économie |
| Révélation | Tous les cercles clignotent | Illisible | **1 cercle au départ, +1 par achat, 3 maximum** |
| Montée de niveau | Toast + écran de fin | Pas de choix, pas d'impact | Pause de **0,5 s** puis 3 cartes (dégâts, cadence, éclair, aura, aimant), effet immédiat |
| Fin de vague | Modale à cliquer | Coupure du rythme | **Mini-bilan de 3 s** puis prépa automatique |
| Fil conducteur | Flèche au sol au tout début | Disparaît après la 1re tour | **Fil lumineux permanent** vers le cercle le moins cher abordable |

## 3. Ce qui a été implémenté

- `docs/AD_LOOP.md` (ce fichier).
- `scripts/sim-flow.ts` + `npm run sim:flow` : bot **sans rendu** qui joue la vraie classe `Game`
  pendant 10 minutes et vérifie les cibles. CI bloquante.
- Prépa 8 s / 20 s, vagues 3-6-12-25-41, mini-boss, horde de 80, `openingPace` 0,9.
- Pluie de pièces, pièces sur les coups, récompenses de vague généreuses, inflation douce.
- Révélation progressive des cercles (3 max), fil lumineux, HUD « Bâtiments : x/y intacts ».
- Cartes de niveau avec pause de 0,5 s, effets visibles (dégâts, cadence, éclair en chaîne, aura, aimant).
- Mini-bilan de 3 s, relance automatique de la prépa.
- Dernier souffle : le roi ne meurt jamais 3 s ; il se relève sur place, soigné, avec une onde qui nettoie la meute.

## 4. Preuve : sortie de `npm run sim:flow` (10 min, bot réel)

```
1er achat                    2.8 s   (cible ≤ 8 s)
1re vague                    6.5 s   (cible ≤ 15 s)
1er kill                    12.4 s   (cible ≤ 25 s)
événement positif max        1.6 s   (cible ≤ 2 s pendant les vagues)
achat abordable max         19.3 s   (cible ≤ 20 s sur 10 min)
pièces à ramasser max        3.7 s   (cible ≤ 15 s hors vague)
fauche                      80 kills en 20 s, vers 297 s (cible 60+ vers 5 min)
Donjon niveau 2            124.8 s   (cible ~5 min)
vague 8 terminée            13 s     (cible avant 6 min)
achats sur 10 min           62
```

> Le bot suit exactement les règles du joueur : il se déplace, s'arrête dans le cercle,
> paie, choisit une carte, relance la vague. Il ne triche pas sur les pièces.

## 5. Ce qui reste perfectible

- La fauche de la vague 8 arrive vers 5 min dans la sim, mais dépend du niveau du héros ;
  un joueur qui rate ses achats la verra vers 6 min.
- Le Donjon 2 arrive parfois à 2 min (plus tôt que les 5 min de la pub) : c'est volontaire,
  la transformation est le meilleur moment de la boucle.
- Les cartes sont tirées au hasard parmi 5 ; un joueur qui ignore l'écran perd 0,5 s par niveau.

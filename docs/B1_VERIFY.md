# B1 — vérification de la boucle addictive sur 10 minutes

> Mesure faite avec le bot réel `npm run sim:flow` (2 décembre 2026), qui joue
> la vraie classe `Game` sans rendu pendant **600 s de temps simulé**. Trois
> exécutions, dont deux instrumentées (`SIM_GAPS=1 SIM_DEBUG=1`) pour dater les
> trous. Aucune valeur de ce document n'est estimée : tout vient des journaux.

## Comment reproduire

```bash
npm run sim:flow                          # rapport + code de sortie (1 si une cible manque)
SIM_GAPS=1 SIM_DEBUG=1 npm run sim:flow   # + fenêtres de trou et état toutes les 2 s
```

Le bot tourne en ~15 s de temps réel (pas de rendu) et simule 600 s de jeu.
Il pilote les mêmes gestes qu'un joueur de pub : se déplacer, rester immobile
dans un cercle pour construire, ramasser les pièces, lancer la vague, acheter
le Donjon dès qu'il est payable, choisir une carte de niveau.

## Résultats des trois exécutions

| Cible du bot | Run A | Run B | Run C | Verdict |
|---|---|---|---|---|
| 1er achat ≤ 8 s | 2,8 s | 2,8 s | 2,8 s | tenu |
| 1re vague ≤ 15 s | 6,5 s | 6,5 s | 6,5 s | tenu |
| 1er kill ≤ 25 s | 12,4 s | 12,3 s | 12,2 s | tenu |
| événement positif ≤ 2 s en vague | 1,2 s | 1,6 s | 1,2 s | tenu |
| **achat abordable toujours ≤ 20 s** | **32,0 s** | **20,1 s** | **20,8 s** | **manqué** |
| pièces à ramasser ≤ 15 s hors vague | 3,7 s | 3,7 s | — | tenu |
| fauche 60+ en < 20 s | 78 @ 280 s | 78 @ 278 s | 80 @ 284 s | tenu |
| Donjon 2 vers 5 min | 116,8 s | 115,8 s | 115,0 s | tenu |
| vague 8 avant 6 min | 13,0 s | 14,0 s | 14,0 s | tenu |
| achats sur 10 min (≥ 8) | 63 | 62 | 62 | tenu |

Fin de run typique : niveau héros 6, Donjon 3 (niveau 3 vers 405–425 s),
1 543 pièces en poche, vague 14 en cours à 600 s.

Durées de vagues (run A) : 1 → 6,8 s · 2 → 8,7 s · 3 → 12,0 s · 4 → 18,3 s ·
5 → 32,4 s · 6 → 16,2 s · 7 → 20,8 s · 8 → 27,2 s · 9 → 29,4 s · 10 → 20,5 s ·
11 → 26,7 s · 12 → 35,8 s · 13 → 37,3 s.

## Point par point (brief B1 / C6)

| # | Point demandé | Fait ? | Preuve |
|---|---|---|---|
| 1 | 1er achat ≤ 8 s | oui | 2,8 s, identique sur les 3 runs |
| 2 | 1re vague ≤ 15 s | oui | 6,5 s |
| 3 | 1er kill ≤ 25 s | oui | 12,2–12,4 s |
| 4 | événement positif au moins toutes les 2 s pendant les vagues | oui | pire intervalle 1,2 s (run A), 1,6 s (run B), 1,2 s (run C) ; le bot compte kills, pièces, achats et cartes comme événements positifs |
| 5 | jamais plus de 15 s sans pièces ni achat abordable | **non** | pire trou **32,0 s** (run A), 20,1 s et 20,8 s (runs instrumentés) → au-delà de 15 s **et** au-delà de la cible 20 s du bot. Détail ci-dessous |
| 6 | escalade 3 → 6 → 12 → 25 → mini-boss + 40 | oui | timeline : vague 1 = 3, 2 = 6, 3 = 12, 4 = 25, 5 = 41 ennemis. Composition exacte de la vague 5 (`src/game/waves.ts`, `SCRIPTED[5]`) : 1 `chef_bande` + 40 `bandit`, et `miniBoss = wave === 5` passe `isBoss: true` |
| 7 | fauche de 60+ ennemis en moins de 20 s vers 5 min | oui | 78 tués dans la meilleure fenêtre de 20 s à t = 280 s (run A), 78 @ 278 s, 80 @ 284 s. La horde de la vague 8 (80 corps) est tuée en 15,7–27,2 s |
| 8 | Donjon niveau 2 vers 5 min avec transformation spectaculaire | partiel | timing : **115–117 s** (≈ 2 min), donc bien avant 5 min. La « transformation spectaculaire » est visuelle : **non mesurée par le bot** |
| 9 | fil lumineux vers le prochain achat abordable | non mesuré | la cible existe et change (`guide=s2` à t = 107 s, `guide=s6` à t = 383 s dans le run debug) et le bot s'en sert pour se déplacer, mais le **rendu** du fil n'est asserté par aucun test |
| 10 | révélation progressive des cercles | partiel | `SIM_DEBUG` montre 3 cercles maximum puis 2 après achats (`vis=s2,s1,s3` à t = 95 s, `vis=s6,s3` à t = 372 s, `vis=s10,s9,s6` à t = 514 s). La règle « un nouveau cercle par achat » n'est pas assertée |
| 11 | montée de niveau du héros en pleine vague avec 3 cartes à choisir | partiel | 5 cartes choisies par run, en pleine vague (`damage@112s`, `lightning@156s`, `lightning@284s`, `lightning@383s`, `damage@546s`), héros niveau 6 à 600 s. Le **nombre de cartes affichées (3)** n'est pas journalisé par le bot |
| 12 | mini-bilan de fin de vague de 3 s | non mesuré | les lignes `summary` existent dans la timeline (ex. `43.5 s summary bilan vague 2 · 6 tués · +94`) mais leur durée n'est pas chronométrée : le bot relance la vague dès `prepLeft ≤ 1.5` |

## Le point en échec : achat abordable

Le bot mesure l'écart maximal entre deux instants où **au moins un achat est
payable** (`guideTarget()` ou amélioration du Donjon possible). Trois fenêtres
reviennent dans les journaux instrumentés :

| Moment | Bourse | Cercle le moins cher | Phase |
|---|---|---|---|
| t = 70–72 s | 109 → 145 | 169 (`s1`) | vague 3 |
| t = 102 s | 137 | 228 (`s2`) | vague 4 |
| t = 380 s | 792 | 948 (`s6`) | vague 10 |
| t = 564–568 s | 1 283 → 1 511 | 1 535 (`s6`) | vague 14 |

Diagnostic : après les deux premiers cercles (169–180 pièces), le suivant passe
à 228–270 pièces alors que le revenu de vague ne permet pas de les atteindre en
20 s. Ce n'est pas un bug de boucle mais un **trou d'économie** entre la
2e et la 3e construction ; il se reproduit à chaque palier de prix, plus tard
dans la partie (t ≈ 380 s et t ≈ 565 s).

Conséquence : la cible du bot (20 s) est manquée dans **3 runs sur 3**
(32,0 s / 20,1 s / 20,8 s — la variance vient des cartes tirées au hasard), et
la cible du brief (15 s) est manquée plus franchement.

Piste (non appliquée ici : ce document est le seul fichier que ce travail a le
droit d'écrire) : lisser le prix du 3e cercle ou créditer une prime de fin de
vague indexée sur le prix du cercle suivant, puis relancer ce bot.

## Ce que le bot ne mesure pas

- Le rendu du **fil lumineux**, des **cartes de niveau** (3 choix) et du
  **mini-bilan de 3 s** : ce sont des éléments d'interface, absents d'un run
  sans rendu.
- La **transformation du Donjon** au niveau 2 et le HUD « Bâtiments : x/y
  intacts » (ce dernier appartient à C2, non implémenté).
- Le **nombre de cercles révélés par achat** (seulement le plafond de 3).

## Conclusion

Sur les 12 points du brief : **6 tenus** (rythme d'ouverture, événement
positif, escalade, fauche, timing du Donjon 2, achats), **3 partiels**
(Donjon « spectaculaire », révélation des cercles, cartes de niveau),
**2 non mesurés** (fil lumineux, mini-bilan de 3 s) et **1 manqué** :
« jamais plus de 15 s sans achat abordable » (32,0 s au pire, 20–21 s en
régime). Les éléments purement visuels restent à couvrir par une capture ou un
test d'écran.

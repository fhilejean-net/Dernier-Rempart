# Équilibrage long terme

Mesure automatique du **vrai `Game`** (sans rendu), pas d’un modèle.

- Commande : `npx vite-node scripts/balance-bot.ts --hours=3`
- Graines : actif `20261204`, passif `20261205`, exploit `20261206`
- Fenêtre : 3 h simulées par profil, pas de 0.05 s (20 Hz, comme la boucle de jeu) ; fenêtre longue dédiée de 12.0 h pour les paliers
- Temps machine : actif 65.7 s · passif 29.0 s · exploit 28.0 s

## Résultats par profil

| profil | vagues | Donjon | héros | pièces gagnées | fosse | entraînement | autres | défaites |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| actif | 21 | 5 | 10 | 968982 | 0.0 % | 0.0 % | 100.0 % | 0 |
| passif | 28 | 7 | 16 | 1236579 | 0.0 % | 0.0 % | 100.0 % | 0 |
| exploit | 18 | 5 | 16 | 444636 | 0.0 % | 0.0 % | 100.0 % | 60 |

La colonne « fosse » est la part des pièces créditées pendant une manche de fosse (ou en station debout dans l’arène en préparation) ; « entraînement » celle créditée pendant une séance. L’entraînement ne donne pas de pièces directement : son apport est en points permanents, pas en or.

## Paliers du Donjon

| Donjon | actif 3 h | passif 3 h | exploit 3 h | actif long |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 0.0 min | 0.0 min | 0.0 min | 0.0 min |
| 2 | 5.7 min | 5.0 min | 5.1 min | 5.7 min |
| 3 | 19.9 min | 16.8 min | 15.1 min | 19.9 min |
| 4 | 34.8 min | 28.8 min | 25.5 min | 34.8 min |
| 5 | 50.4 min | 41.7 min | 45.1 min | 50.4 min |
| 6 | n/a | 56.5 min | n/a | n/a |
| 7 | n/a | 2.41 h | n/a | n/a |
| 8 | n/a | n/a | n/a | n/a |
| 9 | n/a | n/a | n/a | n/a |
| 10 | n/a | n/a | n/a | n/a |

Mesure longue dédiée : profil actif simulé 12.0 h, Donjon 10 à n/a (21 vagues, 0 défaites, série max 0 à la vague 0).

Coûts réels : 2: 380 · 3: 722 · 4: 1372 · 5: 2606 · 6: 4952 · 7: 9409 · 8: 17877 · 9: 33967 · 10: 64538 pièces.

## Courbe de puissance (profil actif)

| temps | Donjon | héros | dégâts | cadence | PV | dégâts × cadence × PV | score |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 min | 2 | 2 | 48 | 1.41 | 529 | 35692 | 40689 |
| 20 min | 3 | 4 | 79 | 1.76 | 726 | 100550 | 121062 |
| 30 min | 3 | 5 | 92 | 2.04 | 963 | 180747 | 230633 |
| 40 min | 4 | 6 | 174 | 2.3 | 1117 | 447685 | 590945 |
| 50 min | 4 | 8 | 198 | 2.5 | 1275 | 631115 | 873463 |
| 60 min | 5 | 10 | 245 | 2.58 | 1452 | 918400 | 1322496 |
| 70 min | 5 | 10 | 245 | 2.79 | 1452 | 992875 | 1437683 |
| 80 min | 5 | 10 | 245 | 2.79 | 1452 | 992875 | 1437683 |
| 90 min | 5 | 10 | 245 | 2.79 | 1452 | 992875 | 1437683 |
| 100 min | 5 | 10 | 245 | 2.79 | 1452 | 992875 | 1437683 |
| 110 min | 5 | 10 | 245 | 2.79 | 1452 | 992875 | 1437683 |
| 120 min | 5 | 10 | 245 | 2.79 | 1452 | 992875 | 1437683 |
| 130 min | 5 | 10 | 245 | 2.79 | 1452 | 992875 | 1437683 |
| 140 min | 5 | 10 | 245 | 2.79 | 1452 | 992875 | 1437683 |
| 150 min | 5 | 10 | 245 | 2.79 | 1452 | 992875 | 1437683 |
| 160 min | 5 | 10 | 245 | 2.79 | 1452 | 992875 | 1437683 |
| 170 min | 5 | 10 | 245 | 2.79 | 1452 | 992875 | 1437683 |
| 180 min | 5 | 10 | 245 | 2.79 | 1452 | 992875 | 1437683 |

## Défaites par vague (profil actif)

| vague | départs | défaites | taux |
| ---: | ---: | ---: | ---: |
| 1 | 1 | 0 | 0 % |
| 2 | 1 | 0 | 0 % |
| 3 | 1 | 0 | 0 % |
| 4 | 1 | 0 | 0 % |
| 5 | 1 | 0 | 0 % |
| 6 | 1 | 0 | 0 % |
| 7 | 1 | 0 | 0 % |
| 8 | 1 | 0 | 0 % |
| 9 | 1 | 0 | 0 % |
| 10 | 1 | 0 | 0 % |
| 11 | 1 | 0 | 0 % |
| 12 | 1 | 0 | 0 % |
| 13 | 1 | 0 | 0 % |
| 14 | 1 | 0 | 0 % |
| 15 | 1 | 0 | 0 % |
| 16 | 1 | 0 | 0 % |
| 17 | 1 | 0 | 0 % |
| 18 | 1 | 0 | 0 % |
| 19 | 1 | 0 | 0 % |
| 20 | 1 | 0 | 0 % |
| 21 | 1 | 0 | 0 % |
| 22 | 1 | 0 | 0 % |

## Cibles

- **OK** — Donjon 2 vers 5 min (2–8 min) : 5.7 min (profil actif, mesure réelle)
- **OK** — Donjon 5 vers 45 min (20–70 min) : 50.4 min (profil actif, mesure réelle)
- **ÉCHEC** — Donjon 10 vers 8–10 h (6–15 h) : non atteint en 12.0 h (profil actif, fenêtre longue dédiée)
- **OK** — fosse en boucle ≤ 35 % de l’argent actif : 0.0 % (0 pièces de fosse / 968982 pièces actives)
- **OK** — entraînement plafonné : 0 / 1 (points permanents ≤ plafond à chaque pas)
- **OK** — aucune vague infranchissable (actif long) : 0 défaite(s), série max 0 (vague 0), 21 vagues (filet de sécurité détecté)

### Tolérances

Donjon 2 : 5 min ± 3 min. Donjon 5 : 45 min ± 25 min. Donjon 10 : 9 h ± 3 h. Ces bandes absorbent la variance des choix du bot sans masquer une dérive de courbe.

## Conclusions

1. **Rythme du Donjon.** 2 à 5.7 min, 5 à 50.4 min, 10 à n/a. Le niveau 10 n’est pas atteint dans la fenêtre : la cible 8–10 h n’est pas démontrée, et le harnais le dit.
2. **Fosse.** Elle pèse 0.0 % des revenus du profil exploit et 0.0 % de ceux du profil actif. Le plafond de 35 % tient.
3. **Entraînement.** 0 points pour un plafond de 1, 0 min de séance cumulées (0 points/h). Le plafond n’a jamais été franchi.
4. **Difficulté.** 0 défaite(s) sur 22 vagues lancées pour le profil actif ; série maximale 0, à la vague 0. 

Fenêtre longue : 21 vagues en 12.0 h, 0 défaites, série maximale 0 à la vague 0.
5. **Filet de sécurité.** Présent dans le jeu.


## Porte CI

```bash
npx vite-node scripts/balance-bot.ts --hours=3 --check --long-hours=12
```

`--check` sort en code 1 si une cible échoue. Pour la brancher comme script npm (fichier `package.json`, lot d’un autre agent) : `"balance:check": "vite-node scripts/balance-bot.ts --hours=3 --check"`. Le job CI doit l’appeler tel quel ; le temps machine mesuré est d’environ 60 s.

## Limites

- Le bot ne simule ni la visée manuelle ni les esquives parfaites : il surestime un peu la difficulté des vagues tardives et sous-estime la puissance d’un joueur habile.
- La comparaison des profils porte sur 3 h ; les paliers lointains sont mesurés sur 12 h. Un palier non atteint est rapporté comme non mesuré, jamais extrapolé.
- Le coût en temps machine dépend de la machine ; la simulation reste déterministe à graine et version de code égales.

# Équilibrage long terme

Mesure automatique du **vrai `Game`** (sans rendu), pas d’un modèle.

- Commande : `npx vite-node scripts/balance-bot.ts --hours=3`
- Graines : actif `20261204`, passif `20261205`, exploit `20261206`
- Fenêtre : 3 h simulées par profil, pas de 0.05 s (20 Hz, comme la boucle de jeu) ; fenêtre longue dédiée de 12.0 h pour les paliers
- Temps machine : actif 7.8 s · passif 8.4 s · exploit 7.0 s

## Résultats par profil

| profil | vagues | Donjon | héros | pièces gagnées | fosse | entraînement | autres | défaites |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| actif | 36 | 8 | 29 | 2190917 | 1.7 % | 1.0 % | 97.4 % | 20 |
| passif | 42 | 9 | 32 | 3825754 | 0.0 % | 0.1 % | 99.9 % | 27 |
| exploit | 25 | 6 | 23 | 532347 | 10.8 % | 0.0 % | 89.2 % | 62 |

La colonne « fosse » est la part des pièces créditées pendant une manche de fosse (ou en station debout dans l’arène en préparation) ; « entraînement » celle créditée pendant une séance. L’entraînement ne donne pas de pièces directement : son apport est en points permanents, pas en or.

## Paliers du Donjon

| Donjon | actif 3 h | passif 3 h | exploit 3 h | actif long |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 0.0 min | 0.0 min | 0.0 min | 0.0 min |
| 2 | 5.2 min | 4.7 min | 4.6 min | 5.2 min |
| 3 | 16.4 min | 14.1 min | 14.4 min | 16.4 min |
| 4 | 27.9 min | 23.9 min | 23.3 min | 27.9 min |
| 5 | 41.6 min | 35.1 min | 35.5 min | 41.6 min |
| 6 | 57.0 min | 48.3 min | 1.19 h | 57.0 min |
| 7 | 1.22 h | 1.04 h | n/a | 1.22 h |
| 8 | 2.74 h | 1.47 h | n/a | 2.74 h |
| 9 | n/a | 2.11 h | n/a | 3.40 h |
| 10 | n/a | n/a | n/a | n/a |

Mesure longue dédiée : profil actif simulé 12.0 h, Donjon 10 à n/a (39 vagues, 177 défaites, série max 153 à la vague 40).

Coûts réels : 2: 500 · 3: 950 · 4: 1805 · 5: 3429 · 6: 6516 · 7: 12380 · 8: 23523 · 9: 44694 · 10: 84918 pièces.

## Courbe de puissance (profil actif)

| temps | Donjon | héros | dégâts | cadence | PV | dégâts × cadence × PV | score |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 min | 2 | 3 | 52 | 1.41 | 496 | 36179 | 39941 |
| 20 min | 3 | 5 | 74 | 1.69 | 647 | 81127 | 94757 |
| 30 min | 4 | 6 | 90 | 1.86 | 819 | 137507 | 169408 |
| 40 min | 4 | 8 | 124 | 2.11 | 1058 | 276982 | 363400 |
| 50 min | 5 | 10 | 197 | 2.38 | 1170 | 546891 | 743772 |
| 60 min | 6 | 12 | 259 | 2.58 | 1452 | 968766 | 1375647 |
| 70 min | 6 | 15 | 283 | 2.79 | 1512 | 1194163 | 1729148 |
| 80 min | 7 | 17 | 328 | 3 | 1645 | 1621576 | 2393447 |
| 90 min | 7 | 19 | 350 | 3 | 1776 | 1864906 | 2819738 |
| 100 min | 7 | 20 | 365 | 3 | 1776 | 1945489 | 2941579 |
| 110 min | 7 | 21 | 365 | 3.09 | 1845 | 2078039 | 3183555 |
| 120 min | 7 | 23 | 365 | 3.09 | 1913 | 2155003 | 3301464 |
| 130 min | 7 | 25 | 380 | 3.09 | 1913 | 2244263 | 3438212 |
| 140 min | 7 | 25 | 380 | 3.17 | 1913 | 2306604 | 3579849 |
| 150 min | 7 | 26 | 395 | 3.17 | 1913 | 2398344 | 3722230 |
| 160 min | 7 | 27 | 395 | 3.26 | 1913 | 2463164 | 3872094 |
| 170 min | 8 | 28 | 425 | 3.26 | 1981 | 2745242 | 4315521 |
| 180 min | 8 | 29 | 441 | 3.26 | 1981 | 2850252 | 4480595 |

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
| 23 | 1 | 0 | 0 % |
| 24 | 1 | 0 | 0 % |
| 25 | 1 | 0 | 0 % |
| 26 | 1 | 0 | 0 % |
| 27 | 1 | 0 | 0 % |
| 28 | 1 | 0 | 0 % |
| 29 | 1 | 0 | 0 % |
| 30 | 17 | 16 | 94 % |
| 31 | 2 | 1 | 50 % |
| 32 | 1 | 0 | 0 % |
| 33 | 2 | 1 | 50 % |
| 34 | 1 | 0 | 0 % |
| 35 | 1 | 0 | 0 % |
| 36 | 2 | 1 | 50 % |
| 37 | 3 | 2 | 67 % |
| 38 | 3 | 2 | 67 % |
| 39 | 2 | 1 | 50 % |
| 40 | 153 | 153 | 100 % |

## Cibles

- **OK** — Donjon 2 vers 5 min (2–8 min) : 5.2 min (profil actif, mesure réelle)
- **OK** — Donjon 5 vers 45 min (20–70 min) : 41.6 min (profil actif, mesure réelle)
- **ÉCHEC** — Donjon 10 vers 8–10 h (6–15 h) : non atteint en 12.0 h (profil actif, fenêtre longue dédiée)
- **OK** — fosse en boucle ≤ 35 % de l’argent actif : 2.6 % (57295 pièces de fosse / 2190917 pièces actives)
- **OK** — entraînement plafonné : 33 / 33 (points permanents ≤ plafond à chaque pas)
- **ÉCHEC** — aucune vague infranchissable (actif long) : 177 défaite(s), série max 153 (vague 40), 39 vagues (filet de sécurité détecté)

### Tolérances

Donjon 2 : 5 min ± 3 min. Donjon 5 : 45 min ± 25 min. Donjon 10 : 9 h ± 3 h. Ces bandes absorbent la variance des choix du bot sans masquer une dérive de courbe.

## Conclusions

1. **Rythme du Donjon.** 2 à 5.2 min, 5 à 41.6 min, 10 à n/a. Le niveau 10 n’est pas atteint dans la fenêtre : la cible 8–10 h n’est pas démontrée, et le harnais le dit.
2. **Fosse.** Elle pèse 10.8 % des revenus du profil exploit et 1.7 % de ceux du profil actif. Le plafond de 35 % tient.
3. **Entraînement.** 33 points pour un plafond de 33, 7.1 min de séance cumulées (278.2 points/h). Le plafond n’a jamais été franchi.
4. **Difficulté.** 20 défaite(s) sur 56 vagues lancées pour le profil actif ; série maximale 16, à la vague 30. Trois défaites de suite devraient déclencher une aide : le jeu ne le fait pas.

Fenêtre longue : 39 vagues en 12.0 h, 177 défaites, série maximale 153 à la vague 40.

> **Mur mesuré, vague 40** : 59 ennemis, dont 19 volants, 17 groupes, chapitre 4. Le héros et la base maxés n’en sortent pas, et aucune aide n’est proposée après trois défaites.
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

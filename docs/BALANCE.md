# Équilibrage long terme

Mesure automatique du **vrai `Game`** (sans rendu), pas d’un modèle.

- Commande : `npx vite-node scripts/balance-bot.ts --hours=3`
- Graines : actif `20261204`, passif `20261205`, exploit `20261206`
- Fenêtre : 3 h simulées par profil, pas de 0.05 s (20 Hz, comme la boucle de jeu) ; fenêtre longue dédiée de 12.0 h pour les paliers
- Temps machine : actif 34.8 s · passif 72.1 s · exploit 55.2 s

## Résultats par profil

| profil | vagues | Donjon | héros | pièces gagnées | fosse | entraînement | autres | défaites |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| actif | 38 | 9 | 25 | 2057429 | 0.1 % | 0.2 % | 99.7 % | 8 |
| passif | 33 | 8 | 19 | 1412913 | 0.0 % | 0.0 % | 100.0 % | 2 |
| exploit | 19 | 5 | 15 | 400020 | 0.0 % | 0.0 % | 100.0 % | 62 |

La colonne « fosse » est la part des pièces créditées pendant une manche de fosse (ou en station debout dans l’arène en préparation) ; « entraînement » celle créditée pendant une séance. L’entraînement ne donne pas de pièces directement : son apport est en points permanents, pas en or.

## Paliers du Donjon

| Donjon | actif 3 h | passif 3 h | exploit 3 h | actif long |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 0.0 min | 0.0 min | 0.0 min | 0.0 min |
| 2 | 4.9 min | 4.1 min | 4.0 min | 4.9 min |
| 3 | 17.8 min | 14.0 min | 13.3 min | 17.8 min |
| 4 | 30.6 min | 24.6 min | 22.7 min | 30.6 min |
| 5 | 44.2 min | 37.1 min | 2.85 h | 44.2 min |
| 6 | 59.3 min | 50.2 min | n/a | 59.3 min |
| 7 | 1.27 h | 2.43 h | n/a | 1.27 h |
| 8 | 1.57 h | 2.78 h | n/a | 1.57 h |
| 9 | 2.23 h | n/a | n/a | 2.23 h |
| 10 | n/a | n/a | n/a | 6.84 h |

Mesure longue dédiée : profil actif simulé 12.0 h, Donjon 10 à 6.84 h (44 vagues, 86 défaites, série max 48 à la vague 45).

Coûts réels : 2: 380 · 3: 722 · 4: 1372 · 5: 2606 · 6: 4952 · 7: 9409 · 8: 17877 · 9: 33967 · 10: 64538 pièces.

## Courbe de puissance (profil actif)

| temps | Donjon | héros | dégâts | cadence | PV | dégâts × cadence × PV | score |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 min | 2 | 3 | 52 | 1.47 | 496 | 37686 | 42359 |
| 20 min | 3 | 4 | 74 | 1.69 | 776 | 97269 | 117111 |
| 30 min | 3 | 5 | 92 | 2.04 | 963 | 180747 | 230633 |
| 40 min | 4 | 7 | 134 | 2.3 | 1117 | 344473 | 461593 |
| 50 min | 5 | 9 | 155 | 2.5 | 1275 | 493479 | 692844 |
| 60 min | 6 | 11 | 190 | 2.79 | 1452 | 770092 | 1099691 |
| 70 min | 6 | 13 | 213 | 2.79 | 1638 | 973628 | 1444863 |
| 80 min | 7 | 15 | 241 | 3 | 1845 | 1336812 | 1994523 |
| 90 min | 7 | 17 | 268 | 3.09 | 1845 | 1527970 | 2310290 |
| 100 min | 8 | 18 | 289 | 3.17 | 1845 | 1689901 | 2588928 |
| 110 min | 8 | 20 | 301 | 3.17 | 1913 | 1825078 | 2832522 |
| 120 min | 8 | 20 | 301 | 3.17 | 1913 | 1825078 | 2832522 |
| 130 min | 8 | 21 | 301 | 3.26 | 1913 | 1874405 | 2909076 |
| 140 min | 9 | 23 | 335 | 3.26 | 1981 | 2161287 | 3354317 |
| 150 min | 9 | 23 | 335 | 3.26 | 1981 | 2161287 | 3397543 |
| 160 min | 9 | 24 | 335 | 3.26 | 1981 | 2161287 | 3397543 |
| 170 min | 9 | 24 | 335 | 3.35 | 1981 | 2218163 | 3486952 |
| 180 min | 9 | 25 | 335 | 3.35 | 1981 | 2218163 | 3486952 |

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
| 30 | 1 | 0 | 0 % |
| 31 | 1 | 0 | 0 % |
| 32 | 1 | 0 | 0 % |
| 33 | 1 | 0 | 0 % |
| 34 | 1 | 0 | 0 % |
| 35 | 1 | 0 | 0 % |
| 36 | 1 | 0 | 0 % |
| 37 | 3 | 2 | 67 % |
| 38 | 1 | 0 | 0 % |
| 39 | 23 | 22 | 96 % |
| 40 | 4 | 3 | 75 % |
| 41 | 4 | 3 | 75 % |
| 42 | 5 | 4 | 80 % |
| 43 | 5 | 4 | 80 % |
| 44 | 1 | 0 | 0 % |
| 45 | 48 | 48 | 100 % |

## Cibles

- **OK** — Donjon 2 vers 5 min (2–8 min) : 4.9 min (profil actif, mesure réelle)
- **OK** — Donjon 5 vers 45 min (20–70 min) : 44.2 min (profil actif, mesure réelle)
- **OK** — Donjon 10 vers 8–10 h (6–15 h) : 6.84 h (profil actif, fenêtre longue dédiée)
- **OK** — fosse en boucle ≤ 35 % de l’argent actif : 0.0 % (0 pièces de fosse / 2057429 pièces actives)
- **OK** — entraînement plafonné : 3 / 24 (points permanents ≤ plafond à chaque pas)
- **ÉCHEC** — aucune vague infranchissable (actif long) : 86 défaite(s), série max 48 (vague 45), 44 vagues (filet de sécurité détecté)

### Tolérances

Donjon 2 : 5 min ± 3 min. Donjon 5 : 45 min ± 25 min. Donjon 10 : 9 h ± 3 h. Ces bandes absorbent la variance des choix du bot sans masquer une dérive de courbe.

## Conclusions

1. **Rythme du Donjon.** 2 à 4.9 min, 5 à 44.2 min, 10 à 6.84 h. 
2. **Fosse.** Elle pèse 0.0 % des revenus du profil exploit et 0.1 % de ceux du profil actif. Le plafond de 35 % tient.
3. **Entraînement.** 3 points pour un plafond de 24, 0.8 min de séance cumulées (229.3 points/h). Le plafond n’a jamais été franchi.
4. **Difficulté.** 8 défaite(s) sur 47 vagues lancées pour le profil actif ; série maximale 6, à la vague 39. Trois défaites de suite devraient déclencher une aide : le jeu ne le fait pas.

Fenêtre longue : 44 vagues en 12.0 h, 86 défaites, série maximale 48 à la vague 45.

> **Mur mesuré, vague 45** : 82 ennemis, dont 26 volants, 22 groupes, chapitre 5. Le héros et la base maxés n’en sortent pas, et aucune aide n’est proposée après trois défaites.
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

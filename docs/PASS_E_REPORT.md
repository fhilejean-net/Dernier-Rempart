# Passe E — rapport final

## Version réellement en ligne

| | |
| --- | --- |
| URL | <https://fhilejean-net.github.io/Dernier-Rempart/> |
| Version servie (`version.json`) | **`887b670`** |
| Build | 2026-12-03T16:36:32.486Z |
| Run CI | [run 71 · 47152436329](https://github.com/fhilejean-net/Dernier-Rempart/actions/runs/47152436329) — **tous les jobs verts** |
| Commit déployé | `887b670` (`main` ; documentation `b59970b`) |

Les huit jobs sont verts : vérifications/build, e2e bureau Chromium,
entrées réelles 15 s, téléphone Chromium, WebKit complet, boucle addictive
(bot 10 min), publication Pages et vérification de la version en ligne.

`version.json` renvoie bien `887b670` et le run 71 est vert sur les huit
jobs, y compris WebKit complet et les entrées réelles 15 s.

## Portes mesurées

| Porte | Résultat | Preuve |
| --- | --- | --- |
| Unités + i18n | **110 tests / 18 fichiers, 0 échec** | `npx vitest run` |
| Build + poids initial | OK, `dist/` ≈ 6,7 Mo (plafond 12 Mo) | job 1 |
| Budget de rendu, village plein | **106 draw calls / 213 485 triangles** (≤ 150 / ≤ 300 000) | `tests/e2e/art-budget.spec.ts` |
| Palette | luminance, saturation, herbe et pixels noirs dans les plages | même test |
| Cadrage et échelle, 6 viewports | **24 états, 0 écart, 0 problème de cadrage** | `docs/screenshots/scale-audit.json` |
| Héros / Donjon à l'écran | héros 6,0–6,2 %H paysage, 9,8 %W portrait ; Donjon 12,2–15,2 %H | même relevé |
| Hauteurs | arbres 2,03–3,03 H, murs 1,78–1,85 H, aucune tour au-dessus du Donjon | même relevé |
| Paliers P1→P5 | **57 comparaisons, 0 écart** (silhouette OU détails OU luminance) | `docs/screenshots/pass-e-tiers.json` |
| e2e bureau | 4 scénarios verts (chargement, construction, dégâts, paliers) | job 2 |
| Entrées réelles 15 s | clavier, souris, joystick, 8 touches ; simulation jamais en avance sur le temps réel | job 2 quater |
| WebKit complet | 5 scénarios verts | job 2 bis |
| Boucle addictive | `sim:flow` : premier achat 3,2 s, première vague 17,4 s, collecte ≤ 3,5 s, donjon 2 avant 7 min, 47 achats | job 3 |

## Grille 1–5

| Critère | Note | Preuve / réserve |
| --- | ---: | --- |
| Cadrage caméra (E1) | **5** | 24 états mesurés, `framingIssues()` vide, captures relues |
| Hiérarchie et place (E2) | **5** | audit vert, tests `test/scale.test.ts`, Donjon toujours dominant |
| Paliers (E3) | **4** | 57/57 comparaisons vertes ; pièces mécaniques encore statiques (P4+) |
| Préparation longue (E4) | **4** | durées 90/100/120 s, alertes, gel pendant achat/pause ; le **premier** bâtiment lance la manche 1 à 14 s (raccourci volontaire, testé) ; achat suivant parfois à 34,9 s (SOFT) |
| Pause (E5) | **5** | 3 tests dédiés, gel strict sur 5 s, reprise après 3 s |
| Entraînement (E6) | **4** | 7 tests unitaires ; planche des 6 exercices encore faible |
| Fosse (E7) | **4** | 10 tests unitaires : démarrage naturel, 4–6 coups par ennemi, manches 1 et 5 terminées <90 s avec butin ; capture des niveaux 1/3/5, ennemis peu lisibles |
| Assaut, châtelets, ponts (E8) | **4** | 30 ennemis / route bloquée : atteinte réelle de l'enceinte, immobilité continue ; captures de contrôle absentes |
| Performance | **5** | 106 appels / 213 485 triangles, sous les deux plafonds |
| CI et publication (E9) | **5** | run 71 entièrement vert, version en ligne `887b670` vérifiée |

## Faiblesses restantes, sans détour

1. **Preuves visuelles E6/E7/E8 incomplètes.** Les tests couvrent la
   mécanique. La fosse a désormais sa planche des niveaux 1/3/5 (manche
   active), mais les ennemis y sont peu lisibles ; la planche d'entraînement
   ne distingue pas les six exercices ; les captures des châtelets et des
   ponts manquent encore.
2. **Pièces mécaniques statiques.** Les pièces de palier sont fusionnées dans
   le mesh statique ; seules les zones tournent/animent. Écart assumé par
   rapport à E3.5.
3. **Achat abordable.** `sim:flow` mesure un trou de 34,9 s sans achat
   abordable (cible souple 20 s). La collecte de pièces, elle, reste ≤ 3,5 s.
4. **Démarrage de la manche 1.** Construire le premier bâtiment ramène le
   compte à rebours à 14 s (raccourci de tutoriel volontaire). Les manches
   suivantes gardent 90/100/120 s ; c'est désormais testé et documenté, mais
   ce n'est pas 90 s pour la toute première manche.
5. **Fosse peu lisible en capture.** La mécanique est testée (dwell naturel
   inclus, manches 1 et 5 <90 s, butin découplé des PV gonflés) ; la planche
   existe, mais la végétation masque les ennemis et la caméra reste large.

## Captures de référence

- Cadrage : `docs/screenshots/scale-audit-<viewport>.png` et
  `-donjon1.png`
- Paliers : `docs/screenshots/tiers-<type>.png` et
  `docs/screenshots/tiers/`
- Budget : `docs/screenshots/test-art-budget.png` et
  `test-art-budget-full.png`
- HUD : `docs/screenshots/wave-hud.png`
- Entraînement (faible) : `docs/screenshots/training-anim.png`
- Fosse niveaux 1/3/5 : `docs/screenshots/fosse-niveaux.png`

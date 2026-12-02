# Passe B — rapport de livraison

Date : 2 décembre 2026 · URL : https://fhilejean-net.github.io/Dernier-Rempart/

## Ce qui est livré

| Bloc | État | Preuve |
| --- | --- | --- |
| B1 — boucle addictive | **fait** | `docs/AD_LOOP.md`, `npm run sim:flow` (bot 10 min : 22/22 cibles au commit `2fd4db4`) |
| B2 — héros adulte | **presque** | profil 6,07 têtes, verticalité 2,0°, pieds −0,18, épée 6,99, 6,6 % écran · `docs/screenshots/hero-final5.png` |
| B3 — échelles | **partiel** | `docs/SCALE.md`, normalisation `HEIGHT`/`FOOT`, galerie `?debug=gallery&view=scale`, `scale-lineup.png`, `map-overview.png` |
| B4 — enceinte | **partiel** | octogone, croissance palissade → pierre, portes sur les routes · `enceinte-levels.png` |
| B5 — routes | **partiel** | courbes 5 points, camps ennemis aux origines, portes recalées · `map-overview.png` |
| B6 — dégâts | **faible** | ruine + reconstruction à moitié prix, HUD « Bâtiments x/y », barres de PV des ennemis seulement |
| B7 — foule/décor | **faible** | torches, bannières, feux, villageois bakés existants ; métiers/animaux/fumées absents |
| B8 — livraison | **partiel** | ce rapport, TODO honnête, commits poussés ; CI/Pages non confirmés |

## Écarts et faiblesses (assumés)

- **Donjon 5,5–7,1 H** au lieu de 8–12 H : à 8 H le kit recouvre les parcelles
  d'ouverture situées à 150 u. Le château reste la plus haute silhouette.
- **Routes** : la densification Catmull-Rom a été essayée puis **revertée** —
  elle bloquait les ennemis au 3ᵉ waypoint et cassait B1. Les routes gardent
  leurs 5 points, les camps et les portes sont alignés.
- **Dégâts** : pas de 4 états visuels ni de barre de PV de bâtiment ; les
  villageois ne réparent pas encore. La ruine et la reconstruction à moitié
  prix existaient déjà.
- **Héros** : `hero-sheet.png` n'a pas été régénérée avec l'armure finale ;
  `tests/e2e/hero.spec.ts` n'a pas pu être exécuté localement (Playwright bloqué
  par `libglib-2.0.so.0`), seuls les runners GitHub Actions peuvent le lancer.
- **Performance** : 133 appels / 199 k tris au démarrage ; **166–192 appels**
  avec 17 bâtiments construits, au-dessus du budget de 150. La fusion des
  sous-meshes du kit reste à faire.
- Le rendu de test tourne en logiciel (~10 FPS) : aucune mesure FPS téléphone.
- `docs/references/` n'existe pas dans le dépôt ; les comparaisons s'appuient
  sur les pubs officielles Kingshot / Whiteout.

## Vérifications réellement lancées

- `npm test` : 22/22 · `npm run check:i18n` : OK · `npm run build` : OK, `dist` 7,0 Mo.
- Déploiement : le build publié sert encore `index-iWtmehND.js`, pas le hash local
  `index--uV_wCd6.js` ; la publication du commit n'est pas confirmée. Le job
  « Entrées réelles » du déploiement précédent (B1) a échoué, ce qui laisse le
  workflow Pages rouge même quand l'étape Publier réussit.
- `npm run sim:flow` sur 120 s après revert : 1ᵉʳ achat 2,8 s, 1ᵉʳe vague 6,5 s,
  **1ᵉʳ kill 12,3 s**, achat abordable 18,4 s, Donjon 2 à 115,5 s. Les cibles
  « fauche 60+ » et « vague 8 » ne peuvent se valider que sur 600 s : c'est le
  job CI `sim:flow` qui tranche.
- Captures regardées : `hero-final5.png`, `scale-lineup.png`, `map-overview.png`,
  `enceinte-levels.png`. Aucune capture de dégâts (fonction absente).

## Fichiers manuels

- `assets-src/human/` (25 Mo) : personnages Quaternius bruts, **non commités**,
  nécessaires pour régénérer `public/models/human/` via `scripts/build-assets.mjs`.
- `public/models/human/*` : pack + animations compressés, commités.

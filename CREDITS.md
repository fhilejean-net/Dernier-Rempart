# Crédits — Dernier Rempart

## Création

- **Conception, game design, code, interface, textes FR/EN, graphismes et audio** : produits pour ce projet par Buffy (agent IA de Codebuff), pour le compte de **fhilejean-net**, en novembre 2026.
- **Nom, univers, bâtiments, héros, ennemis, chapitres, reliques et succès** : création originale. Aucun nom, logo, personnage, texte ou élément visuel de Kingshot, Thronefall ou d'un autre jeu n'est utilisé.
- **Assets 3D et textures** : les modèles de végétation et de rochers proviennent du **Kenney Nature Kit** (Kenney, licence **CC0 1.0**, <https://kenney.nl/assets/nature-kit>). Les textures de sol, pierre, bois, tuiles, chaume et pavés proviennent de **Poly Haven** (licence **CC0 1.0**, <https://polyhaven.com/>) et ont été converties localement en WebP. Les fichiers sont dans `public/models/nature/` et `public/textures/`, sans chargement tiers à l'exécution.
- **Icônes PWA** : générées par `scripts/gen-icons.mjs` et `sharp`.
- **Aucun fichier audio externe** : musiques et effets sont synthétisés à l'exécution avec l'API WebAudio.
- **Polices** : polices système (`Trebuchet MS`, `Segoe UI`, `system-ui`), sans téléchargement externe.
- **Three.js** : bibliothèque de rendu 3D sous licence MIT (<https://threejs.org/>).
- **Captures** : `docs/screenshots/` contient des captures du jeu réel (avant/après, Donjon 1 et 5, paliers d'archers, équipement, boss).

## Technologies et outils

- [TypeScript](https://www.typescriptlang.org/) — typage strict.
- [Vite](https://vitejs.dev/) — serveur de développement et build.
- [Canvas 2D](https://developer.mozilla.org/fr/docs/Web/API/Canvas_API) et [WebAudio](https://developer.mozilla.org/fr/docs/Web/API/Web_Audio_API) — rendu et son, natifs du navigateur.
- [Vitest](https://vitest.dev/) — tests unitaires.
- [Playwright](https://playwright.dev/) — smoke tests navigateur.
- [GitHub Actions](https://github.com/features/actions) — CI et déploiement GitHub Pages.
- [Freebuff Sites](https://freebuff.com/) — hébergement statique de secours.

## Remerciements

Merci aux communautés open source de TypeScript, Vite, Vitest et Playwright. Le jeu ne dépend d'aucun service payant, d'aucun compte et d'aucune connexion réseau après le premier chargement.

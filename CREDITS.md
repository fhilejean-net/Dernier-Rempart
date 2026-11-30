# Crédits — Dernier Rempart

## Création

- **Conception, game design, code, interface, textes FR/EN, graphismes et audio** : produits pour ce projet par Buffy (agent IA de Codebuff), pour le compte de **fhilejean-net**, en novembre 2026.
- **Nom, univers, bâtiments, héros, ennemis, chapitres, reliques et succès** : création originale. Aucun nom, logo, personnage, texte ou élément visuel de Kingshot, Thronefall ou d'un autre jeu n'est utilisé.
- **Aucun asset externe** : tous les sprites, décors, icônes PWA et effets sont générés par le code du jeu. Les icônes PNG sont dessinées par `scripts/gen-icons.mjs` et encodées avec `zlib` de Node.js.
- **Aucun fichier audio externe** : musiques et effets sont synthétisés à l'exécution avec l'API WebAudio.
- **Polices** : polices système (`Trebuchet MS`, `Segoe UI`, `system-ui`), sans téléchargement externe.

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

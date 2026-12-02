# Développement et tests locaux

## Chaîne courte

```bash
npm ci
npm run dev          # http://0.0.0.0:5173
npm test             # tests unitaires (vitest)
npm run check:i18n   # clés FR/EN
npm run build        # tsc --noEmit + vite build
npm run preview      # sert dist/ sur 4173
```

Les budgets de rendu et les tests navigateur tournent sur le **build**, pas sur
le serveur de dev : c'est ce que les joueurs téléchargent.

```bash
npm run build
npx playwright test -c playwright.build.config.ts   # e2e du build (4 projets)
npx playwright test -c playwright.art.config.ts     # budgets + palette
npx playwright test -c playwright.smoke.config.ts   # URL publique
```

## Playwright sans sudo

La VM de développement n'a pas de root : `npx playwright install --with-deps`
échoue sur `libglib-2.0.so.0`. Les paquets sont résolus depuis l'archive Ubuntu,
extraits dans un préfixe utilisateur et exposés par `LD_LIBRARY_PATH` :

```bash
bash scripts/setup-browser-libs.sh
export LD_LIBRARY_PATH=/tmp/pwlibs/usr/lib/x86_64-linux-gnu:/tmp/pwlibs/lib/x86_64-linux-gnu
npx playwright test -c playwright.build.config.ts --project=chromium-desktop
```

Le script est idempotent. WebKit demande les mêmes bibliothèques plus quelques
autres ; seul Chromium a été validé ainsi, la matrice complète tourne en CI.

## Rendu logiciel

Sans GPU, Chromium rend à ~1 fps. Deux conséquences :

- `__drMeasure()` coupe la shadow map : les draw calls mesurés ne dépendent pas
  du GPU ;
- la boucle de jeu rattrape le temps réel par pas de 50 ms (max 1,2 s par
  image), donc la simulation n'est **pas** ralentie par le rendu. C'était la
  cause du job « Entrées réelles » rouge.

## Points d'entrée de debug

| URL / global | Effet |
| --- | --- |
| `?debug=1` | FPS, draw calls, version du build (`#debug-version`) |
| `?debug=gallery&view=scale` | alignement à l'échelle (1 H = 34 u) |
| `?debug=gallery&view=damage` | les 4 états de dégâts × 3 bâtiments |
| `?debug=village` | village plein (Donjon 10, paliers 3) pour les budgets |
| `window.__drGame` / `__drRenderer` | état du jeu et du rendu |
| `window.__drMeasure()` | draw calls / triangles / textures |
| `window.__drHero()` | métriques du héros (têtes, verticalité, arme) |
| `window.__drDamage(id?)` | métriques de la galerie ou d'une parcelle |
| `window.__drSync()` | reconstruit la scène de façon synchrone (tests) |
| `window.__drVersion` | hash court + date de build |

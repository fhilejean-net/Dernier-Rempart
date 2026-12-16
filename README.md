# Dernier Rempart

**Dernier Rempart** est un jeu web médiéval original de **tycoon + défense de vagues**, jouable au clavier et au tactile. On déplace un héros, on ramasse les pièces tombées au sol, on bâtit un royaume en restant debout sur les emplacements, puis on repousse des vagues toujours plus nombreuses — dix vagues par chapitre, un boss à la dixième.

Le rendu est un **diorama 3D semi-réaliste stylisé** dans Three.js : modèles glTF CC0 (château, tours, tentes, props, personnages, loup), sol PBR mélangé par splat map (herbe / terre / roche), golden hour avec ombres longues et lumière de contour froide, camp meublé autour du Donjon. La caméra est inclinée à 52° avec un FOV de 35° ; le roi à pied est un chevalier casqué, sans couronne flottante. Les effets sonores et la musique évolutive sont synthétisés avec WebAudio, sans fichier audio.

[![Le roi au portail, le Donjon et le camp](docs/screenshots/pass25-portrait.png)](docs/screenshots/pass25-portrait.png)

## Lancer le jeu

Prérequis : **Node.js 22 LTS** (ou 20.19+) et npm.

```bash
npm ci
npm run dev
```

Ouvrir <http://localhost:3000> (Vite affiche l'adresse exacte ; le serveur écoute sur `0.0.0.0` pour tester depuis un téléphone du même réseau).

Autres commandes :

```bash
npm run build       # typecheck + build de production dans dist/
npm run preview     # sert dist/ localement
npm test            # tests Vitest (économie, donjon, vagues, sauvegarde, i18n)
npm run check:i18n  # vérifie que chaque clé t('...') existe en FR et EN
npm run test:e2e    # smoke Playwright (nécessite npx playwright install chromium)
npx playwright test tests/e2e/art-budget.spec.ts  # budgets A7 + garde-fous palette
npm run test:live   # entrées réelles contre l'URL publiée (Chromium + WebKit, mobile + desktop)
npm run check       # i18n + tests + build
npm run balance     # campagne accélérée du bot d'équilibrage (temps, or, paliers)
npm run icons       # régénère les icônes PWA
```

Le service worker n'est enregistré qu'en production : pour tester le mode hors-ligne, lancez `npm run build && npm run preview`, chargez la page une fois, puis passez hors réseau et rechargez.

## Boucle de jeu

1. **Préparation (60 s au départ, 38 s ensuite)** — le héros se déplace, ramasse les pièces et entre dans un cercle doré. Rester immobile 0,55 s lance le chantier : les pièces volent vers le cercle, l'anneau se remplit, le bâtiment apparaît. Traverser en courant n'achète jamais ; sortir met le chantier en pause et revenir permet le palier suivant. Taper un cercle ouvre sa fiche, sans acheter.
2. **Vague** — une seule route jusqu'à la vague 5 (2e route à la 6, 3e à la 16, 4e à la 21). Le héros attaque automatiquement, les tours tirent, les soldats de caserne interceptent. On peut continuer à construire pendant l'assaut. Les vagues 1 à 3 ne peuvent pas détruire le Donjon.
3. **Butin** — les morts laissent des pièces aimantées ; fermes, mines, marchés et tavernes produisent aussi des tas de pièces.
4. **Récompense** — butin, bonus de fin de vague, coffre et parfois une relique, puis la vague suivante.

La défaite (Donjon à 0 PV) ne donne jamais de game over : les bâtiments sont réparés, 50 % des pièces ramassées pendant la vague sont conservées, un conseil s'affiche et la vague peut être rejouée. Les vagues déjà atteintes restent accessibles depuis l'onglet Campagne pour farmer.

La **Renaissance** (prestige) est disponible à partir de la vague 30 : elle réinitialise le royaume et le Donjon contre des **Couronnes**, qui achètent des bonus permanents et des skins. Héros, équipement, reliques, succès et couronnes sont conservés.

## Contenu

- **18 bâtiments** sur 31 emplacements : défenses (tour d’archers, baliste, mur, porte, caserne, pièges, tour de mage, forge, chapelle), économie (ferme/moulin, mine, marché, taverne, écurie) et décoration (drapeau, torche, jardin, fontaine, statue).
- **5 paliers minimum** par bâtiment (3 pour murs et pièges), avec **une silhouette différente à chaque palier** ; embranchement au choix aux paliers 3 et 4 des tours.
- **Donjon 10 niveaux** : camp de tentes → palissade → hameau → village fortifié → bourg → fort de pierre → citadelle → château → grand château → forteresse royale. Chaque niveau agrandit la carte, débloque des emplacements, des bâtiments, des paliers et des PV.
- **3 héros** (Chevalier, Archère, Mage), **8 stats × 20 niveaux**, **5 pièces d’équipement × 8 paliers visibles** (arme, casque, armure, bouclier, bottes), 12 compétences actives, 3 branches de talents, **28 reliques** fusionnables, **56 succès**, quêtes journalières et récompense de connexion.
- **5 chapitres × 10 vagues** : plaines, forêt maudite, marais, montagnes, terres gelées ; 21 types d’ennemis (essaims, tanks, rapides, distance, siège, volants, kamikazes, invocateurs), variantes élites, vagues spéciales (horde 200+, brouillard, orage) et boss à chaque dixième vague. Au-delà de la vague 50, le mode infini continue et le meilleur score reste local.
- **Renaissance** : 6 améliorations permanentes et 6 skins cosmétiques.
- **Game feel** : screen shake, hit-stop, ralenti de boss, chiffres de dégâts, combo qui paie jusqu’à +50 % de butin et déclenche une **frénésie** de 8 s tous les 25 kills (+45 % de cadence, +18 % de vitesse, aura dorée), esquive avec invincibilité brève, particules, pièces en arc, squash & stretch, vibration optionnelle.
- **Décor vivant** : bannières, tentes, auvents et cape du roi animés par un shader de vent (un seul uniforme, zéro draw call) ; ciel en dégradé, poussière dorée, ombres de contact sous les combattants, colombages et débords de toit sur les bâtiments, chemins de camp reliant les quatre portes, tour du Donjon à toit d’ardoise bleue.
- **Saisons et heures** : journée de jeu de 8 min (départ 16:00, 1 h = 20 s) avec 6 moments affichés dans le HUD ; 4 saisons de 3 vagues (printemps, été, automne, hiver) qui changent le sol, les feuillages, les fleurs et la météo (pétales, pollen, feuilles, neige). Les Terres gelées restent givrées toute l’année. Une ambiance sonore jour/nuit suit l’horloge.
- **Lumières chaleureuses** : halos et flaques de lumière additifs autour de la torche du héros, des torches et forges, des quatre braseros du Donjon, des portes et des zones ; les flammes et les fenêtres s’intensifient au crépuscule et la nuit.
- **Méta** : gains hors-ligne plafonnés à 8 h, coffres, succès, quêtes, export/import de sauvegarde.
- **PWA** : manifest, icônes générées par code, service worker versionné et cache hors-ligne.

## Contrôles

| Action | Clavier | Tactile |
| --- | --- | --- |
| Déplacer le héros | ZQSD, WASD ou flèches (AZERTY géré) | joystick virtuel flottant |
| Esquiver (0,28 s d’invincibilité) | Maj | bouton « Esquive » ou double-tap |
| Lancer la vague | Espace | bouton « Lancer la vague » |
| Compétences | 1 à 4 | boutons tactiles |
| Menu / pause | Échap | bouton ☰ |
| Construire / améliorer | rester sur un emplacement | rester sur un emplacement |

Le jeu est pensé portrait d'abord, mais le paysage est supporté. `touch-action: none`, `100dvh`, zones sûres iOS, boutons ≥ 44 px, plein écran et pause automatique à la perte de visibilité.

## Choix technique : Three.js

La simulation, les données, la sauvegarde et l'interface sont inchangées ; seule la couche de rendu a été remplacée par **Three.js 0.180**.

- **Caméra de dessus inclinée à 56°** qui suit le héros ; le zoom s'adapte à la taille de la base.
- **Éclairage directionnel avec ombres**, ciel et brouillard assortis, bloom discret et vignette en qualité élevée. L'exposition est réglée pour que la prairie reste verte au lieu de se couper en néon. Les keyframes de `src/render/environment.ts` pilotent le soleil, la lune, le ciel et le brouillard de l'aube à la nuit ; la direction du soleil ne change pas, les ombres restent stables.
- **Environnement** : `environment.ts` (pur, testé) calcule saisons et heures ; `weather.ts` (un `Points` shader) et `lights.ts` (deux `InstancedBufferGeometry` additifs) coûtent trois draw calls au total.
- **Prairie peinte** (2048 px, dérive de teintes, brins, fleurs) avec un grain de détail à deux échelles fondu au loin ; routes, place, étang et neige sont posés sur des hauteurs distinctes pour éviter le z-fighting. Arbres, rochers et végétation sont des `InstancedMesh`.
- **Bâtiments et Donjon** assemblés à partir de primitives et de textures PBR ; chaque palier change la silhouette, pas seulement la couleur.
- **Ennemis en `InstancedMesh` par type**, animations légères de marche/attaque/mort, pooling et LOD de fait.
- **Qualité Bas / Moyen / Élevé / Auto** : le DPR est plafonné à 2, les ombres et le post-traitement sont désactivés en basse qualité, et le mode Auto réduit la qualité si les FPS baissent. Les textures normales sont retirées en basse qualité.

Le pas de simulation reste **fixe à 60 Hz** avec un accumulateur et un rattrapage plafonné. Chaque tick (simulation, rendu, interface, audio, sauvegarde) est isolé par un `try/catch` et les erreurs sont affichées dans un panneau copiable.

## Sauvegarde

- `localStorage`, clé `dernier-rempart-save`, sauvegarde versionnée (`SAVE_VERSION`) et `normalizeSave()` qui complète les champs manquants des anciennes sauvegardes.
- Autosave toutes les 10 s, à la fin de vague, à chaque achat et à la fermeture de l'onglet ; repli en mémoire si `localStorage` est indisponible.
- Export/import par code `DR1.…` dans Options.
- Les constructions en cours sont payées d'avance ; si la page est rechargée avant la fin, le coût est **remboursé** au chargement suivant.

## Déploiement

### GitHub Pages (en ligne)

Le jeu est publié à l'adresse **<https://fhilejean-net.github.io/Dernier-Rempart/>**.

Le workflow `.github/workflows/deploy.yml` construit et publie `dist/` à chaque push sur `main`. `vite.config.ts` utilise `base: './'`, donc le jeu fonctionne aussi dans un sous-chemin. Pour un fork : activer **Settings → Pages → Source : GitHub Actions**, puis pousser sur `main`.

Si les Pages d'un dépôt ne sont pas disponibles, le même `dist/` peut être publié sur Cloudflare Pages, Netlify ou Vercel (dossier de sortie `dist`, commande `npm run build`, Node 22).

### Hébergement Freebuff Sites

Le fichier `sites.manifest.json` et le Worker `deploy/sites-worker.js` permettent de publier le même build statique sur Freebuff Sites (`sites_deploy`), sans backend ni variable d'environnement.

### Tests sur la version publiée

Le job `e2e-live` de GitHub Actions installe Chromium et WebKit avec `npx playwright install --with-deps`, attend GitHub Pages, puis exécute sur l'URL publique : touches ZQSD/WASD/flèches, souris, glissement tactile de 15 s, vérification « aucune erreur console », déplacement du héros et FPS. Les quatre configurations sont Chromium desktop 1280×720, Chromium mobile 390×844, WebKit desktop et WebKit mobile.

## Structure

```text
src/
  main.ts            boucle fixe, resize, visibilité, PWA, offline
  style.css          HUD, modales, responsive, safe-area
  types.ts           types partagés
  data/              équilibrage, bâtiments, héros, ennemis, chapitres, reliques, méta, i18n
  core/              sauvegarde, audio WebAudio, entrées clavier/tactile
  game/              Game, monde/combat, vagues, compétences, progression
    render/renderer.ts  scène Three.js, caméra, lumières, qualité, HUD monde
  render/three/       matériaux, bâtiments, personnages, décor, assets glTF
  ui/                 panneaux HTML, HUD, modales
test/                 tests Vitest
tests/e2e/            smoke + tests live Playwright (4 configurations)
scripts/              icônes PNG, vérification i18n, bot d'équilibrage
docs/screenshots/     captures avant/après, paliers, combat et équipement
public/               manifest, service worker, icônes, textures WebP, modèles glTF
.github/workflows/   CI et GitHub Pages
```

## Mode debug

Ajouter `?debug=1` à l'URL : boutons « +1 M pièces », « +100 couronnes », « Sauter la vague », « Soigner le héros », compteur FPS/entités en haut, et galerie complète des paliers de chaque bâtiment dans l'onglet Base. En console, `__drEnv('winter', 22)` fige la saison et l'heure pour une capture ; `__drEnv(null, null)` rend la main à l'horloge.

## Crédits et conception

- [`DESIGN.md`](DESIGN.md) : décisions de game design, formules, équilibrage, architecture et limites.
- [`CREDITS.md`](CREDITS.md) : origine 100 % originale des contenus et outils utilisés.

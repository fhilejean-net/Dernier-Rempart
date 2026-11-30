# Dernier Rempart

**Dernier Rempart** est un jeu web médiéval original de **tycoon + défense de vagues**, jouable au clavier et au tactile. On déplace un héros, on ramasse les pièces tombées au sol, on bâtit un royaume en restant debout sur les emplacements, puis on repousse des vagues toujours plus nombreuses — dix vagues par chapitre, un boss à la dixième.

Tout est généré par le code : graphismes procéduraux dessinés sur Canvas, effets sonores et musique synthétisés en WebAudio. Aucun asset, aucune publicité, aucun achat, aucun traceur et aucune requête vers un service externe.

![Aperçu de Dernier Rempart](docs/screenshot.png)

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
npm run check       # i18n + tests + build
npm run icons       # régénère les icônes PWA
```

Le service worker n'est enregistré qu'en production : pour tester le mode hors-ligne, lancez `npm run build && npm run preview`, chargez la page une fois, puis passez hors réseau et rechargez.

## Boucle de jeu

1. **Préparation (25 s)** — le héros se déplace, ramasse les pièces et se place sur un emplacement lumineux. Rester dessus lance l'achat : les pièces volent vers l'emplacement, un anneau se remplit, le bâtiment apparaît. Les emplacements libres ouvrent un menu radial de bâtiments.
2. **Vague** — les ennemis arrivent par 1 à 4 directions. Le héros attaque automatiquement, les tours tirent, les soldats de caserne interceptent. On peut continuer à construire pendant l'assaut.
3. **Butin** — les morts laissent des pièces aimantées ; fermes, mines, marchés et tavernes produisent aussi des tas de pièces.
4. **Récompense** — butin, bonus de fin de vague, coffre et parfois une relique, puis la vague suivante.

La défaite (Donjon à 0 PV) ne donne jamais de game over : les bâtiments sont réparés, 50 % des pièces ramassées pendant la vague sont conservées, un conseil s'affiche et la vague peut être rejouée. Les vagues déjà atteintes restent accessibles depuis l'onglet Campagne pour farmer.

La **Renaissance** (prestige) est disponible à partir de la vague 30 : elle réinitialise le royaume et le Donjon contre des **Couronnes**, qui achètent des bonus permanents et des skins. Héros, équipement, reliques, succès et couronnes sont conservés.

## Contenu

- **18 bâtiments** sur 31 emplacements : défenses (tour d’archers, baliste, mur, porte, caserne, pièges, tour de mage, forge, chapelle), économie (ferme/moulin, mine, marché, taverne, écurie) et décoration (drapeau, torche, jardin, fontaine, statue).
- **5 paliers minimum** par bâtiment (3 pour murs et pièges), avec **une silhouette différente à chaque palier** ; embranchement au choix aux paliers 3 et 4 des tours.
- **Donjon 10 niveaux** : camp de tentes → palissade → hameau → village fortifié → bourg → fort de pierre → citadelle → château → grand château → forteresse royale. Chaque niveau agrandit la carte, débloque des emplacements, des bâtiments, des paliers et des PV.
- **3 héros** (Chevalier, Archère, Mage), **8 stats × 20 niveaux**, **5 pièces d’équipement × 8 paliers visibles**, 12 compétences actives, 3 branches de talents, **28 reliques** fusionnables, **56 succès**, quêtes journalières et récompense de connexion.
- **5 chapitres × 10 vagues** : plaines, forêt maudite, marais, montagnes, terres gelées ; 21 types d’ennemis (essaims, tanks, rapides, distance, siège, volants, kamikazes, invocateurs), variantes élites, vagues spéciales (horde 200+, brouillard, orage) et boss à chaque dixième vague. Au-delà de la vague 50, le mode infini continue et le meilleur score reste local.
- **Renaissance** : 6 améliorations permanentes et 6 skins cosmétiques.
- **Game feel** : screen shake, hit-stop, ralenti de boss, chiffres de dégâts, combo, particules, pièces en arc, squash & stretch, vibration optionnelle.
- **Méta** : gains hors-ligne plafonnés à 8 h, coffres, succès, quêtes, export/import de sauvegarde.
- **PWA** : manifest, icônes générées par code, service worker versionné et cache hors-ligne.

## Contrôles

| Action | Clavier | Tactile |
| --- | --- | --- |
| Déplacer le héros | ZQSD, WASD ou flèches (AZERTY géré) | joystick virtuel flottant |
| Lancer la vague | Espace | bouton « Lancer la vague » |
| Compétences | 1 à 4 | boutons tactiles |
| Menu / pause | Échap | bouton ☰ |
| Construire / améliorer | rester sur un emplacement | rester sur un emplacement |

Le jeu est pensé portrait d'abord, mais le paysage est supporté. `touch-action: none`, `100dvh`, zones sûres iOS, boutons ≥ 44 px, plein écran et pause automatique à la perte de visibilité.

## Choix technique : Canvas 2D maison plutôt que Phaser 3

Phaser 3 est recommandé par le brief, mais ce jeu repose sur trois contraintes qui favorisent un moteur 2D minimal :

- **300+ ennemis à 60 fps sur mobile** : le rendu est un Canvas 2D unique, avec sprites pré-rendus hors écran, culling, tri par profondeur, spatial hash et pooling d'objets. On contrôle précisément chaque allocation.
- **Art procédural** : les bâtiments, héros, ennemis et décors sont dessinés par des fonctions paramétriques puis mis en cache dans des canvases. Aucun chargeur d'assets ni atlas n'est nécessaire.
- **Poids et transparence** : le bundle de production complet fait ~80 Ko gzip, sans dépendance moteur. Le code reste lisible et testable.

Le pas de simulation est **fixe à 60 Hz** avec un accumulateur et un rattrapage plafonné ; le rendu utilise le temps réel. Le DPR est plafonné à 2 et la qualité (particules) s'adapte si les FPS baissent. Phaser aurait accéléré le prototypage mais ajouté un moteur lourd et moins de contrôle sur le pooling.

## Sauvegarde

- `localStorage`, clé `dernier-rempart-save`, sauvegarde versionnée (`SAVE_VERSION`) et `normalizeSave()` qui complète les champs manquants des anciennes sauvegardes.
- Autosave toutes les 10 s, à la fin de vague, à chaque achat et à la fermeture de l'onglet ; repli en mémoire si `localStorage` est indisponible.
- Export/import par code `DR1.…` dans Options.
- Les constructions en cours sont payées d'avance ; si la page est rechargée avant la fin, le coût est **remboursé** au chargement suivant.

## Déploiement

### GitHub Pages (workflow fourni)

Le workflow `.github/workflows/deploy.yml` construit et publie `dist/` à chaque push sur `main`. Pour l'activer la première fois :

1. Ouvrir **Settings → Pages** du dépôt `fhilejean-net/Dernier-Rempart`.
2. Choisir **Build and deployment → Source : GitHub Actions**.
3. Pousser sur `main` (ou lancer le workflow manuellement).

L'URL attendue est `https://fhilejean-net.github.io/Dernier-Rempart/`. `vite.config.ts` utilise `base: './'`, donc le jeu fonctionne aussi dans un sous-chemin. Si les Pages du dépôt ne sont pas disponibles, le même `dist/` peut être publié sur Cloudflare Pages, Netlify ou Vercel (dossier de sortie `dist`, commande `npm run build`, Node 22).

### Hébergement Freebuff Sites

Le fichier `sites.manifest.json` et le Worker `deploy/sites-worker.js` permettent de publier le même build statique sur Freebuff Sites (`sites_deploy`), sans backend ni variable d'environnement.

## Structure

```text
src/
  main.ts            boucle fixe, resize, visibilité, PWA, offline
  style.css          HUD, modales, responsive, safe-area
  types.ts           types partagés
  data/              équilibrage, bâtiments, héros, ennemis, chapitres, reliques, méta, i18n
  core/              sauvegarde, audio WebAudio, entrées clavier/tactile
  game/              Game, monde/combat, vagues, compétences, progression
  render/            renderer, sprites procéduraux, décors
  ui/                panneaux HTML, HUD, modales
test/                tests Vitest
tests/e2e/           smoke Playwright
scripts/             icônes PNG, vérification i18n
public/              manifest, service worker, icônes générées
.github/workflows/   CI et GitHub Pages
```

## Mode debug

Ajouter `?debug=1` à l'URL : boutons « +1 M pièces », « +100 couronnes », « Sauter la vague », « Soigner le héros », compteur FPS/entités en haut, et galerie complète des paliers de chaque bâtiment dans l'onglet Base.

## Crédits et conception

- [`DESIGN.md`](DESIGN.md) : décisions de game design, formules, équilibrage, architecture et limites.
- [`CREDITS.md`](CREDITS.md) : origine 100 % originale des contenus et outils utilisés.

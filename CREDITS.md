# Crédits — Dernier Rempart

## Création

- **Conception, game design, code, interface, textes FR/EN, graphismes et audio** : produits pour ce projet par Buffy (agent IA de Codebuff), pour le compte de **fhilejean-net**, en novembre 2026.
- **Nom, univers, bâtiments, héros, ennemis, chapitres, reliques et succès** : création originale. Aucun nom, logo, personnage, texte ou élément visuel de Kingshot, Thronefall ou d'un autre jeu n'est utilisé.
- **Assets 3D et textures** : les modèles de végétation et de rochers proviennent du **Kenney Nature Kit** (Kenney, licence **CC0 1.0**, <https://kenney.nl/assets/nature-kit>). Les textures de sol, pierre, bois, tuiles, chaume et pavés proviennent de **Poly Haven** (licence **CC0 1.0**, <https://polyhaven.com/>) et ont été converties localement en WebP. Les fichiers sont dans `public/models/nature/` et `public/textures/`, sans chargement tiers à l'exécution.
- **Icônes PWA** : générées par `scripts/gen-icons.mjs` et `sharp`.
- **Audio (passe D5)** : musiques et effets sont désormais des **enregistrements libres** (voir le tableau ci-dessous et `docs/AUDIO.md`). Le synthétiseur WebAudio ne sert plus qu'au mélange, au ducking et à la gamme de hauteur des pièces.
- **Polices** : polices système (`Trebuchet MS`, `Segoe UI`, `system-ui`), sans téléchargement externe.
- **Three.js** : bibliothèque de rendu 3D sous licence MIT (<https://threejs.org/>).
- **Captures** : `docs/screenshots/` contient des captures du jeu réel (avant/après, Donjon 1 et 5, paliers d'archers, équipement, boss).

## Technologies et outils

- [TypeScript](https://www.typescriptlang.org/) — typage strict.
- [Vite](https://vitejs.dev/) — serveur de développement et build.
- [WebAudio](https://developer.mozilla.org/fr/docs/Web/API/Web_Audio_API) — mixage, ducking, fondu enchaîné et hauteur des pièces ; les pistes et échantillons sont des fichiers MP3/WAV servis avec le jeu.
- [Vitest](https://vitest.dev/) — tests unitaires.
- [Playwright](https://playwright.dev/) — smoke tests navigateur.
- [GitHub Actions](https://github.com/features/actions) — CI et déploiement GitHub Pages.
- [Freebuff Sites](https://freebuff.com/) — hébergement statique de secours.

## Remerciements

Merci aux communautés open source de TypeScript, Vite, Vitest et Playwright. Le jeu ne dépend d'aucun service payant, d'aucun compte et d'aucune connexion réseau après le premier chargement.

## Passe direction artistique (2 décembre 2026)

Les modèles de bâtiments, de props et de personnages ne sont plus générés en
code ni empruntés au Nature Kit pour le bâti.

| Pack | Auteur | Licence | Fichiers | Usage |
|---|---|---|---|---|
| **KayKit — Medieval Hexagon Pack** | Kay Lousberg (KayKit) | **CC0 1.0** — <https://kaylousberg.itch.io/medieval-hexagon-pack> | `assets-src/kaykit/kit/`, compilé en `public/models/kaykit/kit.glb` (933 Ko, 1 atlas 1K) | château, tours, murailles, maisons, tentes, barils, caisses, clôtures, arbres, rochers, bannières |
| **KayKit — Adventurers** | Kay Lousberg | **CC0 1.0** — <https://kaylousberg.itch.io/adventurers> | `assets-src/kaykit/characters/`, compilé en `knight.glb`, `rogue*.glb`, `barbarian.glb`, `mage.glb` | héros (chevalier), bandits, brigands, brutes, maîtres |
| **KayKit — Skeletons** | Kay Lousberg | **CC0 1.0** — <https://kaylousberg.itch.io/skeletons> | `skeleton_*.glb` | squelettes, nécromanciens, spectres |
| **Quaternius — Wolf** | Quaternius | **CC0 1.0** — <https://quaternius.com/> | `assets-src/quaternius/Wolf.glb` → `wolf.glb` | loups, araignées, dragons (recyclage assumé, voir limites) |
| **Poly Haven** | Poly Haven | **CC0 1.0** — <https://polyhaven.com/> | `public/textures/{grass,mud,rockface}-{diff,nor,rough}.webp` | herbe, terre, roche (PBR, 1K, WebP) |
| **Cinzel** | Natanael Gama | **SIL Open Font License 1.1** | `public/fonts/Cinzel-*.ttf`, `src/ui/fonts/` | titres et interface |
| **Three.js** | three.js authors | MIT | dépendance npm | rendu |

Compilation reproductible : `npm run assets` (`scripts/build-assets.mjs`) —
fusion des scènes, suppression des peaux/accessors orphelins, meshopt,
atlas unique, désaturation du kit (0,45 / 0,9) et des personnages (0,72 / 0,92).

### Références visuelles

Les deux visuels fournis par le client n'étant plus dans le dépôt, les visuels
officiels App Store de **Kingshot 1.14.28** et **Whiteout Survival 1.34.16**
(Century Games) ont été récupérés via l'API publique iTunes pour la fiche
`docs/ART_BIBLE.md`. Ils ne sont pas redistribués dans le jeu : uniquement des
captures de comparaison dans `docs/art/`.


## Audio — pistes et échantillons (passe D5, 3 décembre 2026)

Toutes les pistes sont des enregistrements téléchargés depuis OpenGameArt et
ré-encodés en MP3 128-160 kbit/s (même contenu, poids réduit). Aucune piste
synthétisée ne subsiste. Les licences autorisent la redistribution dans ce
dépôt public ; les deux fichiers CC-BY sont crédités ici.

| Fichier | Titre | Auteur | Licence | Source |
|---|---|---|---|---|
| `prep_old_tower_inn.mp3` | The Old Tower Inn | RandomMind | CC0 1.0 | <https://opengameart.org/content/medieval-the-old-tower-inn> |
| `prep_bards_tale.mp3` | The Bard's Tale | RandomMind | CC0 1.0 | <https://opengameart.org/content/medieval-the-bards-tale> |
| `prep_kings_feast.mp3` | King's Feast | RandomMind | CC0 1.0 | <https://opengameart.org/content/medieval-kings-feast> |
| `wave_determined_pursuit.mp3` | Determined Pursuit | Emma_MA | CC0 1.0 | <https://opengameart.org/content/determined-pursuit-epic-orchestra-loop> |
| `wave_battle_7.mp3` | Medieval: Battle | RandomMind | CC0 1.0 | <https://opengameart.org/content/medieval-battle> |
| `boss_epic_battle.mp3` | Epic Boss Battle | SubspaceAudio (Juhani Junkala) | CC0 1.0 | <https://opengameart.org/content/boss-battle-music> |
| `amb_day_birds.mp3` | Birds and Wind | Spring Spring | CC0 1.0 | <https://opengameart.org/content/birds-and-wind-ambient-birds-wind-and-synth> |
| `amb_night_crickets.mp3` | Crickets Ambient Noise | Wolfgang_ | CC0 1.0 | <https://opengameart.org/content/crickets-ambient-noise-loopable> |
| `stinger_battle_march.mp3` | Battle March | PlayOnLoop | **CC-BY 3.0** | <https://opengameart.org/content/battle-march-epic-orchestral-music-loop> |
| `sfx/horn.mp3` | Massive Horn (extrait 3,5 s) | Kat | **CC-BY 4.0** | <https://opengameart.org/content/scary-echoey-horn-esque-sound> |
| `sfx/*.wav` | RPG Sound Pack (épée, impact, marteau, pièce, clic, rugissement) | artisticdude | CC0 1.0 | <https://opengameart.org/content/rpg-sound-pack> |

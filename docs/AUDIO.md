# Audio — bande-son enregistrée (D5)

Décision : **plus une seule note synthétisée**. La musique et les effets sont
des enregistrements libres, téléchargés depuis OpenGameArt, ré-encodés en MP3
et servis avec le jeu. Crédits complets dans `CREDITS.md`.

## Pourquoi pas FreePD / Kenney

- **FreePD** affiche « Site Closed » : le domaine public n'y est plus servi.
- **Kenney** renvoie 403 depuis l'environnement de build ; ses packs n'ont donc
  pas pu être récupérés ici. Les échantillons viennent du **RPG Sound Pack** de
  artisticdude (CC0), équivalent fonctionnel.
- OpenGameArt reste accessible et documente chaque licence : c'est la source
  retenue.

## Méthode d'analyse

`scripts/audio-tools.py` (décodage **miniaudio**, calculs **numpy**, encodage
**lameenc**). ffmpeg n'est pas installé dans le bac à sable et sudo est bloqué ;
librosa n'est pas nécessaire. Pour chaque piste :

- **durée** exacte, échantillonnage, RMS intégré et crête (dBFS) ;
- **silences** : proportion de fenêtres de 100 ms sous −50 dBFS ;
- **BPM estimé** par autocorrélation de la flux spectral (attaques), 55-180 ;
- **couture de boucle** : écart entre les 100 premières et dernières millisecondes.

Les MP3 contiennent un court silence d'amorçage propre au codec : la couture
audio est donc mesurée sur l'énergie, pas sur le premier échantillon. En jeu, la
boucle est jouée par `AudioBufferSourceNode.loop`, qui est échantillon-exacte
après décodage.

## Résultats mesurés

| Piste | Emplacement | Auteur | Licence | Durée | RMS | Crête | Silence | BPM estimé |
|---|---|---|---|---|---|---|---|---|
| The Old Tower Inn | préparation | RandomMind | CC0 | 105,5 s | −21,4 dB | −3,4 dB | 8 % | 57 |
| The Bard's Tale | préparation | RandomMind | CC0 | 158,6 s | −22,0 dB | −4,1 dB | 6 % | 110 |
| King's Feast | préparation | RandomMind | CC0 | 130,2 s | −17,9 dB | −0,9 dB | 2 % | 72 |
| Determined Pursuit | vague | Emma_MA | CC0 | 111,1 s | −17,1 dB | −3,0 dB | 2 % | 162 (≈81) |
| Medieval: Battle | vague | RandomMind | CC0 | **78,9 s** | −17,2 dB | −1,1 dB | 10 % | 106 |
| Epic Boss Battle | boss | SubspaceAudio | CC0 | 123,5 s | −10,8 dB | −0,3 dB | 0 % | 172 (≈86) |
| Birds and Wind | ambiance jour | Spring Spring | CC0 | 83,8 s | −35,4 dB | −16,3 dB | 5 % | — |
| Crickets Ambient Noise | ambiance nuit | Wolfgang_ | CC0 | 23,0 s | −36,9 dB | −20,8 dB | 0 % | — |
| Battle March | stinger | PlayOnLoop | CC-BY 3.0 | 11,4 s | −17,8 dB | −2,8 dB | 0 % | 85 |

**Limites assumées :**

- `Medieval: Battle` dure 78,9 s, sous la cible de 90 s. La boucle est propre et
  le morceau fonctionne, mais c'est à toi de trancher : garde-le ou retire-le de
  la playlist.
- Le BPM est **estimé**. Sur les morceaux à doubles croches, l'algorithme double
  parfois le tempo (162 au lieu de 81 : les deux valeurs sont indiquées).
- Je ne peux pas écouter : la sélection finale est la tienne, via
  **`?debug=audio`** (tous les lecteurs, licences et mesures sur une page) ou le
  réglage **Style de musique**.

## Playlists (choix en jeu)

`src/audio/manifest.ts` définit trois ambiances, mémorisées dans
`save.settings.musicStyle` :

| Style | Préparation | Vague | Boss |
|---|---|---|---|
| **Ménestrel** | Old Tower Inn, Bard's Tale | Medieval: Battle, Determined Pursuit | Epic Boss Battle, Determined Pursuit |
| **Tambours** | King's Feast, Bard's Tale | Determined Pursuit, Medieval: Battle | Epic Boss Battle, Determined Pursuit |
| **Solennel** | King's Feast, Old Tower Inn | Determined Pursuit, Medieval: Battle | Epic Boss Battle, Determined Pursuit |

Dans chaque phase, les morceaux tournent en **sac mélangé sans remise**
(`PlaylistBag`) : le morceau suivant n'est jamais celui qui vient de finir et,
tant que la phase dure, chaque morceau de la playlist passe avant qu'un autre
revienne (un tirage annulé par un changement de phase ou de style est remis
dans le sac). Chaque combat de boss ouvre sur **Epic Boss Battle**, puis la
rotation varie si le combat dure assez longtemps. Pendant que le morceau courant
joue, le suivant est préchargé ; il démarre 2 s avant la fin du précédent et
les deux gains se croisent en fondu (`CROSSFADE_SECONDS`), y compris quand on
change de phase ou de style. Si un préchargement échoue, le morceau courant
continue en boucle et un autre morceau est retenté 8 s plus tard.

## Mixage

- musique à **35 %** du bus général (`MUSIC_VOLUME = 0.35`) ;
- **ducking** sous les impacts : la musique descend à 55 % de son niveau
  pendant 0,35 s puis remonte (`DUCK_RATIO`) ;
- **fondu enchaîné de 2 s** entre préparation, vague et boss, et entre deux
  morceaux d'une même phase (`CROSSFADE_SECONDS`) : le suivant démarre 2 s
  avant la fin du précédent ;
- **trim par piste** (colonne `gain` du manifeste) calculé sur le RMS mesuré :
  le boss, enregistré 10,6 dB plus fort que le luth, ne saute plus au plafond ;
- aucun clipping : crête la plus haute −0,3 dBFS, atténuée par le trim (×0,36),
  le bus musique (×0,35) et le bus général.

## Échantillons d'effets

| Son | Fichier | Source | Licence |
|---|---|---|---|
| épée | `sword_swing.wav`, `sword_heavy.wav` | RPG Sound Pack | CC0 |
| flèche | `sword_swing.wav` rejoué à ×1,9 (pas de vrai sample d'arc disponible) | RPG Sound Pack | CC0 |
| impact | `impact.wav` | RPG Sound Pack | CC0 |
| marteau / construction | `build_hammer.wav` | RPG Sound Pack | CC0 |
| pièce | `coin.wav`, hauteur modulée par la chaîne (WebAudio) | RPG Sound Pack | CC0 |
| clic | `click.wav` | RPG Sound Pack | CC0 |
| cor | `horn.mp3` (Massive Horn, 3,5 s) | Kat | **CC-BY 4.0** |
| rugissement de boss | `boss_roar.wav` | RPG Sound Pack | CC0 |

Les effets sont chargés après le premier geste, en parallèle de la musique.

## Safari iOS, boucle, chargement

- **MP3 partout** (musique, ambiance, cor) et **WAV** pour les effets courts :
  les deux formats sont lus par Safari iOS. Aucun OGG n'est livré.
- Boucle sans trou : décodage complet en `AudioBuffer` puis
  `source.loop = true` (pas de `<audio loop>` avec son blanc de fin).
- **Chargement paresseux** : rien n'est téléchargé avant le premier geste
  (`audio.init()`), chaque piste n'est chargée qu'au moment d'entrer dans son
  état, et la suivante est préchargée pendant que la courante joue. Le poids
  total (`public/audio`, 18 Mo) ne compte donc pas dans les 12 Mo du chargement
  initial.
- Les fondus et le ducking passent par des rampes de gain WebAudio. Un minuteur
  JS déclenche seulement l'enchaînement 2 s avant la fin ; si l'`AudioContext`
  est suspendu, l'événement `statechange` recalcule le délai sur l'horloge audio.

## G9 — trois bus, spatialisation, normalisation

### Trois bus persistés

`src/core/audio.ts` crée trois `GainNode` sous le master global :

| Bus | Réglage | Défaut | Rôle |
|---|---|---|---|
| musique | `settings.musicVolume` | 0,8 | pistes de préparation / vague / boss |
| effets | `settings.sfxVolume` | 0,9 | tous les `audio.play()` et les pièces |
| ambiance | `settings.ambienceVolume` | 0,7 | oiseaux / grillons |

`audio.setBusVolume(bus, 0..1)`, `audio.setBusVolumes({...})` et
`audio.busVolumes()`. `normalizeSave()` borne les trois valeurs à 0..1 et
remet le défaut sur une sauvegarde ancienne ou bricolée. Le mode muet global
(`settings.sound`) reste un master : il coupe les trois bus d'un coup.

### Focus d'onglet

`audio.handleVisibility(hidden)` : l'onglet caché suspend l'`AudioContext` ;
au retour, le son revient **sauf** si la partie est en pause (`setPaused(true)`
reste prioritaire). L'UI doit appeler cette méthode depuis
`visibilitychange` — le câblage est laissé au propriétaire de `main.ts`.

### Spatialisation

`spatialGain(cameraX, cameraY, sourceX, sourceY, ref, max)`
(`src/audio/spatial.ts`) vaut 1 à la source, décroît en 1/d puis linéairement
jusqu'à 0 exactement à `max` ; entrées non finies → 0, jamais de NaN.

Cinq lieux ont une texture continue construite **uniquement** à partir
d'échantillons existants (aucun nouvel asset), ralentis et filtrés :

| Lieu | Échantillon | Vitesse | Passe-bas | Plafond |
|---|---|---|---|---|
| forge | `build_hammer.wav` | 0,55 | 780 Hz | 0,16 |
| fosse | `boss_roar.wav` | 0,32 | 420 Hz | 0,14 |
| entraînement | `sword_swing.wav` | 0,50 | 1 300 Hz | 0,10 |
| moulin | `build_hammer.wav` | 0,22 | 480 Hz | 0,09 |
| caserne | `horn.mp3` | 0,45 | 900 Hz | 0,07 |

`audio.setSourceGain(id, 0..1)` applique le gain (le nœud n'est créé qu'au
premier gain non nul, après le décodage de l'échantillon) ;
`audio.playSpatial(name, camX, camY, x, y)` atténue un coup unique — c'est le
chemin prévu pour le cor de vague et les bruits de lieu. Le câblage caméra →
`setSourceGain` appartient au propriétaire du rendu/UI.

### Normalisation LUFS (porte CI)

`node scripts/normalize-audio.mjs` mesure chaque fichier de `public/audio` avec
`ffmpeg -af loudnorm` (EBU R128) et écrit `docs/audio-loudness.json` :
LUFS intégré, vraie crête, LRA. La porte échoue si un fichier s'écarte de plus
de ±3 LU de −16 LUFS ou atteint −1 dBTP. **Aucun binaire n'est ré-encodé.**

État honnête au 4 décembre 2026 : ffmpeg n'est pas installé dans le bac à sable
de développement et sudo est bloqué ; le script écrit alors un rapport
`skipped` avec la raison et sort en 0. La CI doit installer ffmpeg
(`sudo apt-get install -y ffmpeg`) pour que la porte soit réelle ; le script
échoue franchement si ffmpeg est présent et qu'un fichier dépasse les bornes.

## Reproduire

```bash
python3 -m venv /tmp/venv
/tmp/venv/bin/pip install miniaudio numpy lameenc
/tmp/venv/bin/python scripts/audio-tools.py analyze public/audio/music/*.mp3
```

La page de choix : `?debug=audio`.

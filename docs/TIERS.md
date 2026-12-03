# Paliers — plus agressifs, plus technologiques

Référence : `src/render/three/tierDetails.ts` (vocabulaire de pièces, données
pures) et `src/render/three/kit.ts` (assemblage et normalisation). Chaque
bâtiment possède **huit pièces cumulatives**, ajoutées par deux à chaque
palier : P2 = pièces 1–2, P3 = +3–4, P4 = +5–6, P5 = +7–8. Deux bâtiments du
même palier ne partagent donc pas le même vocabulaire.

Échelle visée, commune à tous les types :

| Palier | Intention | Matières / pièces attendues |
| --- | --- | --- |
| P1 « Rustique » | le corps de base, sans ajout | bois brut, chaume, cordes, torche |
| P2 « Renforcé » | bois cerclé, chaînes, premiers pieux, bannière | palissade, tonneaux, caisses, herse |
| P3 « Ingénierie » | pierre et fer, poulies, treuils, lanterne | tour d'annexe, mécanismes, balanciers |
| P4 « Machine de guerre » | plaques sombres, pointes, engrenages, balistes | roues, arbalètes, armes de rempart |
| P5 « Forteresse technologique » | acier noir et or mat, silhouette hérissée, émissif | runes, engrenages, cheminées, ailes |

## Ajouts structurels (tous les types)

En plus des pièces propres au type, `kitBuilding()` ajoute des volumes qui
portent la silhouette :

| Palier | Ajout structurel dans `kit.ts` |
| --- | --- |
| P2 | palissade sur les quatre côtés (`fence_wood_straight`, 0,20 H) + bannière de guerre (0,52 H) |
| P3 | tour d'annexe (`building_tower_A` complet, 0,50 H) + bannière latérale |
| P4 | deux murs bas (`wall_straight`, 0,20 H) + deux poteaux de bois (0,46 H) |
| P5 | seconde aile (`building_home_A_blue`, 0,42 H) + seconde bannière |

Les pièces de `tierDetails.ts` sont dessinées à **1,35 ×** leur hauteur de
table pour rester lisibles à la caméra de jeu. Les hauteurs/emprises restent
dans l'enveloppe E2 : `GROWTH = [1, 1.06, 1, 0.95, 1.0]` (≤ ±6 % par palier)
et `FOOT_STEP = [1, 1.07, 1.0, 1.09, 0.99]` (≤ ±9,2 % par palier).

## Pièces par bâtiment

Les tableaux donnent les pièces **ajoutées** au palier indiqué ; elles sont
cumulatives. `aggressive` = pointes, plaques, armes, bannières de guerre ;
`techno` = engrenage, poulie, mécanisme, vapeur, émissif.

### archers

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Pieux de guet — aggressive ; Bannière de guerre — aggressive |
| P3 | Râtelier de flèches — aggressive ; Herse de soute — techno |
| P4 | Baliste pivotante — aggressive ; Arbalète à manivelle — techno |
| P5 | Treuil à engrenages — techno ; Canaux lumineux — techno |

### barracks

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Râtelier d’armes — aggressive ; Bannière de milice — aggressive |
| P3 | Herse de caserne — aggressive ; Pieux défensifs — aggressive |
| P4 | Scorpion de rempart — aggressive ; Plaques de fer — techno |
| P5 | Cabestan de herse — techno ; Runes de ralliement — techno |

### forge

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Tonneau de charbon — techno ; Enclume massive — aggressive |
| P3 | Soufflet à came — techno ; Caisse de minerai — aggressive |
| P4 | Marteau-pilon — techno ; Cheminée blindée — aggressive |
| P5 | Engrenage de forge — techno ; Braises émissives — techno |

### farm

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Clôture à pieux — aggressive ; Tonneau de grain — aggressive |
| P3 | Rotor de minoterie — techno ; Sacs de récolte — aggressive |
| P4 | Herse de grange — techno ; Faux de guerre — aggressive |
| P5 | Roue de moulin — techno ; Sillons lumineux — techno |

### tavern

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Tonneau cerclé — aggressive ; Caisse de vivres — aggressive |
| P3 | Enseigne de taverne — aggressive ; Tonnelet à pression — techno |
| P4 | Tireuse à bière — techno ; Mur de salle — aggressive |
| P5 | Poulie de service — techno ; Lanternes braise — techno |

### chapel

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Pierre de soubassement — aggressive ; Bénitier de guerre — techno |
| P3 | Portail blindé — aggressive ; Échelle de clocher — techno |
| P4 | Baliste de clocher — aggressive ; Bannière bénie — aggressive |
| P5 | Mécanisme de cloche — techno ; Vitrail lumineux — techno |

### market

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Étal fortifié — aggressive ; Caisse de marchandise — aggressive |
| P3 | Balance de comptoir — techno ; Enseigne de guerre — aggressive |
| P4 | Grue de chargement — techno ; Coffre blindé — aggressive |
| P5 | Poulie de monnaie — techno ; Sceaux lumineux — techno |

### mine

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Échelle de puits — aggressive ; Bloc de minerai — aggressive |
| P3 | Wagonnet sur rails — techno ; Pièces de boisage — aggressive |
| P4 | Treuil de puits — techno ; Étai de pierre — aggressive |
| P5 | Cabestan de mine — techno ; Veines lumineuses — techno |

### wall

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Pieux de renfort — aggressive ; Bannière de rempart — aggressive |
| P3 | Herse de brèche — techno ; Moellons de renfort — aggressive |
| P4 | Armes de rempart — aggressive ; Plaques de fer — techno |
| P5 | Poulie de herse — techno ; Glyphes de garde — techno |

### trap

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Bloc de pierre — aggressive ; Pieux acérés — aggressive |
| P3 | Grille de fosse — techno ; Huile bouillante — techno |
| P4 | Pertuisanes — aggressive ; Plaques de couverture — techno |
| P5 | Engrenage de herse — techno ; Runes d’alarme — techno |

### siege

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Tourelle de siège — aggressive ; Plaques de blindage — aggressive |
| P3 | Bras de contrepoids — techno ; Râtelier de traits — aggressive |
| P4 | Plaque d’acier — aggressive ; Treuil de tension — techno |
| P5 | Roue de manivelle — techno ; Flamme alchimique — techno |

### mage

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Pierre runique — aggressive ; Bannière arcanique — aggressive |
| P3 | Cristal de canalisation — techno ; Portail scellé — techno |
| P4 | Lentille mobile — techno ; Pieux de sanctuaire — aggressive |
| P5 | Anneau d’engrenages — techno ; Runes de foudre — techno |

### stable

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Clôture renforcée — aggressive ; Réserve de foin — aggressive |
| P3 | Selle de guerre — techno ; Portail d’écurie — aggressive |
| P4 | Armure de monture — techno ; Lances de cavalerie — aggressive |
| P5 | Manège de dressage — techno ; Fers lumineux — techno |

### flag

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Socle de pierre — aggressive ; Haste blindée — aggressive |
| P3 | Pointes de hampe — aggressive ; Poulie de hissage — techno |
| P4 | Plaque de base — techno ; Râtelier de bannières — aggressive |
| P5 | Braise de hampe — techno ; Oriflamme de guerre — aggressive |

### torch

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Socle de fer — aggressive ; Réservoir d’huile — techno |
| P3 | Haste de fer — aggressive ; Bras de brasero — techno |
| P4 | Grille de combustion — techno ; Piques de garde — aggressive |
| P5 | Cœur de braise — techno ; Fanion de veille — aggressive |

### garden

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Muret de garde — aggressive ; Rocher de bordure — aggressive |
| P3 | Treillage — techno ; Bassin d’irrigation — techno |
| P4 | Pompe à balancier — techno ; Piques de clôture — aggressive |
| P5 | Lueurs de jardin — techno ; Bannière fleurie — aggressive |

### fountain

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Margelle blindée — aggressive ; Garde-corps de pierre — aggressive |
| P3 | Réservoir de pression — techno ; Balancier de pompe — techno |
| P4 | Pilier de bassin — aggressive ; Grille de filtration — techno |
| P5 | Eau lumineuse — techno ; Fanion royal — aggressive |

### statue

| Palier | Pièces ajoutées (cumulatif) |
| --- | --- |
| P2 | Socle massif — aggressive ; Armes du fondateur — aggressive |
| P3 | Pilier blindé — aggressive ; Bras de victoire — techno |
| P4 | Plaque commémorative — techno ; Pointes de socle — aggressive |
| P5 | Runes de gloire — techno ; Étendard du fondateur — aggressive |

## Preuve visuelle et test

- `npm run check:tiers` rend chaque bâtiment à chaque palier dans un studio
  neutre (même caméra, fond magenta détouré), puis exige :
  - une différence mesurable sur au moins un axe : IoU de silhouette
    ≤ 0,88, ≥ 8 % des pixels de l'empreinte différents, ou luminance
    moyenne en baisse ≥ 2 % (certains paliers ajoutent des objets dans
    l'empreinte existante — enclume, treuil, stalles — sans changer la
    silhouette) ;
  - luminance moyenne qui ne monte pas (> 0,5 % interdit).
- Planches : `docs/screenshots/tiers-<type>.png` (cinq paliers côte à côte)
  et images unitaires `docs/screenshots/tiers/<type>-<palier>.png`.
- Rapport machine : `docs/screenshots/pass-e-tiers.json`.

État au 3 décembre 2026 : porte complète relancée (12 bâtiments + Donjon,
57 comparaisons), 0 écart, planches et rapport à jour. Les six décors
(fontaine, jardin, statue, torche, drapeau, piège) plafonnent à P3 et ne font
pas partie du brief E3 des cinq paliers ; leurs planches restent des
références d'art, hors porte.

## Limite assumée : animation des pièces mécaniques

Les pièces de palier sont fusionnées dans le maillage statique du bâtiment
(une à deux draw calls par parcelle) : engrenages, poulies et treuils ne
tournent donc **pas** encore à P4/P5. L'animation `userData.spin` / `bob` est
branchée dans le renderer pour les mécanismes des zones (entraînement, fosse),
pas pour les bâtiments. C'est un écart ouvert par rapport à E3.5 : il faudrait
sortir les pièces animées dans un groupe instancié par type de pièce, ce qui
ajoute des draw calls et doit être mesuré avant d'être activé.

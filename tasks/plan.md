# Plan de l'étape 3 : les 20 dragons et le gacha

Référence validée le 23 décembre 2026 : [plan de l'étape 3](../docs/step-3.md). Ce fichier garde les décisions techniques.

## Livraisons

1. 8 dragons communs et peu communs, entraînement et équipes de 9
2. 9 dragons rares, épiques et légendaires
3. Tirages, fusions, collection et équipe sur la carte du monde

Chaque livraison attend l'accord du joueur avant la suivante.

## Décisions techniques

- **Équipe = niveaux :** le ticket d'un combat garde le niveau de chaque dragon de l'équipe (`Ranks`). Un dragon absent de cette liste ne peut pas être posé.
- **Capacités en données :** chaque dragon décrit ses effets dans `packages/sim/src/dragons.ts`. Le moteur n'a aucun cas particulier par dragon.
- **Zones :** les ronces, la lave et le rempart sont des zones du moteur (`battle.zones`), dessinées par `packages/client/src/scene/zones.ts`.
- **Effets visuels :** `packages/client/src/scene/spells.ts` associe chaque dragon à son attaque et à son pouvoir. Les textes sont dans `packages/client/src/ui/bestiary.ts`.
- **Modèles 3D :** un dragon sans modèle utilise sa version à facettes. Pour ajouter un modèle, déposer ses 3 fichiers dans `public/models`, puis ajouter son nom à `sculptedIds` et sa ligne dans `sculptures`.
- **Force :** `npm run balance:dragons` remplace tour à tour un dragon de départ sur 432 cartes et donne l'écart de victoires, menace par menace.
- **Fantômes :** les ennemis relevés par Gaikotsu sont gardés à part (`battle.ghosts`). Ils ne comptent ni dans la vague ni dans les cibles.
- **Première énergie :** un combat commence avec au moins le prix du dragon le moins cher de l'équipe.
- **Décor fixe :** dès 4 dragons, `packages/client/src/scene/backdrop.ts` garde une image du sol, des arbres et des bâtiments, avec leur profondeur. Seuls les dragons, les ennemis, les effets, la brume et les lumières sont redessinés. L'image est refaite quand la caméra bouge ou quand le décor change.
- **Netteté :** si le téléphone peine, le jeu fige d'abord le décor, puis baisse la netteté, jamais sous 1,3. Elle remonte quand le combat se calme.
- **Barre de combat :** une animation continue ne change que l'opacité ou la position. Animer une ombre oblige Safari à tout redessiner à chaque image.
- **Référence :** une partie de contrôle sur deux utilise une équipe mélangée de 3 à 9 dragons.

## Mesures de la livraison 1

| Mesure | Résultat | Limite |
| --- | --- | --- |
| Vérification d'une partie à 9 dragons | 37 ms au maximum, 20 ms en général | 50 ms |
| Dessins par image avec 9 dragons | 86, contre 66 avec 3 dragons | Fluidité à confirmer sur téléphone |
| Triangles par image avec 9 dragons | 171 000, contre 150 000 avec 3 dragons | Fluidité à confirmer sur téléphone |

| Dragon | Écart de victoires avec un dragon de départ |
| --- | --- |
| Ishigaki | +0,4 point |
| Wakaba | +0,6 point, mais −31 points en raid aérien |
| Hayate | +4,0 points |
| Tsurara | +3,9 points |
| Dokunuma | +1,9 point |
| Kurogane | +4,1 points |
| Tsukikage | +2,3 points |
| Sango | +4,9 points |

## Mesures de la livraison 2

| Mesure | Résultat | Limite |
| --- | --- | --- |
| Vérification d'une partie à 9 dragons mélangés | 25 ms au maximum, 14 ms en général | 50 ms |
| Vérification d'une partie avec les 9 nouveaux | 12 ms au maximum, 6 ms en général | 50 ms |
| Dessins par image avec les 9 nouveaux | 81, contre 62 avec 3 dragons | Fluidité à confirmer sur téléphone |
| Triangles par image avec les 9 nouveaux | 165 000, contre 143 000 avec 3 dragons | Fluidité à confirmer sur téléphone |

| Dragon | Rareté | Écart de victoires avec un dragon de départ | Visé |
| --- | --- | --- | --- |
| Kazan | Rare | +7,2 points, mais −5,1 en raid aérien | 6 |
| Inazuma | Rare | +5,6 points | 6 |
| Shikkoku | Rare | +5,3 points, mais −0,3 contre une horde | 6 |
| Kodama | Rare | +4,9 points, mais −1,8 en raid aérien | 6 |
| Suigin | Épique | +9,6 points | 9 |
| Ryūsei | Épique | +9,0 points | 9 |
| Gaikotsu | Épique | +8,6 points | 9 |
| Nichirin | Légendaire | +10,6 points | 12 |
| Kurayami | Légendaire | +11,3 points | 12 |

Part des ennemis présents tués par un seul lancer, avec 3 dragons à niveau égal :

| Pouvoir | Avant l'essai | Après |
| --- | --- | --- |
| Aurore (Nichirin) | 76 % | 34 % |
| Comète (Ryūsei) | 55 % | 40 % |
| Foudre (Inazuma) | 48 % | 35 % |
| Néant (Kurayami) | 44 % | 23 % |
| Brasier (Okibi) et Orage (Hibana), pour comparer | 24 et 29 % | 24 et 29 % |

Avec 9 dragons, toutes les cartes d'entraînement sont gagnées, même 9 niveaux au-dessus et même avec 9 communs. Les cartes sont réglées pour 3 dragons : la tâche 14 les réglera pour les grandes équipes.

## Fluidité avec 9 dragons

Mesures faites après l'essai sur iPhone du 23 décembre, sans carte graphique : seuls les écarts comptent.

| Mesure | Avant | Après |
| --- | --- | --- |
| Images par seconde dans WebKit avec 8 pouvoirs prêts, sans la 3D | 10 | 55 à 60 |
| Travail de la barre de combat avec 8 pouvoirs prêts, pendant 3 s | 820 ms | 47 ms |
| Dessin d'une image avec 9 dragons | 694 ms | 193 ms |
| Dessins par image avec 9 dragons | 87 | 44 |

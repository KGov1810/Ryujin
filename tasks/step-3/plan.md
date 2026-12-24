# Plan de l'étape 3 : les 20 dragons et le gacha

Référence validée le 23 décembre 2026 : [plan de l'étape 3](../../docs/step-3.md). Ce fichier garde les décisions techniques.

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
- **Force :** `npm run balance:dragons` remplace tour à tour un dragon de départ sur 432 cartes. Il donne l'écart de victoires pour un bon joueur (`skilled`), pour un joueur ordinaire (`casual`) et menace par menace.
- **Tremblement :** la caméra tremble en décalant l'image de quelques pixels (`setViewOffset`), sans redessiner le décor.
- **Fantômes :** les ennemis relevés par Gaikotsu sont gardés à part (`battle.ghosts`). Ils ne comptent ni dans la vague ni dans les cibles.
- **Première énergie :** un combat commence avec au moins le prix du dragon le moins cher de l'équipe.
- **Décor fixe :** avec une équipe d'au moins 4 dragons, `packages/client/src/scene/backdrop.ts` garde une image du sol, des arbres et des bâtiments, avec leur profondeur. Seuls les dragons, les ennemis, les effets, la brume et les lumières sont redessinés. L'image est refaite quand la caméra bouge ou quand le décor change.
- **Netteté :** si le téléphone peine, le jeu fige d'abord le décor, puis baisse la netteté, jamais sous 1,3. Elle remonte quand le combat se calme.
- **Barre de combat :** une animation continue ne change que l'opacité ou la position. Animer une ombre oblige Safari à tout redessiner à chaque image.
- **Référence :** une partie de contrôle sur deux utilise une équipe mélangée de 3 à 9 dragons.

## Mesures de la livraison 1

| Mesure | Résultat | Limite |
| --- | --- | --- |
| Vérification d'une partie à 9 dragons | 37 ms au maximum, 20 ms en général | 50 ms |
| Dessins par image avec 9 dragons | 86, contre 66 avec 3 dragons | Fluidité à confirmer sur téléphone |
| Triangles par image avec 9 dragons | 171 000, contre 150 000 avec 3 dragons | Fluidité à confirmer sur téléphone |

La force des dragons est dans la partie « Force des 17 dragons ».

## Mesures de la livraison 2

| Mesure | Résultat | Limite |
| --- | --- | --- |
| Vérification d'une partie à 9 dragons mélangés | 25 ms au maximum, 14 ms en général | 50 ms |
| Vérification d'une partie avec les 9 nouveaux | 12 ms au maximum, 6 ms en général | 50 ms |
| Dessins par image avec les 9 nouveaux | 81, contre 62 avec 3 dragons | Fluidité à confirmer sur téléphone |
| Triangles par image avec les 9 nouveaux | 165 000, contre 143 000 avec 3 dragons | Fluidité à confirmer sur téléphone |

La force des dragons est dans la partie « Force des 17 dragons ».

Part des ennemis présents tués par un seul lancer, avec 3 dragons à niveau égal :

| Pouvoir | Avant l'essai | Après |
| --- | --- | --- |
| Aurore (Nichirin) | 76 % | 33 % |
| Comète (Ryūsei) | 55 % | 40 % |
| Foudre (Inazuma) | 48 % | 38 % |
| Néant (Kurayami) | 44 % | 26 % |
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
| Dessin d'une image pendant le tremblement d'un pouvoir, dans WebKit | 246 ms | 63 ms |

## Force des 17 dragons

Points de victoire gagnés en remplaçant un dragon de départ dans une équipe de 3, à niveau égal, sur 432 cartes. Mesuré après le rééquilibrage d'Okibi, Shizuku et Hibana.

| Dragon | Rareté | Moyenne | Bon joueur | Joueur ordinaire |
| --- | --- | --- | --- | --- |
| Ishigaki | Commun | +3,2 | +0,0 | +6,3 |
| Wakaba | Commun | +1,7, mais −14,9 en raid aérien | −2,3 | +5,7 |
| Hayate | Commun | −2,3 | −5,6 | +1,1 |
| Tsurara | Peu commun | +3,5 | +3,5 | +3,4 |
| Dokunuma | Peu commun | +7,7 | +5,6 | +9,7 |
| Kurogane | Peu commun | +7,1 | +12,9 | +1,4 |
| Tsukikage | Peu commun | +4,0 | +5,1 | +2,9 |
| Sango | Peu commun | +2,7 | +1,2 | +4,2 |
| Kazan | Rare | +11,3 | +15,3 | +7,3 |
| Inazuma | Rare | +6,3 | +4,6 | +7,9 |
| Shikkoku | Rare | +9,4 | +11,3 | +7,4 |
| Kodama | Rare | +8,4 | +9,6 | +7,3 |
| Suigin | Épique | +11,4 | +13,3 | +9,5 |
| Ryūsei | Épique | +10,0 | +7,9 | +12,2 |
| Gaikotsu | Épique | +11,8 | +12,0 | +11,5 |
| Nichirin | Légendaire | +16,9 | +18,3 | +15,5 |
| Kurayami | Légendaire | +18,2 | +18,3 | +18,2 |

- **Niveaux :** à niveau égal, ces écarts restent les mêmes du niveau 8 au niveau 60, car les dégâts et la vie des ennemis montent au même rythme.
- **Fusions :** 5 fusions donnent autant de dégâts que 10 niveaux de plus. Un commun fusionné 5 fois vaut alors à peu près un légendaire sans fusion.

## Difficulté avec les équipes

- **Vie des ennemis :** en plus des 4 % par difficulté, un supplément suit la taille de l'équipe (`crowdFactor` dans `packages/sim/src/world.ts`) : 2 % par anneau et 20 % d'un coup aux anneaux 10, 20, 30, 40, 50 et 60.
- **Équipe habituelle :** `usualCompany` décrit l'équipe d'un joueur moyen à chaque niveau. Les tests et `npm run balance:world` s'en servent.

| Niveau du joueur et de la carte | Vie des ennemis qu'un bon joueur bat une fois sur deux |
| --- | --- |
| 6 | 102 % |
| 10 | 110 % |
| 15 | 100 % |
| 19 | 94 % |
| 25 | 98 % |
| 30 | 104 % |
| 40 | 95 % |
| 60 | 97 % |

- **Cartes gagnables :** sur les 1 260 cartes des 20 premiers anneaux, 1 258 ont été gagnées au même niveau avec l'équipe habituelle. Les 2 autres se gagnent en choisissant une équipe adaptée à la menace.
- **Boss :** leurs cartes ont 35 % de vie en plus. Un bon joueur en gagne 58 %, et 33 % s'il ne libère pas ses dragons.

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
- **Zones :** les ronces et le rempart sont des zones du moteur (`battle.zones`), dessinées par `packages/client/src/scene/zones.ts`.
- **Effets visuels :** `packages/client/src/scene/spells.ts` associe chaque dragon à son attaque et à son pouvoir. Les textes sont dans `packages/client/src/ui/bestiary.ts`.
- **Modèles 3D :** un dragon sans modèle utilise sa version à facettes. Pour ajouter un modèle, déposer ses 3 fichiers dans `public/models`, puis ajouter son nom à `sculptedIds` et sa ligne dans `sculptures`.
- **Force :** `npm run balance:dragons` remplace tour à tour un dragon de départ sur 432 cartes et donne l'écart de victoires, menace par menace.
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

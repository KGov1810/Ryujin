# Plan de l'étape 4 : les âmes de dragon

Référence validée le 24 décembre 2026 : [plan de l'étape 4](../docs/step-4.md). Ce fichier garde les décisions techniques.

## Livraisons

1. Les 15 âmes à l'entraînement
2. Gain, ouverture, équipement et recyclage

Chaque livraison attend l'accord du joueur avant la suivante.

## Décisions techniques

- **Âmes en données :** `packages/sim/src/souls.ts` décrit les effets des 15 âmes. Le moteur lit ces effets avec `soulOf(battle, dragon)`, sans cas particulier par âme.
- **Combat :** `createBattle` reçoit les âmes portées (`Souls`, un dragon vers une âme). Sans âme, un combat donne exactement le même résultat qu'avant.
- **Hasard :** Fureur, Jumelle et Moisson tirent leur chance de l'empreinte du combat (`isLucky`), donc le serveur retrouve le même résultat.
- **Vivacité :** le temps gagné s'accumule (`lead`), sinon l'arrondi au tick la rendrait inutile sur les dragons rapides comme Shizuku.
- **Fureur :** `doubled` double tout ce que l'attaque inflige : coup, brûlure, ronces et doses de poison.
- **Ryujin :** `fusionsOf` ajoute 5 fusions. Les capacités continuent sur la même pente, jusqu'à 10 fusions.
- **Compatibilité :** `suits(soul, dragon)` refuse Longue-vue sur Kurayami et Perçante sur Kurogane.
- **Difficulté :** `usualCompany` n'a pas d'âme, donc les cartes et leurs couleurs ne changent pas.
- **Force :** `npm run balance:souls` donne un seul porteur à la fois, tour à tour parmi les 20 dragons, puis dans les tanières et dans des équipes de 5, 7 et 9.
- **Symboles :** un fichier d'une seule couleur par âme dans `packages/client/public/souls`. Pour en changer un, remplacer le fichier.
- **Textes :** `packages/client/src/ui/soul-texts.ts` lit les chiffres dans les données.
- **Référence :** une partie de contrôle sur quatre porte des âmes.

## Force des 15 âmes

Écart de victoires en points, avec un seul porteur.

| Âme | 3 dragons | Bon joueur | Joueur ordinaire | Boss | 5 dragons | 9 dragons |
| --- | --- | --- | --- | --- | --- | --- |
| Force | +4,6 | +5,0 | +4,2 | +0,7 | +10,2 | +1,5 |
| Vivacité | +3,9 | +4,4 | +3,3 | +0,6 | +11,2 | +2,0 |
| Économie | +4,0 | +4,1 | +4,0 | −1,5 | +7,3 | 0,0 |
| Brume | +2,7 | +2,8 | +2,6 | +5,5 | +13,3 | +2,8 |
| Sagesse | 0,0 | 0,0 | 0,0 | 0,0 | 0,0 | 0,0 |
| Perçante | +4,5 | +6,0 | +2,9 | 0,0 | +12,2 | +0,9 |
| Chasseresse | +5,1 | +6,3 | +4,0 | +1,3 | +11,5 | +1,9 |
| Moisson | +5,1 | +6,5 | +3,8 | +0,3 | +12,7 | +1,0 |
| Braises | +5,7 | +6,7 | +4,8 | +1,8 | +9,5 | +2,0 |
| Longue-vue | +6,2 | +6,3 | +6,1 | +5,6 | +11,0 | +3,7 |
| Fureur | +6,6 | +7,4 | +5,8 | +3,9 | +13,5 | +4,4 |
| Tueuse de géants | +6,5 | +7,7 | +5,2 | +6,1 | +12,0 | +2,6 |
| Jumelle | +13,0 | +15,6 | +10,5 | +9,3 | +17,5 | +4,6 |
| Meute | +4,1 | +5,6 | +2,6 | +3,3 | +14,5 | +2,5 |
| Ryujin | +24,9 | +27,4 | +22,3 | +23,3 | +34,8 | +8,2 |

Sans âme, les victoires vont de 20,4 % (joueur ordinaire) à 37,8 % (bon joueur) à 3 dragons. Avec une âme par dragon, un bon joueur passe de 46 à 74 % à son niveau.

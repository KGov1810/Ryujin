# Ryujin

Tower defense 3D pour mobile : des chasseurs attaquent le sanctuaire, tes dragons le défendent.

Étape actuelle : un niveau jouable avec Okibi, Shizuku et Hibana. Le plan est dans `tasks/`.

## Lancer le jeu

Il faut Node.js 22.18 ou plus récent.

```
npm install
npm run dev
```

Ouvre l'adresse « Network » affichée depuis un téléphone connecté au même Wi-Fi.

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm test` | Tests des règles du combat |
| `npm run build` | Vérification des types et construction |
| `npm run e2e` | Parties complètes dans un navigateur |
| `npm run balance` | 1 000 parties jouées par des robots |
| `npm run fingerprint` | Nouvelle référence, à lancer après chaque changement des règles |

Ajoute `?debug` à l'adresse du jeu pour afficher les images par seconde.

## Organisation

- `packages/sim` : règles du combat, en nombres entiers pour donner le même résultat sur tous les téléphones
- `packages/client` : 3D, interface et commandes tactiles
- `e2e` : parties complètes, sur les moteurs de Chrome et de Safari

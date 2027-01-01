# Ryujin

Tower defense 3D pour mobile : des chasseurs attaquent le sanctuaire, tes dragons le défendent.

Étape actuelle : ouvrir le jeu aux proches. Les règles du jeu sont dans [docs/design.md](docs/design.md), le plan en cours dans [docs/step-8.md](docs/step-8.md) et le suivi dans `tasks/`.

## Lancer le jeu

Il faut Node.js 22.18 ou plus récent.

```
npm install
npm run dev
```

Ouvre l'adresse « Network » affichée depuis un téléphone connecté au même Wi-Fi. Sans serveur, on joue sans compte.

Pour essayer les comptes sur ton ordinateur, crée le fichier `packages/server/.dev.vars` avec une ligne `INVITE_CODE=un-code-de-test`, lance `npm run build`, puis `npm run dev:server` dans un second terminal.

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm test` | Tests des règles et du serveur |
| `npm run typecheck` | Vérification des types seule |
| `npm run build` | Vérification des types et construction |
| `npm run e2e` | Parties complètes dans un navigateur |
| `npm run balance` | 1 000 parties jouées par des robots sur le premier niveau |
| `npm run balance:world` | Taux de victoire des cartes, difficulté par difficulté |
| `npm run balance:dragons` | Force de chaque dragon comparée aux dragons de départ, ajoute son nom pour n'en mesurer qu'un |
| `npm run balance:souls` | Force de chaque âme comparée au même dragon sans âme |
| `npm run calibrate` | Nouveau réglage des terrains de la forêt pour chaque menace (10 minutes environ), ajoute `marsh`, `reef`, `volcano` ou `storm` pour un autre biome |
| `npm run terrains` | Nouvelle sélection des terrains de la forêt, puis réglage, ajoute `marsh`, `reef`, `volcano` ou `storm` pour un autre biome |
| `npm run floors` | Nouveau réglage des 20 étages de Tenkaku à 2, 3 et 4 joueurs (11 minutes environ), ajoute `-- grow` pour changer aussi les terrains |
| `npm run models` | Modèle 3D allégé pour le jeu : ajoute le fichier d'origine et le nom du dragon ou du chasseur |
| `npm run portraits` | Portraits des dragons à partir de leurs modèles, ajoute un nom pour n'en refaire qu'un |
| `npm run spells` | Planches des pouvoirs, pour les relire dans `docs/superpowers/captures/spells` |
| `npm run fingerprint` | Nouvelle référence, à lancer après chaque changement des règles |
| `npm run deploy` | Mise en ligne sur Cloudflare, lancée par GitHub |
| `npm run drill` | Essai de restauration sur une copie du serveur, lancé par GitHub |

Ajoute `?debug` à l'adresse du jeu pour afficher les images par seconde.

## Organisation

- `packages/sim` : règles du combat, en nombres entiers pour donner le même résultat sur tous les téléphones
- `packages/client` : 3D, interface et commandes tactiles
- `packages/server` : comptes, sauvegardes et vérification des victoires, sur Cloudflare
- `e2e` : parties complètes, sur les moteurs de Chrome et de Safari. Pour aller plus vite, la 3D n’y est pas dessinée : un test qui regarde l’image la demande avec `SHARP`, sinon il ne voit qu’une image vide. Le robot y touche l’écran sans se presser : un test sur les doubles appuis le demande avec `HASTY` (`e2e/test.ts`)

## Mise en ligne

Chaque envoi sur `main` lance les tests, puis met le jeu en ligne sur Cloudflare. Trois secrets sont nécessaires dans les réglages du dépôt GitHub. S'il en manque un, les tests tournent, la mise en ligne est sautée et GitHub affiche un avertissement :

| Secret | Rôle |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Compte Cloudflare où le jeu est en ligne |
| `CLOUDFLARE_API_TOKEN` | Clé créée avec le modèle « Edit Cloudflare Workers » |
| `INVITE_CODE` | Code d'invitation du groupe, 12 caractères au minimum |

Le lien à donner aux joueurs est l'adresse du jeu suivie de `#invitation=` et du code.

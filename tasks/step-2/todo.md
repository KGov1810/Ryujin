# Étape 2 : ta partie et la carte du monde

## Livraison 1 : compte et progression

### Tâche 1 : serveur et mise en ligne

- [x] Le serveur rejoue une partie sur le moteur Cloudflare local
- [x] Le jeu s'ouvre à la nouvelle adresse, et l'ancienne y renvoie
- [x] Une victoire est comptée par le serveur en ligne

**Vérification :** `npm test`, CI verte, partie jouée sur téléphone

### Tâche 2 : compte

- [x] Un 11e compte est refusé, un mauvais code aussi
- [x] Dix essais ratés bloquent l'adresse 15 minutes
- [x] Supprimer son compte efface toutes ses données

**Vérification :** `npm test`, `npm run e2e -- account`

### Tâche 3 : résultats vérifiés

- [x] Une fausse victoire est refusée, une vraie n'est payée qu'une fois
- [x] Une coupure de réseau ne perd rien

**Vérification :** `npm test`, `npm run e2e -- account`

### Tâche 4 : expérience et niveaux

- [x] Gains validés : 33 points d'expérience et 12 éclats au premier niveau de difficulté
- [x] +2 % de dégâts par niveau, avec le même combat sur les moteurs de Chrome et de Safari

**Vérification :** `npm test`, `npm run e2e -- determinism`

### Point de contrôle

- [x] Une partie commencée sur un téléphone se retrouve sur un autre avec le code

## Livraison 2 : la carte du monde

- [x] Tâche 5 : carte infinie, la même pour tous, qui se dévoile carte après carte
- [x] Tâche 6 : 40 terrains de forêt assemblés automatiquement, tous gagnables
- [x] Tâche 7 : cases spéciales, règles, défis et vague suivante
- [x] Tâche 8 : planeurs, puis réglage pour 75 à 90 % de victoires aux difficultés 1 à 10
- [x] Après ton essai : 4 menaces, niveaux des dragons décisifs, une défaite sur quatre en jouant bien

**Vérification :** `npm test`, `npm run balance:world`, `npm run e2e -- map`

- [x] Point de contrôle : 13 cartes jouées, menaces différentes à jouer

## Livraison 3 : ennemis et boss

- [x] Tâche 9 : porte-boucliers, guérisseurs et colosses
- [x] Tâche 10 : tanières de boss
- [x] Tâche 11 : voir où en sont les autres joueurs
- [x] Retour sur iPhone : écran rempli depuis l’icône, page d’entrée, écran de chargement au retour dans l’app

**Vérification :** `npm test`, `npm run e2e -- den iphone`

- [x] Point de contrôle : un boss battu, étape 2 validée le 23 décembre 2026

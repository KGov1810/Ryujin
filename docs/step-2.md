# Étape 2 : ta partie et la carte du monde

Version du 22 décembre 2026. Voir aussi le [document de conception](design.md).

L’étape 2 transforme la démo en vrai début de jeu. Chacun a son compte, ses dragons montent de niveau, et une carte du monde sans fin remplace le niveau unique. Elle commence par la forêt et ses tanières de boss.

## Les 3 livraisons

Chaque livraison se joue sur ton téléphone. La suivante ne commence qu’après ton accord.

1. **Compte et progression.** Tu choisis un pseudo, tu gagnes de l’expérience et tes dragons deviennent plus forts, sur le niveau actuel. C’est terminé quand ta partie se retrouve sur un autre téléphone grâce au code.
2. **La carte du monde.** Tu pars du sanctuaire et tu explores la forêt, carte après carte. C’est terminé quand tu as gagné 10 cartes sans avoir l’impression de rejouer la même.
3. **Nouveaux ennemis et boss.** Trois ennemis arrivent, puis les tanières de boss. C’est terminé quand tu as battu un boss et validé l’étape.

## Ce qui est décidé

- **Carte infinie :** ton sanctuaire est au centre, et gagner une carte dévoile ses voisines.
- **Pas de carte rejouable :** une carte gagnée est terminée. Une carte perdue se retente sans limite.
- **Un seul monde pour tous :** chacun fait sa propre exploration et voit où en sont les autres.
- **Règles spéciales imposées par la carte :** elles s’affichent avant de jouer, donc tu peux choisir une autre route.
- **Vague suivante :** un bouton la lance sans attendre. Il fait gagner du temps, sans aucun bonus.
- **Rythme :** environ 50 invocations le premier mois et le niveau 60 en 50 jours, à 6 cartes par jour. Une carte gagnée donne 12 éclats, une tanière de boss 60.

## Les nouveautés validées

Elles s’ajoutent au combat actuel.

- **Planeurs :** ils survolent la forêt en ligne droite, de l’entrée au sanctuaire, au lieu de suivre le chemin. Il faudra donc aussi défendre le centre du terrain.
- **Défi bonus :** chaque carte propose un défi facultatif, qui donne +25 % d’expérience s’il est réussi.
- **Cases spéciales :** le rocher haut donne +1 case de portée, le cercle de pierres +25 % de dégâts. Il y en a peu, donc il faut choisir quel dragon y poser.
- **Invitation :** un seul lien secret pour tout le groupe, limité à 10 comptes, avec un code à taper si le lien ne suit pas dans l’icône de l’iPhone.

## La carte du monde

La difficulté d’une carte est sa distance au sanctuaire, sans maximum. Une carte de difficulté 10 est réglée pour un personnage de niveau 10. À son niveau, un joueur simulé perd une fois sur deux avec un placement correct, et une fois sur trois avec le meilleur placement. Le premier anneau est plus doux.

La fiche et la couleur de la pastille disent si une carte est facile, à ton niveau, difficile ou très difficile pour toi. Si une carte te bloque, tu peux la contourner ou gagner des niveaux sur des cartes plus proches.

| Une carte combine | À l’étape 2 | Plus tard |
| --- | --- | --- |
| Un biome | La forêt | Marais, récif, volcan et ciel d’orage à l’étape 5, dans les zones que personne n’a explorées |
| Un terrain | 40 terrains de forêt, jamais deux fois le même côte à côte | De nouveaux terrains par biome |
| Une menace dominante | Horde, cavalcade, raid aérien ou siège, affichée avant le combat | De nouvelles menaces par biome |
| Des ennemis | 7 types, qui arrivent un par un avec la distance | Les ennemis des autres biomes |
| Une règle spéciale | Une carte sur deux environ | De nouvelles règles |
| Un lieu particulier | Une tanière de boss toutes les 20 cartes environ | Événements à l’étape 5, tours à l’étape 7 |

Les terrains sont assemblés automatiquement, puis essayés par des joueurs simulés. Ceux qui sont trop faciles ou impossibles sont écartés avant d’arriver dans le jeu.

### Les menaces

| Menace | Ce qui arrive | Ce qui aide |
| --- | --- | --- |
| Horde | Des nuées énormes | Toucher en groupe |
| Cavalcade | Des coureurs très rapides | Ralentir et couvrir un long bout de chemin |
| Raid aérien, dès la difficulté 3 | Surtout des planeurs | Se placer sous leur ligne de vol |
| Siège | Des ennemis très résistants | Concentrer les attaques au même endroit |

### Les règles spéciales

| Règle | Effet | En échange |
| --- | --- | --- |
| Brouillard | Tes dragons ont 1 case de portée en moins | +30 % d’expérience |
| Marche forcée | Les ennemis avancent 20 % plus vite | +30 % d’éclats |
| Meute, jamais sur une horde | 2 fois plus de nuées | +30 % d’expérience |
| Deux entrées | Les ennemis arrivent de deux côtés | +30 % d’expérience |
| Disette | 2 énergies de moins au départ | +30 % d’éclats |
| Fureur | Les pouvoirs coûtent 30 % de moins, les ennemis ont un peu plus de vie, de 1 à 18 % selon le biome | Rien, c’est équilibré |

### Les nouveautés arrivent une par une

| Difficulté | Ce qui apparaît | Exemple de défi bonus |
| --- | --- | --- |
| 1 | Fantassins, nuées et coureurs | Ne perdre aucune vie |
| 2 | Rochers hauts et cercles de pierres | Ne retirer aucun dragon |
| 3 | Planeurs, premières règles spéciales et porte-boucliers, qui encaissent 2 fois mieux sauf les brûlures et le poison | Ne laisser passer aucun planeur |
| 5 | Guérisseurs, qui soignent les ennemis à 2 cases | Toucher 8 ennemis avec un seul pouvoir |
| 6 | Premières tanières de boss | Libérer chaque dragon en moins de 2 secondes |
| 7 | Colosses, lents et très résistants, qui prennent 5 vies s’ils passent | Ne laisser passer aucun colosse |

**Le boss de la forêt :** toutes les 12 secondes, le Grand Veneur lance un filet qui immobilise un dragon pendant 5 secondes. Un appui sur le dragon le libère tout de suite. Il faut donc rester attentif jusqu’à la fin.

- **Sa cible :** le dragon le plus proche de lui.
- **S’il atteint le sanctuaire :** la partie est perdue. Il faut le battre.
- **Sa tanière :** elle n’a jamais de règle spéciale, et se reconnaît à son insigne rouge avec des bois de cerf.
- **Difficulté :** à niveau égal, un joueur simulé qui libère ses dragons gagne 1 fois sur 2. S’il ne les libère jamais, il gagne environ 1 fois sur 10.

## Progression

En jouant 6 cartes par jour, on atteint le niveau 60 en 51 jours environ et on fait 50 invocations le premier mois (médianes sur 3 000 parties simulées, quêtes quotidiennes comprises).

- **Expérience :** 33 points pour une carte de difficulté 1, puis 3 de plus par niveau de difficulté. Une tanière de boss en donne le double.
- **Dragons :** Okibi, Shizuku et Hibana gagnent la même expérience que toi. Chaque niveau leur donne +4 % de dégâts.
- **Ennemis :** ils ont 4 % de vie en plus par niveau de difficulté. À niveau égal, un joueur simulé qui place bien ses dragons gagne 92 % des cartes au premier anneau, puis 40 à 65 % à partir du cinquième.
- **Quatrième place :** elle s’ouvre au niveau 10, après 34 cartes environ. Elle restera vide jusqu’au gacha de l’étape 3.
- **Éclats draconiques :** ils sont comptés dès l’étape 2 et gardés pour le gacha de l’étape 3.

## Compte et sauvegarde

- **Créer sa partie :** tu ouvres le lien d’invitation, tu choisis un pseudo et le jeu affiche ton code de récupération. Tu peux en demander un nouveau quand tu veux : l’ancien ne marche plus et tes autres téléphones doivent entrer le nouveau.
- **Création coupée par le réseau :** pendant un jour, un nouvel essai depuis le même téléphone rend la même partie, avec un nouveau code. Aucune des 10 places n’est perdue.
- **Sur iPhone :** Safari et l’icône de l’écran d’accueil [ne partagent pas la connexion](https://dzone.com/articles/ios-pwa-installation?fromrel=true). Le jeu proposera donc d’ajouter l’icône avant de créer le compte.
- **Coupure de réseau :** le résultat d’une carte reste sur le téléphone et part au retour du réseau, sans rien toucher. Le jeu dit toujours ce que devient une victoire : comptée, gardée ou refusée.
- **Ce que tes amis voient :** ton pseudo, ton niveau et la dernière carte que tu as gagnée.
- **Données gardées :** ton pseudo et ta progression, rien d’autre. Un bouton efface tout le compte. Après un mauvais code, l’adresse internet de l’essai est gardée 15 minutes pour bloquer les essais répétés, puis effacée à la première visite qui suit.

## Choix techniques

| Sujet | Choix | Pourquoi |
| --- | --- | --- |
| Hébergement | Le jeu et le serveur sur Cloudflare, à une nouvelle adresse | Une seule adresse, donc une connexion mieux protégée. L’ancienne affichera un lien vers la nouvelle |
| Sauvegardes | Une seule base pour les 10 joueurs | Simple, gratuit et facile à restaurer |
| Monde | Calculé à partir d’un même numéro pour tous | Il n’y a que les cartes gagnées à enregistrer, et ajouter un biome n’efface rien |
| Victoires | Le serveur rejoue la partie à partir de tes actions | Personne ne peut inventer une victoire. Rejouer une partie prend 7 ms, 16 ms au maximum sur 200 parties mesurées |
| Code de récupération | Gardé sous forme illisible, 10 essais par quart d’heure | Un code volé ou deviné serait le seul moyen d’entrer dans ta partie |
| Mises à jour | Le téléphone et le serveur vérifient qu’ils ont la même version | Une ancienne version demande de recharger le jeu au lieu de perdre un résultat |

Le coût reste à 0 €. Une carte jouée utilise 3 requêtes, avec la position des amis : à 10 joueurs et 50 cartes chacun par jour, cela fait 1 500 requêtes sur les [100 000 gratuites par jour](https://developers.cloudflare.com/durable-objects/platform/pricing/).

## Ordre des tâches

| N° | Tâche | Terminée quand | Dépend de |
| --- | --- | --- | --- |
| 1 | Serveur et mise en ligne | Le jeu actuel s’ouvre à la nouvelle adresse et le serveur sait rejouer une partie | Ton compte Cloudflare |
| 2 | Compte | Un 11e compte est refusé, un mauvais code aussi | 1 |
| 3 | Résultats vérifiés | Une fausse victoire est refusée, une coupure de réseau ne perd rien | 2 |
| 4 | Expérience et niveaux | Un dragon plus fort donne le même combat sur iPhone et Android | 3 |
|  | **Essai de la livraison 1** | Ta partie se retrouve sur un autre téléphone | 1 à 4 |
| 5 | Carte du monde | Gagner une carte dévoile ses voisines, et deux joueurs voient le même monde | 4 |
| 6 | Terrains automatiques | 40 terrains de forêt, tous gagnables par un joueur simulé | 4 |
| 7 | Cases spéciales, règles, défis et vague anticipée | Le téléphone et le serveur comptent chaque règle et chaque défi pareil | 5, 6 |
| 8 | Planeurs et réglage | Un joueur simulé qui joue bien perd environ une carte sur quatre à son niveau | 7 |
|  | **Essai de la livraison 2** | Tu as gagné 10 cartes, toutes différentes à jouer | 5 à 8 |
| 9 | Porte-boucliers, guérisseurs, colosses | Chaque effet est testé et se reconnaît à l’écran | 8 |
| 10 | Tanières de boss | Le filet se lance, se voit et se retire d’un appui | 9 |
| 11 | Voir les autres joueurs | La carte montre où en est chaque ami, sans dévoiler ce que tu n’as pas exploré | 5 |
|  | **Essai de la livraison 3** | Tu as battu un boss et validé l’étape 2 | 9 à 11 |

## Ce que tu auras à faire

1. Créer un compte gratuit sur Cloudflare.
2. Y créer une clé avec le modèle « Edit Cloudflare Workers ».
3. Coller cette clé et ton numéro de compte Cloudflare dans les secrets du dépôt GitHub. **Ne me les envoie jamais dans la discussion.**

Le code d’invitation du groupe est aussi un secret du dépôt : c’est toi qui le choisis.

## Risques

| Risque | Réponse |
| --- | --- |
| Les terrains automatiques se ressemblent | Plusieurs formes de chemin sont prévues, et ton avis est demandé après 10 cartes. Des terrains faits à la main restent possibles |
| Une carte est trop dure | Chaque terrain est essayé par des joueurs simulés, et on peut toujours la contourner |
| Une requête simple est [limitée à 10 ms de calcul](https://developers.cloudflare.com/workers/platform/limits/) dans l’offre gratuite | La partie est rejouée dans la base, [prévue pour 30 secondes](https://developers.cloudflare.com/durable-objects/platform/limits/). Cloudflare ne précise pas ce chiffre pour l’offre gratuite : c’est vérifié dès la tâche 1 |
| Une sauvegarde est abîmée | Cloudflare permet de [revenir jusqu’à 30 jours en arrière](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/), sans préciser si c’est gratuit. Sinon, une copie est faite chaque jour |
| Une mise à jour change le combat pendant une partie | La partie commencée avant la mise à jour est à refaire |

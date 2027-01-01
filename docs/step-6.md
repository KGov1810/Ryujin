# Étape 6 : les quêtes et le tutoriel

Version du 27 décembre 2026, validée le même jour. Voir aussi le [document de conception](design.md).

Tes victoires font avancer des quêtes, qui donnent des éclats et des âmes. Puis un nouveau joueur découvre le jeu en 5 minutes, avec une première équipe de 3 dragons, la même pour tous.

## Les 2 livraisons

Chaque livraison se joue sur ton téléphone. La suivante ne commence qu’après ton accord.

1. **Les quêtes.** Elles marchent tout de suite avec ta partie actuelle. C’est terminé quand tu as fini les 3 quêtes d’une journée et reçu tes éclats.
2. **Le tutoriel.** Il ne concerne que les nouveaux joueurs. C’est terminé quand un proche l’a fini sans ton aide.

## Validé le 27 décembre 2026

1. **Trois quêtes par jour, tirées parmi 8.** Le document prévoyait toujours les mêmes, dont « vaincre 100 ennemis ». Une seule carte en compte environ 200 : cette quête se finissait toute seule.
2. **Des récompenses uniques 2 fois plus petites que prévu.** Le premier mois passe ainsi à environ 70 invocations. Avec les montants du document, ce serait 81.
3. **Les quêtes déjà accomplies sont payées à ton arrivée.** Tes niveaux, tes boss battus, tes fusions et tes âmes ouvertes comptent.
4. **100 éclats à la fin du tutoriel, donc un quatrième dragon.** Tout le monde commence avec les mêmes 3 dragons : celui-ci est le premier que le joueur choisit d’invoquer.

### Effet sur les invocations

Joueur simulé à 6 victoires par jour, 1 500 parties par ligne.

| | Après 7 jours | Après 30 jours | Après 90 jours |
| --- | --- | --- | --- |
| Aujourd’hui, sans quêtes | 8 | 36 | 114 |
| Avec les quêtes du jour | 13 | 60 | 194 |
| **Avec les quêtes uniques proposées** | **17** | **71** | **215** |
| Avec les quêtes uniques du document | 19 | 81 | 232 |

Les 59 invocations annoncées à l’étape 5 comptaient déjà les quêtes du jour.

## Les quêtes du jour

Chacune donne 20 éclats, et les 3 finies en donnent 20 de plus. Elles changent à minuit, comme les événements. En simulation, 3 victoires suffisent à finir les trois quêtes 9 jours sur 10.

| Quête | Objectif |
| --- | --- |
| Explorateur | Gagner 3 cartes |
| Gardien | Vaincre 600 ennemis, 300 avant le niveau 6 |
| Maître des pouvoirs | Utiliser 40 pouvoirs, 15 avant le niveau 6 |
| Défi relevé | Réussir le défi d’une carte |
| Jour de fête | Gagner une carte avec un événement |
| Sanctuaire solide | Gagner une carte avec 15 vies ou plus |
| Pressé | Lancer 3 vagues en avance |
| Compagnon du jour | Gagner une carte avec un dragon tiré parmi les tiens |

**Cas particuliers**

- Seuls les combats gagnés comptent, car le serveur ne vérifie que ceux-là. L’écran le dit.
- La carte doit être à 2 niveaux du joueur ou plus dure, et au moins un tiers des cartes ouvertes comptent toujours. Voir [Après tes premiers essais](#après-tes-premiers-essais).
- Les étages de Tenkaku ne comptent pas.
- Les 3 quêtes d’une journée sont toujours différentes.
- Une quête n’est tirée que si tu peux la finir le jour même. « Jour de fête » demande donc un événement encore disponible.
- Un combat commencé avant minuit et fini après compte pour le nouveau jour.
- Aucune ne dépend d’un tirage au hasard, comme une invocation ou une âme.

## Les quêtes uniques

| Famille | Objectif | Récompense |
| --- | --- | --- |
| Voyage | Finir le tutoriel, offert à ceux qui jouent déjà. Arrive avec la livraison 2 | 100 éclats |
| Voyage | Gagner une carte de difficulté 5, 10, 20, 30, 45, puis 60 | 25, 40, 50, 60, 75, puis 100 éclats |
| Voyage | Gagner 10, 25, 50, 100, puis 200 cartes | 20, 30, 40, 50, puis 75 éclats |
| Voyage | Gagner 5 cartes dans chaque biome | 30 éclats par biome |
| Voyage | Battre le boss de chaque biome | 50 éclats chacun |
| Voyage | Battre 5, 15, puis 30 boss | 50, 75, puis 100 éclats |
| Voyage | Gagner 5, 20, puis 50 cartes avec un événement | 30, 50, puis 75 éclats |
| Voyage | Atteindre le niveau 10, 20, 30, 40, 50, puis 60 | 50 éclats et 1 âme scellée à chaque fois |
| Succès | Réussir 10, 30, puis 75 défis | 30, 60, puis 100 éclats |
| Succès | Avoir 8, 12, 16, 20, 24, 28, 32, 36, puis 40 dragons différents | 40, 60, 100, 200, 250, 300, 350, 400, puis 500 éclats |
| Succès | Fusionner 3, 4, puis 5 fois le même dragon | 50, 100, puis 200 éclats |
| Succès | Fusionner 5, 10, puis 15 fois des dragons rares | 50, 100, puis 200 éclats |
| Succès | Fusionner 1, 3, puis 6 fois des dragons épiques | 75, 150, puis 300 éclats |
| Succès | Ouvrir 10, 25, puis 50 âmes | 50, 100, puis 200 éclats |
| Succès | Ouvrir 5, 10, 15, 20, 25, puis 30 âmes différentes | 40, 80, 150, 200, 250, puis 300 éclats |

Les succès des tours arrivent avec elles, à l’étape 7.

## Après tes premiers essais

Retours du 27 décembre 2026, après la mise en ligne des quêtes.

**Quêtes du jour : une difficulté minimale.** Une carte de niveau 1 suffisait à finir la journée. Seules comptent maintenant les cartes dont la difficulté atteint ton niveau moins 2.

- Elle est fixée au tirage de minuit et affichée au-dessus des quêtes. La fiche d’une carte dit si elle fait avancer tes quêtes.
- Si tu n’as pas encore exploré aussi loin, elle descend pour qu’au moins un tiers de tes cartes ouvertes comptent. Elle peut encore baisser dans la journée, jamais monter.
- Une lanterne signale ces cartes sur la carte du monde, sauf si elles comptent toutes. La carte conseillée en fait partie.
- Une victoire qui ne fait avancer aucune quête du jour dit pourquoi.
- « Jour de fête » n’est tirée que si un événement du jour est assez difficile.
- Dans mes combats simulés, un joueur correct gagne 68 à 98 % du temps à cette difficulté, selon son niveau. À la difficulté 1, il gagne presque toujours.

Retour du 1er janvier 2027 : « les quêtes du jour ne marchent pas ». La difficulté demandée dépassait toujours la carte la plus dure déjà gagnée, dès que le niveau montait plus vite que l’exploration. Dans mes simulations, un joueur de niveau 13 avec 60 victoires :

| | Cartes ouvertes | Cartes qui comptent | Sur 5 victoires, celles qui comptent |
| --- | --- | --- | --- |
| Avant | 61 | 4 | 0,4 |
| **Maintenant** | 61 | **26** | **2,4** |

**Fusions : le prix double à chaque étoile.** Il faut 1, 2, 4, 8, puis 16 doublons, au lieu d’un seul à chaque fois. Les fusions déjà faites restent.

| | Étoiles des 6 meilleurs dragons après 30 jours | Après 90 jours | Après 180 jours |
| --- | --- | --- | --- |
| Avant | 4,8 | 5 | 5 |
| **Maintenant** | **2,3** | **3,7** | **4,5** |

Un dragon garde donc jusqu’à 31 doublons, fusionnés ou non, au lieu de 5. Les suivants deviennent des éclats.

**Quêtes uniques : 30 de plus, validées le 28 décembre.** La liste ci-dessus les contient déjà.

- Ce que tu as déjà fait compte et se paie à ta première visite. Une seule limite : le jeu garde tes 200 derniers combats, donc les événements et les défis plus anciens ne sont pas retrouvés.
- Les derniers succès de fusion descendent de 20 à 15 pour les rares, et de 10 à 6 pour les épiques, car chaque fusion coûte plus cher. Leur gain reste le même.

| Invocations | Après 7 jours | Après 30 jours | Après 90 jours |
| --- | --- | --- | --- |
| Avant | 17 | 69 | 194 |
| **Avec les 30 quêtes** | **20** | **77** | **203** |

La seconde ligne compte un joueur qui finit ses 3 quêtes du jour 7 jours sur 10, au lieu de 9,5 : elles demandent maintenant des cartes plus dures.

**Tutoriel : validé le 28 décembre, avec trois changements.**

- **Mêmes dragons pour tous :** Okibi, Shizuku et Hibana remplacent les 3 dragons tirés au hasard. Le quatrième, payé avec les 100 éclats, reste au hasard.
- **Deux visites guidées :** la carte du monde et les âmes n’avaient qu’une phrase chacune.
- **Orage :** le halo des dragons sombres passe du blanc à un bleu de lune, moins voyant.

**Économie d’énergie : une image plus nette.** Le jeu restait fluide mais flou sur un Galaxy A54.

- Après plusieurs combats chargés, l’image pouvait rester floue 2 minutes alors que le jeu était redevenu fluide. Elle redevient nette à chaque nouveau combat et à chaque retour sur la carte.
- Dans les moments les plus chargés, la netteté ne descend plus sous 1,5 au lieu de 1,3, soit un tiers de points en plus.

**Page « Guide ».** Elle explique tout le jeu en 6 chapitres : combat, carte du monde, Tenkaku, dragons, âmes, quêtes et partie. Elle s’ouvre depuis l’accueil et depuis la pause, sur le chapitre du combat dans ce cas. Tout le monde y a accès, même sans partie.

**Couleurs des biomes.** Le message de départ nomme le bon sol : herbe, sable ou cendre. La barre du bas sur Android et la bande de l’heure sur iPhone prennent la couleur du biome.

## Les écrans des quêtes

- **Accueil :** une ligne « Quêtes du jour », avec leur avancement et le nombre de quêtes finies depuis ta dernière visite.
- **Quêtes :** celles du jour en haut, valables jusqu’à minuit, puis le voyage et les succès, chacun avec sa progression et son gain.
- **Victoire :** les quêtes avancées par ce combat, et celles qu’il vient de finir.
- **Gains :** ils sont ajoutés tout de suite, sans bouton à toucher. Rien ne se perd à minuit.

## Le tutoriel

| Moment | Ce que voit le joueur |
| --- | --- |
| 1. Accueil | Ryujin le salue. Il choisit son pseudo et note son code de récupération |
| 2. Première invocation | Okibi, offert, avec la vraie animation |
| 3. Combat guidé | Deux vagues, dont un colosse : poser son dragon, gagner de l’énergie, utiliser son pouvoir. Le jeu se met en pause quand le pouvoir est prêt |
| 4. Deux autres invocations | Shizuku et Hibana, offerts |
| 5. Cadeau de fin | 100 éclats, pour invoquer lui-même son quatrième dragon |
| 6. Visite de la carte du monde | Sept étapes, une seule fois : se déplacer, les tours, la brume et les boss, les événements, la fiche, le défi et les gains, l’équipe et le combat |
| 7. Première carte | Il choisit ses 3 dragons, puis joue sa première vraie carte |
| 8. Visite des âmes | Après sa première ouverture : son âme, la fiche du dragon qui peut la porter, puis l’âme portée |

Les fusions et les quêtes sont expliquées plus tard, en une phrase, la première fois qu’elles servent.

**Cas particuliers**

- Le combat guidé se gagne avec chacun des 20 dragons, sur toutes les cases proposées, en 35 à 81 secondes. Même sans poser de dragon, il ne se perd pas.
- L’énergie de départ dépend du dragon : il manque toujours 3 énergies pour son pouvoir. Avec les 20 énergies prévues au départ, 7 à 8 dragons sur 20 n’auraient jamais pu l’utiliser.
- Si le joueur ferme le jeu, il reprend là où il en était, avec les mêmes dragons.
- Un bouton « Passer » saute le combat guidé, jamais les invocations.
- Une visite se quitte avec « Passer » et ne revient pas. Si le joueur ferme le jeu au milieu, elle recommence au début.
- La visite des âmes attend si le joueur referme la liste sans choisir, ou si le réseau coupe.
- Six conseils s’affichent aussi, un seul à la fois et une seule fois chacun : jouer, choisir son équipe, ouvrir une âme, fusionner, suivre les quêtes, essayer Tenkaku à partir du niveau 3. Le bouton concerné brille.
- Les joueurs actuels gardent leur partie et ne voient ni le tutoriel ni les visites.
- **Pour l’essayer toi-même :** ouvre ton lien d’invitation dans un onglet privé, puis supprime cette partie dans « Mon compte ». Elle occupe une des 10 places en attendant.

## Ce que ton ami peut préparer

Rien n’attend après lui : je livre une version simple, qu’il remplace quand il est prêt.

1. L’écran des quêtes, dans le style des plaquettes de vœux.
2. Un symbole par famille : quêtes du jour, voyage, succès.
3. Ryujin qui accueille le nouveau joueur : fait le 28 décembre 2026.

## Choix techniques

| Sujet | Choix | Pourquoi |
| --- | --- | --- |
| Compter les quêtes | Sur le serveur, en rejouant chaque victoire comme aujourd’hui | Personne ne peut tricher |
| Quêtes uniques | Calculées à partir de ta sauvegarde, qui retient l’événement et le défi de chaque victoire | Ce que tu as déjà fait compte |
| Paiement | Une ligne par quête payée, écrite en même temps que les éclats | Une coupure ne paie jamais deux fois, et ne perd rien |
| Dragons du tutoriel | Okibi, Shizuku et Hibana, donnés par le serveur avant l’animation | Tout le monde part à égalité, et le début du jeu est réglé avec eux |
| Sauvegardes | Des tables et des colonnes en plus, sans rien effacer | Ta partie continue telle quelle |
| Règles de combat | Inchangées | Aucun combat en cours n’est refusé à la mise en ligne |

Le coût reste à 0 €, sans nouvelle dépendance.

## Ordre des tâches

| N° | Tâche | Terminée quand | Dépend de |
| --- | --- | --- | --- |
| 1 | Règles des quêtes et montants | Chaque quête a son test, et la simulation donne 65 à 75 invocations le premier mois | Rien |
| 2 | Quêtes sur le serveur | Une victoire envoyée deux fois ne paie qu’une fois | 1 |
| 3 | Écran des quêtes, accueil et victoire | Tout se lit sur un petit iPhone | 2 |
|  | **Essai de la livraison 1** | Tu as fini les 3 quêtes d’une journée | 1 à 3 |
| 4 | Dragons de départ donnés par le serveur | Les 3 dragons sont différents, même après une coupure | Rien |
| 5 | Combat guidé et explications | Gagnable avec les 20 dragons, même mal posés | 4 |
| 6 | Conseils au bon moment | Chacun ne s’affiche qu’une fois | 3, 5 |
|  | **Essai de la livraison 2** | Un proche a fini le tutoriel sans aide | 4 à 6 |

## Risques

| Risque | Réponse |
| --- | --- |
| Trop d’éclats d’un coup pour ceux qui jouent déjà | Au plus 41 invocations si tout est déjà accompli, une seule fois |
| Une quête du jour impossible pour un joueur | Le serveur vérifie avant de la tirer |
| Le premier dragon met du temps à charger | Il se télécharge pendant l’animation d’invocation |
| Un proche abandonne pendant le tutoriel | Il dure 5 minutes, se reprend et peut être passé |
| Ton ami et moi modifions les mêmes fichiers | Les quêtes et le tutoriel ont leurs propres fichiers |

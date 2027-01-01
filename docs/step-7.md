# Étape 7 : la tour à plusieurs

Version du 28 décembre 2026, validée le même jour. Voir aussi le [document de conception](design.md).

De 2 à 4 joueurs défendent le même sanctuaire, en direct, chacun sur son téléphone. La tour compte 20 étages de plus en plus durs.

## Les 3 livraisons

Chaque livraison se joue sur vos téléphones. La suivante ne commence qu’après ton accord.

1. **Un étage ensemble.** Le salon et le combat en direct, avec le premier étage. C’est terminé quand ton ami et toi l’avez gagné, et que l’un de vous a quitté le jeu puis est revenu en plein combat.
2. **Les 20 étages.** Les terrains, les boss, la difficulté et les gains. C’est terminé quand vous avez battu le premier boss, à l’étage 4.
3. **Les finitions.** Les quêtes, le Guide et la fluidité à 4. C’est terminé quand 4 téléphones finissent un étage, avec une déconnexion en cours de partie.

## Validé le 28 décembre 2026

1. **Un nom : Tenkaku, « le pavillon du ciel ».** Les cartes du monde ressemblent déjà à des tours. Sans nom propre, on les confondrait.
2. **4 étages par biome, avec son boss au quatrième.** La difficulté monte de 3 en 3, de 3 à 60. À son niveau, une bonne équipe gagne environ 1 fois sur 2, contre 3 fois sur 4 sur une carte. Perdre ne coûte rien.
3. **Une liste des salons ouverts, en plus du code de 4 lettres.** Vous vous connaissez tous : un appui suffit pour rejoindre. Je ne propose pas de lien, car sur iPhone il s’ouvrirait dans Safari et non dans le jeu installé.
4. **Pas de pause, et la vitesse ×2 seulement si tout le monde l’accepte.** Ouvrir le menu n’arrête pas le combat des autres. Depuis le premier essai à deux, la vague suivante demande aussi l’accord de tous.
5. **Revenir jusqu’à la fin du combat.** Le document prévoyait 2 minutes, mais un combat en dure environ 3. Les 2 minutes ne servent que si tout le monde est parti.
6. **60 éclats par étage à la première victoire, comme prévu, et une âme scellée par boss.** Une nouvelle victoire sur le même étage ne donne que de l’exp, à moitié.

### Effet sur les invocations

Même joueur simulé qu’à l’étape 6. Il gagne chaque étage dès qu’il en a le niveau.

| Invocations | Après 7 jours | Après 30 jours | Après 90 jours |
| --- | --- | --- | --- |
| Aujourd’hui | 20 | 77 | 203 |
| **Avec la tour** | **22** | **85** | **215** |

## Le salon

1. Un joueur touche Tenkaku sur la carte du monde, choisit un étage et ouvre un salon.
2. Les autres le rejoignent depuis la liste, ou avec le code.
3. Chacun choisit ses dragons, puis touche « Prêt ».
4. Le combat commence quand tout le monde est prêt et que le créateur le lance.

| Joueurs | Dragons par joueur | Dragons en tout |
| --- | --- | --- |
| 2 | 9 | 18 |
| 3 | 6 | 18 |
| 4 | 5 | 20 |

Ta taille d’équipe habituelle compte aussi : 3 dragons au départ, 9 au niveau 60.

**Cas particuliers**

- Le créateur ouvre au plus l’étage qui suit son meilleur, et peut en changer dans le salon. Après une victoire, le salon passe à l’étage suivant. Un invité peut rejoindre n’importe quel étage, même s’il n’est jamais monté aussi haut.
- Si un troisième joueur arrive, la limite passe de 9 à 6. Ceux qui en ont trop doivent en retirer avant d’être prêts.
- Si le créateur quitte le salon, le joueur suivant prend sa place.
- Un salon vide se ferme au bout de 2 minutes.
- Un joueur dont le jeu n’est pas à jour doit recharger la page avant de rejoindre.

## Le combat

- **Énergie :** chacun a la sienne. Un ennemi vaincu en rapporte à tout le monde. Le bonus de Kodama, Floraison et l’énergie de l’âme Moisson ne profitent qu’à leur joueur : sinon, un seul Kodama faisait gagner presque tous les étages à 4 joueurs.
- **Ennemis :** leur vie est multipliée par le nombre de joueurs, puis réglée étage par étage pour 2, 3 et 4 joueurs. La simple multiplication était trop dure à 3 et 4 : chacun n’a alors que 6 ou 5 dragons, au lieu de 9.
- **Tes dragons :** toi seul peux les poser, les retirer et lancer leurs pouvoirs. Un anneau à la couleur de chaque joueur les distingue.
- **Doublons :** deux joueurs peuvent poser le même dragon. Les bonus identiques ne se cumulent pas.
- **Filet d’un boss :** n’importe qui peut libérer le dragon d’un autre.
- **Vague suivante et vitesse ×2 :** il faut l’accord de tous les présents. Celui qui la demande ouvre une petite fenêtre chez les autres : Oui ou Non, pendant 8 secondes. Un seul Non, ou pas de réponse, et rien ne change. Revenir en ×1 est immédiat, sans demander.
- **Vies :** elles sont communes.

**Si un joueur est coupé**

- Ses dragons restent en place et continuent d’attaquer. Son nom s’affiche en gris.
- À son retour, son téléphone recalcule le combat manqué et reprend au moment présent.
- S’il n’est pas revenu à la fin, il reçoit quand même ses gains.
- Si tout le monde est coupé, le combat s’arrête et attend 2 minutes. Ensuite, il est abandonné, sans rien perdre.

## Les étages

| Étages | Biome | Difficulté | Boss au dernier |
| --- | --- | --- | --- |
| 1 à 4 | Forêt | 3, 6, 9, 12 | Le Grand Veneur |
| 5 à 8 | Marais | 15, 18, 21, 24 | L’Apothicaire |
| 9 à 12 | Récif | 27, 30, 33, 36 | Le Harponneur |
| 13 à 16 | Volcan | 39, 42, 45, 48 | Le Forgeron |
| 17 à 20 | Ciel d’orage | 51, 54, 57, 60 | Raiko |

- Les terrains sont les mêmes pour tous et ne changent pas : vous pouvez apprendre un étage et y revenir.
- Ils sont faits exprès pour la tour. Un marais n’a que 12 à 15 cases sur la carte du monde : 18 dragons n’y tiennent pas. Chaque étage en a au moins 26, avec 4 buttes et 4 cercles au lieu de 2.

### Difficulté mesurée

Une équipe du niveau conseillé, jouée par des robots qui placent bien leurs dragons, sur 60 parties par étage et par nombre de joueurs :

| Équipe | Victoires |
| --- | --- |
| 2 joueurs, au niveau de l’étage | 47 % |
| 3 joueurs, au niveau de l’étage | 50 % |
| 4 joueurs, au niveau de l’étage | 52 % |
| 3 niveaux de moins | 4 % |
| 3 niveaux de plus | 95 % |

Avec autant de dragons, la chance compte peu : quelques niveaux changent tout. Un étage trop dur devient donc facile en montant un peu.

## Les gains

- **Première victoire sur un étage :** 60 éclats, et l’exp d’une carte de même difficulté.
- **Victoires suivantes sur cet étage :** la moitié de l’exp, sans éclats.
- **Exp limitée à ton niveau :** un débutant emmené à l’étage 20 gagne l’exp d’une carte à son niveau, pas celle d’une carte de niveau 60.
- **Boss :** une quête unique par boss de la tour, qui donne une âme scellée. Un étage de boss rapporte la même exp qu’un étage ordinaire.
- **Quêtes du jour :** la tour ne les fait pas avancer. Elles restent liées aux cartes.

## Ce que ton ami peut préparer

Rien n’attend après lui : je livre une version simple, qu’il habille quand il est prêt.

1. Tenkaku sur la carte du monde, à côté du sanctuaire.
2. La page de la tour, avec ses 20 étages.
3. Le salon.
4. Les 4 couleurs des joueurs, lisibles sur les 5 biomes.

## Choix techniques

| Sujet | Choix | Pourquoi |
| --- | --- | --- |
| Le direct | Chaque téléphone calcule tout le combat. Le serveur fixe l’ordre des actions et l’envoie à tous 10 fois par seconde | Tous voient le même combat, avec très peu de données |
| Le délai | Viser moins de 0,3 seconde entre l’appui et la pose. Le dragon apparaît en transparence dès l’appui | Le jeu paraît immédiat |
| Le retour après une coupure | Le téléphone reçoit la liste des actions et recalcule. Un combat entier à 20 dragons prend 0,05 seconde sur ma machine | Rien d’autre à sauvegarder |
| Un écart entre deux téléphones | Chacun envoie une empreinte du combat toutes les 5 secondes, comparée à celle du serveur. Celui qui diffère le recalcule | Une erreur se répare toute seule |
| Les doublons | Chaque dragon posé a un nom unique, qui contient son joueur | En solo, les noms restent ceux d’aujourd’hui |
| La triche | Le serveur calcule aussi le combat, en même temps que les téléphones. Il refuse les actions sur les dragons d’un autre | Personne ne peut inventer une victoire |
| Un salon | Un petit serveur séparé par salon, sur Cloudflare | Un problème dans un salon ne touche pas ta sauvegarde |
| La fluidité à 20 dragons | De loin, chaque dragon est dessiné avec 5 000 triangles au lieu de 12 000 à 15 000. Sa forme entière revient quand on zoome | À cette taille, la différence ne se voit pas, et l’image demande presque 3 fois moins de triangles |
| Le jeu en solo | Règles et résultats inchangés, vérifiés par l’empreinte actuelle | Aucun combat en cours n’est refusé |

### Le coût reste à 0 €

L’offre gratuite accorde [100 000 requêtes et 13 000 Go-secondes par jour](https://developers.cloudflare.com/durable-objects/platform/pricing). Elle accorde aussi 100 000 écritures par jour dans la base.

Mesuré le 28 décembre 2026 sur un vrai combat gagné à 4 joueurs et 20 dragons, à l’étage 14, joué en temps réel par des robots :

| Ce qui est limité | Par combat de 2 min 37 | Combats possibles par jour |
| --- | --- | --- |
| Écritures dans la base | 330 environ | **300** |
| Durée | 20 Go-secondes | 650 |
| Requêtes | 30 environ | 3 000 |

Les écritures sont donc la première limite, bien au-delà de ce que 10 amis peuvent jouer. Un salon en attente ne coûte presque rien. La mesure vient du serveur d’essai, avec les compteurs que Cloudflare utilise pour facturer. Le jeu en solo partage ces limites.

Aucune nouvelle dépendance.

## Ordre des tâches

| N° | Tâche | Terminée quand | Dépend de |
| --- | --- | --- | --- |
| 1 | Plusieurs joueurs dans un combat : propriétaires, énergies, doublons | Le solo garde la même empreinte, et 1 000 parties de 2 à 4 joueurs donnent deux fois le même résultat | Rien |
| 2 | Le salon sur le serveur : ouvrir, rejoindre, choisir ses dragons, être prêt | Un joueur inconnu, un salon plein et une mauvaise équipe sont refusés | 1 |
| 3 | Le combat en direct et le retour après une coupure | 4 joueurs simulés finissent avec le même combat, dont un coupé 30 secondes | 1, 2 |
| 4 | Les écrans : salon, couleurs des joueurs, résultat | Tout se lit sur un petit iPhone | 2, 3 |
|  | **Essai de la livraison 1** | Un étage gagné à deux, avec un départ et un retour | 1 à 4 |
| 5 | Les 20 terrains, les boss et la difficulté | Chaque étage se gagne environ 1 fois sur 2 à son niveau, à 2, 3 et 4 joueurs | 1 |
| 6 | Les gains et l’avancement sur le serveur | Une victoire envoyée deux fois ne paie qu’une fois, pour chaque joueur | 3, 5 |
| 7 | Tenkaku sur la carte du monde et sa page | On voit ses étages gagnés et les salons ouverts | 4, 6 |
|  | **Essai de la livraison 2** | Le boss de l’étage 4 battu | 5 à 7 |
| 8 | Les quêtes, le Guide et un conseil | Les chiffres du Guide viennent des règles du jeu | 6, 7 |
| 9 | Fluidité avec 20 dragons et coût réel | 30 images par seconde sur vos téléphones, coût mesuré sur Cloudflare | 4, 7 |
|  | **Essai de la livraison 3** | 4 téléphones finissent un étage, avec une déconnexion | 8, 9 |

## Livraison 1 : comment l’essayer

1. Sur la carte du monde, touchez « Tenkaku », sous le nombre d’amis.
2. L’un ouvre un salon, l’autre le choisit dans la liste et touche « Prêt ». Le premier lance le combat.
3. En plein combat, l’un de vous ferme le jeu puis le rouvre : il revient tout seul dans le combat.
4. Pour la fluidité, ouvrez le jeu avec `?debug` à la fin de l’adresse, puis Tenkaku et « Essai : 4 joueurs, 20 dragons ». Tu joues 5 dragons, trois robots jouent les 15 autres. Les images par seconde s’affichent en haut.

## Livraison 2 : comment l’essayer

1. Sur la carte du monde, touchez « Tenkaku » ou votre sanctuaire. La page montre les 20 étages : les gagnés en vert, les fermés en gris.
2. Choisis un étage et ouvre un salon. Le premier est l’étage 1, de difficulté 3.
3. Gagnez-le à deux : chacun reçoit 60 éclats et son exp, et le salon passe à l’étage 2.
4. Pendant le combat, l’un de vous touche « Vague suivante » ou « ×1 » : la question s’affiche chez l’autre, et rien ne change sans son Oui.
5. Continuez jusqu’au Grand Veneur, à l’étage 4. Il donne une âme scellée à chacun. Il vaut mieux être vers le niveau 12.
6. Regagnez un étage : il ne donne plus que la moitié de l’exp.

## Risques

| Risque | Réponse |
| --- | --- |
| 20 dragons à l’écran ralentissent un téléphone, surtout le Galaxy A54 | Un combat d’essai à 20 dragons est prêt dès la livraison 1, avant de construire le reste |
| Deux téléphones ne calculent pas le même combat | Les règles n’utilisent que des nombres entiers, déjà vérifiés sur iPhone et Android. La comparaison toutes les 5 secondes le signale |
| L’iPhone coupe la connexion dès qu’on quitte le jeu | Le retour est automatique, et le combat continue pour les autres |
| Une mise en ligne pendant un combat coupe tout le monde | Les actions sont sauvegardées au fur et à mesure. Si les règles ont changé, le combat est abandonné sans rien perdre |
| Le réseau mobile est lent | Le combat ralentit pour ce joueur, puis rattrape son retard. Seul un essai sur vos téléphones dira si c’est agréable |
| Les limites gratuites sont dépassées | Tout le jeu s’arrêterait jusqu’au lendemain. Un combat dure donc 15 minutes au plus, puis il est perdu, et un salon vide se ferme |
| Ton ami et moi modifions les mêmes fichiers | Le salon et la tour ont leurs propres fichiers. Je n’ajoute que quelques lignes aux fichiers communs |

## Pas dans cette étape

- La discussion écrite ou vocale dans le jeu.
- Jouer avec des inconnus, ou seul dans la tour.
- Un classement.

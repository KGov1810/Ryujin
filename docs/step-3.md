# Étape 3 : les 20 dragons et le gacha

Version du 23 décembre 2026. Voir aussi le [document de conception](design.md).

L’étape 3 fait passer le jeu de 3 à 20 dragons. Tu les invoques avec tes éclats, tu fusionnes les doublons et tu composes ton équipe avant chaque carte.

## Les 3 livraisons

Chaque livraison se joue sur ton téléphone. La suivante ne commence qu’après ton accord.

1. **8 dragons à essayer.** Les 3 communs manquants et les 5 peu communs arrivent dans un mode entraînement, sans avoir à les posséder. C’est terminé quand tu reconnais chaque capacité à l’écran et que tu as aimé jouer avec eux.
2. **9 dragons rares.** Les 4 rares, les 3 épiques et les 2 légendaires les rejoignent à l’entraînement. C’est terminé quand un légendaire te semble vraiment plus fort qu’un commun.
3. **Le gacha.** Tu dépenses tes vrais éclats, tu fusionnes et tu joues sur la carte avec ton équipe. C’est terminé quand tu as invoqué, fusionné et gagné une carte avec un nouveau dragon.

## Ce qui est décidé

- **Taux :** 50 % commun, 28 % peu commun, 15 % rare, 5,5 % épique, 1,5 % légendaire. Ils sont fixes, sans garantie, et affichés.
- **Prix :** 100 éclats par invocation. Rien ne s’achète avec de l’argent réel.
- **Fusion :** 5 au maximum par dragon. Chacune donne +10 % de dégâts et renforce la capacité.
- **Nouveau dragon :** il arrive 3 niveaux sous le tien.
- **Dragons de départ :** tout le monde garde Okibi, Shizuku et Hibana jusqu’au tutoriel de l’étape 6.
- **Apparence :** les dragons à facettes servent en attendant les modèles 3D, remplacés un par un.
- **Pouvoirs :** les 17 pouvoirs proposés sont gardés. Leurs chiffres seront ajustés par des parties simulées.

## Validé le 23 décembre 2026

Le code a fait apparaître 4 questions que le document ne tranchait pas. Les réponses retenues :

1. **Dragons laissés de côté :** seuls ceux de l’équipe gagnent de l’expérience, donc les autres deviendraient vite inutiles. Aucun dragon ne descendrait à plus de 3 niveaux sous toi. C’est la règle des nouveaux dragons, appliquée à tous.
2. **Fusions à la main :** un doublon attend dans la collection, et tu appuies pour le fusionner. Un dragon garde 5 doublons au maximum, fusionnés ou non. Les suivants deviennent tout de suite des éclats. Ce prix a changé à l’[étape 6](step-6.md#après-tes-premiers-essais).
3. **Entraînement gardé :** il reste ouvert après l’arrivée du gacha, avec les 20 dragons. Tu peux donc essayer un légendaire avant de l’avoir. Il ne rapporte rien.
4. **Bouton « Invoquer 10 » :** il coûte 1 000 éclats, sans remise ni avantage. Il fait seulement gagner du temps.

## Les 17 nouveaux dragons

Portées, coûts, capacités et pouvoirs sont ceux du document de conception. Ces précisions évitent les abus et les cas bizarres :

| Dragon | Règle précisée |
| --- | --- |
| Ishigaki | Il se pose sur le chemin. Un colosse prend 2 places. Le boss et les planeurs passent |
| Wakaba, Kazan | Les ronces et la lave ne touchent pas les planeurs. L’éruption de Kazan touche tous les ennemis à sa portée |
| Hayate, Kurayami | Un colosse recule 2 fois moins, le boss ne recule pas |
| Tsurara, Kurogane | Le boss est ralenti au lieu d’être gelé ou étourdi |
| Kurogane | Les rochers du Séisme visent les ennemis touchés par la secousse et encore debout. Ceux qui sont en trop tombent à côté, sans dégâts |
| Dokunuma | Le poison se cumule 5 fois au maximum |
| Tsukikage | Son bonus de vitesse ne se cumule pas avec un autre |
| Kodama | Son énergie en plus ne vient que des ennemis qui en donnent déjà, sinon une horde en donnerait trop |
| Gaikotsu | L’ennemi relevé remonte le chemin et blesse ceux qu’il croise. Chaque Gaikotsu n’en relève qu’un à la fois, et ni colosse ni boss |
| Nichirin | Le bonus du rayon s’arrête à +100 % et repart de zéro quand la cible change |
| Toutes les équipes | Un combat commence avec au moins l’énergie du dragon le moins cher de l’équipe, sinon une équipe de légendaires ne pourrait rien poser |

**Force visée :** à niveau égal, remplacer un dragon de départ par un nouveau augmente les chances de gagner. L’écart visé, en moyenne entre un bon joueur et un joueur ordinaire simulés, monte avec la rareté : environ 1 point pour un commun, 5 pour un peu commun, 9 pour un rare, 11 pour un épique et 18 pour un légendaire. Cet écart ne change pas avec le niveau. À l’essai, les légendaires étaient d’abord trop forts, puis Sango valait un légendaire.

## Entraînement et équipe

- **Entraînement :** depuis l’accueil, tu choisis la menace, la difficulté de 1 à 20 et jusqu’à 9 dragons, tous à ton niveau.
- **Équipe :** avant une carte, tu choisis tes dragons selon la menace affichée. Le jeu garde ta dernière équipe.
- **Taille :** 3 dragons, puis 1 de plus aux niveaux 10, 20, 30, 40, 50 et 60. Si tu as déjà le niveau 10, ta 4e place s’ouvrira à la livraison 3.
- **Barre de combat :** elle montrera jusqu’à 9 cartes sans gêner le doigt, même sur un petit iPhone.
- **Quitter une carte :** ce sera possible avant même d’avoir posé un dragon.
- **Difficulté :** elle suit la taille de l’équipe et les fusions. À son niveau, un joueur simulé correct gagne environ une fois sur deux. C’est un peu plus facile quand une place vient de s’ouvrir, un peu plus dur juste avant la suivante. La couleur de chaque carte en tient compte. Après l’essai, les cartes sont jugées assez dures et restent ainsi : il faut jouer pour monter ses dragons, et les âmes aideront.

## Invocations et collection

- **L’écran d’invocation** montre tes éclats, le taux de chaque rareté et de chaque dragon, ta répartition réelle et tes 100 derniers tirages.
- **L’animation** dure de 3 secondes pour un commun à 7 secondes pour un légendaire. La lumière monte de couleur en couleur jusqu’à la rareté obtenue, puis le dragon apparaît. Un appui la passe.
- **La collection** montre les 20 dragons, avec leur niveau, leurs fusions et leurs doublons. Ceux que tu n’as pas restent en silhouette.
- **Une coupure de réseau** ne fait perdre ni éclats ni dragon : le tirage est gardé et s’affiche au retour.

## Choix techniques

| Sujet | Choix | Pourquoi |
| --- | --- | --- |
| Tirage | Sur le serveur, avec un hasard de qualité cryptographique | Personne ne peut le modifier ni le prévoir |
| Contrôle des taux | 1 million de tirages à chaque envoi de code | Un écart de plus de 0,2 point bloque la mise en ligne |
| Double appui | Chaque demande d’invocation a un numéro unique | Une invocation n’est jamais payée deux fois |
| Équipe | Enregistrée avec la carte au début du combat | Le serveur refuse un dragon que tu n’as pas ou qui n’est pas dans l’équipe |
| Modèles 3D | Seuls ceux de l’équipe sont chargés | 20 modèles d’un coup rempliraient la mémoire des iPhone |
| Sauvegardes | Des colonnes et des tables en plus, sans toucher aux anciennes | Ta partie actuelle continue telle quelle |

Le coût reste à 0 €, sans nouvelle dépendance.

## Ordre des tâches

| N° | Tâche | Terminée quand | Dépend de |
| --- | --- | --- | --- |
| 1 | Moteur prêt pour 20 dragons et une équipe | Les combats actuels donnent le même résultat qu’avant | Rien |
| 2 | Ishigaki, Wakaba et Hayate | Chaque capacité et chaque pouvoir a son test | 1 |
| 3 | Tsurara, Dokunuma, Kurogane, Tsukikage et Sango | Même contrôle, et la force visée est atteinte | 1 |
| 4 | Affichage de ces 8 dragons | Chaque effet se reconnaît, à 30 images par seconde avec 9 dragons posés | 2, 3 |
| 5 | Entraînement et barre de 9 cartes | Une partie se joue avec 9 dragons sur un écran de 320 px de large | 4 |
|  | **Essai de la livraison 1** | Tu as essayé les 8 dragons | 1 à 5 |
| 6 | Kazan, Inazuma, Shikkoku et Kodama | Chaque capacité et chaque pouvoir a son test | 1 |
| 7 | Suigin, Ryūsei et Gaikotsu | Même contrôle | 1 |
| 8 | Nichirin et Kurayami | Même contrôle, et la force visée est atteinte pour les 9 | 1 |
| 9 | Affichage de ces 9 dragons | Chaque effet se reconnaît, à 30 images par seconde avec 9 dragons posés | 6 à 8 |
|  | **Essai de la livraison 2** | Tu as essayé les 9 dragons | 6 à 9 |
| 10 | Tirages et fusions sur le serveur | 1 million de tirages tombent à 0,2 point ou moins des taux affichés | 9 |
| 11 | Écran et animation d’invocation | Une coupure de réseau pendant un tirage ne perd rien | 10 |
| 12 | Collection et fusions | Fusionner renforce le dragon dans le combat suivant | 10 |
| 13 | Équipe sur la carte du monde | Le serveur refuse une équipe trop grande ou un dragon non possédé | 10 |
| 14 | Réglage de la difficulté | Toutes les cartes des 20 premiers anneaux restent gagnables | 12, 13 |
|  | **Essai de la livraison 3** | Tu as invoqué, fusionné et gagné avec un nouveau dragon | 10 à 14 |

## Ce que ton ami peut préparer

Il manque 17 modèles 3D. Rien n’attend après eux, mais ceux qui arrivent à temps remplacent les dragons à facettes dès la livraison.

1. **Pour la livraison 1 :** Ishigaki, Wakaba, Hayate, Tsurara, Dokunuma, Kurogane, Tsukikage et Sango.
2. **Pour la livraison 2 :** Nichirin et Kurayami d’abord, puis Suigin, Ryūsei, Gaikotsu, Kazan, Inazuma, Shikkoku et Kodama.
3. **Pour la livraison 3 :** le décor de l’écran d’invocation.

## Risques

| Risque | Réponse |
| --- | --- |
| Un dragon est trop fort ou inutile | Chacun est mesuré en parties simulées, puis tu l’essaies avant qu’il puisse être invoqué |
| 9 dragons et leurs effets font ramer un téléphone | La fluidité est mesurée dès la tâche 4, et les effets se simplifient tout seuls si besoin |
| On ne voit plus rien à l’écran | Chaque élément garde sa couleur, et les effets de zone restent au sol |
| Une équipe de 3 communs bloque un joueur malchanceux | Les cartes sont réglées sur les dragons de départ. Une équipe plus rare aide, sans être obligatoire |
| Rejouer un combat à 9 dragons est trop long pour le serveur | Le temps est mesuré à la tâche 5, avec un maximum de 50 ms |
| Ton ami et moi modifions les mêmes fichiers | Ses modèles sont dans des fichiers séparés, et je lui signale chaque changement |

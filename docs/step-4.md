# Étape 4 : les âmes de dragon

Version du 24 décembre 2026. Voir aussi le [document de conception](design.md).

Une victoire peut donner une âme de dragon. Tu l’ouvres, tu l’équipes sur un dragon, et il devient plus fort. Les cartes ne changent pas : les âmes servent à gagner plus souvent et à aller plus loin.

## Les 2 livraisons

Chaque livraison se joue sur ton téléphone. La suivante ne commence qu’après ton accord.

1. **Essayer les 15 âmes.** À l’entraînement, tu équipes n’importe quelle âme sur n’importe quel dragon, sans la posséder. À la fin du combat, un bilan montre les dégâts de chaque dragon, ce que son âme a ajouté, et comment le même combat finit sans âmes. C’est terminé quand tu sens la différence entre une âme commune et une légendaire.
2. **Gagner, ouvrir, équiper.** Tes victoires donnent de vraies âmes scellées. C’est terminé quand tu as ouvert une âme, que tu l’as équipée et que tu as gagné une carte avec elle.

## Ce qui est décidé

- **Chance de gagner une âme :** 12 % par victoire, carte ou boss. Les niveaux à 20 % arrivent avec les événements, à l’étape 5.
- **Rareté à l’ouverture :** 48 % commune, 27 % peu commune, 15 % rare, 7 % épique, 3 % légendaire. Les taux sont fixes, sans garantie, et affichés.
- **Port :** une âme par dragon. La retirer ou la donner à un autre dragon est gratuit, en dehors des combats.
- **Difficulté :** elle reste celle d’aujourd’hui. Une carte ne devient pas plus dure parce que tu portes des âmes.

## Validé le 24 décembre 2026

Les 15 âmes ont été mesurées sur une copie du moteur, avec 2 880 combats par âme. Plusieurs n’avaient presque aucun effet. Les réponses retenues :

1. **Économie et Tueuse de géants changent d’effet.** Économie ne changeait rien au résultat : elle fait baisser de 15 % le coût du pouvoir, au lieu de 1 énergie à la pose. Tueuse de géants, qui est rare, valait moins qu’une âme commune, même contre un boss : elle donne aussi +10 % de dégâts sur tous les ennemis.
2. **Sagesse passe de 15 à 50 % d’exp en plus.** Elle sert à rattraper ses 3 niveaux de retard. Avec 15 %, il faut 80 à 115 victoires. Avec 50 %, il en faut 24 à 34.
3. **Ryujin donne l’équivalent de 5 fusions de plus.** « Capacité 50 % plus puissante » n’avait pas de sens clair pour chaque dragon. Un dragon déjà fusionné 5 fois passe donc à 10.
4. **Les âmes en trop se recyclent.** Tu choisis une âme et tu reçois 10, 15, 25, 50 ou 100 éclats selon sa rareté, comme pour un dragon en trop.
5. **Une âme scellée offerte à chaque joueur** à l’arrivée de la livraison 2. Sinon, il faut 8 victoires en moyenne avant de voir la première ouverture.

## Les 15 âmes

La force est l’écart de victoires quand un seul dragon d’une équipe de 3 porte l’âme, à niveau égal. Au premier essai, la différence entre les raretés ne se sentait pas : les écarts ont été agrandis, d’environ 4 points pour une commune à 38 pour Ryujin. Pour refaire ces mesures : `npm run balance:souls`.

| Âme | Rareté | Effet | Force mesurée |
| --- | --- | --- | --- |
| Force | Commune | +8 % de dégâts | +4,6 points |
| Vivacité | Commune | Attaque 8 % plus vite | +3,9 |
| Économie | Commune | Son pouvoir coûte 15 % d’énergie en moins | +4,0 |
| Brume | Commune | Ses attaques ralentissent de 20 % | +2,7 |
| Sagesse | Commune | Gagne 50 % d’exp en plus | Hors combat |
| Perçante | Peu commune | +10 % de dégâts, et ignore 50 % de l’armure | +10,8 |
| Chasseresse | Peu commune | +50 % de dégâts sur les coureurs et les planeurs | +8,3 |
| Moisson | Peu commune | 25 % de chances de donner 1 énergie par ennemi vaincu à sa portée | +9,7 |
| Braises | Peu commune | Ses attaques brûlent 3 s, pour 50 % de leurs dégâts en plus. Une nouvelle brûlure remplace la précédente | +8,7 |
| Longue-vue | Rare | +1 case de portée, et +12 % de dégâts | +13,6 |
| Fureur | Rare | 32 % de chances de doubler les dégâts | +12,3 |
| Tueuse de géants | Rare | +20 % de dégâts, et +50 % de plus sur les colosses et les boss | +12,8 |
| Jumelle | Épique | 35 % de chances d’attaquer deux fois | +20,0 |
| Meute | Épique | +12 % de dégâts par dragon posé à 2 cases ou moins | +5,2 à 3 dragons, +15,5 à 5 |
| Ryujin | Légendaire | Compte comme 5 fusions de plus, et +20 % de dégâts | +38,0 |

Avec une âme sur chaque dragon, en général commune ou peu commune, un bon joueur simulé passe d’environ 1 carte gagnée sur 2 à 3 sur 4. La Meute vaut plus que sa mesure : les joueurs simulés ne regroupent pas leurs dragons exprès.

**Cas particuliers**

- Longue-vue ne va pas sur Kurayami, qui voit déjà toute la carte. Perçante ne va pas sur Kurogane, qui ignore déjà l’armure.
- Fureur, Jumelle, Brume et Braises ne jouent que sur les attaques, pas sur les pouvoirs.
- Le ralentissement de Brume s’ajoute à celui de Shizuku. Pour les autres dragons, seul le ralentissement le plus fort compte.
- Sur Wakaba, Fureur et Braises renforcent les ronces, car son attaque ne blesse pas. Sur Dokunuma, Fureur double aussi le poison déposé.
- Braises est meilleure sur un dragon qui frappe lentement et fort que sur un dragon rapide.
- Deux âmes identiques peuvent être portées par deux dragons différents.

## Les écrans

- **Victoire :** une âme scellée apparaît parmi les gains, avec la chance de 12 % rappelée.
- **Mes âmes :** tes œufs à ouvrir, tes âmes ouvertes, qui les porte, et le recyclage.
- **Ouverture :** les taux sont affichés, puis l’animation joue. Un appui la passe, et tu peux ouvrir plusieurs œufs d’un coup.
- **Fiche d’un dragon et choix de l’équipe :** une place pour l’âme. Tu vois l’effet avant de l’équiper.

## Ce que ton ami peut préparer

Rien n’attend après lui : je livre une version simple, qu’il remplace quand il est prêt.

1. L’animation d’ouverture d’une âme, de 4 secondes pour une commune à 9 pour une légendaire.
2. Les 15 petits symboles qui distinguent les effets.
3. L’animation d’invocation et les rochers du Séisme, plus gros.

## Choix techniques

| Sujet | Choix | Pourquoi |
| --- | --- | --- |
| Gain et ouverture | Sur le serveur, après vérification de la victoire | Personne ne peut les modifier |
| Contrôle des taux | 1 million de tirages à chaque envoi de code | Un écart de plus de 0,2 point bloque la mise en ligne |
| Coupure de réseau | Chaque ouverture a un numéro unique | Une âme n’est jamais perdue ni ouverte deux fois |
| Combat | Les âmes portées sont enregistrées au début | Le serveur rejoue le combat avec les mêmes effets |
| Sauvegardes | Une table en plus, sans toucher aux anciennes | Ta partie actuelle continue telle quelle |

Le coût reste à 0 €, sans nouvelle dépendance.

## Ordre des tâches

| N° | Tâche | Terminée quand | Dépend de |
| --- | --- | --- | --- |
| 1 | Moteur prêt pour les âmes, et les 5 communes | Les combats sans âme donnent le même résultat qu’avant | Rien |
| 2 | Les 4 peu communes et les 3 rares | Chaque effet a son test | 1 |
| 3 | Les 2 épiques et Ryujin | Chaque effet a son test, avec les 20 dragons pour Ryujin | 1 |
| 4 | Réglage de la force | L’ordre des raretés est respecté, à 3, 5 et 9 dragons | 2, 3 |
| 5 | Choix des âmes à l’entraînement | Un combat se joue avec 9 âmes, sans ralentissement | 1 |
|  | **Essai de la livraison 1** | Tu as essayé les 15 âmes | 1 à 5 |
| 6 | Gain, ouverture et recyclage sur le serveur | 1 million de tirages tombent à 0,2 point ou moins des taux affichés | 4 |
| 7 | Écran des âmes et ouverture | Une coupure de réseau pendant une ouverture ne perd rien | 6 |
| 8 | Équiper une âme et la voir dans l’équipe | Le serveur refuse une âme non possédée ou portée deux fois | 6 |
|  | **Essai de la livraison 2** | Tu as ouvert, équipé et gagné avec une âme | 6 à 8 |

## Risques

| Risque | Réponse |
| --- | --- |
| Une âme rare vaut une légendaire, comme Sango à l’étape 3 | Les 15 âmes sont mesurées ensemble avant l’essai |
| Les cartes proches deviennent trop faciles | C’est voulu : la difficulté se trouve plus loin du sanctuaire |
| Trop d’informations pendant le combat | Seul un petit symbole montre l’âme sur la carte du dragon |
| Ton ami et moi modifions les mêmes fichiers | L’animation d’ouverture est dans son propre fichier |

# Étape 5 : les événements et les biomes

Version du 26 décembre 2026, soir. Voir aussi le [document de conception](design.md).

Chaque jour, deux cartes de ta carte du monde donnent plus que d’habitude. Puis le monde change de visage : après la forêt viennent le marais, le récif, le volcan et le ciel d’orage, chacun avec son terrain, son ennemi et son boss.

## Les 3 livraisons

Chaque livraison se joue sur ton téléphone. La suivante ne commence qu’après ton accord.

1. **Les événements, sur la carte d’aujourd’hui.** C’est terminé quand tu as gagné une carte avec événement et vu son bonus dans tes gains.
2. **Le marais et son boss.** Il fixe la recette d’un biome : terrain, décor, ennemi, boss, réglage. C’est terminé quand tu sens que le marais se joue autrement que la forêt.
3. **Le récif, le volcan et le ciel d’orage, avec leurs 3 boss.** C’est terminé quand tous les terrains sont gagnables à la difficulté prévue, et que tu as battu un boss de chaque biome.

## Validé le 25 décembre 2026

1. **Deux événements par jour**, à minuit, sur des cartes que tu peux atteindre et jamais sur une carte « très difficile ». Ils se voient sur la carte du monde et disparaissent à minuit.
2. **Une progression un peu plus rapide.** Pour un joueur simulé à 6 cartes par jour, le premier mois passe de 51 à 59 invocations, et le niveau 60 arrive deux jours plus tôt.
3. **Une nouveauté de terrain, un ennemi et un boss par biome**, dans le tableau plus bas.
4. **La forêt seule jusqu’à la difficulté 5.** Plus loin, le monde est découpé en régions d’environ 40 cartes. Les cartes gagnées restent gagnées. Certaines cartes pas encore jouées changeront.

## Changé le 26 décembre, après ton essai du marais

1. **Le marais se jouait comme la forêt.** Il a maintenant 12 à 15 cases en îlots, et des ennemis sortent de l’eau au milieu du chemin.
2. **La lave a un revers.** Quand elle passe, les dragons posés au bord du chemin arrêtent d’attaquer.
3. **L’Apothicaire était trop facile et ne lançait pas toujours sa fiole.** Il la lance désormais à coup sûr, 4 secondes après son arrivée. Chaque nouveau boss utilise lui aussi son pouvoir à coup sûr.
4. **Tous les boss s’essaient à l’entraînement**, avec le choix « Boss ».
5. **Enchaîner Séisme, Déluge et Rempart rendait le jeu trop facile.** Un ennemi arrêté ou ralenti par un pouvoir résistait ensuite 5 secondes à ces effets. Les boss sont 2 fois moins ralentis. À partir de la difficulté 10, les Enragés n’y sont pas sensibles du tout.

## Changé le 27 décembre, après ton essai

1. **L’Apothicaire visait toujours le même dragon.** Il vise maintenant chaque dragon à son tour, en commençant par les groupes, et ne recommence qu’une fois tous touchés. Reprendre puis reposer un dragon ne l’attire plus.
2. **Le combo restait trop fort.** Les 5 secondes de résistance ne servaient à rien si on espaçait ses pouvoirs. À la place, un ennemi ne subit plus que 2 effets de contrôle en tout, le second à moitié. Peste ajoute 3 doses de poison pendant 5 secondes, au lieu de 5 doses pendant 8 secondes. Kurogane attaque 18 % moins fort.

## Les événements

| Événement | Effet |
| --- | --- |
| Boss errant | Un boss en dernière vague, 60 éclats à la victoire. À partir de la difficulté 6 |
| Pluie d’éclats | Éclats ×2 |
| Nuit des âmes | 20 % de chances d’obtenir une âme, au lieu de 12 % |
| Entraînement | Exp ×2 pour ton personnage et ses dragons |

**Cas particuliers**

- Les deux événements du jour sont toujours différents.
- Une tanière de boss n’en reçoit jamais : elle a déjà son boss.
- Le boss errant remplace la règle spéciale de la carte pour la journée. Le défi devient celui d’une tanière du même biome.
- Un combat commencé avant minuit garde son événement, même s’il finit après.
- Si minuit passe pendant que tu regardes une carte, son événement disparaît et le jeu te prévient.
- Une carte gagnée ou perdue avec un événement n’est pas remplacée avant le lendemain. Une carte perdue peut être retentée.

## Les biomes

| Biome | Terrain | Ennemi | Boss |
| --- | --- | --- | --- |
| Marais | Peu de cases où poser, et des ennemis sortent de l’eau au milieu du chemin. La vase ralentit les ennemis à pied | Éclate en 4 nuées quand il meurt | Sa fiole ralentit les dragons, plus longtemps ceux qui sont côte à côte |
| Récif | La marée inonde des cases pendant 5 s : leurs dragons s’arrêtent d’attaquer | Passe sous l’eau, intouchable un instant | Renvoie un dragon dans ta main, à reposer gratuitement |
| Volcan | La lave coule sur le chemin et brûle les ennemis, mais arrête les dragons posés au bord | Une armure qui casse après plusieurs coups | Donne une armure aux ennemis proches |
| Ciel d’orage | Une case foudroyée rend son dragon 2 fois plus rapide un instant | Un ballon qui largue des soldats | Il vole : ni Ishigaki ni les ronces ne l’arrêtent |

## Ce que ton ami peut préparer

Rien n’attend après lui : je livre une version simple, qu’il remplace quand il est prêt.

1. Les symboles des 4 événements.
2. Pour chaque biome, le marais en premier : le décor, les tours de la carte et le boss.

Tous ces fichiers sont dans `packages/client/src/scene`.

| Biome | Décor du combat | Couleurs sur la carte | Boss | Ennemi | Ce qui bouge |
| --- | --- | --- | --- | --- | --- |
| Marais | `marsh.ts` | `marsh-dusk.ts` | `apothecary.ts` | `cager.ts` | `vials.ts` (fiole), `surge.ts` (remous) |
| Récif | `reef.ts`, `reef-props.ts` | `reef-dusk.ts` | `harpooner.ts` | `diver.ts` | `tide.ts` (marée), `harpoons.ts`, `wakes.ts` (sillages) |
| Volcan | `volcano.ts` | `volcano-dusk.ts` | `smith.ts` | `plated.ts` | `lava-flow.ts` (lave), `forge.ts`, `shells.ts` (armures) |
| Ciel d’orage | `storm.ts`, `clouds.ts` | `storm-dusk.ts` | `commodore.ts` | `balloon.ts` | `lightning.ts` (foudre), `drops.ts` (largages) |

Pour l’Enragé, présent dans tous les biomes : `berserker.ts`. Le signe « il résiste » est dans `defiance.ts`.

## Choix techniques

| Sujet | Choix | Pourquoi |
| --- | --- | --- |
| Tirage des événements | Sur le serveur, à ta première visite du jour | Personne ne peut les choisir, et le jeu ne travaille pas pour les absents |
| Jour | Heure de Paris, changements d’heure compris | Minuit tombe au même moment pour tous |
| Combat | L’événement est enregistré au départ | Le serveur rejoue le combat avec le même boss et donne les bons gains |
| Règles d’un biome | Des données par biome, un seul moteur | Un nouveau biome n’ajoute pas de cas particulier dans le combat |
| Sauvegardes | Une table en plus, sans toucher aux anciennes | Ta partie continue telle quelle |

Le coût reste à 0 €, sans nouvelle dépendance.

## Ordre des tâches

| N° | Tâche | Terminée quand | Dépend de |
| --- | --- | --- | --- |
| 1 | Règles des 4 événements | Le boss errant se gagne environ 6 fois sur 10 à niveau égal, en bien jouant | Rien |
| 2 | Tirage du jour sur le serveur | Un jour de 23 h ou de 25 h garde ses 2 événements jusqu’à minuit | 1 |
| 3 | Événements sur la carte, dans la fiche et dans les gains | On voit l’événement sans toucher la tour, et ses vrais gains avant de jouer | 2 |
|  | **Essai de la livraison 1** | Tu as gagné une carte avec événement | 1 à 3 |
| 4 | Régions du monde et règles par biome | La forêt donne les mêmes combats qu’avant | 1 |
| 5 | Marais : vase, ennemi, terrains, boss | Tous les terrains sont gagnables en simulation, de la difficulté 6 à 60 | 4 |
| 6 | Marais : décor, tours, modèles | Aussi fluide que la forêt en économie d’énergie | 5 |
|  | **Essai de la livraison 2** | Tu as gagné dans le marais et battu son boss | 4 à 6 |
| 7 | Récif, règles puis décor | Comme le marais | 5, 6 |
| 8 | Volcan, règles puis décor | Comme le marais | 5, 6 |
| 9 | Ciel d’orage, règles puis décor | Comme le marais | 5, 6 |
|  | **Essai de la livraison 3** | Tu as battu un boss de chaque biome | 7 à 9 |

## Risques

| Risque | Réponse |
| --- | --- |
| Un terrain impossible ou trop facile | Chaque terrain est joué des milliers de fois en simulation avant l’essai |
| Un biome plus lourd à dessiner que la forêt | Mesuré en économie d’énergie avant de passer au suivant |
| Une carte que tu visais change de biome | Les cartes gagnées sont gardées, et rien ne change jusqu’à la difficulté 5 |
| Un combat en cours refusé pendant une mise en ligne | Je te préviens avant, pour envoyer quand personne ne joue |
| Ton ami et moi modifions les mêmes fichiers | Chaque biome a ses propres fichiers de décor |

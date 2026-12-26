# Plan de l'étape 5 : les événements et les biomes

Référence validée le 25 décembre 2026 : [plan de l'étape 5](../docs/step-5.md). Ce fichier garde les décisions techniques.

## Livraisons

1. Les événements, sur la carte d'aujourd'hui
2. Le marais et son boss
3. Le récif, le volcan et le ciel d'orage

Chaque livraison attend l'accord du joueur avant la suivante.

## Décisions techniques

### Livraison 1

- **Règles :** `packages/sim/src/events.ts` nomme les 4 événements et tire ceux d'un jour (`drawEvents`). Une carte porte son événement (`Card.event`) : `describeCard(hex, event)`, `levelOf` et `rewardFor` en tiennent compte sans autre paramètre.
- **Boss errant :** même dernière vague qu'une tanière, règle spéciale retirée, défi `untangled`. L'expérience reste celle d'une carte ordinaire. L'identifiant du niveau finit par `:wanderer`, sinon la page croit que le terrain est déjà ouvert.
- **Force du boss errant :** `WANDERER_STRENGTH = 128`. Un joueur simulé qui joue bien gagne 61 % des combats de la difficulté 6 à 40, et 44 % s'il ne libère jamais ses dragons. Une carte ordinaire en donne 45 %, une tanière 45 % aussi.
- **Tirage :** à la première demande du jour, dans `Players.eventsOf`, avec le hasard du serveur. `players.events_day` retient le jour tiré : un jour avec moins de 2 cartes possibles n'est pas retiré.
- **Jour :** `packages/server/src/calendar.ts` compte les jours à l'heure de Paris. Testé sur les jours de 23 h et de 25 h.
- **Combat :** le téléphone envoie l'événement qu'il a affiché. S'il n'est plus celui du jour, le serveur refuse (`event`) et la carte se met à jour. Sinon l'événement est gardé dans `expeditions.event`, et la victoire est rejouée avec lui, même après minuit.
- **Minuit sur le téléphone :** le serveur donne le temps restant (`eventsEndIn`), pour ne pas dépendre de l'heure du téléphone. `Account.watchMidnight` relit la partie 2 secondes après, et réessaie sans rien fermer si le réseau manque.
- **Affichage :** un médaillon au-dessus de la tour, et un bouton par événement en haut de la carte. Les 4 images sont dans `packages/client/public/events`. Pour en changer une, remplacer le fichier.
- **Référence :** environ une partie de contrôle sur douze a un boss errant.

### Livraison 2 : le marais

- **Régions :** `packages/sim/src/regions.ts`. Les cœurs des régions sont sur un quadrillage de 43 cases, décalés au hasard d'une case. Une carte appartient au cœur le plus proche, d'où des bords naturels. Trois couleurs alternent, donc deux marais ne se touchent jamais.
- **Suite prévue :** le tableau `settlers` donne les biomes de chaque couleur. Le second de la couleur du marais et la troisième couleur sont encore de la forêt : ils deviendront le volcan, le récif et le ciel d'orage à la livraison 3. Les marais, eux, ne bougeront plus.
- **Règles d'un biome :** `packages/sim/src/biomes.ts`, des données seulement. Terrains, ennemis ajoutés aux vagues, dernière vague des tanières, défi des tanières et réglages de difficulté.
- **Forêt inchangée :** 1 669 niveaux et 271 combats comparés à la version en ligne, aucune différence. Un test garde la somme des 90 premières cartes.
- **Vase :** `~` et `=` dans les terrains. La vitesse est divisée par 2 (`MUD_PACE`) d'un milieu de case à l'autre. Les ennemis volants l'ignorent.
- **Porte-cage :** champ `brood` de l'ennemi. Les nuées libérées ont un numéro après ceux des vagues, et la règle « Meute » les double aussi.
- **Fiole :** champ `vial` du boss. Elle vise l'endroit où le plus de dragons sont côte à côte, et rien n'est lancé si tous sont seuls. Reprendre puis reposer un dragon enlève l'effet.
- **Équilibre mesuré**, difficulté 6 à 60, joueur simulé qui joue bien, à niveau égal : carte ordinaire 40 % (forêt 40 %), tanière 47 % (forêt 45 %), boss errant 58 % (forêt 58 %).
- **Écarter ses dragons est le bon choix :** contre un Apothicaire errant de difficulté 6 à 19, un joueur simulé gagne environ 8 combats sur 10 avec ses dragons écartés, et 5 sur 10 avec ses dragons côte à côte. À haut niveau, avec 7 à 9 dragons, l'écart disparaît faute de place.
- **Ordre des terrains :** choisi pour qu'aucune carte du marais, jusqu'à la difficulté 13, ne soit presque impossible à niveau égal.
- **Test des deux façons de dessiner :** il compare aussi le marais. Il ne regarde que la 3D, avec une horloge régulière : sur une machine lente, le jeu baissait sa netteté pendant le test, d'où un échec de temps en temps sur GitHub.
- **Décor de combat :** `packages/client/src/scene/marsh.ts` contient tout le style du marais : couleurs, plantes, eau, vase, lucioles. `Biome.soil` donne au marais son propre programme de sol, la forêt garde le sien. La vase ne demande ni maillage ni texture en plus.
- **Ennemis :** `cager.ts` et `apothecary.ts` pour les modèles, `vials.ts` pour la fiole et les flaques sous les dragons ralentis.
- **Carte du monde :** `marsh-dusk.ts` pour les couleurs du soir. Une petite texture à deux canaux (brume et part de marais) suffit. Sans marais en vue, l'image est identique à celle d'avant.
- **Coût, même terrain :** 37 à 45 appels de dessin contre 45 à 49 en forêt, 77 000 à 84 000 triangles contre 82 000 à 85 000, et 9 % de temps en moins. Un test refuse qu'un terrain du marais dépasse la forêt.
- **Tirs prévus d'avance :** `footingOf` donne la vitesse sur la vase, au moteur comme aux animations.
- **Entraînement :** choix « Forêt » ou « Marais », gardé avec les autres choix.

### Carte du monde

- **Fiche :** `Atlas.shown` est la case dont la fiche est ouverte. Toucher la même tour, la brume, la croix ou déplacer la carte la ferme.
- **Cadrage :** la vue ne bouge plus quand la fiche s'ouvre. `glideTo` place la tour dans la partie libre de l'écran, et n'est appelé que si la fiche la cacherait.
- **Espacement :** les cases ne changent pas. Les tours sont dessinées à 68 % (`SIZE`) et la vue part de plus près (`DISTANCE`).
- **Numéros :** centrés sur la forme réelle des chiffres, car ceux de Grenze n'ont pas tous la même hauteur.

### Retour en arrière

- **Une flèche partout :** `<button class="chip return">`, placée par une seule règle (`.return`) au même endroit que celle de la carte. Il n'y a plus de bouton « Retour » en bas des pages.
- **Équipe :** le choix est gardé à chaque toucher, donc la flèche remplace « C'est bon ». Avec une équipe vide, un message dit quelle équipe revient.

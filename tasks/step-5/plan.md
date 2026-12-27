# Plan de l'étape 5 : les événements et les biomes

Référence validée le 25 décembre 2026 : [plan de l'étape 5](../../docs/step-5.md). Ce fichier garde les décisions techniques.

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
- **Couleurs :** le tableau `settlers` donne les biomes de chaque couleur : forêt, marais ou volcan, récif ou ciel d'orage. Les marais n'ont pas bougé depuis leur mise en ligne.
- **Règles d'un biome :** `packages/sim/src/biomes.ts`, des données seulement. Terrains, ennemis ajoutés aux vagues, dernière vague des tanières, défi des tanières et réglages de difficulté.
- **Cartes connues :** un test garde la somme des 90 premières cartes, sans la vie des ennemis, que l'équilibrage peut changer.
- **Vase :** `~` et `=` dans les terrains. La vitesse est divisée par 2 (`MUD_PACE`) d'un milieu de case à l'autre. Les ennemis volants l'ignorent.
- **Porte-cage :** champ `brood` de l'ennemi. Les nuées libérées ont un numéro après ceux des vagues, et la règle « Meute » les double aussi.
- **Fiole :** champ `vial` du boss. Elle vise, parmi les dragons les moins souvent touchés (`battle.splashes`), l'endroit où le plus de dragons sont côte à côte. Elle part toujours, même sur un dragon seul. Elle ralentit 4 secondes par dragon touché, 12 au plus. Reprendre puis reposer un dragon enlève l'effet.
- **Équilibre mesuré :** voir la livraison 3, tous les biomes ont été réglés ensemble.
- **Test des deux façons de dessiner :** il compare aussi le marais. Il ne regarde que la 3D, avec une horloge régulière : sur une machine lente, le jeu baissait sa netteté pendant le test, d'où un échec de temps en temps sur GitHub.
- **Décor de combat :** `packages/client/src/scene/marsh.ts` contient tout le style du marais : couleurs, plantes, eau, vase, lucioles. `Biome.soil` donne au marais son propre programme de sol, la forêt garde le sien. La vase ne demande ni maillage ni texture en plus.
- **Ennemis :** `cager.ts` et `apothecary.ts` pour les modèles, `vials.ts` pour la fiole et les flaques sous les dragons ralentis.
- **Carte du monde :** `marsh-dusk.ts` pour les couleurs du soir. Une petite texture à deux canaux (brume et part de marais) suffit. Sans marais en vue, l'image est identique à celle d'avant.
- **Coût, même terrain :** 37 à 45 appels de dessin contre 45 à 49 en forêt, 77 000 à 84 000 triangles contre 82 000 à 85 000, et 9 % de temps en moins. Un test refuse qu'un terrain du marais dépasse la forêt.
- **Tirs prévus d'avance :** `footingOf` donne la vitesse sur la vase, au moteur comme aux animations.
- **Entraînement :** choix « Forêt » ou « Marais », gardé avec les autres choix.

### Livraison 3 : marais revu, récif, volcan et ciel d'orage

- **Leçon du marais :** une règle qui aide toute seule ne se sent pas. Chaque biome doit donc obliger à choisir où poser, ou à réagir.
- **Dangers :** `packages/sim/src/hazards.ts` contient la marée, la lave et la foudre. Chacune ne dépend que du temps du combat et de la case. Le moteur, les animations et l'interface posent les mêmes questions (`isFlooded`, `isScorched`, `isStruck`).
- **Terrains :** nouveaux signes `w` (eau), `@` (remous d'où sortent des ennemis), `_` (sable mouillé), `!` (paratonnerre). `scripts/grow.ts` a une fonction de décor de terrain par biome.
- **Embuscades :** `WaveGroup.ambush` fait arriver un groupe sur la case `@`, au milieu du chemin principal.
- **Boss :** `packages/sim/src/bosses.ts` regroupe leurs pouvoirs. Chacun a un premier délai et un rythme (`Beat`), et agit toujours, même quand le joueur a bien placé ses dragons.
- **Dragon renvoyé :** `battle.returned` retient les dragons que le Harponneur a renvoyés. `costOf` donne alors un coût de 0.
- **Armure :** `enemy.shell` compte les coups restants. Chaque coup direct en retire un, pas les brûlures ni le poison.
- **Contrôle :** `overpower` et `swayFor` dans `packages/sim/src/wounds.ts`. `enemy.swayed` compte les effets de contrôle déjà subis, et `SWAYS` donne la part ressentie à chaque fois (100 %, 50 %, puis rien). Seuls les pouvoirs comptent, jamais les attaques, ni un effet que l'ennemi ne subit pas. `enemy.barred` compte le temps restant devant le mur `enemy.wall`.
- **Enragé :** champ `dauntless`, à partir de la difficulté 10. Les vagues où il arrive ont 10 % de vie en moins (`BESIDE_BERSERKERS`), pour garder la difficulté d'avant.
- **Combos mesurés**, joueur simulé qui choisit le meilleur moment pour ses pouvoirs, difficulté 10, 4 dragons, communs fusionnés 5 fois et peu communs 3 fois, en vie d'ennemis supportée : Kurogane, Shizuku et Ishigaki avec Dokunuma passe de 3,16 à 2,09. Avec un quatrième dragon au hasard, la moyenne passe de 1,92 à 1,73, contre 1,75 puis 1,64 pour les autres équipes. Les fusions comptent beaucoup : sans elles, la mesure cachait la force du combo.
- **Équilibre mesuré**, difficulté 6 à 40, joueur simulé qui joue bien, à niveau égal, dans les 5 biomes : carte ordinaire 34 à 41 %, tanière 36 à 44 %, boss errant 45 à 57 %. Avant : 41 %, 46 % et 60 %. L'outil de mesure tire toutes les difficultés également.
- **Joueur simulé :** il connaît la marée, la lave, la foudre et les remous pour choisir ses cases (`uptimeOf`), et repose les dragons renvoyés.
- **Décor vivant :** `Biome.weather` reçoit le combat et dessine ce qui bouge. Le sol, lui, reste une image gardée en mémoire dans les gros combats.
- **Entraînement :** la menace « Boss » donne la tanière du biome choisi.

### Carte du monde

- **Fiche :** `Atlas.shown` est la case dont la fiche est ouverte. Toucher la même tour, la brume, la croix ou déplacer la carte la ferme.
- **Cadrage :** la vue ne bouge plus quand la fiche s'ouvre. `glideTo` place la tour dans la partie libre de l'écran, et n'est appelé que si la fiche la cacherait.
- **Espacement :** les cases ne changent pas. Les tours sont dessinées à 68 % (`SIZE`) et la vue part de plus près (`DISTANCE`).
- **Numéros :** centrés sur la forme réelle des chiffres, car ceux de Grenze n'ont pas tous la même hauteur.

### Retour en arrière

- **Une flèche partout :** `<button class="chip return">`, placée par une seule règle (`.return`) au même endroit que celle de la carte. Il n'y a plus de bouton « Retour » en bas des pages.
- **Équipe :** le choix est gardé à chaque toucher, donc la flèche remplace « C'est bon ». Avec une équipe vide, un message dit quelle équipe revient.

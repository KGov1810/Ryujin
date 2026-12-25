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

### Carte du monde

- **Fiche :** `Atlas.shown` est la case dont la fiche est ouverte. Toucher la même tour, la brume, la croix ou déplacer la carte la ferme.
- **Cadrage :** la vue ne bouge plus quand la fiche s'ouvre. `glideTo` place la tour dans la partie libre de l'écran, et n'est appelé que si la fiche la cacherait.
- **Espacement :** les cases ne changent pas. Les tours sont dessinées à 68 % (`SIZE`) et la vue part de plus près (`DISTANCE`).
- **Numéros :** centrés sur la forme réelle des chiffres, car ceux de Grenze n'ont pas tous la même hauteur.

### Retour en arrière

- **Une flèche partout :** `<button class="chip return">`, placée par une seule règle (`.return`) au même endroit que celle de la carte. Il n'y a plus de bouton « Retour » en bas des pages.
- **Équipe :** le choix est gardé à chaque toucher, donc la flèche remplace « C'est bon ». Avec une équipe vide, un message dit quelle équipe revient.

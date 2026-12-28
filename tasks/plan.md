# Plan de l'étape 7 : la tour à plusieurs

Référence validée le 28 décembre 2026 : [plan de l'étape 7](../docs/step-7.md). Ce fichier garde les décisions techniques.

## Livraisons

1. Un étage ensemble
2. Les 20 étages
3. Les finitions

Chaque livraison attend l'accord du joueur avant la suivante.

## Décisions techniques

### Livraison 1 : un étage ensemble

**Règles, dans `packages/sim/src`**

- **Nom d'un dragon posé :** `fighters.ts`. Un `Fighter` contient son espèce et sa place : `okibi` pour le premier joueur, `okibi-1` pour le deuxième. En solo, les noms sont donc ceux d'avant, et l'empreinte `052A11A5` n'a pas changé.
- **Énergie :** `battle.energy` est une liste, une valeur par joueur. Un ennemi vaincu rapporte à tous ; ce que ramasse une âme Moisson va à son porteur. Deux Kodama ne se cumulent pas.
- **Vie des ennemis :** multipliée par le nombre de joueurs, que `createBattle` lit dans les noms des dragons.
- **Équipe commune :** `crew.ts`. `enlist` réunit les équipes, `shareOf` donne 9, 6 ou 5 dragons par joueur.
- **Étages :** `tower.ts`. `describeFloor` donne le biome, la difficulté et le boss des 20 étages. `OPEN_FLOORS` vaut 1 pour cette livraison.
- **Deux empreintes :** `RULES` pour le solo, `CREW_RULES` pour les combats à plusieurs. Régler la tour ne refuse donc aucun combat en solo.

**Serveur, dans `packages/server/src`**

- **Un objet durable par salon :** `room.ts`, classe `Room`, nommé par son code. `lobby.ts` contient les règles du salon sans réseau, `arena.ts` le combat en direct, `rooms.ts` la liste des salons ouverts, gardée par `Realm`.
- **Entrée :** `GET /api/rooms/<code>` en WebSocket. `index.ts` lit la session auprès de `Realm`, puis transmet le joueur au salon. Un refus passe par un message, car le navigateur ne montre pas la réponse d'une connexion refusée.
- **Ordre des actions :** toutes les 100 ms, le salon avance le combat, range les actions reçues au tick courant et les envoie. Un téléphone ne calcule jamais plus loin que ce que le serveur a annoncé.
- **Lancer un combat :** le message `start` porte l'équipe du créateur. Envoyée à part, elle pouvait arriver après.
- **Redémarrage du serveur :** les actions sont écrites au fur et à mesure. Le salon écrit aussi une réserve de 100 ticks d'avance, pour ne jamais donner à une action un tick déjà joué par un téléphone.
- **Absents :** un joueur sans connexion ou muet pendant 15 secondes est marqué absent. Sa place est libérée après 2 minutes, sauf pendant un combat où quelqu'un joue encore. Une ronde toutes les 10 minutes ferme les salons fantômes.
- **Retour à une ancienne version :** `Room` est une nouvelle classe d'objet durable. Une version d'avant ne la connaît pas : pour revenir en arrière, garder sa ligne dans `exports` de `wrangler.jsonc`.
- **Variable `TEMPO` :** accélère le combat dans les tests. Elle n'existe pas en ligne.

**Téléphone, dans `packages/client/src`**

- **Connexion :** `live/link.ts` se reconnecte seul, `live/party.ts` garde l'état du salon.
- **Rythme :** `live/score.ts` garde 150 ms de retard sur le serveur et ralentit ou accélère pour s'y tenir. Au-delà de 3 secondes de retard, `Game.leap` calcule sans dessiner.
- **Actions :** `live/hand.ts` demande au serveur, compte l'énergie déjà demandée et montre le dragon en transparence en attendant.
- **Retour :** après une coupure ou une fermeture du jeu, le serveur renvoie le combat entier, recalculé depuis le début.
- **Écrans :** `ui/tenkaku.ts` et `ui/tenkaku.css` pour la tour et le salon, `ui/mates.ts` pour les noms et le résultat, `scene/seat-rings.ts` pour les anneaux. Couleurs dans `live/colors.ts`.
- **Combat d'essai :** `live/extras.ts`, visible seulement avec `?debug`.

**Fichiers du design touchés :** `scene/vials.ts`, `nets.ts`, `defiance.ts` et `harpoons.ts`, où seul le nom du dragon change de type.

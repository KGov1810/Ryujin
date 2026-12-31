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
- **Étages :** `tower.ts`. `describeFloor` donne le biome, la difficulté et le boss des 20 étages. Seul l'étage 1 était ouvert dans cette livraison.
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

### Livraison 2 : les 20 étages

**Règles, dans `packages/sim/src`**

- **Terrains :** `floors.ts`, écrit par `npm run floors -- grow`. Même grille de 7 par 11 que les cartes, donc même caméra et mêmes décors.
- **Difficulté :** chaque étage a trois réglages, pour 2, 3 et 4 joueurs. `floorLevel(floor, players)` choisit le bon. `npm run floors` les mesure avec `usualCrew`, l'équipe habituelle partagée entre les joueurs.
- **Gains :** `floorReward`. L'exp est celle d'une carte à la difficulté de l'étage, ou au niveau du joueur s'il est plus bas.
- **Âme des boss :** cinq quêtes uniques, `tower-forest` à `tower-storm`. `Feats.climbed` garde la liste des étages gagnés ; le téléphone la lit là, sans autre champ.

**Serveur, dans `packages/server/src`**

- **Paiement :** à la victoire, le salon écrit ce qu'il doit, puis demande à `Realm` de payer (`climbs.ts`). Si `Realm` ne répond pas, il réessaie toutes les 10 secondes.
- **Une seule fois :** la table `shared_victories` garde le résultat par combat et par joueur. Une demande répétée rend le même résultat sans repayer.
- **Joueur absent à la fin :** il est payé aussi. Son résultat l'attend dans le salon jusqu'à son retour.
- **Étage du salon :** au plus celui qui suit le meilleur du créateur. Il augmente d'un après chaque victoire.
- **Accord de tous :** `wishes.ts` et `room.ts`. Une demande à la fois, pour la vague suivante ou pour ×2. Les absents ne comptent pas. L'ordre `call` d'un téléphone est refusé : seul le salon lance la vague. Une réponse nomme sa demande, pour ne jamais compter pour la suivante. La demande est oubliée si tout le monde part.

**Téléphone, dans `packages/client/src`**

- **Page :** `ui/tower-picker.ts` pour les 20 étages, `ui/tenkaku.ts` pour le reste.
- **Fenêtre d'accord :** `ui/wish.ts`, dans `#wish`. Elle ne couvre jamais la barre des dragons.
- **Dragons allégés de loin :** `far-models.ts` ajoute, pendant `npm run build`, une seconde forme de 5 000 triangles dans chaque fichier de dragon de `dist/`. Elle utilise les mêmes points, donc elle ne pèse que 30 Ko et reste toujours accordée au modèle. `CameraRig.isFar` choisit la forme selon la taille à l'écran. Les fichiers de `public/` ne changent pas : un nouveau modèle est allégé tout seul.
- **Fin manquée :** si le salon n'est plus en combat et que la fin n'a pas été reçue, `Party` prévient avec `missed` et le jeu revient au salon.

**Fichiers du design touchés :** quelques lignes dans `scene/models.ts` et `scene/dragons.ts`, pour choisir la forme allégée. Cinq lignes dans `scene/casts/sango.ts` : la vague du Tsunami passe sur le bout de chemin où elle touche le plus d'ennemis. Deux lignes du test `e2e/tower-map.spec.ts` : la fiche du sanctuaire est plus haute, il ouvre donc une carte gagnée à la place.

### Livraison 3 : les finitions

- **Guide :** chapitre `tower` de `ui/handbook-texts.ts`. Ses chiffres viennent de `tower.ts` et `crew.ts`. Pendant un combat à plusieurs, le Guide s'ouvre sur ce chapitre.
- **Conseil :** `tower`, ajouté à `tipIds`. Comme les autres, seuls les nouveaux comptes le reçoivent.
- **Coût :** compté sur une copie du serveur, avec `rowsWritten` et `rowsRead` de chaque requête, pendant un combat en temps réel. Le résultat est dans `docs/step-7.md`.
- **Tests fragiles :** `summon-scenery.spec.ts` attend maintenant que l'image se pose, au lieu de la regarder une seule fois. `hoard.spec.ts` laisse plus de temps aux images sur une machine chargée.

**Fichier du design touché :** 3 lignes du test `e2e/summon-scenery.spec.ts`.

### Livraison 1, rappel

**Fichiers du design touchés :** `scene/vials.ts`, `nets.ts`, `defiance.ts` et `harpoons.ts`, où seul le nom du dragon change de type.

# Plan de l'étape 8 : ouvrir le jeu aux proches

Référence : [plan de l'étape 8](../docs/step-8.md). Ce fichier garde les décisions techniques.

- **Changement de pseudo :** `POST /api/name`, `Accounts.rename`. `readName` et `assertFree` servent aussi à l'inscription. Le téléphone range ses demandes en attente (invocation, âme, tutoriel) sous le pseudo du joueur : `KeptRequest.hand` les transmet au nouveau.
- **Restauration :** `rescue.ts`, déclenchée par la variable `RESCUE`. L'objet `ledger` retient dans sa table `chores` les moments déjà utilisés, car les parties restaurées oublient tout ce qui suit.

# Plan de l'étape 9 : 8 nouveaux dragons

Référence : [plan de l'étape 9](../docs/step-9.md). Ce fichier garde les décisions techniques.

- **Moteur :** chaque capacité est un champ de `DragonDefinition`, comme les 20 premières. La logique nouvelle va dans des fichiers à part (`wisps.ts`, `forms.ts`, `bonds.ts` et `mirrors.ts`), et `battle.ts` ne reçoit que les appels. `blows.ts` contient la préparation d'une attaque, sortie de `battle.ts` pour servir aussi aux feux follets.
- **Hors des invocations :** `inTraining` dans `gacha.ts` écarte les nouveaux dragons jusqu'à la livraison 3. `summonableIds` et `dragonsOfRarity` servent aux invocations, à la collection, à l'équipe, à Tenkaku et aux quêtes. Seul l'entraînement lit `dragonIds`.
- **Formes provisoires :** les maquettes deviennent `models/young.ts` et `models/fabled.ts`, avec un pouvoir simple par dragon dans `scene/casts/`. `foxfires.ts` dessine les feux follets, `fireflies.ts` la marque de Hotaru, `growths.ts` la taille de Tatsuko, `ward.ts` la barrière d'Ibuki et `threads.ts` les liens d'Enishi.
- **Empreinte :** `npm run fingerprint` une fois par livraison.

# Plan de l'étape 10 : 12 dragons et 15 âmes de plus

Référence : [plan de l'étape 10](../docs/step-10.md). Ce fichier garde les décisions techniques.

- **Moteur :** une capacité est un champ de `DragonDefinition`, une âme un champ de `SoulEffects`. `company.ts` regroupe tout ce qui dépend des voisins (dons d'une âme, recharge de Renge, abri de Mamori), `tricks.ts` les actions à minuterie (toiles, tunnel, retour en arrière), `drums.ts` le tambour, `spores.ts` les explosions et `revival.ts` le sanctuaire relevé.
- **Toiles de Kumo :** ce sont des feux follets avec un champ `hold`. La pose, le retrait et le pouvoir sont donc ceux de Kitsunebi. `foxfires.ts` les ignore et `webs.ts` les dessine.
- **Pluie d'or :** `spentBy` donne l'énergie vraiment dépensée. `lastPower.coins` la garde pour l'écho de Kagami.
- **Double souffle :** `battle.encores` rejoue le même pouvoir, prolongé comme un écho, sans repasser par son prix ni sa recharge.
- **Formes provisoires :** `models/wild.ts` et `models/mythic.ts`, un fichier par dragon dans `scene/casts/`, et `scene/tricks.ts` pour les actions qui ne sont ni une attaque ni un pouvoir.

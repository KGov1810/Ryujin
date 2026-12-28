# Plan de l'étape 6 : les quêtes et le tutoriel

Référence validée le 27 décembre 2026 : [plan de l'étape 6](../../docs/step-6.md). Ce fichier garde les décisions techniques.

## Livraisons

1. Les quêtes
2. Le tutoriel

Chaque livraison attend l'accord du joueur avant la suivante.

## Décisions techniques

### Livraison 1 : les quêtes

- **Règles :** `packages/sim/src/quests.ts`. `drawQuests` tire les 3 quêtes du jour, `progressIn` dit ce qu'une victoire apporte à chacune, et `quests` liste les 56 quêtes uniques avec leurs montants.
- **Objectifs plus courts avant le niveau 6 :** 300 ennemis et 15 pouvoirs. Une première carte compte environ 100 ennemis et 6 pouvoirs, contre 200 et 16 à la difficulté 6.
- **Quêtes uniques :** `Players.featsOf` les calcule à partir des victoires, des dragons, des âmes et du niveau. Un boss errant battu se lit dans `victories.won_event`.
- **Paiement :** `QuestBook.settle` écrit la ligne `done_quests` et verse les éclats dans la même transaction. Un test coupe l'écriture au milieu : rien n'est marqué fini sans être payé.
- **Moment du paiement :** `Players.find` règle les quêtes finies à chaque réponse. Un niveau, une fusion ou une âme ouverte paie donc tout de suite, et une partie existante est payée à la première visite.
- **Victoire renvoyée :** les quêtes avancées sont gardées avec le résultat du combat, donc la même réponse revient sans payer deux fois.
- **Jour :** `players.quests_day`, à l'heure de Paris, séparé de celui des événements. Une victoire envoyée après minuit compte pour le nouveau jour.
- **Pastille de l'accueil :** `players.quests_news` compte les quêtes finies non vues, et `POST /api/quests/seen` la remet à zéro. Elle est donc juste sur tous les téléphones du joueur.
- **Écran :** `ui/quests.ts`, `ui/quest-texts.ts` et `ui/quests.css`. Les fichiers communs ne reçoivent que les appels.
- **Rythme mesuré :** avec 3 victoires, un joueur simulé finit les trois quêtes 93 à 96 % des jours, et presque toujours avec 6. À 6 victoires par jour, il fait environ 70 invocations le premier mois.

### Livraison 2 : le tutoriel

- **Règles :** `packages/sim/src/lesson.ts`. `lessonLevel` construit le combat guidé pour un dragon, à partir de la forêt. Seules 13 cases bien placées au bord du chemin restent libres. `companionsAt` donne Okibi, Shizuku et Hibana dans cet ordre, sans jamais redonner un dragon déjà reçu : un tutoriel commencé avec l'ancien tirage se termine donc sans erreur.
- **Énergie du combat guidé :** le coût du dragon, plus celui de son pouvoir, moins 3. Une seconde vague avec un colosse laisse le temps d'utiliser le pouvoir, même avec les dragons chers.
- **Avancement :** `players.lesson` vaut 0, 1 ou 2 pendant le tutoriel, puis `NULL`. Les parties d'avant ont `NULL` : elles ne voient rien.
- **Dragons :** `POST /api/lesson` donne et enregistre les dragons avant de répondre. La même étape envoyée deux fois rend les mêmes dragons.
- **Animation non vue :** le téléphone garde l'étape demandée (`ryujin.lesson`) jusqu'à la révélation, comme pour une invocation. Fermer le jeu pendant l'animation la rejoue.
- **100 éclats :** c'est la quête unique `lesson-1`, payée par le même chemin que les autres.
- **Écran :** `ui/lesson.ts` s'installe dans l'écran d'invocation (`#summon.is-lesson`), pour garder le sanctuaire en 3D et la vraie animation sans toucher aux fichiers du design.
- **Guide du combat :** `ui/guide.ts` lit seulement l'état du combat et choisit une phrase. Il met le combat en pause quand le pouvoir est prêt, sans ouvrir le menu de pause.
- **Conseils :** `ui/tips.ts`. `players.tips` garde ceux qui restent à montrer, donc chacun ne s'affiche qu'une fois, même sur un autre téléphone.
- **Tests avec le vrai serveur :** `createGame` termine le tutoriel par le serveur, avec la même équipe à chaque fois.

### Retours du 27 décembre : fusions et quêtes du jour

- **Prix d'une fusion :** `fusionPrice` dans `packages/sim/src/gacha.ts`, soit 2 puissance le nombre de fusions déjà faites. `fateOf` garde les doublons utiles aux fusions suivantes et recycle les autres. Aucune sauvegarde à convertir : une fusion faite reste faite.
- **Force des dragons :** inchangée. Les parties simulées qui règlent la difficulté comptent 1 fusion au niveau 25 et 2 au niveau 50, ce que donne le nouveau prix.
- **Difficulté minimale :** `lowestDifficulty` dans `packages/sim/src/quests.ts`, le plus petit entre le niveau moins 2 et la difficulté atteinte plus 1. Elle est écrite avec la quête dans `daily_quests.difficulty`. Les quêtes tirées avant la mise à jour gardent 1, donc rien ne change en cours de journée.

### Retours du 28 décembre : 30 quêtes uniques de plus

- **Compteurs :** les combats au-delà des 200 derniers sont effacés. Chaque victoire garde donc son événement et son défi dans `victories.won_event` et `victories.won_challenge`. `prepareSchema` remplit ces deux colonnes pour les victoires d'avant, à partir des combats encore présents.
- **Objectifs baissés :** les succès des 15 fusions de rares et des 6 fusions d'épiques gardent leurs noms `rare-20` et `epic-10`. Un joueur déjà payé ne l'est donc pas une seconde fois.
- **Retour à l'ancienne version :** les nouveaux noms de colonnes n'existent dans aucune ancienne requête, donc l'ancien serveur lit encore la sauvegarde.
- **Halo dans l'orage :** même table que le volcan, dans `scene/glows.ts`, pour Shikkoku, Kurayami, Kurogane et Kazan.
- **Raiko :** seul le nom affiché du boss change. L'identifiant `commodore` reste, car il compte dans les règles de combat. Le nom s'écrit sans accent long, comme Ryujin : la police du jeu ne contient pas la lettre « ō ».

### Retours du 28 décembre : visites, netteté et halo

- **Visites :** `ui/visit.ts` montre une étape à la fois dans un `<dialog>` : un cadre éclairé, une carte de texte placée là où il y a de la place, « Passer » et « Suivant ». `ui/visits.ts` contient les étapes des deux visites. Une étape peut attendre une action, comme le choix d'une âme.
- **Une seule fois :** deux conseils de plus dans `tipIds`, `map` et `wear`. Seuls les nouveaux joueurs les reçoivent, sans changement de la sauvegarde.
- **Netteté :** `Quality.renew()` rend sa netteté à l'image au début de chaque combat et au retour sur la carte. Le délai avant de redevenir net doublait à chaque foule, jusqu'à 2 minutes, et n'était jamais remis à zéro.
- **Plancher de netteté :** 1,5 au lieu de 1,3. À vérifier sur le Galaxy A54 avec `?debug`, qui affiche les images par seconde et la netteté.
- **Halo de l'orage :** couleur `moonlit` dans `scene/glows.ts`. Le volcan garde le halo pâle, où il est nécessaire.
- **Guide :** `ui/handbook.ts` ouvre un `<dialog>`, donc la flèche ramène là où le joueur était, y compris en pause. `ui/handbook-texts.ts` tire ses chiffres des règles du jeu et réutilise les textes des cartes, des ennemis et des âmes : un réglage changé se corrige tout seul dans le Guide. L'apparence tient dans `ui/handbook.css`, à habiller côté design.
- **Bords de l'écran :** `body[data-land]` donne à `--mist` la couleur du biome. Un test la compare à celle du décor.

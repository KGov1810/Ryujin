# Plan de l'étape 6 : les quêtes et le tutoriel

Référence validée le 27 décembre 2026 : [plan de l'étape 6](../docs/step-6.md). Ce fichier garde les décisions techniques.

## Livraisons

1. Les quêtes
2. Le tutoriel

Chaque livraison attend l'accord du joueur avant la suivante.

## Décisions techniques

### Livraison 1 : les quêtes

- **Règles :** `packages/sim/src/quests.ts`. `drawQuests` tire les 3 quêtes du jour, `progressIn` dit ce qu'une victoire apporte à chacune, et `quests` liste les 25 quêtes uniques avec leurs montants.
- **Objectifs plus courts avant le niveau 6 :** 300 ennemis et 15 pouvoirs. Une première carte compte environ 100 ennemis et 6 pouvoirs, contre 200 et 16 à la difficulté 6.
- **Quêtes uniques :** aucun compteur en plus. `Players.featsOf` les calcule à partir des victoires, des dragons, des âmes et du niveau. Un boss errant battu se lit dans `expeditions`.
- **Paiement :** `QuestBook.settle` écrit la ligne `done_quests` et verse les éclats dans la même transaction. Un test coupe l'écriture au milieu : rien n'est marqué fini sans être payé.
- **Moment du paiement :** `Players.find` règle les quêtes finies à chaque réponse. Un niveau, une fusion ou une âme ouverte paie donc tout de suite, et une partie existante est payée à la première visite.
- **Victoire renvoyée :** les quêtes avancées sont gardées avec le résultat du combat, donc la même réponse revient sans payer deux fois.
- **Jour :** `players.quests_day`, à l'heure de Paris, séparé de celui des événements. Une victoire envoyée après minuit compte pour le nouveau jour.
- **Pastille de l'accueil :** `players.quests_news` compte les quêtes finies non vues, et `POST /api/quests/seen` la remet à zéro. Elle est donc juste sur tous les téléphones du joueur.
- **Écran :** `ui/quests.ts`, `ui/quest-texts.ts` et `ui/quests.css`. Les fichiers communs ne reçoivent que les appels.
- **Rythme mesuré :** avec 3 victoires, un joueur simulé finit les trois quêtes 93 à 96 % des jours, et presque toujours avec 6. À 6 victoires par jour, il fait environ 70 invocations le premier mois.

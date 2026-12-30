# Attaques et pouvoirs de Tatsuko, Tsubame, Sabi et Hotaru : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Statut :** validé par le propriétaire le 30 décembre 2026. Kitsunebi, Ibuki, Kagami et Enishi auront leur propre plan quand leurs films seront validés.

**But :** remplacer les effets provisoires des quatre premiers nouveaux dragons par ceux des films validés.

**Architecture :** les réserves d'effets existantes gagnent la matière qui manque (6 pièces, 1 coulée, 1 fouet, 2 réactions). Chaque dragon garde son fichier dans `scene/casts/`, avec les mêmes fonctions exportées : `spells.ts` ne bouge pas, et `game.ts` ne change que d'une ligne.

**Outils :** TypeScript, three.js 0.188, Vitest, Blender 5.3 pour les pièces.

**Spec :** `docs/superpowers/specs/2026-12-29-new-dragons-design.md`, partie « Les effets ». Les films font foi pour l'image : `tatsuko.gif`, `tsubame.gif`, `sabi.gif`, `hotaru.gif` et leurs scripts, dans `docs/superpowers/films/` du dossier principal.

## Contraintes globales

- Branche `feat/new-dragon-spells`. Ne pas toucher à `packages/sim`, `packages/server` ni aux fichiers de Kévin. Aucune dépendance, aucun commentaire dans le code.
- Attaque : impact en 0,25 s au plus. Pouvoir : fini en 2,5 s au plus. Les films de Tatsuko (2,55 s) et de Tsubame (2,6 s) sont donc resserrés.
- Plafonds de `test/budget.test.ts` inchangés, avec 40 cibles. Attaque : 40 particules, 24 rubans, 6 coulées, 16 pièces. Pouvoir : 400, 130, 40, 160.
- `pieces.glb` : 500 Ko au plus (422 Ko aujourd'hui).
- Couleurs mates, prises sur le dragon. Pas de cercle dessiné au sol, pas de tour complet du dragon, chemin et ennemis toujours visibles.
- Fichiers partagés touchés, signalés dans la demande de fusion : `scene/enemies.ts` (réactions, lucioles) et une ligne de `game.ts` (`onPieces` donne aussi les pièces à la foule).
- Tests : uniquement ceux nommés ici. La suite complète n'est pas lancée, et la demande de fusion le dit.

## Points à surveiller

- Mue lancée sans aucun ennemi : la peau tombe quand même et le jeu ne plante pas (tâche 2).
- 40 ennemis touchés à la fois : les plafonds tiennent et chaque ennemi garde sa marque (tâches 3 à 5).
- Ennemi volant : lames, plaques et lucioles à sa hauteur, sillons et rouille au sol (tâches 3 à 5).
- Animations réduites : la forme au sol reste visible, sans tremblement ni vol (tâches 2 à 5).
- Kagami copie une de ces attaques : l'effet part de Kagami, y compris la lanterne de Hotaru (tâche 5).

---

### Tâche 1 : la matière commune

**Fichiers :** `scripts/pieces.py`, `public/effects/pieces.glb`, `src/scene/{pieces,streams,ribbons,reactions,enemies}.ts` ; tests `pieces`, `streams`, `effects`.

**Produit :**
- Pièces `swallow`, `plate`, `slab`, `peel`, `feather`, `firefly` dans `pieceShapes`. `plate`, `slab` et `feather` culbutent ; `swallow` et `firefly` battent des ailes comme `crow`.
- Coulée `rust` dans `StreamLook` : tache plate et mouchetée, de `#321a11` à `#9f5f38`, sans relief ni lueur.
- `ribbons.whip(from, to, width, turn, span)` : tube torsadé effilé, jade `#0b3527` à `#bfe3c8`, filets d'or `#d9b566`.
- Réactions `'soak'` (teinte verte, 0,9 s) et `'corrode'` (brun, 0,9 s) dans `Reaction` et `LASTS`. Table : `tatsuko: both('soak')`, `sabi: both('corrode')`, `tsubame: { power: 'toss' }`.

- [ ] Tests d'abord : les 6 pièces existent dans le fichier et font moins de 500 triangles chacune ; `pieces.glb` ≤ 500 Ko ; `rust` et `whip` s'affichent puis libèrent leur place ; une réaction `soak` change la couleur puis la rend. Les lancer : échec attendu.
- [ ] Coder, régénérer `pieces.glb`, vérifier que les pièces existantes n'ont pas changé.
- [ ] `npx vitest run pieces streams effects budget` : tout passe. Commit.

### Tâche 2 : Tatsuko

**Fichiers :** `src/scene/casts/tatsuko.ts` ; test `test/tatsuko.test.ts`. `hatch(effects, position, size)` garde sa signature : `growths.ts` l'appelle.

- **Fouet de jade :** `whip` et deux brins fins, plus épais à chacune de ses 3 tailles. À l'impact : gouttes, flaque `water` irrégulière qui sèche.
- **Mue :** la peau parchemin se fend de la tête à la queue, 20 `peel` tombent autour d'elle dans un rayon de 1,2 unité. Puis un seul grand fouet, vers le premier ennemi s'il y en a un.
- **Croissance en combat :** même peau, 10 lambeaux, 1 s.

- [ ] Tests : la largeur du fouet croît avec les tailles 0,55, 0,8 et 1,08 ; Mue sans cible montre 20 lambeaux et aucun fouet ; aucun lambeau au-delà de 1,2 unité ; en animations réduites, les lambeaux sont posés au sol. Échec attendu.
- [ ] Coder, puis `npx vitest run tatsuko young-dragons budget signatures spells` : tout passe. Commit.

### Tâche 3 : Tsubame

**Fichiers :** `src/scene/casts/tsubame.ts` ; test `test/tsubame.test.ts`.

- **Ciseaux :** trait d'air fin, deux lames indigo (`#2a4178`, bord `#a3bde6`) croisées sur la cible, 3 plumes, éclats, poussière. Deux traits fins restent 0,4 s sur l'ennemi.
- **Piqué :** poussière d'un battement d'ailes, puis une hirondelle par ennemi, décalées sur 0,9 s au plus. Chacune ouvre un V de deux sillons (`gouge`) sur le chemin. Au-delà de 20 ennemis, un seul V pour deux ennemis voisins, afin de tenir 40 coulées.

- [ ] Tests : une hirondelle par ennemi à 1, 5 et 40 cibles ; 40 coulées au plus ; sur un ennemi volant, l'hirondelle finit à sa hauteur et le sillon reste au sol ; tout est fini à 2,5 s. Échec attendu.
- [ ] Coder, puis `npx vitest run tsubame budget signatures spells` : tout passe. Commit.

### Tâche 4 : Sabi

**Fichiers :** `src/scene/casts/sabi.ts` ; test `test/sabi.test.ts`.

- **Plaque arrachée :** griffure brune courte, une `plate` rivetée qui culbute et tombe, 6 étincelles au plus, petites taches de vert-de-gris.
- **Rouille :** choc au sol avec `quake` et souffle de poussière brune, 8 `slab` projetées hors du chemin, coulées `rust` en veines irrégulières de Sabi vers chaque ennemi, puis une `plate` tombe de chacun.

- [ ] Tests : une coulée `rust` finit à moins de 0,5 unité de chaque ennemi à 1, 5 et 40 cibles ; les 8 plaques retombent à plus de 0,6 unité de `road` ; en animations réduites, les coulées restent et il n'y a pas de tremblement ; tout est fini à 2,5 s. Échec attendu.
- [ ] Coder, puis `npx vitest run sabi budget signatures spells` : tout passe. Commit.

### Tâche 5 : Hotaru

**Fichiers :** `src/scene/casts/hotaru.ts`, `src/scene/fireflies.ts`, `src/scene/enemies.ts` et `src/game.ts` (une ligne : `onPieces` passe la forme `firefly` à `Fireflies.dress(shape)`) ; tests `test/hotaru.test.ts` et `young-dragons`.

- **Goutte de lumière :** la lanterne de queue gonfle et lance une goutte en cloche par-dessus sa tête. Sa place se déduit de `center` et de la direction de la cible, pas de `from`, qui est la bouche.
- **Lucioles :** `dim` à 0,33, trois pulsations, 60 lucioles au plus montent de l'herbe des deux côtés, tournent, puis rejoignent les ennemis. Le jour est revenu à 2,4 s.
- **Marque :** `Fireflies` garde `hold` et `count`, et 4 lucioles par ennemi. Les boules deviennent la pièce `firefly` : 2 posées sur l'ennemi, 2 qui tournent. Avant le chargement des pièces, les boules actuelles restent.

- [ ] Tests : la goutte part à l'opposé de la cible par rapport à `center`, aussi quand Kagami copie ; 60 lucioles au plus à 40 cibles ; la lumière est revenue à 2,5 s ; les tests actuels des lucioles passent toujours. Échec attendu.
- [ ] Coder, puis `npx vitest run hotaru young-dragons budget signatures spells` : tout passe. Commit.

### Tâche 6 : comparer aux films

- [ ] `npm run spells -- tatsuko tsubame sabi hotaru`, chaque planche à côté du film. Corriger jusqu'à retrouver la même matière, les mêmes couleurs et le même ordre.
- [ ] `npm run typecheck` : aucune erreur.
- [ ] Montrer les quatre planches au propriétaire et attendre son accord.
- [ ] Essai sur iPhone avec les quatre pouvoirs : 60 images par seconde, netteté stable. Si cela baisse, réduire d'abord les lucioles de 60 à 40.

La demande de fusion attend les quatre derniers dragons et l'accord de Kévin.

## Écart connu avec les films

Dans le jeu, une réaction teinte l'ennemi entier. La rouille de Sabi brunira donc aussi un peu le tissu rouge, alors que le film ne touche que le métal.

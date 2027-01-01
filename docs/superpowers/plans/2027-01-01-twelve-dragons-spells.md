# Attaques et pouvoirs des 12 derniers dragons : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**État : lot 1 validé le 1er janvier 2027, lots 2 et 3 le 2 janvier.**

**But :** donner à chacun des 12 dragons une attaque et un pouvoir faits pour lui, validés en film puis dans le jeu.

**Architecture :** un film Blender par dragon, puis le code. Chaque dragon garde son fichier dans `packages/client/src/scene/casts/`, avec les mêmes fonctions exportées. Les effets qui durent ont chacun leur petite classe, qui lit l'état du combat à chaque image.

**Outils :** Blender 5.3 (films et pièces), TypeScript, three.js 0.188, Vitest.

**Spec :** [2027-01-01-twelve-dragons-spells-design.md](../specs/2027-01-01-twelve-dragons-spells-design.md)

## Ce que ce plan couvre

Il détaille les trois lots, du film au jeu. Les 12 films sont validés. Les lots se suivent : chacun part du `main` qui contient le précédent.

| Lot | Dragons | Branche |
| --- | --- | --- |
| 1 | Kinoko, Kiba, Mamori, Suzaku | `feat/twelve-dragon-spells-1` |
| 2 | Iai, Taiko, Mogura, Kumo | `feat/twelve-dragon-spells-2` |
| 3 | Renge, Goshiki, Kogane, Toki | `feat/twelve-dragon-spells-3` |

Le code attend que les formes soient dans `main`.

## Ce qui change entre les films et le jeu

| Dragon | Dans le film | Dans le jeu |
| --- | --- | --- |
| Toki | L'aiguille quitte le cadran, qui reste vide | Une aiguille part du cadran, mais celle du cadran reste dessinée : le modèle est d'un seul bloc |
| Toki | Le soldat devient laiton, avec un chapeau bleu nuit | Une seule teinte laiton pour tout le corps |
| Toki | 13 cailloux suspendus par ennemi | Pareil : ils forment une seule pièce par ennemi |
| Taiko | Cinq virgules à chaque fois | Un coup qui ne touche personne ne peint pas de virgule |
| Kogane | Une pièce par énergie | 100 pièces au plus à l'écran, dégâts inchangés |
| Mogura | Un trou profond | Un trou dessiné en relief, moins profond |
| Iai | Les ennemis s'ouvrent en deux | Pareil, sauf si l'iPhone ralentit : ouverture et cicatrice seulement |

## Contraintes globales

- Rien n'est codé pour un dragon avant que le propriétaire ait validé son film. Le retour d'un agent ne vaut jamais validation.
- `packages/sim`, `packages/server`, `strikes.ts`, `glows.ts` et les sons ne changent pas. Aucune dépendance, aucun commentaire dans le code.
- Attaque : impact en 0,25 s au plus. Pouvoir : 2,5 s au plus, sauf Roulement (3 s) et les effets qui durent.
- Aucun rond, anneau ou cadran au sol. Aucun tour complet du dragon. Chemin et ennemis toujours visibles.
- Couleurs mates, prises sur le dragon.
- Plafonds de `test/budget.test.ts` inchangés, avec 40 cibles. Attaque : 40 particules, 24 rubans, 24 cristaux, 5 anneaux, 6 coulées, 16 pièces. Pouvoir : 400, 130, 200, 40, 40, 160.
- `pieces.glb` : 600 Ko au plus pour les lots 1 et 2, 650 Ko pour le lot 3. Chaque nouvelle pièce : 400 triangles au plus. Le fichier se charge en arrière-plan.
- Fichiers à signaler à Kévin dans la pull request : `scene/tricks.ts`, `scene/webs.ts`, `scene/enemies.ts`, `scene/hunters.ts`, `game.ts`. On y branche seulement l'affichage.
- Tests : uniquement ceux nommés ici, avec `--maxWorkers=1`. La pull request dit que la suite complète n'a pas été lancée.
- Blender en arrière-plan, `-t 4`, deux à la fois au plus.

## Points à surveiller

- La protection de Mamori dure plus longtemps avec une âme, ou est relancée avant la fin : les talismans restent jusqu'au bout et ne noircissent que dans la dernière seconde (tâche 4).
- Un dragon arrive, part ou change de case pendant la protection : ses talismans suivent, aucun ne reste en l'air (tâche 4).
- Un ennemi qui porte des spores sort de l'écran, guérit ou meurt : ses champignons partent avec lui (tâche 3).
- Kagami copie une attaque : elle part de la bouche de Kagami, sans dessiner une queue ou un chapeau qui n'existe pas (tâches 3 à 6 et 9 à 18).
- `pieces.glb` n'est pas encore chargé : l'effet se joue sans la pièce et rien ne plante (tâches 2 à 4, 8 et 14).
- Le jeu passe en vitesse 2 pendant un effet long : il suit la règle, pas un minuteur (tâches 8, 10 et 17).
- Un ennemi arrêté meurt, ou le combat recommence : son filet ou son aiguille part avec lui (tâche 8).

---

### Tâche 1 : les films du lot 1

**Fichiers :** dans `docs/superpowers/films/` du dossier principal, hors du dépôt : `kit.py`, `montage.mjs`, `BRIEF.md`, puis `kinoko.py`, `kiba.py`, `mamori.py`, `suzaku.py`.

**Consomme :** `Studio(dragon, wide, name)` et `film(draw, seconds, label, fps=15)` de `kit.py`.
**Produit :** `<dragon>.gif` et `<dragon>.png` pour chacun, et la liste des pièces à sculpter.

- [x] Studio : `MODELS` (`kit.py`) et le chemin de `sharp` (`montage.mjs`) visent une ancienne session. Les faire viser ce dossier de travail, et corriger le dossier donné dans `BRIEF.md`. Contrôle : 12 images rapides de Kiba sortent avec son nouveau modèle.
- [x] Un agent Opus par film, deux films à la fois. Chacun reçoit `BRIEF.md`, `SHAPES.md`, la ligne de son dragon dans la spec, ses ressemblances à éviter et la règle exacte de son pouvoir. Il n'écrit que ses propres fichiers.
- [x] Mamori et Kinoko filment aussi l'effet qui dure : talismans à l'épaule puis en cendre, champignons sur l'ennemi puis explosion. Suzaku filme aussi le sanctuaire relevé.
- [x] Relire chaque planche avant de la montrer : l'idée se reconnaît sur une seule image, sans légende, et respecte les contraintes.
- [x] Envoyer chaque film dès qu'il est prêt. Attendre la validation de chacun et la noter dans `VALIDATED.md`.

### Tâche 2 : les pièces du lot 1

**Fichiers :** `scripts/pieces.py`, `packages/client/public/effects/pieces.glb`, `packages/client/src/scene/pieces.ts` ; test `pieces`.

**Produit :** trois noms de plus dans `pieceShapes` : `fang` (croc d'ivoire courbe, pointe en bas), `talisman` (papier plié, encre rouge) et `plume` (plume entière avec son œil). Le champignon existe déjà (`toadstool`).

- [ ] Branche `feat/twelve-dragon-spells-1` depuis le dernier `main`.
- [ ] Test d'abord : passer le plafond du fichier à `600 * 1024` et ajouter les trois noms. Échec attendu : les pièces manquent dans le fichier.
- [ ] Sculpter les trois pièces, régénérer le fichier, et vérifier que les 38 pièces existantes n'ont pas changé.
- [ ] `npx vitest run packages/client/test/pieces.test.ts --maxWorkers=1` : tout passe. Commit.

Le chargement ne bloque rien : `game.ts` lance `effects.load()` sans l'attendre, et un échec laisse jouer les effets sans pièces. Le premier écran ne ralentit donc pas.

### Tâche 3 : Kinoko

**Fichiers :** `casts/kinoko.ts`, nouveau `scene/caps.ts`, `scene/enemies.ts` ; test `test/kinoko.test.ts`. `burstSpores(effects, at)` garde sa signature : `tricks.ts` l'appelle.

**Produit :** `class Caps` sur le modèle de `Fireflies` : `object`, `dress(shape)`, `hold(enemy: Pick<Enemy, 'id' | 'spores'>, above, width, time)`, `count()`. Trois champignons au plus par ennemi. `EnemyCrowd` l'appelle à côté de `fireflies`.

- [ ] Tests, échec attendu :
  - attaque : la bouffée touche en 0,25 s au plus, et part de `from` ;
  - Sporée : au moins un champignon par ennemi à 1, 5 et 40 cibles, d'autres sur le sol, tout est fini à 2,5 s ;
  - aucun appel à `rings.burst`, y compris dans `burstSpores` ;
  - `Caps` : 0 champignon si `spores` est `null`, 2 ou 3 sinon, et ils rapetissent quand `spores.left` passe sous 10 ;
  - animations réduites : les champignons restent, sans balancement.
- [ ] Coder, puis `npx vitest run` sur `kinoko`, `young-dragons`, `budget`, `signatures`, `spells`, `wild-spells`. Commit.

### Tâche 4 : Mamori

**Fichiers :** `casts/mamori.ts`, nouveau `scene/charms.ts`, `game.ts` ; test `test/mamori.test.ts`.

**Produit :** `class Charms` : `object`, `dress(shape)`, `update(battle: Battle, views: ReadonlyMap<Fighter, DragonView>, elapsed: number, time: number)`. Trois talismans par dragon, reliés par un cordon rouge, tant que `battle.shelter > 0`. `game.ts` l'ajoute à la scène, l'habille dans `onPieces` et l'appelle après `ward.update`.

- [ ] Tests, échec attendu :
  - attaque : trois talismans collés à la cible en 0,25 s au plus ;
  - Protection : un talisman part vers chaque dragon, tout est fini à 2,5 s ;
  - `Charms` : rien à `shelter` 0, trois par dragon à 160, encore trois à 240 ;
  - ils noircissent à partir de 20 ticks et pas avant, et redeviennent clairs si `shelter` remonte ;
  - un dragon retiré de `views` perd ses talismans à l'image suivante, et un dragon déplacé les garde à son épaule ;
  - avant `dress`, rien ne s'affiche et rien ne plante ;
  - animations réduites : ils sont immobiles mais visibles.
- [ ] Coder, puis `npx vitest run` sur `mamori`, `budget`, `signatures`, `spells`, `wild-spells`. Commit.

La protection passive de Mamori sur ses voisins n'est pas montrée : la spec ne la demande pas.

### Tâche 5 : Kiba

**Fichiers :** `casts/kiba.ts` ; test `test/kiba.test.ts`.

- [ ] Tests, échec attendu :
  - attaque : deux pièces `fang`, de part et d'autre de la cible, croisées en 0,25 s au plus ;
  - Morsure : deux `fang` sur un seul ennemi, même avec 40 ennemis à portée, et rien sans cible ;
  - ennemi volant : les crocs se ferment à sa hauteur, la terre se soulève au sol ;
  - animations réduites : les crocs restent visibles, sans tremblement ; tout est fini à 2,5 s.
- [ ] Coder, puis `npx vitest run` sur `kiba`, `budget`, `signatures`, `spells`. Commit.

### Tâche 6 : Suzaku

**Fichiers :** `casts/suzaku.ts`, `relight` dans `scene/tricks.ts` ; test `test/suzaku.test.ts`. `relight(effects, shrine)` garde sa signature.

- [ ] Tests, échec attendu :
  - attaque : une `plume` part de `from` et touche en 0,25 s au plus ;
  - Flambée : une `plume` par ennemi à 1, 5 et 40 cibles, une seule sur le sanctuaire, 160 pièces au plus, tout est fini à 2,5 s ;
  - `relight` : les plumes sont des deux côtés du sanctuaire, aucun `rings.burst`, tout est fini à 2,5 s ;
  - animations réduites : les plumes sont posées, sans vol.
- [ ] Coder, puis `npx vitest run` sur `suzaku`, `budget`, `signatures`, `spells`, `wild-spells`. Commit.

### Tâche 7 : valider le lot 1 dans le jeu

- [ ] `npm run spells -- kinoko kiba mamori suzaku`, chaque planche à côté de son film. Corriger jusqu'à retrouver la même matière et le même rythme.
- [ ] Dans le jeu compilé : Protection de bout en bout, une mort par spores, le sanctuaire relevé, et Kagami qui copie chacune des quatre attaques.
- [ ] `npm run typecheck` et `npm run build` : aucune erreur.
- [ ] Une relecture de toute la branche par un agent Opus.
- [ ] Montrer les quatre dragons au propriétaire et attendre son accord.
- [ ] Essai sur iPhone avec les quatre pouvoirs : 60 images par seconde, netteté stable.
- [ ] Pull request. Elle attend l'accord de Kévin.

### Tâche 8 : lot 2, les films et les outils communs

Films d'Iai, Taiko, Mogura et Kumo validés le 1er janvier 2027.

**Fichiers :** `scripts/pieces.py`, `pieces.glb`, `scene/pieces.ts`, `scene/streams.ts`, `scene/ribbons.ts`, nouveau `scene/holds.ts`, `scene/enemies.ts`, `game.ts` ; tests `pieces`, `streams`, nouveau `test/holds.test.ts`.

**Produit :**

- deux pièces : `net` (toile refermée sur un corps, ouverte en bas) et `worm` (ver de terre) ;
- quatre matières dans `streams.ts` : `steel` (trait d'Iai), `lacquer` (laque rouge qui s'écaille en fin de vie), `ridge` (bourrelet de terre) et `pit` (trou ombré au bord irrégulier) ; une matière `lacquer` dans `ribbons.ts` ;
- `Shot` et `Cast` gagnent `copied?: true`, rempli par `game.ts` quand Kagami joue l'attaque ou le pouvoir d'un autre (à sauter si le lot 1 l'a déjà ajouté) ;
- `class Holds` : `object`, `dress(geometries: ReadonlyMap<string, THREE.BufferGeometry>)`, `seize(id: number, kind: 'net')`, `hold(enemy: Pick<Enemy, 'id' | 'stunTicks'>, body: THREE.Matrix4, width: number, elapsed: number)`, `has(id: number): boolean`, `commit(alive: ReadonlySet<number>)`, `clear()`. Elle montre une pièce sur un ennemi arrêté tant que `stunTicks > 0`, puis la fait tomber en 0,4 s. `EnemyCrowd` l'appelle à côté de `fireflies` et expose `seize(id, kind)` à `game.ts`.

- [ ] Branche `feat/twelve-dragon-spells-2` depuis le dernier `main`, une fois le lot 1 fusionné.
- [ ] Tests, échec attendu :
  - `pieces` : les deux noms sont dans le fichier, 600 Ko au plus ;
  - `streams` : chaque nouvelle matière suit un chemin à deux virages sans trou ;
  - `Holds` : rien si `stunTicks` vaut 0 au moment de `seize` (ennemi insensible), une pièce par ennemi sinon, encore là à 30 comme à 80 ticks ;
  - la pièce tombe quand l'arrêt finit ou quand l'ennemi meurt, et `clear()` enlève tout ;
  - la pièce est plus grande sur un géant (`width` 2,3) ;
  - avant `dress`, rien ne s'affiche et rien ne plante.
- [ ] Coder, puis `npx vitest run` sur `pieces`, `streams`, `holds`, `crowd`. Commit.

### Tâche 9 : Iai

**Fichiers :** `casts/iai.ts`, `scene/enemies.ts`, `scene/hunters.ts`, `game.ts` ; test `test/iai.test.ts`.

**Produit :** `EnemyCrowd.cleave(ids: readonly number[], way: THREE.Vector3, wait: number)`. Les deux moitiés du corps s'écartent, puis se referment en 0,5 s. L'écart passe par un seul attribut de plus, `cleft` (vec4 : direction x, direction z, hauteur de coupe, écart).

- [ ] Tests, échec attendu :
  - attaque : un seul trait, il touche en 0,25 s au plus ;
  - Dégainé : un seul `streams.run('steel', …)` par tronçon de route à portée, sur le chemin de `roadPath`, virages compris ; l'ouverture part à 1,1 s et tout est fini à 2,5 s ;
  - ennemi volant : sa coupe est à sa hauteur, à part du trait de la route ;
  - `cleave` : l'écart vaut 0 avant `wait`, il est positif ensuite, et revient exactement à 0 ;
  - le corps d'un ennemi garde 16 attributs au plus, limite des téléphones ;
  - animations réduites : le trait reste, les corps ne se séparent pas.
- [ ] Coder, puis `npx vitest run` sur `iai`, `crowd`, `reactions`, `joints`, `budget`, `signatures`, `spells`. Commit.

Si la coupe en deux ralentit l'iPhone à la tâche 13, on retire `cleave` et on garde l'ouverture et la cicatrice. Le propriétaire l'a accepté avec le film.

### Tâche 10 : Taiko

**Fichiers :** `casts/taiko.ts`, `game.ts` ; test `test/taiko.test.ts`, et `wild-spells`.

**Produit :** `beat(effects, center, radius, points, roll?: { left: number; seconds: number })`. Avec `roll`, le coup peint la virgule numéro `4 - left` (modulo 5) et la garde `seconds`. Sans `roll`, c'est le tambour des alliés : une virgule seule, finie en 0,7 s. `game.ts` note le `rolling` de Taiko avant chaque pas. Un coup appartient au Roulement si ce nombre était positif et si le nouveau est un multiple de 12 : `left = rolling / 12`, `seconds = rolling × 0,05 / vitesse + 0,5`.

- [ ] Tests, échec attendu :
  - attaque : trois coups de pinceau de plus en plus larges, impact en 0,25 s au plus ;
  - Roulement : cinq virgules différentes, qui s'effacent ensemble après le dernier coup, en vitesse 1 comme en vitesse 2 ;
  - le cinquième coup (`left` 0) n'est pas pris pour un tambour d'allié ;
  - aucun `rings.burst` ni `ribbons.orbit` ;
  - animations réduites : les virgules restent, sans gouttes qui volent.
- [ ] Coder, puis `npx vitest run` sur `taiko`, `game`, `budget`, `signatures`, `spells`, `wild-spells`. Commit.

Le jeu n'annonce un coup que s'il touche quelqu'un. Sans ennemi à portée, il n'y a donc pas de virgule pour ce coup.

### Tâche 11 : Mogura

**Fichiers :** `casts/mogura.ts`, `swallow` dans `scene/tricks.ts`, `scene/enemies.ts`, `scene/reactions.ts` ; test `test/mogura.test.ts`, et `reactions`, `wild-spells`. `swallow(effects, from, to)` et `openGround(effects, at, size, span)` gardent leur signature.

**Produit :** les ennemis repoussés par Gouffre ressortent du sol à leur nouvelle place, par le même chemin que l'avalement (`emerge`). `follow` le déclenche sur l'événement `power` de Mogura, pour chaque cible qui a reculé d'au moins `JUMP`. La réaction `toss` du pouvoir disparaît.

- [ ] Tests, échec attendu :
  - attaque : un `ridge` part de `from` et crève sous la cible en 0,25 s au plus ;
  - Gouffre : un `pit` sur la route, des `ridge` vers les nouvelles places, 12 bourrelets au plus à 40 ennemis, tout est fini à 2,5 s ;
  - un ennemi repoussé attend sous terre puis ressort, sans glisser le long du chemin ; un ennemi qui n'a pas reculé ne bouge pas ;
  - `swallow` : un trou au départ, un autre à la sortie, un `ridge` entre les deux, fini en 1,5 s ;
  - vers de terre : trois au plus par pouvoir, un par avalement, aucun sur l'attaque ;
  - animations réduites : trous et bourrelets restent, sans mottes qui volent.
- [ ] Coder, puis `npx vitest run` sur `mogura`, `reactions`, `crowd`, `budget`, `signatures`, `spells`, `wild-spells`. Commit.

### Tâche 12 : Kumo

**Fichiers :** `casts/kumo.ts`, `scene/webs.ts`, `impacts.snare` dans `scene/tricks.ts`, `game.ts` ; test `test/kumo.test.ts`, et `wild-spells`.

**Consomme :** `EnemyCrowd.seize(id, 'net')` de la tâche 8.
**Produit :** `Webs.update(battle, time, rise, way: (hex: Hex) => number)`, où `way` donne la direction de la route sur la case. `closeWeb(effects, at)` garde sa signature et ne montre plus que la toile du sol qui s'arrache ; c'est `Holds` qui montre le filet.

- [ ] Tests, échec attendu :
  - attaque : le fil touche en 0,25 s au plus, puis des bandes de soie serrent la cible ;
  - Nid : le fil passe d'une case à l'autre dans l'ordre de la route, six toiles, tout est fini à 2,5 s ;
  - les toiles ont leurs attaches aux deux bords de la route, aussi dans un virage ;
  - un ennemi pris porte un `net` tant qu'il est arrêté, et une âme qui allonge l'arrêt allonge le filet ;
  - aucun `rings.burst` ni `ribbons.orbit` ;
  - animations réduites : toiles et filet restent, sans tremblement.
- [ ] Coder, puis `npx vitest run` sur `kumo`, `holds`, `budget`, `signatures`, `spells`, `wild-spells`. Commit.

### Tâche 13 : valider le lot 2 dans le jeu

- [ ] Comme à la tâche 7, avec `npm run spells -- iai taiko mogura kumo`.
- [ ] Dans le jeu compilé : Dégainé dans un virage avec un ennemi volant, Roulement en vitesse 1 et 2, un avalement, Gouffre, un géant pris dans une toile, et Kagami qui copie les quatre attaques.

### Tâche 14 : lot 3, les films et les outils communs

Films de Renge, Kogane, Goshiki validés le 1er janvier 2027, et de Toki le 2.

**Fichiers :** `scripts/pieces.py`, `pieces.glb`, `scene/pieces.ts`, `scene/streams.ts`, `scene/holds.ts` ; tests `pieces`, `streams`, `holds`.

**Produit :**

- neuf pièces : `petal`, `koban`, `coin`, `clockhand`, `gear`, `rubble` (13 cailloux suspendus, en une seule pièce), `ember` (flamme de Goshiki), `bolt` et `drop` ;
- `PieceStyle.tilt?: { from: number; to: number }` : la pièce pivote sur sa base pendant `rise`, pour un pétale qui s'ouvre, une pièce qui se couche ou une aiguille plantée de biais ;
- `gear` tourne sur son axe avec `sway`, comme `scythe` ;
- une matière `footprint` dans `streams.ts` ;
- `Holds.seize` accepte aussi `'clockhand'`, qui montre l'aiguille et `rubble` ensemble.

- [ ] Branche `feat/twelve-dragon-spells-3` depuis le dernier `main`, une fois le lot 2 fusionné.
- [ ] Tests, échec attendu :
  - `pieces` : plafond du fichier à `650 * 1024`, les neuf noms présents, 400 triangles au plus chacun ;
  - `tilt` : l'angle vaut `from` au début et `to` après `rise`, et `to` tout de suite avec les animations réduites ;
  - sans `tilt`, les pièces existantes sont dessinées comme avant ;
  - `Holds` : 40 ennemis portent chacun 13 cailloux, immobiles jusqu'à la fin de l'arrêt.
- [ ] Coder, puis `npx vitest run` sur `pieces`, `streams`, `holds`. Commit.

### Tâche 15 : Renge

**Fichiers :** `casts/renge.ts` ; test `test/renge.test.ts`.

- [ ] Tests, échec attendu :
  - attaque : un bouton fermé sur la cible en 0,25 s au plus, puis ouvert, 16 pièces au plus ;
  - Éveil : une fleur par allié à 1, 5 et 12 alliés, 9 pétales ou moins chacune, 160 pièces au plus, tout est fini à 2,5 s ;
  - deux alliés voisins ont des fleurs plus petites, qui ne se touchent pas ;
  - au-delà de cinq alliés, moins de grains de pollen par allié ;
  - aucun `rings.burst` ;
  - animations réduites : les fleurs sont ouvertes, sans pollen qui monte.
- [ ] Coder, puis `npx vitest run` sur `renge`, `budget`, `signatures`, `spells`. Commit.

Le pollen monte en grains autour du dragon, et ne colore pas son corps. Le propriétaire l'a accepté avec le film.

### Tâche 16 : Kogane

**Fichiers :** `casts/kogane.ts` ; test `test/kogane.test.ts`, et `wild-spells`.

**Produit :** `MOST_COINS` passe de 40 à 100, moitié `koban`, moitié `coin`.

- [ ] Tests, échec attendu :
  - attaque : une poignée de pièces, impact en 0,25 s au plus, 16 pièces au plus ;
  - Pluie d'or : 10 énergies donnent 10 pièces, 100 en donnent 100, 200 en donnent 100 ;
  - chaque pièce tombe près d'un ennemi ; s'il n'en reste qu'un ou deux, elles s'étalent sur la route autour d'eux, au moins à 0,3 l'une de l'autre en moyenne ;
  - les pièces se couchent et restent un instant, tout est fini à 2,5 s ;
  - animations réduites : les pièces sont posées, sans chute.
- [ ] Coder, puis `npx vitest run` sur `kogane`, `budget`, `signatures`, `spells`, `wild-spells`. Commit.

### Tâche 17 : Toki

**Fichiers :** `casts/toki.ts`, `rewind` dans `scene/tricks.ts`, `scene/enemies.ts`, `game.ts` ; test `test/toki.test.ts`, et `wild-spells`. `rewind(effects, center, from, to)` garde sa signature. `dial`, `hand` et `motes` disparaissent.

**Consomme :** `EnemyCrowd.seize(id, 'clockhand')` de la tâche 14. `game.ts` l'appelle à la place de `ice` pour le pouvoir de Toki seulement ; les autres arrêts gardent leur teinte de glace.

- [ ] Tests, échec attendu :
  - attaque : une `clockhand` part de l'horloge, touche en 0,25 s au plus et revient à l'horloge ;
  - Temps figé : une aiguille vole vers chaque ennemi à 1, 5 et 40 cibles ;
  - un ennemi cloué prend une teinte laiton, ne bouge plus du tout, et le reste 4 s à 80 ticks, 2 s à 40 ;
  - quand le temps repart, l'aiguille et les cailloux tombent, et la teinte s'en va ;
  - un ennemi gelé par un autre dragon garde sa teinte de glace ;
  - `rewind` : six `gear` au-dessus du sol, des traces de pas entre `from` et `to`, aucun `rings.burst`, fini en 1,3 s ;
  - animations réduites : aiguilles et teinte restent, les engrenages ne tournent pas.
- [ ] Coder, puis `npx vitest run` sur `toki`, `holds`, `crowd`, `game`, `budget`, `signatures`, `spells`, `wild-spells`. Commit.

### Tâche 18 : Goshiki

**Fichiers :** `casts/goshiki.ts` ; test `test/goshiki.test.ts`, et `wild-spells`, `mythic-dragons`. `breaths` reste exporté dans le même ordre : feu, glace, foudre, venin, vent.

- [ ] Tests, échec attendu :
  - chaque souffle part de la queue de son élément et touche en 0,22 s ; avec `copied`, il part de `from` ;
  - foudre : elle rebondit sur deux autres ennemis ; venin : une goutte ; vent : une volute ;
  - deux souffles mêlés restent dans le budget d'une attaque ;
  - Arc-en-ciel : cinq brins suivent la route au-dessus du sol, virages compris, et éclatent depuis le milieu ;
  - chaque ennemi reçoit les cinq matières à 1, 5 et 40 cibles, 160 pièces et 400 particules au plus, tout est fini à 2,5 s ;
  - aucun `rings.burst` ni `ribbons.orbit` ;
  - animations réduites : la corde reste, sans matières qui retombent.
- [ ] Coder, puis `npx vitest run` sur `goshiki`, `budget`, `signatures`, `spells`, `wild-spells`, `mythic-dragons`. Commit.

La glace utilise les cristaux du jeu et le vent son ruban `curl` : pas de pièce nouvelle pour eux.

### Tâche 19 : valider le lot 3 dans le jeu

- [ ] Comme à la tâche 7, avec `npm run spells -- renge kogane toki goshiki`.
- [ ] Dans le jeu compilé : Éveil avec dix dragons, Pluie d'or avec plus de 100 énergies, Temps figé sur 40 ennemis et un boss, un retour en arrière, les cinq souffles, et Kagami qui copie les quatre attaques.
- [ ] Vérifier que plus aucun des 12 dragons n'utilise d'anneau au sol.

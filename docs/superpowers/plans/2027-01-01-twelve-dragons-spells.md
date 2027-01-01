# Attaques et pouvoirs des 12 derniers dragons : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**État : validé le 1er janvier 2027.**

**But :** donner à chacun des 12 dragons une attaque et un pouvoir faits pour lui, validés en film puis dans le jeu.

**Architecture :** un film Blender par dragon, puis le code. Chaque dragon garde son fichier dans `packages/client/src/scene/casts/`, avec les mêmes fonctions exportées. Les effets qui durent ont chacun leur petite classe, qui lit l'état du combat à chaque image.

**Outils :** Blender 5.3 (films et pièces), TypeScript, three.js 0.188, Vitest.

**Spec :** [2027-01-01-twelve-dragons-spells-design.md](../specs/2027-01-01-twelve-dragons-spells-design.md)

## Ce que ce plan couvre

Il détaille le lot 1 du film au jeu. Pour les lots 2 et 3, il fixe les films et l'ordre. Leurs tâches de code s'ajouteront ici une fois les films validés, et seront soumises à validation avant d'être commencées : c'est le film qui dit quelles pièces il faut.

| Lot | Dragons | Branche |
| --- | --- | --- |
| 1 | Kinoko, Kiba, Mamori, Suzaku | `feat/twelve-dragon-spells-1` |
| 2 | Iai, Taiko, Mogura, Kumo | `feat/twelve-dragon-spells-2` |
| 3 | Renge, Goshiki, Kogane, Toki | `feat/twelve-dragon-spells-3` |

Les films peuvent commencer tout de suite : ils ne touchent pas au dépôt. Le code attend que les formes soient dans `main`.

## Contraintes globales

- Rien n'est codé pour un dragon avant que le propriétaire ait validé son film. Le retour d'un agent ne vaut jamais validation.
- `packages/sim`, `packages/server`, `strikes.ts`, `glows.ts` et les sons ne changent pas. Aucune dépendance, aucun commentaire dans le code.
- Attaque : impact en 0,25 s au plus. Pouvoir : 2,5 s au plus, sauf Roulement (3 s) et les effets qui durent.
- Aucun rond, anneau ou cadran au sol. Aucun tour complet du dragon. Chemin et ennemis toujours visibles.
- Couleurs mates, prises sur le dragon.
- Plafonds de `test/budget.test.ts` inchangés, avec 40 cibles. Attaque : 40 particules, 24 rubans, 24 cristaux, 5 anneaux, 6 coulées, 16 pièces. Pouvoir : 400, 130, 200, 40, 40, 160.
- `pieces.glb` : 600 Ko au plus. Chaque nouvelle pièce : 400 triangles au plus.
- Fichiers à signaler à Kévin dans la pull request : `scene/tricks.ts`, `scene/webs.ts`, `scene/enemies.ts`, `game.ts`. On y branche seulement l'affichage.
- Tests : uniquement ceux nommés ici, avec `--maxWorkers=1`. La pull request dit que la suite complète n'a pas été lancée.
- Blender en arrière-plan, `-t 4`, deux à la fois au plus.

## Points à surveiller

- La protection de Mamori dure plus longtemps avec une âme, ou est relancée avant la fin : les talismans restent jusqu'au bout et ne noircissent que dans la dernière seconde (tâche 4).
- Un dragon arrive, part ou change de case pendant la protection : ses talismans suivent, aucun ne reste en l'air (tâche 4).
- Un ennemi qui porte des spores sort de l'écran, guérit ou meurt : ses champignons partent avec lui (tâche 3).
- Kagami copie une attaque : elle part de la bouche de Kagami, sans dessiner une queue ou un chapeau qui n'existe pas (tâches 3 à 6).
- `pieces.glb` n'est pas encore chargé : l'effet se joue sans la pièce et rien ne plante (tâches 2 à 4).

---

### Tâche 1 : les films du lot 1

**Fichiers :** dans `docs/superpowers/films/` du dossier principal, hors du dépôt : `kit.py`, `montage.mjs`, `BRIEF.md`, puis `kinoko.py`, `kiba.py`, `mamori.py`, `suzaku.py`.

**Consomme :** `Studio(dragon, wide, name)` et `film(draw, seconds, label, fps=15)` de `kit.py`.
**Produit :** `<dragon>.gif` et `<dragon>.png` pour chacun, et la liste des pièces à sculpter.

- [ ] Studio : `MODELS` (`kit.py`) et le chemin de `sharp` (`montage.mjs`) visent une ancienne session. Les faire viser ce dossier de travail, et corriger le dossier donné dans `BRIEF.md`. Contrôle : 12 images rapides de Kiba sortent avec son nouveau modèle.
- [ ] Un agent Opus par film, deux films à la fois. Chacun reçoit `BRIEF.md`, `SHAPES.md`, la ligne de son dragon dans la spec, ses ressemblances à éviter et la règle exacte de son pouvoir. Il n'écrit que ses propres fichiers.
- [ ] Mamori et Kinoko filment aussi l'effet qui dure : talismans à l'épaule puis en cendre, champignons sur l'ennemi puis explosion. Suzaku filme aussi le sanctuaire relevé.
- [ ] Relire chaque planche avant de la montrer : l'idée se reconnaît sur une seule image, sans légende, et respecte les contraintes.
- [ ] Envoyer chaque film dès qu'il est prêt. Attendre la validation de chacun et la noter dans `VALIDATED.md`.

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

### Tâche 8 : lot 2, Iai, Taiko, Mogura, Kumo

- [ ] Films comme à la tâche 1. Mogura filme aussi l'avalement, Taiko le tambour des alliés, Kumo la toile qui se referme.
- [ ] Après validation des films : ajouter ici les tâches de code et les faire valider. Aucune pièce nouvelle prévue.

### Tâche 9 : lot 3, Renge, Goshiki, Kogane, Toki

- [ ] Films comme à la tâche 1. Goshiki montre ses cinq souffles un par un. Toki filme aussi l'arrêt de 4 s et le retour en arrière.
- [ ] Après validation des films : ajouter ici les tâches de code et les faire valider. Pièces prévues : `koban` (pièce ovale), `coin` (pièce trouée), `clockhand` (aiguille) et `gear` (engrenage).

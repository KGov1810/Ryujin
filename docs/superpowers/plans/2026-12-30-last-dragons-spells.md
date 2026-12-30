# Attaques et pouvoirs de Kitsunebi, Ibuki, Kagami et Enishi : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Statut :** validé par le propriétaire le 30 décembre 2026.

**But :** remplacer les effets provisoires des quatre derniers nouveaux dragons par ceux des films validés le 30 décembre 2026, et refaire ce qui reste affiché en combat : feux follets, fils, corde du sanctuaire.

**Architecture :** comme pour les quatre premiers. Les réserves d'effets gagnent la matière qui manque, puis chaque dragon garde son fichier dans `scene/casts/`, avec les mêmes fonctions exportées.

**Spec :** `docs/superpowers/specs/2026-12-29-new-dragons-design.md`, partie « Les effets ». Les films font foi pour l'image : `kitsunebi.gif`, `ibuki.gif`, `kagami.gif`, `enishi.gif` et leurs scripts, dans `docs/superpowers/films/` du dossier principal.

## Contraintes globales

- Celles du premier plan, `2026-12-30-new-dragons-spells.md`, restent valables : branche `feat/new-dragon-spells`, impact en 0,25 s, pouvoir fini en 2,5 s, plafonds de `budget.test.ts`, couleurs mates, aucun cercle au sol, aucun commentaire dans le code, rien dans `packages/sim` ni dans les fichiers de Kévin.
- `pieces.glb` : 500 Ko au plus, 470 Ko aujourd'hui. Il reste donc la place de 3 pièces légères. La corde, ses papiers et les nœuds sont construits dans le code.
- Fichiers partagés, signalés dans la demande de fusion : `game.ts` (3 lignes : forme des feux follets, suie au passage d'un feu, papiers qui se soulèvent) et `scene/enemies.ts` (les nœuds d'Enishi).

## Ce que le jeu impose

- **Kitsunebi ne frappe pas un ennemi :** elle pose un feu follet sur le chemin, qui explose au premier ennemi. Le renard du film bondit donc vers la case, y reste, puis explose au contact.
- **Écho :** le miroir et le pouvoir copié partent ensemble. Le miroir est formé en 0,5 s et reste au-dessus de Kagami. Il ne prend pas la couleur du pouvoir copié, car l'effet ne sait pas lequel c'est.
- **Enishi :** l'aiguille coud la cible. Les fils entre ennemis sont ceux du jeu, et durent tant que le lien dure.

## Points à surveiller

- Écho juste après un grand pouvoir : le jeu dessine les deux, l'image reste lisible (tâche 4).
- Un ennemi lié meurt ou un ennemi volant est lié : le fil saute le mort et reste à la bonne hauteur (tâche 5).
- Barrière lancée deux fois, ou qui finit pendant un choc : la corde ne clignote pas et disparaît proprement (tâche 3).
- 18 feux follets et plus sur le chemin : ennemis et chemin toujours visibles, 60 images par seconde (tâche 2).
- Animations réduites : feux, corde, miroir et fils restent visibles, sans mouvement (tâches 2 à 5).

---

### Tâche 1 : la matière commune

**Fichiers :** `scripts/pieces.py`, `public/effects/pieces.glb`, `src/scene/{pieces,ribbons,reactions}.ts` ; tests `pieces`, `effects`, `reactions`.

**Produit :**
- Pièces `foxfire` (tête de renard en flamme douce), `needle` (aiguille d'or à chas), `pane` (éclat de miroir au bord doré), 300 triangles au plus chacune. `pane` culbute.
- `ribbons.cord(from, to, width, sag, span)` : fil de soie rouge torsadé, mat, qui pend de `sag` au milieu.
- `ribbons.curl(at, radius, turn, width, span)` : volute plate qui s'enroule, souffle jade pâle.
- Palettes mates `foxfire`, `silk` et `breath`. Réactions : `ibuki` attaque `toss`, `kagami` et `enishi` attaque `shake`.

- [ ] Tests d'abord : les 3 pièces existent et tiennent dans leur limite ; `pieces.glb` ≤ 500 Ko ; `cord` et `curl` s'affichent puis libèrent leur place. Échec attendu.
- [ ] Coder, régénérer `pieces.glb`, vérifier que les pièces existantes n'ont pas changé.
- [ ] `npx vitest run pieces effects reactions budget` : tout passe. Commit.

### Tâche 2 : Kitsunebi

**Fichiers :** `src/scene/casts/kitsunebi.ts`, `src/scene/foxfires.ts`, `src/game.ts` ; tests `test/kitsunebi.test.ts` et `young-dragons`. `burstFire`, `FLIGHT` et `STEP` restent exportés.

- **Feu de renard :** la flamme quitte une queue, prend la forme d'un renard et bondit jusqu'à la case.
- **Explosion :** flammes bleues douces et suie sur l'ennemi (réaction `char`), répartie de façon régulière sur le chapeau.
- **Procession :** `dim`, puis un renard bondit de case en case et laisse un feu à chacune, dans l'ordre du chemin.
- **Feux follets :** la pièce `foxfire` remplace les cônes bleus. Elle se couche et se redresse. Avant le chargement des pièces, les cônes restent.

- [ ] Tests : 10 feux allumés dans l'ordre, tout est fini à 2,5 s ; l'explosion part de la case ; 80 feux au plus ; les tests actuels des feux passent toujours. Échec attendu.
- [ ] Coder, puis `npx vitest run kitsunebi young-dragons budget signatures spells` : tout passe. Commit.

### Tâche 3 : Ibuki

**Fichiers :** `src/scene/casts/ibuki.ts`, `src/scene/ward.ts`, `src/game.ts` ; tests `test/ibuki.test.ts` et `fabled-dragons`. `mendShrine` et `parry` gardent leur signature.

- **Souffle en volutes :** deux ou trois `curl` s'enroulent autour de la cible, avec poussière et brins d'herbe. L'ennemi reste visible.
- **Barrière :** le souffle court jusqu'au sanctuaire, puis la corde se noue.
- **Corde sacrée :** `ward.ts` remplace le dôme par une grosse corde dorée torsadée, pendue devant le sanctuaire, avec 6 papiers blancs. `Ward.stir()` soulève les papiers quand un ennemi est arrêté.
- **Soin et arrêt :** `mendShrine` et `parry` prennent les mêmes volutes, sans soleil ni anneau.

- [ ] Tests : la corde n'est visible que pendant la barrière et s'efface à la fin ; `stir()` bouge les papiers, sauf en animations réduites ; le souffle arrive au sanctuaire ; tout est fini à 2,5 s. Échec attendu.
- [ ] Coder, puis `npx vitest run ibuki fabled-dragons budget signatures spells` : tout passe. Commit.

### Tâche 4 : Kagami

**Fichiers :** `src/scene/casts/kagami.ts` ; test `test/kagami.test.ts`.

- **Rayon brisé :** un rayon blanc et or, fin, part du miroir de son dos et se brise sur la cible en 8 `pane`.
- **Écho :** 18 `pane` montent et s'assemblent en miroir au-dessus de lui, les bords dorés forment les fentes, un reflet passe, puis tout éclate et retombe.

- [ ] Tests : le miroir est formé en 0,5 s et reste au-dessus de lui, à plus de 2 unités du sol ; les éclats retombent hors du chemin ; Écho et chacun des 27 autres pouvoirs lancés ensemble tiennent dans les réserves ; tout est fini à 2,5 s. Échec attendu.
- [ ] Coder, puis `npx vitest run kagami budget signatures spells` : tout passe. Commit.

### Tâche 5 : Enishi

**Fichiers :** `src/scene/casts/enishi.ts`, `src/scene/threads.ts`, `src/scene/enemies.ts` ; tests `test/enishi.test.ts` et `fabled-dragons`.

- **Aiguille :** une `needle` tirée d'un ruban traverse la cible en 0,2 s, avec son `cord`, et se plante derrière.
- **Destins :** 6 aiguilles se dressent autour d'elle, plongent, et cousent les ennemis de proche en proche. Les fils se tendent d'un coup, puis les aiguilles s'effacent. Pas de `dim`, comme dans le film.
- **Fils en combat :** `threads.ts` dessine une corde torsadée qui pend un peu, et se tend quand un coup se transmet (`rest > 0`). Un nœud à perle dorée sur chaque ennemi lié.

- [ ] Tests : l'aiguille touche en 0,25 s au plus ; à 40 cibles, les plafonds tiennent et chaque ennemi reçoit un fil ; un nœud par ennemi lié ; le fil pend au repos et se tend au choc ; les tests actuels des fils passent toujours. Échec attendu.
- [ ] Coder, puis `npx vitest run enishi fabled-dragons budget signatures spells crowd` : tout passe. Commit.

### Tâche 6 : comparer, relire, envoyer

- [ ] Planches des quatre à côté des films. Corriger jusqu'à retrouver la même matière, les mêmes couleurs et le même ordre. Les montrer au propriétaire et attendre son accord.
- [ ] `npm run typecheck` : aucune erreur.
- [ ] Relecture de toute la branche par un agent neuf. Corriger ce qui compte.
- [ ] Essai sur iPhone avec les huit dragons : 60 images par seconde, netteté stable.
- [ ] Prendre le dernier `main`, retirer la visionneuse temporaire, puis préparer la demande de fusion pour Kévin. Elle signale les fichiers partagés et dit que la suite complète n'a pas été lancée. Envoi avec l'accord du propriétaire, fusion avec celui de Kévin.

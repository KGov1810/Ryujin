# Les 12 derniers dragons, formes et portraits : plan

**État : validé le 1er janvier 2027.**

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** remplacer les formes provisoires des 12 derniers dragons par des modèles sculptés dans Blender, au niveau des 28 autres, et refaire leurs portraits.

**Architecture:** la boîte à outils `scripts/dragons/kit.py` existe déjà, avec un script par dragon. On ajoute 12 scripts et on complète la planche de validation : volumes en gris, et dragon en pleine attaque. Les 12 silhouettes sont validées ensemble en gris, puis les dragons sont finis par lots de quatre.

**Tech Stack:** Blender 5.3 en arrière-plan (Python, numpy), TypeScript, three.js, vitest, Playwright pour les planches.

**Spec:** [2027-01-01-twelve-dragons-design.md](../specs/2027-01-01-twelve-dragons-design.md)

**Hors de ce plan :** les attaques, les pouvoirs et la protection de Mamori.

## Global Constraints

- Par dragon : 15 000 triangles et 700 Ko au plus (modèle, texture et masque). Le premier téléchargement du jeu ne grossit pas.
- Un seul bloc : rien ne flotte. Aucune partie visible sous 0,03 unité.
- Petite tête, gueule fermée, petits yeux sombres cernés, cou en S, pattes solides. Une couleur sourde et un accent, sauf Goshiki.
- L'attribut de chaque dragon se lit depuis la caméra de combat (61°).
- Aucune dépendance de plus. `packages/sim`, `packages/server`, `strikes.ts`, `glows.ts`, `wild.ts`, `mythic.ts` et `props.ts` ne changent pas.
- Dans `scene/dragons.ts`, partagé avec Kévin : seulement les lignes de `sculptures`.
- Aucun commentaire dans le code. Commits en anglais, avec l'adresse sans réponse de GitHub : vérifier `git config user.email` avant le premier.
- Blender tourne en arrière-plan avec `-t 4`, et pas plus de deux à la fois. Ne jamais toucher à une fenêtre Blender ouverte par l'utilisateur.
- **Aucun modèle n'est mis dans un commit avant la validation de sa planche par l'utilisateur.**
- Tests des fichiers touchés seulement, lancés depuis `C:/` avec un C majuscule.

## Review Focus

- Chapeau, tambour, horloge ou sabre qui se tord pendant l'attaque : il doit garder l'air dur (tâche 1, rangée de l'attaque sur la planche ; recette, étape F).
- Tête cachée par le chapeau de Kinoko ou d'Iai en combat : les yeux et le museau restent visibles quand le dragon fait face à la caméra (tâche 1, vue de combat en gris).
- Pattes de Kumo perdues sur la version allégée : il en garde huit (tâche 4, test dans `far-models.test.ts`).
- Attaque qui part du vide : la bouche déclarée est sur la tête (`mouths.test.ts`, à chaque dragon).
- Dragon sombre perdu sur un sol sombre, pour Kiba, Kumo, Iai et Toki (tâche 6, essai dans le volcan et l'orage).

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `scripts/dragons/<dragon>.py` | À créer, un par dragon : sa forme et sa peinture |
| `scripts/models.ts` | Une ligne de réglages par dragon dans `shapes` |
| `packages/client/portraits.ts`, `scripts/portraits.ts` | Planche des volumes en gris, rangée de l'attaque, cadrage des portraits |
| `packages/client/src/scene/models.ts` | Les 12 noms dans `sculptedIds` |
| `packages/client/src/scene/dragons.ts` | Bouche et lumière, dans `sculptures` |
| `packages/client/public/models/`, `public/portraits/` | Les fichiers produits |
| `packages/client/public/models/SOURCES.md` | Origine et licence |
| `packages/client/test/far-models.test.ts` | Les huit pattes de Kumo |

---

### Task 1: Compléter la planche de validation (Sonnet)

**Files:**
- Modify: `packages/client/portraits.ts`, `scripts/portraits.ts`

**Interfaces:**
- Consumes : `standing`, `shooter`, `board`, `loaded` de `portraits.ts` ; `TILT` de `scene/camera.ts` ; `WINDUP` et `RELEASE` de `scene/strikes.ts` ; `aim`, `attack`, `unleash` et `update` de `DragonView`.
- Produces : `window.greys(...ids: DragonId[]): Promise<string>`, appelée par `node scripts/portraits.ts --greys <dragons…>`, qui écrit `docs/superpowers/captures/dragons/greys-<premier dragon>.png`. `--lineup` garde ses arguments et gagne une rangée.

- [ ] **Step 1: Préparer la branche.** Le dossier `.claude/worktrees/twelve-dragons` est déjà sur `feat/twelve-dragon-shapes`. Y reprendre `origin/main`, relancer le contrôle des branches en cours de `CLAUDE.md`, puis `npm ci`.
- [ ] **Step 2: Premier commit et envoi.** La spec et ce plan : `docs: design and plan the shapes of the last twelve dragons`. Envoyer la branche, puis donner à l'utilisateur le lien pour ouvrir la pull request en brouillon (`gh` n'est pas installé).
- [ ] **Step 3: Écrire `greys`.** Quatre dragons par ligne. Pour chacun, deux vues côte à côte à la même échelle : trois quarts (`[-1, 1.1]`, inclinaison 0,2) et combat (`[-1, 1.1]`, inclinaison `TILT`). Matière unique `MeshLambertMaterial` `#9a9ca3`, éclairée comme les autres vues, fond `#f2efe6`, nom dessous. `shoot` reçoit donc une matière au lieu de la couleur `flat`, et `shadows` lui passe sa `MeshBasicMaterial` actuelle.
- [ ] **Step 4: Ajouter la rangée de l'attaque à `lineup`.** L'image passe de 1600 × 1000 à 1600 × 1400. Les quatre cases du bas montrent le dragon de trois quarts, inclinaison 0,35 :
  1. repos ;
  2. élan : `aim(point, WINDUP)` puis `update(WINDUP, 0)` ;
  3. frappe : `attack(point)` puis `update(RELEASE, 0)` ;
  4. pouvoir : `unleash()` puis `update(0.3, 0)`.

  `point` est à 5 unités devant le dragon.
- [ ] **Step 5: Vérifier.** `node scripts/portraits.ts --greys sabi ibuki enishi tatsuko`, `--lineup sabi kurogane` et `--shadows`. Regarder les trois images : les poses de la dernière rangée sont bien différentes, et `shadows` n'a pas changé.
- [ ] **Step 6: Commit.** `feat: show dragons in grey and in the middle of an attack`

### Task 2: Les 12 volumes en gris

**Files:**
- Create: `scripts/dragons/<dragon>.py` pour les 12
- Modify: `scripts/models.ts`

**Interfaces:**
- Consumes : `kit.py` (`Tube`, `Frame`, `voxels`, `skin`, `blend`, `limb`, `ball`, `Sculpt`) et `make.py`, sans les modifier.
- Produces : `build() -> Sculpt` dans chaque script. Les lots 1 à 3 repartent de ces scripts.

- [ ] **Step 1: Ajouter les 12 lignes de `shapes`.** `turn: 0`, `depth: 1`, `detail: statue`, `marks: { stars: [], glow: [] }`, et la hauteur de la table « Décisions par dragon ». `head` prend le centre et le rayon de la tête du script.
- [ ] **Step 2: Sculpter les grands volumes.** Corps, tête, pattes, queue, ailes et attribut principal. Ni écailles ni poils, peinture unie. Suivre les tables « Les 12 formes » et « Ce qui change » de la spec. Un agent par dragon, avec le modèle indiqué dans la table.
- [ ] **Step 3: Convertir.** `blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/dragons/make.py -- <dragon> <dossier temporaire>`, puis `npm run models -- <dossier temporaire>/<dragon>.glb <dragon>`. Attendu : aucune erreur `Loose`.
- [ ] **Step 4: Faire la planche.** Ajouter provisoirement les 12 noms à `sculptedIds` et à `sculptures`, puis `node scripts/portraits.ts --greys` avec les 12. La regarder d'un œil sévère, corriger, recommencer. Comparer aussi avec `--shadows` pour repérer les silhouettes qui se confondent.
- [ ] **Step 5: Validation par l'utilisateur.** Envoyer la planche, avec une ligne par changement d'idée (Mamori, Suzaku, Taiko, Iai, Kogane, Mogura, Toki). Corriger les silhouettes refusées et les renvoyer. **Aucun détail n'est sculpté sur une silhouette non validée.**
- [ ] **Step 6: Ranger et enregistrer.** Retirer les 12 noms de `sculptedIds` et de `sculptures`, et sortir les fichiers gris de `public/models/`, car `models.test.ts` contrôle tout ce qui s'y trouve. Commit des scripts et de `shapes` : `feat: block out the last twelve dragons`.

---

## Décisions par dragon

| Dragon | Agent | Hauteur | Lueur | Lumière `stars`, `edge` | Voisin sur la planche |
| --- | --- | --- | --- | --- | --- |
| Kinoko | Opus | 2,1 | aucune | `#fff0c4`, `#ffb078` | Wakaba |
| Kiba | Sonnet | 2,3 | aucune | `#fff1d6`, `#e0808a` | Shikkoku |
| Mamori | Opus | 2,5 | grelot : `hue [38, 50]`, force 0,4 | `#fff3cf`, `#ffb39a` | Ibuki |
| Suzaku | Opus | 3 | œil des plumes et bout des ailes : `hue [25, 48]`, force 0,6 | `#ffe7a8`, `#ff8a4a` | Tsubame |
| Iai | Opus | 2,3 | aucune | `#ffffff`, `#c3cbe0` | Kurogane |
| Taiko | Opus | 2,4 | aucune | `#ffe9b0`, `#8fb4ff` | Inazuma |
| Mogura | Sonnet | 1,8 | aucune | `#ffe2c0`, `#d09a70` | Sabi |
| Kumo | Opus | 2 | yeux et motif de l'abdomen : `hue [0, 15]`, force 0,6 | `#e6dcff`, `#a98cff` | Dokunuma |
| Renge | Sonnet | 2,85 | cœur du lotus : `hue [42, 55]`, force 0,5 | `#ffe6ef`, `#ff9cc0` | Tatsuko |
| Goshiki | Opus | 2,7 | bouts des cinq queues, force 0,6 | `#ffffff`, `#d9c8ff` | Kitsunebi |
| Kogane | Opus | 2,2 | aucune | `#fff3b8`, `#ffcf5a` | Nichirin |
| Toki | Opus | 2,9 | aiguilles et heures : `hue [180, 200]`, force 0,7 | `#d8f8ff`, `#8fdcf4` | Enishi |

La saturation et la valeur de chaque lueur se règlent sur la peinture finale, pour ne prendre que la partie nommée.

Opus invente les formes difficiles. Sonnet prend les trois qui suivent de près un script existant : Kiba (`kitsunebi.py`), Mogura (`sabi.py`), Renge (`tatsuko.py` et `enishi.py`). On passe à Opus seulement si la planche n'est pas au niveau.

**Cotes à respecter**

| Dragon | Cote |
| --- | --- |
| Kinoko | Chapeau large de 1,3 au plus, bord avant en arrière des yeux |
| Kiba | Crocs longs de 0,4, épais de 0,05 à la pointe, collés au menton sur leur tiers haut |
| Kumo | Pattes épaisses de 0,07 au moins, pieds écartés de 0,45 au moins les uns des autres et larges de 0,2 au plus |
| Mogura | Pattes avant larges de 0,5, griffes de 0,35 |
| Taiko | Tambour large de 1, peau inclinée de 50° vers le haut, collé au poitrail sur tout son dos |
| Mamori | Talismans épais de 0,03, en rangées qui se recouvrent |
| Iai | Chapeau large de 1,1 derrière les cornes ; fourreau collé au flanc sur toute sa longueur |
| Kogane | Tas de pièces haut de 0,5 au plus, large de 1,6 |
| Toki | Anneau large de 2 ; horloge couchée à 68°, dos fermé, et soudée à l'anneau sur tout son bord |
| Goshiki | Queues épaisses de 0,1 au moins, bouts larges de 0,35 |
| Renge | Lotus large de 1,7, moustaches de 0,03 |
| Suzaku | Plumes de queue longues de 1,6, œil large de 0,3 |

## Recette d'un dragon

Les tâches 3 à 5 suivent ces étapes pour chacun de leurs quatre dragons. Partir du script en gris validé.

- [ ] **A. Détail.** Écailles, plumes, poils, muscles, paupières, griffes. Le détail se concentre sur la tête, **sculptée pour ce dragon, jamais copiée d'un autre**.
- [ ] **B. Peinture.** Couleurs de la spec, avec dégradé, creux sombres et arêtes éclaircies. Aucun aplat.
- [ ] **C. Conversion.** Comme à la tâche 2, étape 3. Régler `tone` et `marks` dans `shapes`.
- [ ] **D. Déclaration.** `mouth` relevée sur le modèle et `light` de la table, dans `sculptures`.
- [ ] **E. Tests.** `npx vitest run packages/client/test/models.test.ts packages/client/test/far-models.test.ts packages/client/test/mouths.test.ts -t <dragon>`. Attendu : tout réussi.
- [ ] **F. Planche.** `node scripts/portraits.ts --lineup <dragon> <voisin>`. Vérifier le niveau à côté du voisin, la lecture à la taille du jeu sur les deux sols, et la rangée de l'attaque : aucun objet ne se tord. Corriger et recommencer, 3 à 5 tours, avant de la montrer. Si un objet se tord encore, le déplacer vers le buste ou le raccourcir : `strikes.ts` ne change pas.
- [ ] **G. Validation par l'utilisateur.** Envoyer la planche et attendre son accord. Après trois planches refusées pour le même dragon, s'arrêter et rediscuter de sa forme.
- [ ] **H. Portrait.** Régler `poses[<dragon>]`, lancer `node scripts/portraits.ts <dragon>`, montrer le résultat.

**Partage du travail :** la session principale ajoute d'abord les quatre noms du lot à `sculptedIds` et à `sculptures`, avec les modèles gris, pour que les planches fonctionnent. Ensuite chaque agent n'écrit que son script et ses fichiers `<dragon>.*`, et rend ses valeurs (`tone`, `marks`, `mouth`, `poses`) à la session principale, seule à toucher aux fichiers partagés et aux commits. Chaque consigne d'agent contient la table « Ce que les 8 précédents ont appris » de la spec.

### Task 3: Lot 1, Kinoko, Kiba, Mamori et Suzaku

**Files:** ceux de la recette, pour les quatre dragons, et `SOURCES.md`.

- [ ] **Step 1: Suivre la recette** pour les quatre.
- [ ] **Step 2: Comparer Mamori et Ibuki.** `--shadows` : les deux silhouettes ne se confondent pas.
- [ ] **Step 3: Commit**, une fois les quatre validés, avec leurs lignes dans `SOURCES.md` (`none: sculpted in Blender by code for this project`) : `feat: sculpt Kinoko, Kiba, Mamori and Suzaku`. Envoyer la branche.

### Task 4: Lot 2, Iai, Taiko, Mogura et Kumo

**Files:** ceux de la recette, `SOURCES.md` et `packages/client/test/far-models.test.ts`.

- [ ] **Step 1: Écrire le test des pattes de Kumo.**

```ts
it('keeps the eight legs of Kumo from afar', async () => {
  const far = (await shapesIn(await addFarModel(modelAt('kumo')))).get('far')!;
  const position = far.getAttribute('position');
  const feet: THREE.Vector3[] = [];
  for (const i of far.index!.array) {
    const point = new THREE.Vector3().fromBufferAttribute(position, i);
    if (point.y < 0.08 && feet.every((foot) => foot.distanceTo(point) > 0.3)) feet.push(point);
  }
  expect(feet).toHaveLength(8);
});
```

- [ ] **Step 2: Le lancer.** `npx vitest run packages/client/test/far-models.test.ts -t "eight legs"`. Attendu : échec, car `kumo.glb` n'est pas encore là.
- [ ] **Step 3: Suivre la recette** pour les quatre.
- [ ] **Step 4: Relancer le test des pattes.** Attendu : réussi. Sinon, épaissir les pattes dans `kumo.py`, sans toucher au test.
- [ ] **Step 5: Commit**, une fois les quatre validés : `feat: sculpt Iai, Taiko, Mogura and Kumo`. Envoyer la branche.

### Task 5: Lot 3, Renge, Goshiki, Kogane et Toki

**Files:** ceux de la recette, et `SOURCES.md`.

- [ ] **Step 1: Suivre la recette** pour les quatre.
- [ ] **Step 2: Vérifier Toki de dos.** Le cadran se lit depuis la caméra de combat, dans les huit directions.
- [ ] **Step 3: Commit**, une fois les quatre validés : `feat: sculpt Renge, Goshiki, Kogane and Toki`. Envoyer la branche.

### Task 6: Finir la branche (session principale)

- [ ] **Step 1: Planche des 40.** `node scripts/portraits.ts --shadows`, puis la montrer à l'utilisateur. Attendu : chaque dragon se reconnaît à sa silhouette.
- [ ] **Step 2: Sols sombres.** Regarder Kiba, Kumo, Iai et Toki en combat dans le volcan et l'orage. Si l'un se perd, préparer sa ligne pour `scene/glows.ts` et la demander à Kévin : ce fichier est de son côté.
- [ ] **Step 3: Tests touchés.** Dans un même appel, sans dépasser quatre processus : `models`, `far-models`, `mouths`, `sculpted`, `renewal`, `fallback`, `wild-dragons` et `mythic-dragons`, puis `npm run build`. Attendu : tout réussi. `renewal`, `fallback`, `wild-dragons` et `mythic-dragons` prouvent que la forme provisoire s'affiche encore si un modèle manque.
- [ ] **Step 4: Regarder le jeu construit.** À l'entraînement, les 12 dragons de près puis de loin, avec une attaque et un pouvoir chacun. Ouvrir aussi la collection et une invocation.
- [ ] **Step 5: Reprendre `main`** et essayer la fusion avec chaque branche en cours, comme le demande `CLAUDE.md`.
- [ ] **Step 6: Essai sur l'iPhone** par l'utilisateur, avec neuf de ces dragons posés ensemble.
- [ ] **Step 7: Pull request.** Elle liste les lignes changées dans `scene/dragons.ts`, dit que la suite complète et les tests de navigateur n'ont pas été lancés, et attend l'accord de Kévin.
- [ ] **Step 8: Marquer la spec** avec la date de fin des formes, puis commencer la spec des attaques et des pouvoirs.

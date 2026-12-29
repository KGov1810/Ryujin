# Les 8 nouveaux dragons, formes et portraits : plan

**État : validé le 29 décembre 2026.**

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** remplacer les formes provisoires des 8 nouveaux dragons par des modèles sculptés dans Blender, au niveau des 20 autres, et refaire leurs portraits.

**Architecture:** une boîte à outils Blender commune (`scripts/dragons/kit.py`) et un script par dragon. Chaque script sort un fichier brut très détaillé, que `scripts/models.ts` réduit et peint comme pour les autres dragons. `scripts/portraits.ts` gagne une planche de validation faite avec le vrai rendu du jeu.

**Tech Stack:** Blender 5.3 en arrière-plan (Python, numpy, openvdb, déjà fournis avec lui), TypeScript, three.js 0.188, vitest.

**Spec:** [2026-12-29-new-dragons-design.md](../specs/2026-12-29-new-dragons-design.md)

**Hors de ce plan :** les effets (branches 3 et 4 du design). Leur plan s'écrira quand les films seront validés, car le code dépend de ce qui sera choisi dans les films.

## Global Constraints

- Par dragon : 15 000 triangles et 700 Ko au plus (modèle, texture et masque). Le premier téléchargement du jeu ne grossit pas.
- Un seul bloc : rien ne flotte. Aucune partie visible plus fine que 0,03 unité.
- Style des 20 autres dragons. Ni facettes, ni plastique, ni dessin animé comme le Ryujin de l'accueil.
- Aucune dépendance de plus. `packages/sim`, `packages/server`, `strikes.ts`, `young.ts` et `fabled.ts` ne changent pas.
- Dans `scene/dragons.ts`, partagé avec Kévin : seulement les lignes de `sculptures`.
- Aucun commentaire dans le code. Commits en anglais, comme l'historique, avec l'adresse sans réponse de GitHub.
- Blender tourne en arrière-plan avec `-t 4`. Ne jamais toucher à une fenêtre Blender ouverte par l'utilisateur.
- **Aucun modèle n'est mis dans un commit avant la validation de sa planche par l'utilisateur.**
- Tests des fichiers touchés seulement, lancés depuis `C:/` avec un C majuscule. La pull request dit ce qui n'a pas été lancé.

## Review Focus

- La bouche déclarée ne tombe pas sur la tête : les attaques partent du vide (tâche 2, `mouths.test.ts`).
- Une pièce qui semble collée flotte en réalité, ou disparaît de loin (tâche 1, contrôle de `finished` ; `far-models.test.ts` pour chaque dragon).
- Tatsuko illisible à sa plus petite taille, 0,55 (tâche 2, ses trois tailles sur la planche ; tâche 3).
- Dragon sombre perdu sur un sol sombre : Tsubame, Sabi, Hotaru (tâche 2, sol sombre sur la planche ; tâche 7).
- Modèle absent ou téléchargement raté : la forme provisoire doit encore s'afficher (`renewal.test.ts` et `fallback.test.ts`, relancés aux tâches 7 et 12).

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `scripts/dragons/kit.py` | Volumes, matières, contrôles et export, communs aux 8 |
| `scripts/dragons/make.py` | Lance un dragon et écrit son fichier brut |
| `scripts/dragons/<dragon>.py` | La forme et la peinture d'un dragon |
| `scripts/models.ts` | Une ligne de réglages par dragon dans `shapes` |
| `scripts/portraits.ts`, `packages/client/portraits.ts` | Planche de validation, silhouettes, cadrage des portraits |
| `packages/client/src/scene/models.ts` | Les 8 noms dans `sculptedIds` |
| `packages/client/src/scene/dragons.ts` | Bouche et lumière, dans `sculptures` |
| `packages/client/public/models/`, `public/portraits/` | Les fichiers produits |
| `packages/client/public/models/SOURCES.md` | Origine et licence |
| `packages/client/test/mouths.test.ts` | Contrôle des bouches |

---

## Branche 1 : `feat/new-dragon-shapes-1`

### Task 1: La boîte à outils Blender (Opus)

**Files:**
- Create: `scripts/dragons/kit.py`, `scripts/dragons/make.py`

**Interfaces:**
- Consumes: `spline`, `Tube`, `scales`, `tufts`, `sculpt` de `docs/art/ryujin-welcome/kit.py`, à adapter ; `clouded` et `fuzz` de `scripts/painting.py`, à importer.
- Produces, dans `kit.py` (`Points` = tableau numpy `(n, 3)`, unités du jeu, axes de Blender : z vers le haut, le dragon regarde vers -y) :
  - `Paint = Callable[[Points, Points], Points]` : positions et normales vers couleurs sRGB de 0 à 1
  - `ball(P, at, radii)`, `limb(P, a, b, start, end)`, `blend(soft, *fields)`, `carve(soft, field, hole)` : champs de volume
  - `voxels(field, low, high, step=0.02) -> bpy.types.Mesh`
  - `Tube(points, count=80, side=(1, 0, 0), flat=1.0)`, avec `points` en `(x, y, z, rayon)`
  - `skin(tube) -> Mesh`, `scales(tube, rows, size, keep=None) -> Mesh`, `locks(roots, ways, lengths, widths, droop=0.3, curl=0.0) -> Mesh`, `feathers(roots, ways, lengths, widths, bend=0.2) -> Mesh`, `sheet(rows, thick=0.03) -> Mesh`
  - `class Sculpt` : `add(name: str, mesh: Mesh, paint: Paint) -> None`
  - `finished(sculpt: Sculpt, name: str, folder: str) -> str` : écrit `<folder>/<name>.glb` et rend son chemin
- Produces, dans `make.py` : importe `<dragon>.py`, appelle sa fonction `build() -> Sculpt`, puis `finished`.

- [ ] **Step 1: Créer l'espace de travail.** Un worktree `.claude/worktrees/new-dragons` sur `feat/new-dragon-shapes-1`, parti de `origin/main` à jour, puis `npm ci`. Y copier le document de design et ce plan, et en faire le premier commit : `docs: design and plan the shapes of the eight new dragons`.
- [ ] **Step 2: Écrire l'essai de la boîte à outils.** Lancé seul, `kit.py` construit deux sculptures dans un dossier temporaire et vérifie :

```python
if __name__ == '__main__':
    folder = tempfile.mkdtemp()
    grey = lambda place, normal: np.full_like(place, 0.5)
    body = voxels(lambda P: ball(P, (0, 0, 1), (0.6, 0.6, 1)), (-1, -1, -0.2), (1, 1, 2.2))
    horn = lambda low: skin(Tube([(0, 0, low, 0.1), (0, 0, low + 0.6, 0.04)]))
    held, loose = Sculpt(), Sculpt()
    for sculpt, low in ((held, 1.8), (loose, 2.4)):
        sculpt.add('body', body.copy(), grey)
        sculpt.add('horn', horn(low), grey)
    path = finished(held, 'held', folder)
    gltf = contents(path)
    assert len(gltf['nodes']) == len(gltf['meshes']) == len(gltf['meshes'][0]['primitives']) == 1
    assert len(gltf['images']) == 1
    try:
        finished(loose, 'loose', folder)
    except Loose as problem:
        assert 'horn' in str(problem)
    else:
        raise AssertionError('a floating horn was accepted')
```

  `contents(path) -> dict` lit le JSON du GLB. `Loose` est l'erreur levée quand une pièce flotte.
- [ ] **Step 3: Le lancer, il échoue.** `"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -t 4 --factory-startup --python-exit-code 1 -P scripts/dragons/kit.py`. Attendu : code 1, `NameError`.
- [ ] **Step 4: Écrire `kit.py` et `make.py`.** `finished` suit cet ordre :
  1. **Pièces :** réunit tout en voxels de 0,02 et compte les morceaux. S'il y en a plus d'un, lève `Loose` avec le nom des pièces séparées.
  2. **Ombres :** cuit l'occlusion ambiante de Cycles dans les couleurs des points, supprime les faces dont les coins sont tous sous 0,02 (cachées à l'intérieur), puis multiplie la peinture par `0.35 + 0.65 * occlusion`.
  3. **Texture :** pas de dépliage. Chaque face reçoit sa case carrée dans une image de 4096, soit `4096 // ceil(sqrt(faces))` pixels de côté, remplie par mélange des couleurs de ses coins. Les UV restent à un demi-pixel du bord de la case. Refuse plus d'un million de faces.
  4. **Export :** un objet, un matériau, `bpy.ops.export_scene.gltf` avec `export_yup=True`.
- [ ] **Step 5: Relancer l'essai.** Attendu : code 0.
- [ ] **Step 6: Commit.** `feat: add a Blender kit to sculpt dragons`

### Task 2: La planche de validation et le contrôle des bouches (Sonnet)

**Files:**
- Modify: `packages/client/portraits.ts`, `scripts/portraits.ts`
- Create: `packages/client/test/mouths.test.ts`

**Interfaces:**
- Produces, dans la page : `window.lineup(id: DragonId, beside: DragonId): Promise<string>` et `window.shadows(): Promise<string>`, deux images PNG en `data:`.
- Produces, en ligne de commande :
  - `node scripts/portraits.ts --lineup <dragon> <voisin>` écrit `docs/superpowers/captures/dragons/<dragon>.png`
  - `node scripts/portraits.ts --shadows` écrit `docs/superpowers/captures/dragons/shadows.png`

- [ ] **Step 1: Écrire le contrôle des bouches.** `mouths.test.ts` remplace `modelOf` par la lecture de `public/models/<id>.glb`, comme `far-models.test.ts`, et fige `Math.random` à 0, comme `sculpted.test.ts` :

```ts
it.each(sculptedIds)('%s attacks from the mouth of its model', async (id) => {
  const view = new DragonView(id);
  view.face(new THREE.Vector3(0, 0, 5));
  view.update(1, 0);
  view.update(1, 0);
  expect(distanceTo(await geometryOf(id), view.mouth().divideScalar(0.8))).toBeLessThan(0.1);
});
```

  `distanceTo` donne la distance au point le plus proche du modèle. Les 20 dragons actuels sont entre 0,004 et 0,057.
- [ ] **Step 2: Le lancer.** `npx vitest run packages/client/test/mouths.test.ts`. Attendu : 20 réussis. Vérifier qu'il sait échouer en décalant une bouche de 0,3, puis remettre la valeur.
- [ ] **Step 3: Écrire `lineup`.** Image de 1600 × 1000, avec les lumières de `portrait` :
  - en haut, quatre vues de même échelle : trois quarts, face, côté, dos ;
  - en bas à gauche, le dragon et son voisin à la même échelle ;
  - en bas à droite, la taille du jeu (64 pixels de haut), caméra inclinée comme en combat, sur `#7f9a5a` puis sur `#24262f`. Tatsuko y figure trois fois, avec `grow` à 0,55, 0,8 et 1,08.
- [ ] **Step 4: Écrire `shadows`.** Les 28 dragons en trois quarts, d'un seul gris sur fond clair, même échelle, nom dessous.
- [ ] **Step 5: Permettre plusieurs lancements à la fois.** Dans `scripts/portraits.ts`, reprendre le port libre et le `cacheDir` propre au processus de `scripts/spells.ts`.
- [ ] **Step 6: Vérifier.** `node scripts/portraits.ts --lineup shizuku okibi` et `--shadows`, puis regarder les deux images. `node scripts/portraits.ts okibi` donne toujours un portrait identique à l'œil ; annuler ce fichier ensuite.
- [ ] **Step 7: Commit.** `feat: show a dragon from every side and at the size of the game`

---

## Recette d'un dragon

Les tâches 3 à 6 et 8 à 11 suivent ces étapes. Chaque tâche ne donne que ses propres décisions.

**Files, pour chaque dragon :**
- Create: `scripts/dragons/<dragon>.py`, `packages/client/public/models/<dragon>.glb`, `<dragon>.webp`, `<dragon>-mask.webp`
- Modify: `scripts/models.ts`, `scene/models.ts`, `scene/dragons.ts`, `packages/client/portraits.ts`, `public/portraits/<dragon>.webp`, `SOURCES.md`

**Interfaces:** Consumes tout `kit.py` et `--lineup`. Produces `build() -> Sculpt` dans `<dragon>.py`.

- [ ] **A. Silhouette.** Corps, tête, pattes, ailes et queue en grands volumes, sans détail. Regarder la forme en gris : elle se reconnaît sans couleur.
- [ ] **B. Détail.** Écailles, plumes ou fourrure, muscles, crocs, paupières. Le détail se concentre sur la tête. **La tête est sculptée pour ce dragon, jamais copiée d'un autre.**
- [ ] **C. Peinture.** Partir des couleurs de `young.ts` ou `fabled.ts`, avec un dégradé, des taches et des bords éclaircis. Aucun aplat.
- [ ] **D. Conversion.** `blender … -P scripts/dragons/make.py -- <dragon> <dossier temporaire>`, puis `npm run models -- <dossier temporaire>/<dragon>.glb <dragon>`. La ligne de `shapes` porte `height`, `turn: 0`, `depth: 1`, `detail: statue`, `head` (centre et rayon de la tête) et `marks`.
- [ ] **E. Déclaration.** Ajouter le nom à `sculptedIds`, puis `mouth` et `light` à `sculptures`.
- [ ] **F. Tests.** `npx vitest run packages/client/test/models.test.ts packages/client/test/far-models.test.ts packages/client/test/mouths.test.ts -t <dragon>`. Attendu : tout réussi.
- [ ] **G. Planche.** `node scripts/portraits.ts --lineup <dragon> <voisin>`. La regarder avec un œil sévère, corriger, recommencer (3 à 5 tours) avant de la montrer.
- [ ] **H. Validation par l'utilisateur.** Envoyer la planche et attendre son accord. Corriger ce qu'il demande et renvoyer.
- [ ] **I. Portrait.** Régler `poses[<dragon>]`, lancer `node scripts/portraits.ts <dragon>`, puis montrer le résultat.
- [ ] **J. Commit.** `feat: sculpt <Dragon>`, avec sa ligne dans `SOURCES.md` : `none: sculpted in Blender by code for this project`.

Quand plusieurs dragons avancent en même temps, chaque agent n'écrit que `scripts/dragons/<dragon>.py` et les fichiers `<dragon>.*`. Les fichiers partagés et les commits reviennent à la session principale, qui ajoute les lignes de `shapes`, `sculptedIds` et `sculptures` avant de lancer les agents, puis les corrige avec leurs valeurs.

---

### Task 3: Tatsuko, dragon pilote (Opus)

| Décision | Valeur |
| --- | --- |
| Hauteur | 2,6 |
| Volumes | Queue enroulée en appui, buste dressé, quatre nageoires dorées de chaque côté, crinière d'algues, bois courts, longues moustaches |
| Matières | Écailles jade, ventre nacré en grandes plaques, nageoires fines aux bords clairs |
| Lueur | `{ hue: [38, 50], saturation: [0.5, 0.8], value: [0.85, 1], strength: 0.5 }` (moustaches et bords des nageoires) |
| Lumière | `stars: '#fff0b8'`, `edge: '#8ff0c4'` |
| Voisin sur la planche | Shizuku |
| À surveiller | Tête et nageoires lisibles à 0,55 ; moustaches de 0,03 au moins |

- [ ] Suivre la recette, de A à H.
- [ ] **Point d'arrêt.** Trois planches au plus. Si la troisième n'est pas validée, arrêter le travail et proposer Meshy à l'utilisateur. Rien d'autre ne commence avant sa validation.
- [ ] Reporter dans `kit.py` ce qui servira aux autres, relancer son essai, puis terminer par I et J.

### Task 4: Tsubame (Opus, en parallèle avec 5 et 6)

| Décision | Valeur |
| --- | --- |
| Hauteur | 2,1 |
| Volumes | Corps fuselé, ailes en faucille à demi ouvertes, queue en deux longs brins, huppe courte, deux pattes fines |
| Matières | Plumes bleu nuit aux reflets clairs, gorge brique, ventre crème, bec corne |
| Lueur | aucune |
| Lumière | `stars: '#ffffff'`, `edge: '#9fc0ff'` |
| Voisin | Hayate |
| À surveiller | Se distinguer de Hayate par la queue fourchue et les ailes étroites |

- [ ] Suivre la recette, de A à J.

### Task 5: Sabi (Opus, en parallèle)

| Décision | Valeur |
| --- | --- |
| Hauteur | 1,8 |
| Volumes | Corps bas et large, plaques soulevées et tordues sur le dos, tête de crocodile, quatre pattes trapues, cinq maillons de chaîne collés à la mâchoire et au poitrail |
| Matières | Rouille en écailles, fer nu sur les arêtes, vert-de-gris dans les creux |
| Lueur | `{ hue: [145, 170], saturation: [0.15, 0.3], value: [0.9, 1], strength: 1 }` (yeux) |
| Lumière | `stars: '#ffd9a8'`, `edge: '#e08a3c'` |
| Voisin | Kurogane |
| À surveiller | Se distinguer de Kurogane : bas, abîmé, sans corne de nez ni ailes |

- [ ] Suivre la recette, de A à J.

### Task 6: Hotaru (Opus, en parallèle)

| Décision | Valeur |
| --- | --- |
| Hauteur | 2,3 |
| Volumes | Corps rond, abdomen en anneaux finissant par la lanterne, quatre ailes d'insecte et leurs étuis, antennes épaisses, grands yeux, quatre pattes courtes |
| Matières | Carapace prune satinée, ventre vert-jaune, ailes pâles opaques à nervures |
| Lueur | `{ hue: [60, 85], saturation: [0.5, 0.75], value: [0.85, 1], strength: 1 }` (lanterne, anneaux, antennes) |
| Lumière | `stars: '#f4ffb0'`, `edge: '#c4f23a'` |
| Voisin | Tsukikage |
| À surveiller | Attachante sans devenir un dessin animé ; antennes attachées de loin |

- [ ] Suivre la recette, de A à J.

### Task 7: Finir la branche 1 (session principale)

**Files:** Modify `packages/client/public/models/SOURCES.md`

- [ ] **Step 1: Compléter `SOURCES.md`.** Remplacer `All models except Kodama and the five bosses` par `All models except Kodama, the eight dragons listed as sculpted in Blender and the five bosses`. Ajouter la commande `make.py`, et la licence `original work of this project. No credit required.`
- [ ] **Step 2: Vérifier sur sol sombre.** Regarder Tsubame, Sabi et Hotaru en combat dans le volcan et l'orage. Si l'un se perd, préparer la ligne à ajouter dans `scene/glows.ts` et la demander à Kévin : ce fichier est de son côté.
- [ ] **Step 3: Lancer les tests touchés.** `models`, `far-models`, `mouths`, `sculpted`, `renewal`, `fallback`, `young-dragons` et `fabled-dragons`, puis `npm run build`. Attendu : tout réussi.
- [ ] **Step 4: Regarder le jeu construit.** Entraînement avec les quatre dragons, de près puis de loin. Tatsuko grandit sans à-coup.
- [ ] **Step 5: Reprendre `main`.** Attendre `feat/home-plank` si elle n'est pas encore sur `main` : elle touche aussi `scene/models.ts`. Essayer la fusion avec chaque branche en cours, comme le demande `CLAUDE.md`.
- [ ] **Step 6: Essai sur l'iPhone** par l'utilisateur, avec les quatre dragons posés.
- [ ] **Step 7: Pull request, reportée** à la fin des effets, avec les 8 dragons (décision du 2026-12-29). Elle liste les lignes de `scene/dragons.ts`, dit que la suite complète et les tests de navigateur n'ont pas été lancés, et attend l'accord de Kévin.

---

## Branche 2 : `feat/new-dragon-shapes-2`

Partie de `main` si la branche 1 y est déjà, sinon de la branche 1, et la pull request le dit. Les tâches 8 à 11 avancent en parallèle.

### Task 8: Kitsunebi (Opus)

| Décision | Valeur |
| --- | --- |
| Hauteur | 2,5 |
| Volumes | Corps fin haut sur pattes, grandes oreilles, museau court de renard-dragon, trois queues touffues dressées en éventail, collerette, perle au cou |
| Matières | Fourrure crème en mèches, marques rouges du masque, bout des pattes sombre, flammes bleues soudées au bout des queues |
| Lueur | `{ hue: [200, 220], saturation: [0.4, 0.85], value: [0.85, 1], strength: 1 }` (flammes et perle) |
| Lumière | `stars: '#c9f4ff'`, `edge: '#5fb6ff'` |
| Voisin | Shikkoku |
| À surveiller | Rester un dragon : petites cornes rouges et écailles sur le ventre |

- [ ] Suivre la recette, de A à J.

### Task 9: Ibuki (Opus)

| Décision | Valeur |
| --- | --- |
| Hauteur | 2,5 |
| Volumes | Lion gardien au large poitrail, gueule carrée, crinière en grosses boucles, queue en flamme bouclée, cornes qui se rejoignent en torii, corde au cou avec trois papiers |
| Matières | Pierre blanche polie, boucles vert d'eau, cornes laquées rouge à toit sombre, corde de paille |
| Lueur | `{ hue: [35, 48], saturation: [0.7, 0.9], value: [0.9, 1], strength: 1 }` (yeux) |
| Lumière | `stars: '#d8fff2'`, `edge: '#9dffe0'` |
| Voisin | Ishigaki |
| À surveiller | Les cornes naissent du crâne, comme des vraies, et ne semblent pas posées dessus ; papiers épais de 0,03 |

- [ ] Suivre la recette, de A à J.

### Task 10: Kagami (Opus)

| Décision | Valeur |
| --- | --- |
| Hauteur | 2,8 |
| Volumes | Long cou droit, miroir rond tenu au dos par un cadre doré à huit pointes, ailes en cinq éclats chacune, quatre cornes fines |
| Matières | Porcelaine blanche aux fentes d'or, éclats bleus, reflet de ciel peint dans le miroir |
| Lueur | `{ hue: [205, 225], saturation: [0.35, 0.6], value: [0.9, 1], strength: 0.6 }` (éclats et miroir) |
| Lumière | `stars: '#ffffff'`, `edge: '#a9d2ff'` |
| Voisin | Nichirin |
| À surveiller | Se distinguer de Nichirin, qui a aussi un disque au dos : miroir bleu, sans rayons de soleil, ailes en verre |

- [ ] Suivre la recette, de A à J.

### Task 11: Enishi (Opus)

| Décision | Valeur |
| --- | --- |
| Hauteur | 3 |
| Volumes | Corps de serpent en deux boucles ouvertes, tête haute, bois à deux branches, longue crinière, deux rubans enroulés au corps, deux nœuds, quatre petites pattes |
| Matières | Écailles blanches à reflet rosé, soie rouge plissée, crinière prune, perles d'or |
| Lueur | `{ hue: [340, 365], saturation: [0.75, 0.9], value: [0.75, 0.95], strength: 0.35 }` (rubans et yeux) |
| Lumière | `stars: '#ffd0d6'`, `edge: '#ff8a96'` |
| Voisin | Ryūsei |
| À surveiller | Les boucles restent lisibles de loin ; les rubans suivent le corps et ne s'en écartent pas |

- [ ] Suivre la recette, de A à J.

### Task 12: Finir la branche 2 (session principale)

- [ ] **Step 1: Planche des 28.** `node scripts/portraits.ts --shadows`, puis la montrer à l'utilisateur. Attendu : chaque dragon se reconnaît à sa silhouette. Corriger ceux qui se confondent.
- [ ] **Step 2: Refaire les étapes 2 à 7 de la tâche 7** avec Kitsunebi, Ibuki, Kagami et Enishi. L'essai sur l'iPhone se fait avec les 8 nouveaux dragons posés ensemble.
- [ ] **Step 3: Marquer le design.** Dans la spec, noter la date de fin des formes et des portraits, puis commencer les films des effets.

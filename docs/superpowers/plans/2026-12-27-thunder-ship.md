# Le navire du tonnerre : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** remplacer l'amiral et son ballon par un navire de guerre volant à proue de dragon, commandé par un samouraï.

**Architecture:** le modèle existe déjà en maquette approuvée. On range sa construction dans un nouveau script, `scripts/thunder.py`, que `scripts/bosses.py` appelle. Le jeu charge le résultat comme les autres boss. On règle ensuite le vol et les hélices, puis on refait la version simple montrée pendant le téléchargement.

**Tech Stack:** Blender 5.3 (Python, numpy), TypeScript, three.js, vitest, Playwright.

**Spec:** [2026-12-27-thunder-ship-design.md](../specs/2026-12-27-thunder-ship-design.md)

## Global Constraints

- Branche `feat/thunder-ship`. Rien n'est envoyé sur GitHub sans accord.
- Commits : auteur **et** committer avec l'adresse GitHub no-reply.
- Aucun commentaire dans le code. Aucune dépendance de plus.
- `packages/sim` et `packages/server` ne changent pas. Le nom « Le Commodore » et l'identifiant `commodore` restent.
- Modèle : 3 500 triangles au plus, 250 Ko au plus pour `.glb` et `.webp` réunis. Aucun seuil de test n'est assoupli.
- Taille finale : 90 % de la maquette, soit 3,02 de large et 4,6 de long.
- Ne jamais régénérer les fichiers des quatre autres boss : Blender ne redonne pas exactement les fichiers du dépôt sur cette machine.
- `enemies.ts` est un fichier commun : deux valeurs changent, rien d'autre.
- Lancer vitest depuis `C:/` avec un C majuscule. Seulement les tests des fichiers touchés : ni suite complète ni suite navigateur, et la pull request le dira.

## Review Focus

- Le modèle arrive en plein vol : le boss ne change ni de taille ni de place d'un coup (tâche 3).
- Les hélices tournent : aucun morceau du navire ne s'étire avec elles (tâches 2 et 3).
- Le boss est gelé, étourdi ou touché : la teinte se voit sur le jade, le rouge et l'indigo (tâche 4).
- Le boss vole devant des nuages pâles, en petit sur un téléphone : on distingue le dragon, le samouraï et les tambours (tâche 4).
- La barre de vie : elle reste juste au-dessus du navire, sans le couvrir ni flotter trop haut (tâche 4).

## Fichiers

| Fichier | Changement |
|---|---|
| `scripts/painting.py` | trois options de peinture, taille de texture réglable |
| `scripts/thunder.py` | nouveau : le navire, le dragon, les tambours et le samouraï |
| `scripts/bosses.py` | l'ancienne fonction `commodore` disparaît, le nouveau script est appelé |
| `packages/client/public/models/commodore.glb`, `.webp`, `SOURCES.md` | nouveau modèle, script cité |
| `packages/client/src/scene/commodore.ts` | hélices, puis version simple |
| `packages/client/src/scene/hunters.ts` | vol du boss |
| `packages/client/src/scene/enemies.ts` | longueur de l'ombre, hauteur de la barre de vie |
| `packages/client/test/storm.test.ts` | hélices du modèle, tailles comparées |

La conception plaçait le navire dans `bosses.py`. Il fait presque 500 lignes et ce fichier en a déjà près de 800 : un script à part se relit mieux.

La maquette est dans `docs/superpowers/models/thunder-ship/`, dans le dossier principal du dépôt et hors de git : `thunder.py`, `painting.py`, `look.py`, `render.py`. C'est la source des tâches 1 et 2.

---

### Task 1: Des options de peinture sans effet sur les autres boss

**Files:**
- Modify: `scripts/painting.py`

**Interfaces:**
- Produces: `textured(data, size=SIZE)` ; `saved(data, folder, size, quality)`, qui lit la taille peinte dans `data['image']` ; trois clés facultatives de `seen(paint, kind, **more)` :
  - `draw(spots) -> array` : dessine le motif à la place de `motif`.
  - `over(spots, base) -> base` : retouche la couleur avant l'ombrage.
  - `fine: float` : agrandit la place de la partie dans la texture.

- [ ] **Step 1: Garder un témoin.** Copier `scripts/{bosses,carving,painting}.py` dans un dossier temporaire `avant/scripts/`, avec `avant/packages/client/public/models/` vide à côté. Y construire `huntsman`, `apothecary`, `harpooner` et `smith`, un processus Blender par boss, 5 fils chacun, en même temps.
- [ ] **Step 2: Ajouter les options.** Reprendre celles de la maquette, avec une différence : la nouvelle répartition de la texture passe dans une fonction `enlarge(mesh, data)`, appelée par `unwrapped` seulement si une partie a la clé `fine`. Ne pas reprendre la variable d'environnement `PAINT` : la remplacer par le paramètre `size`, transmis à `raster` et aux calculs qui utilisent `SIZE`.
- [ ] **Step 3: Vérifier.** Refaire l'étape 1 dans `apres/` avec le nouveau `painting.py`, puis comparer avec `md5sum`.
  Attendu : les huit fichiers sont identiques. Déjà constaté sur le Forgeron pour les trois options.
- [ ] **Step 4: Commit** `feat: let a painted part draw its own pattern and take more of the texture`

### Task 2: Le nouveau modèle dans le jeu

**Files:**
- Create: `scripts/thunder.py`
- Modify: `scripts/bosses.py`, `packages/client/public/models/SOURCES.md`, `packages/client/src/scene/commodore.ts`, `hunters.ts`, `enemies.ts`
- Replace: `packages/client/public/models/commodore.glb`, `commodore.webp`
- Test: `packages/client/test/storm.test.ts`

**Interfaces:**
- Consumes: les options de la tâche 1.
- Produces: `thunder.commodore() -> data`, non réduit ; `PROPELLERS = [[-1.026, 0.648, 0], [1.026, 0.648, 0]]` et `BLADE = 0.414` dans `commodore.ts`.

- [ ] **Step 1: Écrire le test qui échoue.** Dans `storm.test.ts`, sortir la vérification actuelle des hélices dans `expectWholePropellers(geometry)`, qui passe par l'index quand il existe. Charger le `.glb` avec `GLTFLoader`, comme `sculpture` dans `joints.test.ts`.

```ts
it('turns whole propellers on the sculpted ship too', async () => {
  const ship = await sculptedShip();
  expectWholePropellers(ship);
  expect(sizeOf(ship).x).toBeCloseTo(3.02, 1);
  expect(sizeOf(ship).z).toBeCloseTo(4.6, 1);
});
```

- [ ] **Step 2: Le voir échouer.** `npx vitest run packages/client/test/storm.test.ts`. Attendu : la longueur est 4,08 au lieu de 4,6.
- [ ] **Step 3: Créer `scripts/thunder.py`** à partir de la maquette :
  - `commodore()` crée le `Painted`, appelle `ship`, `dragon`, `machinery`, `storm`, `general`, puis renvoie `model.build('commodore', 3500)`.
  - Retirer le lancement direct en bas du fichier et ce qui ne sert plus : `scales`, `hide_marks`, `face_marks`, `curls`, `carved_scales`, `timber`, `TIMBER`, `AZURE`, `CREAM`, `NIGHT`, `STORM`, le motif `fret` s'il n'est plus appelé que par `fretted`, et les matières `scales`, `carved` et `locks`.
  - Donner un nom différent à la fonction `clouds` du motif et à la variable `level` si elles masquent un import.
- [ ] **Step 4: Brancher `bosses.py`.** Supprimer `commodore`, `PROPELLERS`, `BLADE`, `STERN` et `LENGTH`. Importer `thunder.commodore` dans le bloc `__main__`, car `thunder.py` importe déjà `bosses`. Réglages du navire : peinture 2048, image 896, qualité 47, échelle 0,9 appliquée à `data['place']` **après** `textured`, car les motifs dépendent de la position. Les autres boss gardent 1024, 768, 80 et l'échelle 1.
- [ ] **Step 5: Construire.** `blender -b --factory-startup -P scripts/bosses.py -- commodore`. Attendu : 3 500 triangles au plus et 256 000 octets au plus. `git status` ne montre aucun autre boss modifié. Si le poids dépasse, baisser la qualité d'un point à la fois.
- [ ] **Step 6: Régler le vol.**
  - `commodore.ts` : les deux constantes ci-dessus.
  - `hunters.ts`, `flights.commodore` : `heart: [0, 1.2, 0]` et `cloth: [9, 0]`, comme le ballon.
  - `enemies.ts` : `lengths.commodore` à `1.5`, `barHeights.commodore` à `3`.
  - `SOURCES.md` : citer `scripts/thunder.py` à côté de `scripts/bosses.py`.
- [ ] **Step 7: Vérifier.** `npx vitest run packages/client/test/storm.test.ts packages/client/test/models.test.ts packages/client/test/crowd.test.ts` puis `npm run typecheck`, en même temps. Attendu : tout passe, y compris le budget du premier téléchargement.
- [ ] **Step 8: Commit** `feat: replace the airship of the storm boss with a thunder ship`

### Task 3: La version simple, pendant le téléchargement

**Files:**
- Modify: `packages/client/src/scene/commodore.ts`
- Test: `packages/client/test/storm.test.ts`

**Interfaces:**
- Consumes: `PROPELLERS`, `BLADE`, `sculptedShip()`, `expectWholePropellers()` de la tâche 2.
- Produces: `commodore(): THREE.BufferGeometry`, même signature qu'aujourd'hui.

- [ ] **Step 1: Écrire le test qui échoue.**

```ts
it('draws the simple ship at the size and place of the sculpted one', async () => {
  const boxOf = (shape: THREE.BufferGeometry): number[] => {
    shape.computeBoundingBox();
    return [...shape.boundingBox!.min.toArray(), ...shape.boundingBox!.max.toArray()];
  };
  const [simple, sculpted] = [boxOf(commodore()), boxOf(await sculptedShip())];
  simple.forEach((edge, i) => expect(Math.abs(edge - sculpted[i]!)).toBeLessThan(0.25));
});
```

- [ ] **Step 2: Le voir échouer.** Attendu : l'écart de longueur dépasse 0,25.
- [ ] **Step 3: Redessiner `commodore()`.** Supprimer `envelope`, `BAG`, `sail` et `captain`. Garder `propeller`, qui suit déjà les constantes. Dessiner, avec `sheet`, `plain`, `strut` et `painted` : la coque indigo à bas jade et bord doré, le cou et la tête du dragon avec bois dorés et crinière rouge, la queue, la voile bleue, les sept tambours sur leur cercle, et le samouraï avec casque, masque et sabre bleu. Couleurs : celles de `thunder.py`. Ni planches, ni nuages, ni caractère 雷. Au plus 3 500 triangles, viser 1 500.
- [ ] **Step 4: Vérifier.** `npx vitest run packages/client/test/storm.test.ts packages/client/test/crowd.test.ts` et `npm run typecheck`, en même temps. Attendu : tout passe.
- [ ] **Step 5: Commit** `feat: draw the thunder ship while its model is on the way`

### Task 4: Le boss dans le vrai jeu

**Files:**
- Aucun fichier ajouté au dépôt. Le script de capture reste dans le dossier temporaire.

- [ ] **Step 1: Ouvrir le combat.** `npm run build -w packages/client`, puis un script Playwright qui reprend `open` et `cardOf('storm', true)` de `e2e/dangers.spec.ts`, et avance jusqu'à l'apparition de `commodore`.
- [ ] **Step 2: Capturer**, en 1280 × 800 et en taille Pixel 7 :
  1. en vol, au milieu du chemin ;
  2. deux images proches, pour voir les hélices tourner ;
  3. touché, gelé et étourdi ;
  4. juste après sa mort ;
  5. avec le téléchargement de `commodore.glb` bloqué, pour voir la version simple.
- [ ] **Step 3: Relire** chaque capture avec la liste « Review Focus ». Corriger les valeurs de la tâche 2 ou les couleurs si besoin, puis relancer les tests concernés.
- [ ] **Step 4: Montrer les captures** et attendre l'accord sur l'image.
- [ ] **Step 5: Essayer la fusion** avec les branches en cours, comme le demande `CLAUDE.md`. Puis demander l'accord pour envoyer la branche et ouvrir la pull request en brouillon. Elle dira ce qui n'a pas été lancé, et posera à Kévin la question du nom « Le Commodore ».

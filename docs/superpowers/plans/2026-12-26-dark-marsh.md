# Le marais sombre, première livraison : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** donner au marais une ambiance de nuit bleu-vert, en combat, pendant la fiole et sur la carte du monde, sans rien perdre en lisibilité.

**Architecture:** le décor vient de l'objet `marsh` et de son shader `soil` : on change des couleurs et deux formes. La fiole ne garde que les flaques posées sous chaque dragon, qui existent déjà. La carte ne change que dans les morceaux de shader de `marsh-dusk.ts`.

**Tech Stack:** TypeScript, three.js, GLSL, vitest, Playwright.

**Spec:** [2026-12-26-dark-marsh-design.md](../specs/2026-12-26-dark-marsh-design.md). Ce plan couvre la première livraison. Les deux ennemis sculptés auront leur propre plan.

## Global Constraints

- Branche `feat/marsh-style`, à jour avec `main` (`5e04bc3`). Rien n'est envoyé sur GitHub sans accord.
- Commits : auteur **et** committer avec l'adresse GitHub no-reply.
- Aucun commentaire dans le code. Aucune dépendance ni aucun téléchargement de plus.
- `packages/sim` et `packages/server` ne changent pas.
- Le décor du marais ne pèse pas plus que celui de la forêt. Aucun seuil de test n'est assoupli.
- Mouvements réduits : rien de nouveau ne bouge.
- Violet réservé à la fiole. Le chemin est la zone la plus claire du sol.
- La durée du ralentissement et la zone touchée ne changent pas.
- Lancer vitest depuis `C:/` avec un C majuscule. Lancer `npm run build -w packages/client` avant chaque test Playwright.
- Pendant les tâches, seulement les tests concernés. La suite complète passe une seule fois, à la fin.

## Review Focus

- Un dragon sombre (Kurayami, Shikkoku, Kurogane) sur le sol sombre : il se détache au moins autant que le dragon le moins visible du marais actuel (tâche 1).
- Des fleurs ou des plantes que l'on prend pour la fiole : aucun violet ni rose dans le décor (tâche 1).
- Deux dragons voisins touchés par la même fiole : deux flaques séparées, que l'on peut compter (tâche 2).
- Une fiole qui casse alors que les mouvements sont réduits : les flaques apparaissent d'un coup et la grande ne revient pas (tâche 2).
- Un lieu de marais encore sous la brume : sa tour et son chemin restent visibles au milieu des mares agrandies (tâche 3).

## Fichiers

| Fichier | Changement |
|---|---|
| `packages/client/src/scene/marsh.ts` | couleurs, arbre mort, champignons lumineux, nénuphars |
| `packages/client/src/scene/vials.ts` | grande flaque retirée, petites flaques plus claires |
| `packages/client/src/scene/marsh-dusk.ts` | couleurs, mares et brume de la carte |
| `packages/client/src/game.ts` | `playVial` ne calcule plus les cases voisines, qui ne servaient qu'à la grande flaque |
| `packages/client/src/scene/spreads.ts` | l'aspect `brew`, que plus rien n'utilise, est supprimé |
| `packages/client/test/marsh.test.ts`, `vials.test.ts`, `e2e/apothecary.spec.ts` | tests |

`game.ts` et `spreads.ts` s'ajoutent aux trois fichiers cités dans la conception. On n'y fait que retirer du code devenu inutile.

---

### Task 1: Le décor du combat

**Files:**
- Modify: `packages/client/src/scene/marsh.ts`
- Test: `packages/client/test/marsh.test.ts`
- Temporaire, à supprimer en fin de tâche 4 : `e2e/zz-marsh.spec.ts`

**Interfaces:**
- Produces: `snag(look: Tree): THREE.BufferGeometry`, `lamps(): THREE.BufferGeometry`, privées. L'interface `Mangrove` devient `Tree` (`bark`, `dark`, `light`, `moss`) ; `snag` reçoit `Pick<Tree, 'bark' | 'moss'>`. `mangrove` et `orchids` disparaissent. `paint` et `wetnessOf` ne changent pas.

- [ ] **Step 1: Mesurer le marais actuel**

Écrire `e2e/zz-marsh.spec.ts` (étiquette `SHARP`, `/?debug&drawing=page`), sur une carte de marais ouverte par `window.ryujin.preview`. Pour chacun des 20 `dragonIds`, seul sur la même case : un rendu avec lui, un rendu avec son objet caché. Les pixels qui changent sont le dragon ; ceux à moins de 6 pixels autour sont le fond. Contraste = distance entre les deux couleurs moyennes, en RVB de 0 à 255. Même mesure pour une vague entière en cachant `game['crowd'].object`. Noter les 21 valeurs dans le dossier temporaire, avec une image de près par groupe de cinq dragons.

Run: `npm run build -w packages/client && E2E_PORT=4391 npx playwright test zz-marsh --project=android`
Expected: PASS, 21 valeurs notées.

- [ ] **Step 2: Écrire les tests qui échouent**

Dans `marsh.test.ts` :

```ts
it('keeps violet for the vial', () => {
  const { plants, shrubs, rocks, tufts, soil } = biomes.marsh;
  for (const geometry of [...[plants, shrubs, rocks, tufts].flatMap((kind) => kind().map((plant) => plant.geometry)), soil!.pond()]) {
    const color = geometry.getAttribute('color');
    for (let i = 0; i < color.count; i++) expect(Math.min(color.getX(i), color.getZ(i)) - color.getY(i)).toBeLessThan(0.02);
  }
});

it('keeps the road far lighter than the ground around it', () => {
  const lightOf = (value: string): number => new THREE.Color(value).toArray().reduce((sum, part, i) => sum + part * [0.2126, 0.7152, 0.0722][i]!, 0);
  const { ground, wild, rock, path } = biomes.marsh;
  for (const other of [...ground, wild, rock]) expect(lightOf(other)).toBeLessThan(lightOf(path) * 0.5);
});
```

- [ ] **Step 3: Vérifier qu'ils échouent**

Run: `npx vitest run packages/client/test/marsh.test.ts`
Expected: FAIL sur ces deux tests seulement (mousse et orchidées violettes, herbe trop claire).

- [ ] **Step 4: Appliquer les couleurs de l'essai validé**

| Endroit | Valeurs |
|---|---|
| `ground`, `wild`, `bloom` | `['#27463f', '#4f6f4a']`, `#0e2a30`, `#7fe8c4` |
| `path`, `rock`, `mist` et `sky` | `#b4b6a6`, `#4d5a5a`, `#31565a` |
| `sun` | `#d6efe9`, 2.5 |
| `shade` | ciel `#a9d3d0`, sol `#34504c`, 1.25 |
| `crafts` | stone `#8b9890`, moss `#4f7350`, timber `#241d1a`, lacquer `#a8362b`, roof `#1f2b2e` ; gold, flame et magic inchangés |
| Eau dans `soil` | teinte `#1f5a5c`, reflet `#9fe6d8`, algues `#3f7a5a` |
| Vase dans `soil` | `#4a3320` et `#7d5a38`, creux `#2a2a1e` et `#7fb0a0`, éclat `#c8ffe0` |
| `stir` | corps des bulles `#241c17`, lucioles `#8dffc4` |
| `STONE`, `MOSS` | `#5f6c6a`, `#456b4c` |
| Feuilles de `cattails` | `#173630` vers `#7f9a62` |
| `tufts` | `#234c40` vers `#7fa06a` |
| Feuilles de `lilies` | `#1f4d42` vers `#5f8f62` |
| Pétales de `lilies` | `#8fd6c4` vers `#f2fff8`, à la place du rose |

- [ ] **Step 5: Remplacer les arbres verts et les fleurs violettes**

`snag` et `lamps` ont les formes vues sur l'image validée :

```ts
function snag({ bark, moss }: Pick<Tree, 'bark' | 'moss'>): THREE.BufferGeometry {
  const look = { color: fade('#14110f', bark, -0.1, 1.6) };
  const tree = new Sculpt().add(limb([[0, -0.1, 0, 0.24], [0.06, 0.4, 0.03, 0.13], [-0.1, 0.95, 0, 0.1], [0.08, 1.5, -0.05, 0.07], [0.02, 2.1, 0.05, 0.02]], 6, 3), look);
  roots(tree, 5, 0.36, 0.6, look);
  for (const [y, turn, reach, up] of [[0.8, 0.4, 0.8, 0.5], [1.1, 2.5, 0.75, 0.55], [1.35, 4.3, 0.7, 0.4], [1.6, 5.6, 0.5, 0.45]] as const) {
    const [x, z] = [Math.sin(turn), Math.cos(turn)];
    tree.add(limb([[0, y, 0, 0.06], [x * reach * 0.5, y + up * 0.2, z * reach * 0.5, 0.045], [x * reach * 0.8, y + up * 0.8, z * reach * 0.8, 0.028], [x * reach * 1.1, y + up, z * reach * 1.1, 0.008]], 4, 3), look);
    hanging(tree, [x * reach * 0.62, y + up * 0.45, z * reach * 0.62], 0.36, 0.7, turn, moss);
  }
  return tree.build();
}

function lamps(): THREE.BufferGeometry {
  const g = new Sculpt();
  for (const [x, z, size, tall] of [[0, 0, 0.26, 0.62], [0.3, 0.14, 0.17, 0.38], [-0.24, 0.2, 0.13, 0.26]] as const) {
    g.add(limb([[x, -0.05, z, size * 0.3], [x + 0.03, tall * 0.5, z, size * 0.17], [x, tall, z, size * 0.2]], 5, 2), { color: '#a9cbb8', glow: 0.25 });
    g.add(new THREE.SphereGeometry(size, 9, 3, 0, Math.PI * 2, 0, Math.PI / 2), { color: ({ y }) => new THREE.Color('#5affd0').lerp(new THREE.Color('#17766f'), smooth(tall, tall + size * 0.7, y)), glow: 0.9 }, { at: [x, tall - 0.02, z], scale: [1, 0.75, 1] });
  }
  return g.build();
}
```

- `plants` : `snag` (écorce `#6a635c`) 0.4, `cypress` (écorce `#6b5a4a`, feuillage `#0f2f30` vers `#336a5c`) 0.34, `cattails` 0.26. Mousse des deux arbres : `['#16332f', '#5f8a78']`.
- `shrubs` : `cattails` 0.6, `lamps` 0.4.

- [ ] **Step 6: Vérifier les tests du décor**

Run: `npx vitest run packages/client/test/marsh.test.ts packages/client/test/terrain.test.ts packages/client/test/worldmap.test.ts` et `npx tsc --noEmit -p tsconfig.json`
Expected: PASS, dont le test qui compare le poids du marais à celui de la forêt.

- [ ] **Step 7: Mesurer à nouveau les 20 dragons**

Relancer le step 1. Aucun dragon, ni la vague, ne descend sous la plus petite valeur du marais actuel. Regarder aussi chaque image de près : la mesure ne remplace pas l'œil. Si un dragon échoue, éclaircir dans cet ordre, sans toucher au dragon : `shade.intensity` jusqu'à 1.6, `sun.intensity` jusqu'à 3, puis `ground` jusqu'à `['#2f544a', '#5d8057']`. Si cela ne suffit pas, s'arrêter et montrer le cas à l'utilisateur.

- [ ] **Step 8: Commit**

`feat: turn the marsh into a dark night of dead trees and glowing mushrooms`, avec la conception et ce plan.

---

### Task 2: La fiole

**Files:**
- Modify: `packages/client/src/scene/vials.ts`, `packages/client/src/scene/spreads.ts`, `packages/client/src/game.ts` (`playVial`)
- Test: `packages/client/test/vials.test.ts`, `e2e/apothecary.spec.ts`

**Interfaces:**
- Produces: `Vials.cast(dragons: readonly DragonId[], from: THREE.Vector3, target: THREE.Vector3): void`. `Flight` perd `cells`. `SpreadLook` devient `'water' | 'scorch'`.

- [ ] **Step 1: Adapter et ajouter les tests**

Dans `vials.test.ts`, chaque appel à `cast` reçoit `cells[0]!`. Les attentes sur `cover` changent ainsi :
- « flies from the hand… » : après l'atterrissage, `cover` n'a pas été appelé et `effects.sparks.emit` a reçu au moins une étincelle `look: 'shard'`.
- « breaks at once… » (mouvements réduits) : fiole cachée, `cover` jamais appelé, flaque entière dès la première image.

Nouveau test :

```ts
it('leaves a gap between the puddles of two neighbours', async () => {
  const { puddles, show, cells } = await createVials();
  show(battleOf([VIAL.ticks, VIAL.ticks]), 1);
  const matrix = new THREE.Matrix4();
  const widths = [0, 1].map((slot) => (puddles.getMatrixAt(slot, matrix), matrix.elements[0]!));
  expect(widths[0]! + widths[1]!).toBeLessThan(cells[0]!.distanceTo(cells[1]!));
});
```

Dans `apothecary.spec.ts`, `cast(['okibi'], from, [from])` devient `cast(['okibi'], from, from)`.

- [ ] **Step 2: Vérifier qu'ils échouent**

Run: `npx vitest run packages/client/test/vials.test.ts`
Expected: FAIL (`cover` est appelé, et 1.02 + 1.02 dépasse 1.73).

- [ ] **Step 3: Retirer la grande flaque et alléger les petites**

- `vials.ts` : supprimer `SPLASH` et l'appel à `spreads.cover`. `RADIUS` passe de 1.02 à 0.82, `ON_ROCK` de 0.84 à 0.7. Opacité de la flaque : 0.5 au centre et 0.9 sur le liseré, au lieu de 0.88 partout. Gouttes, éclats, bulles et durées ne changent pas.
- `game.ts` : `playVial` passe `hexToWorld(center, this.rise(center))`. Retirer l'import de `neighbors` s'il ne sert plus.
- `spreads.ts` : retirer `'brew'` de `looks`, et ses lignes dans le shader. L'aspect de l'eau et de la brûlure ne change pas.

- [ ] **Step 4: Vérifier**

Run: `npx vitest run packages/client/test/vials.test.ts packages/client/test/spreads.test.ts packages/client/test/shizuku.test.ts packages/client/test/okibi.test.ts` et `npx tsc --noEmit -p tsconfig.json`
Expected: PASS.

Run: `npm run build -w packages/client && E2E_PORT=4392 npx playwright test e2e/apothecary.spec.ts --project=android`
Expected: PASS, dont « no shader is compiled ».

- [ ] **Step 5: Regarder la fiole**

Dans `zz-marsh.spec.ts`, photographier une fiole sur deux dragons voisins avec des ennemis sur le chemin, à 0,3 s, 1 s et 3 s. On compte les dragons touchés et les ennemis sur chaque image.

- [ ] **Step 6: Commit**

`feat: splash each dragon apart instead of flooding the road`

---

### Task 3: La carte du monde

**Files:**
- Modify: `packages/client/src/scene/marsh-dusk.ts`
- Test: `packages/client/test/dusk.test.ts` et `e2e/marsh-map.spec.ts`, inchangés

**Interfaces:**
- Consumes: `paint` de `marsh.ts`.
- Produces: `marshAir`, `dampGround` et `stillWater` gardent leur nom et leur forme, lus par `dusk.ts`.

- [ ] **Step 1: Photographier la carte actuelle**

Dans `zz-marsh.spec.ts` : un marais ouvert, un marais sous la brume et la forêt du départ, en 393 × 852 et 320 × 568.

- [ ] **Step 2: Changer les couleurs et agrandir les mares**

| Endroit | Avant | Départ |
|---|---|---|
| Sol, sol clair | `#1f4d49`, `#4f7a4c` | `#16383a`, `#3a5f4c` |
| Sauvage, fleurs, chemin | `#1a4540`, `#8fb389`, `#8f8a72` | `#0f2e33`, `#6fb9a0`, `#8d9186` |
| Bord de l'eau (`water`) | 0.465 à 0.48 | 0.44 à 0.455 |
| Mousse du bord (`moss`) | 0.36 à 0.465 | 0.335 à 0.44 |
| Eau, du bord au fond | `#4f8f92`, `#1d5566`, 0.47 à 0.57 | `#1f5f66`, `#0c2c36`, 0.445 à 0.545 |
| Reflet | `#8fc9cc` × 0.55 | `#9fe6d8` × 0.6 |
| Brume (`marshAir`) | `0.74, 0.94, 0.86` | `0.6, 0.92, 0.88` |

Ces valeurs n'ont pas encore été essayées. Les ajuster sur les photos jusqu'à ce que les mares soient nettement plus grandes, et que chaque tour et chaque chemin restent visibles, même sous la brume. Les retraits autour des tours et des chemins (`marks.g`, `marks.r`) ne changent pas.

- [ ] **Step 3: Vérifier**

Run: `npx vitest run packages/client/test/dusk.test.ts packages/client/test/worldmap.test.ts`
Expected: PASS.

Run: `npm run build -w packages/client && E2E_PORT=4393 npx playwright test e2e/marsh-map.spec.ts --project=android`
Expected: PASS, dont l'écart de bleu supérieur à 0,05 entre marais et forêt, et les couleurs inchangées de la forêt du départ.

- [ ] **Step 4: Commit**

`feat: spread dark ponds over the marsh of the world map`

---

### Task 4: Validation

**Files:**
- Delete: `e2e/zz-marsh.spec.ts`

- [ ] **Step 1: Préparer les images**

Avant et après, côte à côte : combat en 393 × 852 et 320 × 568, le même en gris, les 20 dragons de près, la fiole, la carte. Le chemin, la vase et l'herbe se distinguent sur l'image en gris.

- [ ] **Step 2: Montrer les images à l'utilisateur et attendre son accord**

Donner aussi les contrastes mesurés avant et après. Une correction demandée ici repasse par les tests de sa tâche.

- [ ] **Step 3: Supprimer le test temporaire et lancer la suite complète une fois**

Run: `npm run build && npx vitest run`, puis `npm run e2e`
Expected: tout passe, dont « mud darkens its cells of the road and no other », « the scenery of the marsh stands still too » et « the forest looks the same after a battle in the marsh ». Relancer seul un test qui échoue avant de conclure.

- [ ] **Step 4: Demander l'accord pour envoyer la branche**

Rien n'est envoyé avant cet accord. L'essai sur iPhone, par l'utilisateur, reste à faire avant la fusion.

# Les plaquettes de vœux : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** donner aux tuiles de dragons l'aspect de plaquettes de bois usé, et au curseur de difficulté celui d'une corde avec une poignée au kanji.

**Architecture:** douze dessins vectoriels rangés avec ceux des boutons. La règle commune `.recruit` habille les tuiles des deux écrans ; `squad.css` ne garde que ce qui est propre à l'équipe. `training.ts` calcule la difficulté avec `effortOf`, puis la donne au CSS par `data-effort` et `--share`.

**Tech Stack:** TypeScript, CSS, SVG, Vite 8, vitest, Playwright.

**Spec:** [2026-12-25-wish-plaques-design.md](../specs/2026-12-25-wish-plaques-design.md)

## Global Constraints

- Branche `feat/wish-plaques`, posée sur `feat/training-choices`. Rien n'est envoyé sur GitHub sans accord.
- Commits : auteur **et** committer avec l'adresse GitHub no-reply.
- Aucun commentaire dans le code. Aucune dépendance de plus dans le projet.
- Ne pas toucher : `game.ts`, `main.ts`, la 3D, le serveur, `packages/sim`, la collection, `.wearer`, les cartes de combat, `#squad-places`, les barres de progression.
- Couleurs : facile `#8fdc7c`, à ton niveau `#ffd84a`, difficile `#ff9838`, très difficile `#ff5140`. Kanji, dans le même ordre : 易 並 難 鬼.
- La difficulté est `effortOf(difficulty, rank)`, **sans** troisième argument.
- Chaque dessin pèse moins de 4 096 octets. Vite le met alors dans le CSS, et la poignée ne clignote pas en changeant de palier.
- Rien ne dépasse de la zone d'une tuile. Aucune animation ajoutée.
- `filter: drop-shadow` seulement sur les tuiles choisies (9 au plus), jamais sur les autres.
- Zone de toucher d'au moins 44 px. Contraste des noms d'au moins 4,5 pour 1.
- Écrans : 320 × 568, 393 × 852, 852 × 393.
- Lancer `npm run build -w packages/client` avant chaque test Playwright, qui lit le jeu construit.
- Donner le chemin complet du test (`e2e/training.spec.ts`). Le mot `training` seul correspond aussi au nom du dossier et lance toute la suite.
- Lancer vitest depuis `C:\` avec un C majuscule.

## Review Focus

- Glisser le doigt verticalement sur la poignée : la page défile, la difficulté ne change pas par accident (tâche 2).
- Réouverture avec des choix enregistrés, ou après avoir changé de niveau : couleur, kanji et mot sont justes dès l'affichage (tâche 2).
- Joueur de niveau 60 : tout est « facile », la corde reste lisible jusqu'à 20 (tâche 2).
- Équipe de 3, 9 ou 20 dragons, donc 3, 4 ou 5 colonnes : ni nom coupé, ni bois qui dépasse (tâche 4).
- Dragon choisi, avec une âme et cinq fusions : âme, coche, fusions, nom et niveau restent tous visibles (tâche 4).

## Fichiers

| Fichier | Rôle |
|---|---|
| `packages/client/src/icons/plank-{fresh,old}-{1,2,3}.svg` (nouveaux) | le bois, trois motifs en deux teintes |
| `packages/client/src/icons/eaves-{bright,dull}.svg` (nouveaux) | le toit et son anneau |
| `packages/client/src/icons/votive-{easy,fair,hard,brutal}.svg` (nouveaux) | la poignée, une par difficulté |
| `packages/client/src/style.css` | `#drill-difficulty`, `#drill-dragons`, `.recruit` |
| `packages/client/src/ui/training.ts` | difficulté, mot, part de corde |
| `packages/client/src/ui/squad.css` | âme, coche, fusions et espacement de l'équipe |
| `packages/client/test/plaques.test.ts` (nouveau) | poids, couleurs et contraste des dessins |
| `e2e/plaques.spec.ts` (nouveau) | curseur et tuiles sur les deux écrans |

---

### Task 1: Les dessins

**Files:**
- Create: les douze dessins ci-dessus
- Test: `packages/client/test/plaques.test.ts`

**Interfaces:**
- Consumes: `docs/superpowers/models/wish-plaques/` (local, hors GitHub) : `wood.mjs` contient `plank(tone, k)`, `roof(...)` et `plaque(...)` validés ; `wood.png` et `kanji.png` montrent le résultat attendu ; `kanji.woff2` contient les signes (c'est un fichier TrueType malgré son nom).
- Produces: planches `viewBox="0 0 132 172"`, toits `0 0 140 40`, poignées `0 0 46 54`. Planches et toits ont `preserveAspectRatio="none"`. Le dégradé du bois porte `id="w"` et trois couleurs, de haut en bas.

- [ ] **Step 1: Écrire le test** dans `packages/client/test/plaques.test.ts`, avec `rings` importé de `../src/scene/plates.ts`. Déplacer `drawing`, `lightOf` et `contrast` de `buttons.test.ts` vers `packages/client/test/drawings.ts`, et les importer dans les deux tests.

```ts
const ink = { fresh: '#1e1005', old: '#ffffff' };

it.each(names)('%s is light enough to travel inside the style sheet', (name) => {
  expect(statSync(new URL(`${name}.svg`, folder)).size).toBeLessThan(4096);
});

it.each(Object.entries(ink))('a name stays readable on %s wood', (tone, label) => {
  for (const pattern of [1, 2, 3]) {
    const colours = woodOf(`plank-${tone}-${pattern}`);
    expect(colours).toHaveLength(3);
    for (const colour of colours.slice(1)) expect(contrast(label, colour)).toBeGreaterThanOrEqual(4.5);
  }
});

it('the three patterns differ', () => {
  expect(new Set([1, 2, 3].map((pattern) => drawing(`plank-old-${pattern}`))).size).toBe(3);
});

it.each(Object.entries(rings))('the handle of %s wears the colour of the map', (effort, colour) => {
  expect(drawing(`votive-${effort}`)).toContain(colour);
  expect(drawing(`votive-${effort}`)).not.toMatch(/<text|font-/);
});
```

`names` : les douze noms. `woodOf` lit les couleurs du dégradé `w`. Le nom est écrit dans le bas de la planche, d'où les deux dernières couleurs seulement.

- [ ] **Step 2: Le voir échouer**

Run: `npx vitest run packages/client/test/plaques.test.ts packages/client/test/buttons.test.ts`
Expected: `plaques` échoue (`ENOENT`), `buttons` passe.

- [ ] **Step 3: Créer les dessins** avec un script local `docs/superpowers/models/wish-plaques/draw.mjs`, à partir de `wood.mjs`.
  - Teintes du bois : frais `#f3d79f #d9ab66 #b98343`, vieux `#8d7a60 #6f5d46 #5a4934`. Garder veines, nœud, rayures, fente et bords ébréchés.
  - Les planches de la maquette pèsent 5,8 Ko : arrondir les tracés à l'unité et regrouper les veines de même opacité dans un seul `<path>`.
  - Ombre portée : dessinée dans la planche, 2 px sous le bois.
  - Kanji : extraire les tracés avec `opentype.js`, installé dans un dossier temporaire et pas dans le projet. Encre `#1e1005`.
  - Poignée : même bois frais, même usure, toit de la couleur de la difficulté.

- [ ] **Step 4: Le voir passer**

Run: la commande du Step 2. Expected: PASS pour les deux fichiers.

- [ ] **Step 5: Commit** : `feat: draw the worn planks, the eaves and the votive handles`

---

### Task 2: Le curseur

**Files:**
- Modify: `packages/client/src/ui/training.ts` (`open`, `change`), `packages/client/src/style.css` (`#drill-difficulty`, `.choice output`)
- Test: `e2e/plaques.spec.ts`

**Interfaces:**
- Consumes: `votive-*.svg` ; `effortOf` de `@ryujin/sim`, `effortTexts` de `./cards.ts`, `setVariable` de `./dom.ts`
- Produces: `#drill-difficulty` porte `data-effort` (`easy`, `fair`, `hard`, `brutal`), `--share` (0 à 1) et `aria-valuetext`. `#drill-level` affiche « 8, à ton niveau ». Dans `e2e/plaques.spec.ts` : `openTraining(page: Page, rank?: number): Promise<void>`, niveau 7 par défaut.

- [ ] **Step 1: Écrire les tests**

```ts
const steps = [[4, 'easy', 'facile'], [5, 'fair', 'à ton niveau'], [8, 'fair', 'à ton niveau'], [9, 'hard', 'difficile'], [10, 'brutal', 'très difficile'], [20, 'brutal', 'très difficile']] as const;

test('the handle, the colour and the word follow the difficulty', async ({ page }) => {
  await openTraining(page);
  for (const [difficulty, effort, word] of steps) {
    await slider(page).fill(String(difficulty));
    await expect(slider(page)).toHaveAttribute('data-effort', effort);
    await expect(slider(page)).toHaveAttribute('aria-valuetext', `${difficulty}, ${word}`);
    await expect(page.locator('#drill-level')).toHaveText(`${difficulty}, ${word}`);
    expect(await variableOf(slider(page), '--effort')).toBe(rings[effort]);
    expect(Number(await variableOf(slider(page), '--share'))).toBeCloseTo((difficulty - 1) / 19, 3);
  }
});
```

| Test | Vérifie |
|---|---|
| `picking more dragons does not change the difficulty` | difficulté 9, puis 9 dragons choisis : toujours `hard` |
| `the choices kept from last time open with the right handle` | `ryujin.training` avec `difficulty: 12` : `brutal` dès l'ouverture ; même stockage au niveau 60 : `easy` |
| `the difficulty of a great player stays easy up to the end` | niveau 60, difficulté 20 : `easy`, `--share` à 1 |
| `the slider scrolls the page and answers the keyboard` | `touch-action: pan-y` ; `ArrowRight` passe de 7 à 8 ; hauteur d'au moins 44 px ; contour visible au clavier |
| `the word stays on one line` | 320 × 568, difficulté 20 : `#drill-level` sur une ligne, `#training` sans débordement horizontal |

- [ ] **Step 2: Les voir échouer**

Run: `npm run build -w packages/client`, puis `npx playwright test e2e/plaques.spec.ts --project=android`
Expected: FAIL, `data-effort` absent. Le test du clavier peut déjà passer : il protège l'existant.

- [ ] **Step 3: Compléter `Training`** : `private rank = 1`, rempli par `open(rank)` avant `change`. `change` met à jour `data-effort`, `--share`, `aria-valuetext` et le texte de `#drill-level`.

- [ ] **Step 4: Dessiner la corde** dans `style.css`
  - `#drill-difficulty` : `appearance: none`, 56 px de haut, `touch-action: pan-y` gardé, `accent-color` retiré.
  - `--effort` défini par `#drill-difficulty[data-effort='…']`.
  - Piste (`::-webkit-slider-runnable-track`) : 18 px, torsades `repeating-linear-gradient(115deg, …)`, corde `#e8d3a0` à `#a98a52`, partie parcourue en `var(--effort)` sur `calc(23px + var(--share) * (100% - 46px))`.
  - Poignée (`::-webkit-slider-thumb`) : 46 × 54 px, `margin-top: -20px`, dessin `votive-*` selon `data-effort`.

- [ ] **Step 5: Les voir passer**

Run: les commandes du Step 2, et `npx playwright test e2e/training.spec.ts --project=android` sur un autre `E2E_PORT` et un autre `--output`, en même temps. Expected: PASS.

- [ ] **Step 6: Commit** : `feat: turn the training difficulty into a rope with a written handle`

---

### Task 3: Les plaquettes de l'entraînement

**Files:**
- Modify: `packages/client/src/style.css` (`#drill-dragons`, `.recruit` et ses états, règle `max-width: 350px`)
- Test: `e2e/plaques.spec.ts`

**Interfaces:**
- Consumes: `plank-*.svg`, `eaves-*.svg`, `openTraining`
- Produces: `.recruit` porte `--eave: 3px` (le bois est en retrait de cette valeur, à gauche et à droite) et `--roof: 19px`. `::before` est le toit ; `::after` reste libre pour la coche de l'équipe. Dans `e2e/plaques.spec.ts` : `problemsOf(page: Page, tiles: string): Promise<string[]>`, une ligne par défaut.

- [ ] **Step 1: Écrire les tests.** `problemsOf` mesure chaque tuile, d'abord non choisie puis choisie (`aria-pressed` changé dans la page, puis remis) : `<nom> touches the edge` si un texte est à moins de 2 px du bord du bois, `<nom> is cut` s'il sort de la tuile, `<nom> sticks out` si `scrollWidth > clientWidth`, `<nom> is too small` sous 44 px.

| Test | Vérifie |
|---|---|
| `every name fits its plaque at …` (3 écrans) | `problemsOf(page, '#drill-dragons .recruit')` vaut `[]`, pour les 20 dragons |
| `a chosen plaque is fresh, the others are old` | Okibi : `plank-fresh`, toit `eaves-bright`, encre `rgb(30, 16, 5)`, portrait sans filtre ; Kurayami : `plank-old`, `eaves-dull`, blanc ; l'inverse après un toucher sur chacun |
| `neighbours do not share the same wood` | trois premières tuiles non choisies : trois dessins différents |
| `only chosen plaques glow` | `filter` de la tuile : `drop-shadow` si choisie, `none` sinon |

Les dessins sont comparés par leur contenu décodé, comme `materialOf` dans `buttons.spec.ts`. Déplacer cette lecture dans `e2e/drawings.ts` (`drawingOf(page: Page, address: string): Promise<string>`) et l'utiliser dans les deux fichiers.

- [ ] **Step 2: Les voir échouer** (commandes de la tâche 2). Expected: FAIL sur le bois et la lueur.

- [ ] **Step 3: Habiller `.recruit`**
  - Bois en fond, en retrait de `--eave` et sous le toit. Motif choisi par `:nth-child(3n + 1 | 2 | 3)`.
  - Toit en `::before`, sur toute la largeur de la tuile, `pointer-events: none`.
  - Portrait : fenêtre creusée, 12 px de moins que le bois, fond noir ; choisi : dégradé de `--glow` à `--deep`.
  - Non choisi : `grayscale(0.65) brightness(0.82)` sur l'image, nom blanc avec ombre. Choisi : aucun filtre sur l'image, nom `#1e1005` avec halo clair.
  - Grille : 1 px entre colonnes, 6 px entre rangées, car le toit est dans la tuile. Noms à 13 px ; s'il manque de la place, `letter-spacing: -0.3px`, comme `.is-tight .card-name`.

- [ ] **Step 4: Les voir passer.** Run: `e2e/plaques.spec.ts`, `e2e/training.spec.ts` et `e2e/buttons.spec.ts` en parallèle, un port et un `--output` chacun. Expected: PASS.

- [ ] **Step 5: Commit** : `feat: hang the training dragons as worn votive plaques`

---

### Task 4: Les plaquettes de l'équipe

**Files:**
- Modify: `packages/client/src/ui/squad.css` (`#squad-dragons`, `#squad .recruit` et suivants, `.fusions`)
- Test: `e2e/plaques.spec.ts`

**Interfaces:**
- Consumes: `.recruit`, `--eave`, `--roof`, `problemsOf`

- [ ] **Step 1: Écrire les tests**

| Test | Vérifie |
|---|---|
| `the team plaques fit with … dragons at …` (3, 9 et 20 dragons ; 3 écrans) | `problemsOf(page, '#squad-dragons .recruit')` vaut `[]`, nom et niveau compris |
| `a plaque shows everything about its dragon` | dragon choisi, avec une âme et cinq fusions : âme, coche, fusions, nom et niveau visibles, sans que deux de leurs zones se croisent |

- [ ] **Step 2: Les voir échouer.** Expected: FAIL sur la place de l'âme et de la coche, qui recouvrent le toit. Si un test passe déjà, vérifier qu'il échoue quand on agrandit exprès le nom.

- [ ] **Step 3: Adapter `squad.css`**
  - Retirer ce que `.recruit` donne maintenant : `position`, filtres d'image, `box-shadow` des tuiles choisies.
  - Âme et coche dans les coins hauts de la fenêtre, sous le toit (`top: calc(var(--roof) + 2px)`).
  - Mêmes espacements de grille que l'entraînement ; le nombre de colonnes ne change pas.

- [ ] **Step 4: Les voir passer.** Run: `e2e/plaques.spec.ts` et `e2e/squad.spec.ts` en parallèle. Expected: PASS.

- [ ] **Step 5: Commit** : `feat: hang the team as worn votive plaques`

- [ ] **Step 6: ARRÊT, accord de l'utilisateur.** Captures réelles des deux écrans aux trois tailles, dont l'équipe avec 3, 9 et 20 dragons, et la poignée dans ses quatre états. L'écran d'équipe n'a jamais été montré en maquette. Attendre son accord avant la tâche 5.

---

### Task 5: Vérification finale

**Files:**
- Modify: `docs/superpowers/specs/2026-12-25-wish-plaques-design.md` (état et résultats)

- [ ] **Step 1: Relecture** de `feat/training-choices..feat/wish-plaques` par un relecteur neuf. Corriger les vrais problèmes, chacun avec son test.
- [ ] **Step 2: Mettre à jour** depuis `origin/main` s'il a bougé.
- [ ] **Step 3: Toute la suite, une seule fois**
  - `npm run typecheck` et `npx vitest run`
  - `npx playwright test --project=android --shard=N/3`, trois parts en parallèle, un `E2E_PORT` et un `--output` chacune
  - Le projet `iphone` ne marche pas sur ce PC : la CI s'en charge.
  - Expected: tout passe. Un test qui échoue en parallèle est relancé seul avant de conclure.
- [ ] **Step 4: Noter les résultats** dans la spec, puis commit : `docs: record the result of the wish plaques`
- [ ] **Step 5: iPhone.** L'utilisateur essaie le défilement des 20 tuiles et le curseur sur son iPhone. Si ça accroche : remplacer `drop-shadow` par un `box-shadow` sur la fenêtre du portrait.
- [ ] **Step 6: Demander l'accord** avant tout envoi sur GitHub.

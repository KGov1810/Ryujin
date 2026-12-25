# Les plaquettes pendant le combat : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** donner aux cartes de combat l'aspect des plaquettes de vœux, et au compteur d'énergie le bois sombre des compteurs du haut.

**Architecture:** tout passe par le CSS, à partir des classes que `hud.ts` pose déjà. Dans une carte, `::before` porte le halo, `::after` le toit et la planche, `.card-recharge` le voile et le filet. Portrait, voile et secondes partagent la même case de grille : aucune hauteur n'est à recalculer selon la taille.

**Tech Stack:** CSS, SVG, Vite 8, vitest, Playwright.

**Spec:** [2026-12-25-battle-plaques-design.md](../specs/2026-12-25-battle-plaques-design.md)

## Global Constraints

- Branche `feat/battle-plaques`, posée sur `feat/wish-plaques`. Rien n'est envoyé sur GitHub sans accord.
- Commits : auteur **et** committer avec l'adresse GitHub no-reply.
- Aucun commentaire dans le code. Aucune dépendance de plus.
- Fichiers du jeu modifiés : `style.css`, `ui/souls.css` et deux dessins. Pas de changement dans `hud.ts`, `game.ts`, `main.ts`, la 3D, le serveur ou `packages/sim`.
- Hauteur des cartes et du compteur : 128 px (3 dragons), 100 px (4), 74 px (5 et plus) ; en paysage 98, 98 et 64 px.
- Aucun `filter: drop-shadow` sur les cartes. La seule animation reste celle de l'opacité du pouvoir prêt.
- Chaque dessin pèse moins de 4 096 octets.
- Contraste d'au moins 4,5 pour 1 pour les noms et les prix.
- Écrans : 320 × 568, 393 × 852, 852 × 393.
- Lancer `npm run build -w packages/client` avant chaque test Playwright, qui lit le jeu construit. Donner le chemin complet du test : `plaques` seul correspond aussi au nom du dossier.
- En parallèle : un `E2E_PORT` et un `--output` par lancement, quatre au plus. Un échec est relancé seul avant de conclure.
- Lancer vitest depuis `C:\` avec un C majuscule.

## Review Focus

- États qui se cumulent : posé et trop cher, prêt et pris dans un filet, choisi et devenu trop cher. Un seul bois, un seul toit, jamais de carte sans toit (tâche 2).
- Carte choisie entre deux voisines : sa lueur ne couvre ni leur portrait, ni leur prix, ni son propre toit (tâche 2).
- Pouvoir au nom long pendant le combat (« Raz-marée », « Floraison ») : le nom reste sur le bois et la rangée ne change pas de largeur en paysage (tâche 3).
- Prix à deux chiffres, âme portée et compte à rebours sur la même petite carte : rien ne se recouvre (tâche 3).
- Carte touchée au clavier : le contour doré se voit sur les six états (tâche 2).

## Fichiers

| Fichier | Rôle |
|---|---|
| `packages/client/src/icons/plank-lacquer.svg` (nouveau) | la planche laquée rouge du pouvoir prêt |
| `packages/client/src/icons/eaves-gold.svg` (nouveau) | son toit doré |
| `packages/client/src/style.css` | `.card` et ses états, `.energy`, tailles, paysage |
| `packages/client/src/ui/souls.css` | place du badge de l'âme sur la carte |
| `packages/client/test/plaques.test.ts` | poids et contraste des nouveaux dessins et du prix |
| `e2e/battle-plaques.spec.ts` (nouveau) | états, tailles et lisibilité des cartes |

L'esquisse locale (hors GitHub) `docs/superpowers/models/wish-plaques/battle2.mjs` contient le CSS essayé, et `battle2.png` le résultat attendu à toutes les tailles. Elle ne règle pas encore la largeur en paysage (tâche 3).

---

### Task 1: Les deux dessins

**Files:**
- Create: `packages/client/src/icons/plank-lacquer.svg`, `packages/client/src/icons/eaves-gold.svg`
- Test: `packages/client/test/plaques.test.ts`

**Interfaces:**
- Consumes: `drawing`, `gradientOf`, `contrast` et `weightOf` de `packages/client/test/drawings.ts`
- Produces: les deux dessins, aux mêmes `viewBox` que `plank-fresh-1` et `eaves-bright`. Le dégradé du bois porte `id="w"`.

- [ ] **Step 1: Écrire les tests.** Ajouter `plank-lacquer` et `eaves-gold` à `names`, puis :

```ts
it('a power stays readable on lacquered wood', () => {
  const colours = gradientOf('plank-lacquer', 'w');
  expect(colours).toEqual(['#e4644d', '#c8402f', '#96281b']);
  for (const colour of colours.slice(1)) expect(contrast('#ffffff', colour)).toBeGreaterThanOrEqual(4.5);
});

it.each(['#65533d', '#5a4934', '#1d130a'])('a price too high stays readable on %s', (wood) => {
  expect(contrast('#ffc4bb', wood)).toBeGreaterThanOrEqual(4.5);
});
```

`#65533d` est la teinte du vieux bois à 80 % de sa hauteur, un peu au-dessus du prix. Le rouge de l'esquisse approuvée, `#ffb3a8`, n'y atteint que 4,3 : il devient `#ffc4bb`.

- [ ] **Step 2: Les voir échouer**

Run: `npx vitest run packages/client/test/plaques.test.ts`
Expected: FAIL (`ENOENT`) pour les deux dessins. Le test du prix passe déjà : il fixe la couleur utilisée à la tâche 2.

- [ ] **Step 3: Créer les dessins** avec `draw.mjs`, en changeant seulement les teintes.
  - `plank-lacquer` : motif 1, bois `#e4644d #c8402f #96281b`, encre `#3d0f0a`, reflet `#ffc9a8`.
  - `eaves-gold` : `#ffe489` à `#d99a22`, encre `#5a3208`, anneau inchangé.

- [ ] **Step 4: Les voir passer.** Run: la commande du Step 2. Expected: PASS.

- [ ] **Step 5: Commit** : `feat: draw the lacquered plank and the golden eaves`

---

### Task 2: La carte et ses états

**Files:**
- Modify: `packages/client/src/style.css` (`.card`, ses enfants et ses états)
- Test: `e2e/battle-plaques.spec.ts`

**Interfaces:**
- Consumes: `plank-*.svg`, `eaves-*.svg`, `drawingOf(page, image)` de `e2e/drawings.ts`, `waitForGame(page)` de `e2e/explorer.ts`
- Produces: `.card` porte `--eave`, `--roof`, `--look` (toit) et `--wood` (planche). Dans le test : `openBattle(page: Page, team: DragonId[]): Promise<void>` (`/?debug&drawing=page`, puis `window.ryujin.start`), `lookAs(page: Page, states: string): Promise<{ wood: string; eaves: string; ink: string; portrait: string; net: boolean; veil: boolean; halo: string }>`.

`lookAs` pose les classes sur la première carte, lit les styles et remet les classes, le tout dans un seul `evaluate` : le jeu réécrit ces classes en continu.

- [ ] **Step 1: Écrire les tests**

```ts
const states = [
  ['', 'fresh', 'bright', 'rgb(30, 16, 5)'],
  ['is-selected', 'fresh', 'bright', 'rgb(30, 16, 5)'],
  ['is-short', 'old', 'dull', 'rgb(255, 255, 255)'],
  ['is-short is-selected', 'old', 'dull', 'rgb(255, 255, 255)'],
  ['is-placed', 'old', 'dull', 'rgb(255, 255, 255)'],
  ['is-placed is-short', 'old', 'dull', 'rgb(255, 255, 255)'],
  ['is-placed is-ready', 'lacquer', 'gold', 'rgb(255, 255, 255)'],
  ['is-placed is-held', 'old', 'dull', 'rgb(255, 255, 255)'],
  ['is-placed is-ready is-held', 'old', 'dull', 'rgb(255, 255, 255)'],
] as const;
```

| Test | Vérifie |
|---|---|
| `the wood and the roof tell what a card can do` | chaque ligne de `states` ; portrait gris seulement avec `is-short` ; filet seulement avec `is-held`, sans voile |
| `the veil and the net cover the portrait only` | avec 3, 4, 5 et 9 dragons, le cadre de `.card-recharge` est celui du portrait, à 1 px près |
| `the glow stays behind the roof and the neighbours` | carte du milieu choisie : `box-shadow` de la carte à `none`, `::before` en `z-index: -1`, `z-index` calculé des voisines supérieur au sien |
| `the keyboard outline shows in every state` | carte au focus clavier : `outline-style: solid` pour chaque ligne de `states` |
| `a card casts no filtered shadow` | aucun `drop-shadow` sur la carte ni ses pseudo-éléments, dans tous les états |

- [ ] **Step 2: Les voir échouer**

Run: `npm run build -w packages/client`, puis `npx playwright test e2e/battle-plaques.spec.ts --project=android`
Expected: FAIL, aucun bois sur les cartes. Les deux derniers tests peuvent déjà passer : ils protègent l'existant.

- [ ] **Step 3: Habiller la carte** dans `style.css`
  - `.card` : `display: grid`, `grid-template-rows: minmax(0, 1fr) auto auto`, sans bordure ni fond, `border-radius: 3px`, `--eave: 3px`, `--roof: 26px`, encre `#1e1005` avec le halo clair de `.recruit`. Hauteur, `touch-action`, `isolation` et effet d'appui restent.
  - `::after` : `z-index: -1`, toit en haut sur toute la largeur, planche dessous, en retrait de `--eave` et commençant à la moitié du toit. Motif de planche par `:nth-child(3n + 1 | 2 | 3)`.
  - Portrait, `.card-recharge` et `.card-timer` : même case de grille, 12 px de moins que le bois, `height: 100%` pour le portrait. Fenêtre et fond du portrait comme `.recruit[aria-pressed='true'] img`.
  - `is-short`, `is-placed`, `is-held` : `plank-old-*`, `eaves-dull`, texte blanc, cadre du portrait comme `.recruit img`. `is-short` : portrait `grayscale(0.75) brightness(0.8)`, prix `#ffc4bb`.
  - `is-ready` sans `is-held` : `plank-lacquer`, `eaves-gold`, texte blanc. `::before` garde l'animation `ready` ; un contour doré fixe de 2 px entoure la planche.
  - `is-held` : hachures du filet dans le fond de `.card-recharge`, voile caché.
  - `is-selected` : lueur `0 0 22px 9px var(--glow)` sur `::before`, portrait cerné de `--core`, carte levée comme aujourd'hui. `.card:not(.is-selected) { z-index: 1 }` garde la lueur derrière les voisines.

- [ ] **Step 4: Les voir passer.** Run: `npm run build -w packages/client`, puis en parallèle `e2e/battle-plaques.spec.ts`, `e2e/play.spec.ts`, `e2e/den.spec.ts` et `e2e/interface.spec.ts`. Expected: PASS.

- [ ] **Step 5: Commit** : `feat: hang the battle cards as votive plaques`

---

### Task 3: Les tailles, le prix, l'âme et l'énergie

**Files:**
- Modify: `packages/client/src/style.css` (`.is-tight`, `.is-double`, `.energy`, règles `max-width: 350px` et paysage), `packages/client/src/ui/souls.css` (`.card .soul-badge`)
- Test: `e2e/battle-plaques.spec.ts`

**Interfaces:**
- Consumes: `openBattle`, et `--eave`, `--roof` de la tâche 2
- Produces: rien pour une autre tâche

- [ ] **Step 1: Écrire les tests**, sur les trois écrans avec 3, 4, 5 et 9 dragons :

```ts
const heights = { portrait: { 3: 128, 4: 100, 5: 74, 9: 74 }, landscape: { 3: 98, 4: 98, 5: 64, 9: 64 } };
const windows = { portrait: { 3: 48, 4: 52, 5: 32, 9: 32 }, landscape: { 3: 38, 4: 52, 5: 30, 9: 30 } };
```

| Test | Vérifie |
|---|---|
| `cards and energy keep their height` | hauteur des cartes et de `.energy` égale à `heights` |
| `the portrait keeps enough room` | hauteur du portrait d'au moins `windows` |
| `every name and power stays on the wood` | les 20 noms, les 20 pouvoirs et « Libérer », sur toutes les cartes : au moins 1 px de bois de chaque côté (`(largeur − 2 × --eave − texte) / 2`), une seule ligne |
| `nothing covers the price, the countdown or the name` | carte à 9 dragons avec une âme, prix 20 et « 88 » : les cadres du prix, des secondes, du nom et du badge ne se croisent pas ; aucun prix ne sort de l'écran ni ne touche la carte voisine |
| `the row keeps its width in landscape` | 852 × 393, 3 et 9 dragons : `#dock` fait 344 px, avant et après avoir remplacé tous les noms par « Raz-marée » |
| `the energy counter wears the dark timber` | `border-image-source` de `.energy` contient le même dessin que `#top .chip` |

- [ ] **Step 2: Les voir échouer** (commandes de la tâche 2). Expected: FAIL sur le bois du compteur, la largeur en paysage et les noms. Les hauteurs passent déjà.

- [ ] **Step 3: Régler les tailles**

| | 3 dragons | 4 | 5 et plus |
|---|---|---|---|
| `--roof` en portrait | 26 px | 20 px | 16 px |
| `--roof` en paysage | 16 px | 18 px | 12 px |
| Secondes | 36 px | 32 px | 28 px ; 22 px en bas de la fenêtre en paysage |

  - Dès 4 dragons, prix sur une étiquette au coin gauche du toit : fond `#1d130a`, bord `#8d7a3c` de 1,5 px, texte blanc, `#ffc4bb` si trop cher.
  - Paysage, 3 dragons : nom et prix à 16 px, `line-height: 1`. Paysage dès 4 dragons : nom à 13 px, `letter-spacing: -0.3px`, `--eave: 1px`.
  - Jusqu'à 350 px de large, dès 4 dragons : `--eave: 1px`, `letter-spacing: -0.4px`.
  - Paysage : `#dock { min-width: 344px }`.
  - Badge de l'âme : sur le bord droit de la fenêtre, sous le toit. Garder le dépassement actuel à droite (5 px, 6 px sur deux rangées), qui le tient loin des secondes.

- [ ] **Step 4: Habiller `.energy`** : bordure transparente de 1 px, `timber.svg` en `border-image: 24 24 29 fill / 16px 16px 21px`, fond `#2d3252` et `border-radius: 8px` comme `.chip`. Tailles et chiffres inchangés.

- [ ] **Step 5: Les voir passer.** Run: `npm run build -w packages/client`, puis en parallèle `e2e/battle-plaques.spec.ts`, `e2e/training.spec.ts`, `e2e/interface.spec.ts` et `e2e/squad.spec.ts`. Expected: PASS.

- [ ] **Step 6: Commit** : `feat: fit the battle plaques to every team and dress the energy counter`

- [ ] **Step 7: Montrer les vraies captures** à l'utilisateur : 3, 4, 5 et 9 dragons sur les trois écrans, avec tous les états. Attendre son accord avant la tâche 4.

---

### Task 4: Relecture, fluidité et résultat

**Files:**
- Modify: `docs/superpowers/specs/2026-12-25-battle-plaques-design.md` (état et résultat)

- [ ] **Step 1: Mesurer la fluidité**, seule sur la machine : même combat avec 9 dragons, dont trois pouvoirs prêts et une carte choisie. Quatre passages de 12 secondes, en alternant `feat/wish-plaques` et `feat/battle-plaques`. Expected: pas plus de 5 % d'images par seconde en moins.
- [ ] **Step 2: Reprendre le dernier `main`** s'il a changé.
- [ ] **Step 3: Faire relire toute la branche** par un relecteur neuf. Corriger ce qui compte, chaque correction avec un test vu en échec puis réussi.
- [ ] **Step 4: Toute la suite, une seule fois** : types, vitest, puis Playwright en quatre parts parallèles. Expected: PASS.
- [ ] **Step 5: Noter les résultats** dans le document. Commit : `docs: record the result of the battle plaques`
- [ ] **Step 6: Demander un combat sur un vrai iPhone** avant de fusionner : toucher, glisser une carte sur le terrain, lisibilité, fluidité.

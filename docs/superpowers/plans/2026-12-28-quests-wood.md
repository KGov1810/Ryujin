# Les quêtes gravées dans le bois : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** habiller les quêtes, leur ligne d'accueil, la carte du joueur et le bas de l'invocation en cèdre usé, écrit au fer chaud.

**Architecture:** cinq images et sept dessins dans `icons/`. `quests.css` les déclare en variables sur `:root`, puis habille les quêtes et l'accueil ; `summon.css` reprend les mêmes variables. Seule `createLine` change dans `quests.ts` : les symboles des familles, les nuages, les dragons et le tampon sont du style pur.

**Tech Stack:** TypeScript, CSS, SVG, canvas (peinture des images), Vite 8, vitest, Playwright.

**Spec:** [2026-12-28-quests-wood-design.md](../specs/2026-12-28-quests-wood-design.md)

## Global Constraints

- Branche `feat/quests-wood`. Elle est envoyée une fois le travail fini et les tests réussis ; SamsGhDev crée la pull request avec le lien.
- Commits : auteur **et** committer avec l'adresse GitHub no-reply.
- Aucun commentaire dans le code. Aucune dépendance de plus.
- Ne pas toucher : `index.html`, `style.css`, `main.ts`, la 3D, le serveur, `packages/sim`, `quest-texts.ts`, les écrans gardés en bleu (Mes âmes, Collection, Entraînement, Mon compte, équipe, fin de combat).
- Variables : `--cedar`, `--burnt-frame`, `--burnt-cloud`, `--etched-dragon`, `--grain`, `--burn: #1f0b04`, `--burn-soft: #33150a`. **Pas `--wood`** : les cartes de combat l'utilisent déjà.
- Les cinq images pèsent 200 Ko au plus ensemble. Chaque dessin pèse moins de 4 096 octets, pour que Vite le mette dans le CSS.
- Aucune balise `<text>` dans les dessins : 済 est un tracé.
- « éclats », « âme » et « Terminé » restent dans le texte de la page.
- Contraste : 4,5 pour 1, ou 3 pour 1 pour les titres d'au moins 24 px.
- Écrans : 320 × 568, 393 × 852, 852 × 393. Zone de toucher d'au moins 44 px. Aucune animation ajoutée.
- Lancer `npm run build -w packages/client` avant chaque test Playwright, qui lit le jeu construit. Donner le chemin complet du test.
- Lancer vitest depuis `C:/` avec un C majuscule.

## Review Focus

- Le décor 3D arrive après l'ouverture de l'invocation : boutons et « Tes chances » ne bougent pas (tâche 4).
- Invocation pendant le tutoriel : ni planche ni espace en trop, et rien à faire défiler (tâche 4).
- Joueur qui a tout fini : chaque ligne est tamponnée, rien ne déborde à 320 px (tâche 2).
- Gain le plus long (« +50 éclats chacun ») à côté d'un titre long et d'un daruma, à 320 px (tâche 2).
- Visiteur ou jeu hors ligne : l'accueil n'affiche ni panneau vide ni lanterne (tâche 3).

## Fichiers

| Fichier | Rôle |
|---|---|
| `packages/client/src/icons/{cedar,grain,burnt-frame,burnt-cloud,etched-dragon}.webp` (nouveaux) | planche, fondu, cadre, nuage, dragon |
| `packages/client/src/icons/{lantern,lantern-out,journey,daruma-blind,daruma-begun,daruma-done,stamp}.svg` (nouveaux) | symboles |
| `docs/art/quests-wood/paint.mjs` (nouveau) | repeint les cinq images |
| `packages/client/src/ui/quests.css` | variables, quêtes, ligne et carte de l'accueil |
| `packages/client/src/ui/quests.ts` | `createLine` |
| `packages/client/src/ui/summon.css` | bas de l'invocation |
| `packages/client/test/wood.test.ts` (nouveau) | poids et contenu des images |
| `e2e/quests.spec.ts`, `e2e/summon-scenery.spec.ts`, `e2e/lesson.spec.ts` | un ou deux tests de plus chacun |

---

### Task 1: Les images et les symboles

**Files:**
- Create: les douze images, `docs/art/quests-wood/paint.mjs`
- Test: `packages/client/test/wood.test.ts`

**Interfaces:**
- Consumes: les scripts validés de la maquette, dans le dossier temporaire `quests/` : `usedwood.mjs`, `fade.mjs`, `burnt.mjs`, `etch.mjs` (Ryusei), `art.mjs`.
- Produces: les noms de fichiers du tableau. `cedar.webp` 820 × 1640, se répète en hauteur ; `burnt-frame.webp` 360 × 360, coupe à 66 ; `burnt-cloud.webp` 960 × 126 ; `grain.webp` 410 × 230, transparent en haut et plein en bas ; `etched-dragon.webp` 512 de large.

- [ ] **Step 1: Écrire le test qui échoue**, dans `wood.test.ts`

| Test | Vérifie |
|---|---|
| `the painted pictures stay light` | la somme des cinq `.webp` est ≤ 200 × 1024 octets |
| `the symbols travel inside the style sheet` | chacun des sept `.svg` pèse < 4 096 octets |
| `the symbols need no font` | aucun ne contient `<text` |

- [ ] **Step 2: Le lancer.** `npx vitest run packages/client/test/wood.test.ts`. Attendu : échec, fichiers absents.
- [ ] **Step 3: Réunir les quatre scripts dans `paint.mjs`**, lancé par `node docs/art/quests-wood/paint.mjs`, qui écrit les cinq `.webp` dans `icons/`. Mêmes graines et mêmes couleurs que la maquette. `grain` est peint à la moitié de la taille.
- [ ] **Step 4: Écrire les sept `.svg`** depuis `art.mjs` : `lantern(true)`, `lantern(false)`, `journey()`, `daruma(0)`, `daruma(1)`, `daruma(2)`, `stamp()`. Pour 済, extraire le tracé de Yuji Boku (SIL OFL 1.1) avec `opentype.js`, installé dans un dossier temporaire.
- [ ] **Step 5: Relancer le test.** Attendu : 3 réussis. Regarder les douze images côte à côte avec la maquette.
- [ ] **Step 6: Commit** `feat: paint the used cedar and the symbols of the quests`

---

### Task 2: L'écran des quêtes

**Files:**
- Modify: `packages/client/src/ui/quests.css`, `packages/client/src/ui/quests.ts` (`createLine`)
- Test: `e2e/quests.spec.ts`

**Interfaces:**
- Consumes: les images de la tâche 1.
- Produces: les variables des contraintes sur `:root` ; `--board`, les couches de fond de la planche (lueur, bords sombres, `--cedar`), reprise par la tâche 4. Dans `.quest-gain` : `<span class="quest-unit is-shard">` et `<span class="quest-unit is-soul">`. Sur `.quest` : `is-begun` quand `0 < progress < goal`.

- [ ] **Step 1: Écrire les tests qui échouent**

| Test | Vérifie |
|---|---|
| `a reward is drawn, and still reads as words` | la ligne « Atteindre le niveau 20 » a un `.is-shard` et un `.is-soul` dont `background-image` n'est pas `none` ; le texte de `.quest-gain` est toujours `+50 éclats, 1 âme`, et celui des boss `+50 éclats chacun` |
| `the doll opens its eyes as a success moves on` | dans `#quest-success`, les lignes sans avancée, commencées et finies montrent trois dessins différents : `daruma-blind`, `daruma-begun`, `daruma-done` (`drawingOf` de `e2e/drawings.ts`) |
| `a player who finished everything sees every stamp` | avec `done: questIds` et les 3 quêtes du jour finies : chaque `.quest-count` porte le tampon et garde le texte `Terminé` ; aucun débordement aux trois tailles |

- [ ] **Step 2: Les lancer.** `npm run build -w packages/client`, puis `npx playwright test e2e/quests.spec.ts --project=android`. Attendu : les trois nouveaux échouent, les anciens réussissent.
- [ ] **Step 3: Changer `createLine`.** Le gain est coupé par `/( éclats?,?| âmes?)/` ; chaque mot trouvé devient un `quest-unit`, le reste reste du texte. Le mot est masqué par `text-indent: 100%` et `overflow: hidden`, jamais par `display`, `visibility` ou `aria-hidden`.
- [ ] **Step 4: Réécrire le style des quêtes** d'après la partie `#quests` de `umock.mjs`, avec ces différences :
  - Bois : `100% auto` au lieu de `100% 820px`, pour garder les taches rondes en largeur ; `background-attachment: local` sur la couche de bois seulement.
  - La règle `#edge:not([hidden]) ~ #quests` porte la même planche : le bois monte jusqu'en haut, sous l'encoche.
  - Symbole : `::before` du `h3` de chaque famille, 56 px. Nuage : `.ledger::before`. Daruma : `::before` des lignes de `#quest-success`.
  - Petit dragon : `#quests::before`, à droite du titre, entièrement au-dessus de `#quest-news`. Grand dragon : `#quests::after`, 250 px.
  - Tampon : fond de `.is-done .quest-count`, 52 px, texte en `color: transparent` et assez petit pour y tenir.
- [ ] **Step 5: Relancer la commande de l'étape 2.** Attendu : tout réussit.
- [ ] **Step 6: Captures** aux trois tailles, haut et bas de page ; les comparer à `docs/art/quests-wood.webp`.
- [ ] **Step 7: Commit** `feat: carve the quests in used cedar`

---

### Task 3: L'accueil

**Files:**
- Modify: `packages/client/src/ui/quests.css` (`.quest-strip`, `#quest-pips`, `#home .profile`)
- Test: `e2e/quests.spec.ts`

**Interfaces:**
- Consumes: `--cedar`, `--burnt-frame`, `--burn`, `lantern.svg`, `lantern-out.svg`.

- [ ] **Step 1: Écrire les tests qui échouent**

| Test | Vérifie |
|---|---|
| `a lantern lights up for each quest of the day` | avec 1 quête finie sur 3, les fonds des trois `#quest-pips i` sont : éteinte, allumée, éteinte |
| `a guest sees no empty sign` | `api/me` répond 401 : `.profile` et `#open-quests` sont cachés |

- [ ] **Step 2: Les lancer** comme à la tâche 2. Attendu : le premier échoue. Le second réussit déjà ; il protège l'existant.
- [ ] **Step 3: Habiller les deux panneaux** d'après la partie `#home` de `umock.mjs`. La barre d'expérience devient une braise dans une rainure noircie. Limiter tout à `#home`, car `.bar` sert ailleurs. Garder la pastille dorée des nouvelles et l'enfoncement au toucher.
- [ ] **Step 4: Relancer.** Attendu : tout réussit, dont `everything fits on the smallest phone and sideways`.
- [ ] **Step 5: Captures** de l'accueil aux trois tailles, avec un pseudo de 16 lettres.
- [ ] **Step 6: Commit** `feat: hang the quests of the day on a wooden sign`

---

### Task 4: L'invocation

**Files:**
- Modify: `packages/client/src/ui/summon.css`
- Test: `e2e/summon-scenery.spec.ts`, `e2e/lesson.spec.ts`

**Interfaces:**
- Consumes: `--board`, `--grain`, `--burn`, `--burn-soft`.

- [ ] **Step 1: Écrire les tests qui échouent**

| Fichier | Test | Vérifie |
|---|---|---|
| `summon-scenery` | `the night fades into the carved board` | avec `has-sanctuary`, `.ledgers::before` porte `cedar` et un masque ; « Tes chances » a la couleur `--burn` ; `#tally` a un fond foncé opaque. Sans le décor, `.ledgers::before` n'a pas d'image |
| `lesson` | `the lesson stays in the night` | pendant une étape, `.ledgers::before` n'a pas d'image, et `.ledgers` n'a pas de marge intérieure |

- [ ] **Step 2: Les lancer.** `npx playwright test e2e/summon-scenery.spec.ts e2e/lesson.spec.ts --project=android`. Attendu : le premier échoue.
- [ ] **Step 3: Poser la planche** sur `.has-sanctuary #summon:not(.is-lesson) .ledgers::before`, d'après `umock.mjs` :
  - Le fond de nuit actuel (`border-image` de `.ledgers`) reste dessous : le fondu se fait sur lui, et la 3D peut s'arrêter comme avant.
  - Bois noirci en haut, puis masque `--grain` sur 190 px.
  - Côtés : 28 px de débord, 20 px sous 350 px de large, pour ne pas créer de défilement.
  - L'espace au-dessus de « Tes chances » s'ajoute **avec ou sans** `has-sanctuary`. Sinon, le titre sauterait à l'arrivée du décor.
  - `.ledgers` grandit pour couvrir le bas des grands écrans.
- [ ] **Step 4: Graver les textes** (`.ledger h3`, `.ledger > p`) et poser `#tally` et `#history-days` sur une plaque `#1a0a05`, coins de 12 px, marge intérieure de 12 px.
- [ ] **Step 5: Relancer.** Attendu : tout réussit, dont `the buttons and the rates stay in place when the sanctuary arrives`.
- [ ] **Step 6: Captures** aux trois tailles, haut, raccord et bas de page, plus une étape du tutoriel.
- [ ] **Step 7: Commit** `feat: fade the night of the summoning page into the carved board`

---

### Task 5: Dernières vérifications et envoi

**Files:**
- Modify: la spec (état et partie « Résultat »)

- [ ] **Step 1: Mesurer le contraste** sur les captures des trois écrans, avec la méthode de `ucontrast.mjs`. Attendu : 4,5 au moins, 3 pour les grands titres. Corriger la couleur ou le halo sinon.
- [ ] **Step 2: Essayer dans WebKit** (Playwright, iPhone 14) : la planche défile avec les quêtes, et le masque du raccord s'affiche. Ce n'est pas un vrai iPhone.
- [ ] **Step 3: Reprendre `origin/main`**, puis lancer en deux groupes :
  - `npm run typecheck` et `npx vitest run packages/client/test/wood.test.ts packages/client/test/quests.test.ts packages/client/test/summon.test.ts`
  - `npx playwright test e2e/quests.spec.ts e2e/summon.spec.ts e2e/summon-scenery.spec.ts e2e/lesson.spec.ts --project=android`

  Attendu : tout réussit.
- [ ] **Step 4: Relire la branche** entière, corriger, puis noter le résultat dans la spec.
- [ ] **Step 5: Vérifier les adresses** de tous les commits, puis envoyer `feat/quests-wood`.
- [ ] **Step 6: Donner le lien** de la pull request prérempli. Le texte dit : ce qui change, les lignes touchées dans `quests.ts` et `quests.css` (fichiers de Kévin), la carte du joueur, que la suite complète n'a pas été lancée, et qu'il reste l'essai sur un vrai iPhone.

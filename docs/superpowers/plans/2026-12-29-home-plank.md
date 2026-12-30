# L'accueil sur une planche, avec Ryujin : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** remplacer Okibi par Ryujin sur l'accueil et graver toute la page sur une planche de cèdre.

**Architecture:** un conteneur `#board` dans `index.html` porte le contenu de `#home`. Un nouveau `ui/home.css`, chargé après `wood.css`, dessine la planche et pose Ryujin en `#home::before`. Le dragon 3D de l'accueil et son calcul de place sont supprimés.

**Tech Stack:** CSS, TypeScript, Vite 8, vitest, Playwright.

**Spec:** [2026-12-29-home-plank-design.md](../specs/2026-12-29-home-plank-design.md)

## Global Constraints

- Branche `feat/home-plank`, partie du dernier `origin/main`. Rien n'est envoyé sans l'accord de SamsGhDev.
- Commits : auteur **et** committer avec l'adresse GitHub no-reply.
- Aucun commentaire dans le code. Aucune dépendance ni image de jeu en plus.
- Fichiers partagés (`index.html`) : seulement les lignes nécessaires. Ne pas toucher `style.css`, `lesson.css`, `quests.css`, `wood.css`.
- Écrans : 320 × 568, 393 × 852, 852 × 393. Boutons d'au moins 44 px. Contraste d'au moins 4,5 pour 1.
- `npm run build -w packages/client` avant Playwright. Vitest depuis `C:/` avec un C majuscule. Un seul worker.

## Review Focus

- Bulle d'aide affichée sur 320 × 568 : elle ne couvre pas le visage de Ryujin.
- Aide des quêtes : `#open-quests` garde `is-pointed`, sans contour. « Mes âmes » garde le sien.
- Sans compte ou hors ligne, la planche est plus courte : les pieds de Ryujin la touchent toujours.
- Rapport de « Tester ce téléphone » affiché : la page peut défiler jusqu'au bout.
- Équipe sans Okibi : son modèle est libéré comme les autres, et se recharge s'il est repris.

---

### Task 1: retirer le dragon 3D de l'accueil

**Files:**
- Delete: `packages/client/src/theatre/hero.ts`, `packages/client/src/ui/hero-room.ts`, `packages/client/src/ui/room.ts`, `packages/client/test/room.test.ts`
- Modify: `packages/client/src/theatre/theatre.ts`, `packages/client/src/theatre/view.ts`, `packages/client/src/main.ts`, `packages/client/src/scene/models.ts`
- Test: `packages/client/test/remote.test.ts`

**Interfaces:**
- Produces: `View = { summon: SummonView | null; isHidden: boolean }`, `nothing: View = { summon: null, isHidden: false }`. `HeroRoom` et `homeDragon` n'existent plus.

- [x] **Step 1:** retirer `hero: null` de l'appel `show.update` dans `remote.test.ts`, puis lancer `npm run typecheck`. Attendu : échec, `hero` est requis.
- [x] **Step 2:** supprimer les quatre fichiers et toute référence à `Hero`, `HeroRoom`, `heroRoom`, `homeDragon`. `releaseDragonModels` ne garde plus que `team`. Retirer `LONGEST_FRAME` et `previous` de `Theatre`, qui ne servaient qu'au dragon.
- [x] **Step 3:** `grep -rnE "heroRoom|HeroRoom|homeDragon|roomAbove|hero\.ts" packages e2e scripts --include=*.ts` ne rend rien, `npm run typecheck` passe.
- [x] **Step 4:** `npx vitest run packages/client/test/remote.test.ts` passe.
- [x] **Step 5:** commit `refactor: take the 3D dragon off the home page`.

### Task 2: la planche et Ryujin

**Files:**
- Create: `packages/client/src/ui/home.css`, `e2e/home.spec.ts`
- Modify: `packages/client/index.html` (ouvrir et fermer `<div id="board">` dans `#home`, retirer la ligne `.kanji` de `#home`), `packages/client/src/main.ts` (import de `./ui/home.css` après `wood.css`), `e2e/iphone.spec.ts`, `e2e/lesson.spec.ts`

**Interfaces:**
- Consumes: `--burnt-frame`, `--cedar`, `--burn`, `--char`, `--scorch` de `quests.css` ; `icons/ryujin.webp`.
- Produces: `#board`, contenant tout le contenu de `#home` dans le même ordre.

- [x] **Step 1:** écrire `e2e/home.spec.ts`, avec `/api/me` simulé comme dans `iphone.spec.ts`, pour chaque écran et chaque état (connecté, 401 `signed-out`, requête coupée) :
  - `Ryujin stands on the plank` : le fond de `#home::before` contient `ryujin`, `scrollHeight - clientHeight` et `scrollWidth - clientWidth` valent 0, chaque bouton visible fait au moins 44 px et reste dans les bords de `#board`.
  - En hauteur, le bas de `#home::before` est entre 0 et 20 px sous le haut de `#board` (le haut de `#board` plus la marge négative calculée).
  - `the tip of the quests has no outline` : `tips: ['quests']`, `#open-quests` a la classe `is-pointed` et `outline-style: none`. Avec `tips: ['souls']` et `sealed: 1`, `#open-hoard` a `outline-style: solid`.
  - `Ryujin leaves room for a tip` : bulle visible, `scale` de `#home::before` vaut `0.72` ; sur 393 × 852, le bas de `#toast` est au-dessus de Ryujin réduit.
  - `Ryujin stays still with reduced motion` : avec `reducedMotion: 'reduce'`, `animation-iteration-count` vaut `1`.
- [x] **Step 2:** construire, lancer `npx playwright test e2e/home.spec.ts --project=android --workers=1`. Attendu : échec, `#board` n'existe pas.
- [x] **Step 3:** modifier `index.html` et `main.ts`, puis écrire `home.css` avec les valeurs de la maquette validée :
  - Ryujin : `flex: 0 1 250px`, marge basse de -14 px, `transform-origin: bottom`, `scale: 0.72` sous `body:has(#toast.is-visible)` en 240 ms, respiration `scaleY(1.018)` en 3,2 s alternée.
  - `#board` : largeur `min(100%, 370px)`, cadre brûlé de 30 px, espaces de 10 px, titre de 70 px, collé en bas avec 12 px de marge plus la zone sûre. `margin-top: 0`, sinon Ryujin flotte.
  - `#home .quest-strip.is-pointed` : ni contour ni animation. Message hors ligne sur plaque noircie.
  - `max-height: 700px` : espaces de 6 px, titre de 46 px, boutons de 48 px, liens de 16 px.
  - Largeur (`max-height: 520px`) : deux colonnes, planche de `min(50%, 400px)`, Ryujin à 74 % de la hauteur, titre de 32 px, boutons de 44 px.
- [x] **Step 4:** relancer `home.spec.ts`. Attendu : réussi.
- [x] **Step 5:** adapter les tests existants :
  - `iphone.spec.ts` : `the entry page leaves room for the dragon above the title` devient `the entry page leaves room for Ryujin above the plank` et mesure `#board`.
  - `lesson.spec.ts` : supprimer `a player past the lesson never downloads Ryujin`, qui n'est plus vrai puisque l'accueil l'affiche.
- [x] **Step 6:** commit `feat: carve the home page and let Ryujin stand on it`.

### Task 3: vérifier et livrer

**Files:**
- Create: `docs/art/home-plank.webp`
- Modify: `docs/superpowers/specs/2026-12-29-home-plank-design.md` (état et résultat)

- [x] **Step 1:** lancer les tests de navigateur touchés, un worker : `home`, `iphone`, `lesson`, `buttons`, `interface`, `quests`, plus `hoard` avec `-g "home screen fits"` et `tenkaku` avec `-g "tip"`. Tout passe.
- [x] **Step 2:** captures des trois tailles et trois états, avec et sans bulle, et contraste mesuré sur le bois. Les assembler dans `docs/art/home-plank.webp`.
- [x] **Step 3:** noter le résultat dans la fiche, avec ce qui n'a pas été vérifié (vrai iPhone, suite complète).
- [x] **Step 4:** `git merge-tree --write-tree --name-only HEAD origin/feat/tenkaku-look` : aucun conflit. Commit `docs: record the result of the home plank`.
- [ ] **Step 5:** demander l'accord de SamsGhDev avant d'envoyer la branche et d'ouvrir la pull request, qui signale les fichiers du côté de Kévin.

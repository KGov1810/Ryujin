# Les autres menus gravés dans le bois : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** passer tous les menus restants au cèdre usé, écrit au fer chaud.

**Architecture:** un seul fichier, `ui/wood.css`, importé en dernier dans `main.ts`. Il reprend les variables de `quests.css` (`--board`, `--cedar`, `--burnt-frame`, `--etched-dragon`, `--burn`, `--char`, `--ember`, `--scorch`, `--groove`). Aucun HTML ni TypeScript ne change, sauf cette ligne.

**Tech Stack:** CSS, Vite 8, Playwright.

**Spec:** [2026-12-28-wood-menus-design.md](../specs/2026-12-28-wood-menus-design.md)

## Global Constraints

- Branche `feat/wood-menus`. Rien n'est envoyé sans l'accord de SamsGhDev.
- Commits : auteur **et** committer avec l'adresse GitHub no-reply.
- Aucun commentaire dans le code. Aucune dépendance, aucune image de plus.
- Ne pas toucher : `index.html`, `style.css`, les styles de Kévin, la 3D, le serveur, `packages/sim`.
- Menus au bois : `#hoard`, `#collection`, `#training`, `#account`, `#join`, `#recover`, `#code`, `#squad`, `#result`. S'y ajoutent `#dossier`, `#soul-sheet` et `#visit-card`.
- Restent tels quels : `#veil` (pause), `#sheet` (fiche de la carte), le combat, `#ceremony`, `#hatching`, les couleurs de rareté et d'élément.
- Couleurs : texte `var(--burn)` avec `--scorch` ; plaques `var(--char)` ; fond des listes `#1f0d07` ; bord des plaques `#6b3a18` ; champs `#f6e6c6`.
- Contraste : 4,5 pour 1, ou 3 pour 1 pour les titres d'au moins 24 px.
- Écrans : 320 × 568, 393 × 852, 852 × 393. Zone de toucher d'au moins 44 px. Aucune animation ajoutée.
- `npm run build -w packages/client` avant chaque test Playwright. Au plus 4 navigateurs à la fois.

**Point de départ :** la feuille validée en images, `ryujin-welcome/.superpowers/menus/menus.css`, et le script de captures `menus.mjs` à côté. Les règles y sont déjà ; les tâches disent quoi reprendre et quoi changer.

## Review Focus

- Jeu installé sur iPhone : `#edge` est visible et ses règles repassent au bleu. Le bois doit gagner dans les deux cas (tâche 1).
- Message d'erreur sur le bois : rouge clair illisible sans plaque (tâches 1 et 2).
- Fiche d'un dragon jamais obtenu, et dragon au maximum de fusions : ces états ne sont pas sur les images (tâche 2).
- Combat perdu, sans gains ni âme, et combat gagné avec trois lignes de quêtes : rien ne déborde à 320 px (tâche 3).
- `.soul-badge` et `.bar` servent aussi pendant le combat ou à l'accueil : `#tray`, `#details` et `#home` ne changent pas (tâche 2).

---

### Task 1: La planche commune et les pages simples

**Files:**
- Create: `packages/client/src/ui/wood.css`, `e2e/wood.spec.ts`
- Modify: `packages/client/src/main.ts` (une ligne, `import './ui/wood.css';`, après `visit.css`), `e2e/iphone.spec.ts` (le test de la bande du haut pour `#account`)

**Interfaces:**
- Produces: la liste des neuf menus en tête de `wood.css` ; dans `wood.spec.ts`, `openAs(page, part?)`, `showOnly(page, id)` (cache les autres `.panel`) et `expectBoard(page, id)`, repris par les tâches 2 et 3.

- [ ] **Step 1: Écrire les tests qui échouent**, dans `e2e/wood.spec.ts`

| Test | Vérifie |
|---|---|
| `every menu is carved in the same board` | pour chacun des neuf menus, `#edge` caché puis visible : `background-image` contient `cedar`, `color` vaut `rgb(26, 8, 3)`, et le fond de `body` vaut `rgb(156, 114, 72)` |
| `the battle, its pause and the map keep the night` | `#veil` et `#sheet` : `background-image` sans `cedar` |
| `an error stays readable on the wood` | `#recover-error` et `#join-error` remplis : fond `rgb(26, 10, 5)` ; vides : cachés |
| `the entry pages fit on every phone` | `#join` (avec `#join-install`), `#recover`, `#code`, `#account`, `#training` : aucun débordement en largeur aux trois tailles, et chaque bouton fait au moins 44 px |

- [ ] **Step 2: Les lancer.** `npm run build -w packages/client`, puis `npx playwright test e2e/wood.spec.ts --project=android`. Attendu : les trois premiers échouent.
- [ ] **Step 3: Écrire `wood.css`** avec, depuis `menus.css` : la planche et la couleur des neuf menus, le fond de `body`, les textes, les erreurs, les barres, `.notice`, `.form input`, `#code-value`, `.wearer`, `#drill-everyone`, et le dragon gravé des quatre pages d'entrée. Différence avec la maquette :
  - En paysage (`max-height: 520px`), la couche de cèdre passe à `118% auto`, centrée. Les fentes sortent de l'écran au lieu de passer derrière les titres.
- [ ] **Step 4: Mettre à jour `iphone.spec.ts`.** Pour `#account`, la bande du haut attend maintenant le bois : fond `rgb(156, 114, 72)` et `cedar`. `#veil` garde `expectMistAtTheTop`.
- [ ] **Step 5: Relancer** `npx playwright test e2e/wood.spec.ts e2e/iphone.spec.ts e2e/account.spec.ts e2e/training.spec.ts e2e/buttons.spec.ts --project=android`. Attendu : tout réussit.
- [ ] **Step 6: Commit** `feat: carve the entry pages and the training in used cedar`

---

### Task 2: Les âmes, la collection et la fiche

**Files:**
- Modify: `packages/client/src/ui/wood.css`
- Test: `e2e/wood.spec.ts`

**Interfaces:**
- Consumes: `openAs`, `expectBoard`.

- [ ] **Step 1: Écrire les tests qui échouent**

| Test | Vérifie |
|---|---|
| `the souls keep their colours on charred plates` | `#hoard .soul-shelf` et `#hoard-odds li` ont un fond sombre ; le titre « Rares » garde sa couleur `--shine` ; le bouton « Recycler » n'est plus bleu |
| `the sheet of a dragon is carved, whatever its state` | fiche d'un dragon possédé, jamais obtenu, et à 5 fusions : texte `rgb(26, 8, 3)`, aucun débordement aux trois tailles |
| `the soul picker rises as a board` | `#soul-sheet` contient `cedar` ; l'âme portée garde sa coche |
| `a card in battle keeps its look` | en combat, `background-color` et `border-color` de `#details` et des cartes de `#tray` identiques avec et sans `wood.css` (feuille désactivée dans la page) |

- [ ] **Step 2: Les lancer** comme à la tâche 1. Attendu : les trois premiers échouent, le dernier réussit et protège le combat.
- [ ] **Step 3: Reprendre de `menus.css`** les règles de `#nest`, `#hoard-odds`, `.soul-shelf`, `.lot`, `.collectible`, `.shelf`, `#dossier`, `.dossier-*`, `.marks`, `.soul-slot`, `#soul-sheet`, `#soul-shelves`. Différence :
  - En paysage, `#nest` a 22 px d'espace en haut : le nombre d'âmes ne touche plus le cadre.
- [ ] **Step 4: Relancer** `npx playwright test e2e/wood.spec.ts e2e/hoard.spec.ts e2e/collection.spec.ts e2e/souls.spec.ts --project=android`. Attendu : tout réussit.
- [ ] **Step 5: Commit** `feat: carve the souls and the collection in used cedar`

---

### Task 3: L'équipe, la fin de combat et les visites

**Files:**
- Modify: `packages/client/src/ui/wood.css`
- Test: `e2e/wood.spec.ts`

**Interfaces:**
- Consumes: `openAs`, `expectBoard` ; `openMap`, `openCard`, `startCard` de `explorer.ts`.

- [ ] **Step 1: Écrire les tests qui échouent**

| Test | Vérifie |
|---|---|
| `the team page and its footer are one board` | `#squad` et `#squad footer` contiennent `cedar` ; `#squad-event` et `#squad-rule` sont sur une plaque sombre |
| `a victory and a defeat are carved, and fit` | victoire avec bilan des âmes, âme gagnée et trois lignes de quêtes ; défaite : `#gains` encadré, lignes de quêtes `rgb(26, 8, 3)`, aucun débordement aux trois tailles |
| `the guide speaks from a wooden sign` | `#visit-card` contient `cedar`, texte `rgb(26, 8, 3)`, boutons d'au moins 44 px |

- [ ] **Step 2: Les lancer** comme à la tâche 1. Attendu : les trois échouent.
- [ ] **Step 3: Reprendre de `menus.css`** les règles de `.threat`, `#squad-*`, `#squad footer`, `#gains`, `#gains-quests`, `#gains-soul`, `#report-*`, `#visit-*`.
- [ ] **Step 4: Relancer** `npx playwright test e2e/wood.spec.ts e2e/squad.spec.ts e2e/visits.spec.ts e2e/quests.spec.ts e2e/back.spec.ts --project=android`. Attendu : tout réussit.
- [ ] **Step 5: Commit** `feat: carve the team, the end of a battle and the guide in used cedar`

---

### Task 4: Mesures et captures

**Files:**
- Modify: `docs/superpowers/specs/2026-12-28-wood-menus-design.md` (état et résultat) ; `wood.css` si une mesure échoue

- [ ] **Step 1: Captures** des neuf menus, de la fiche, du choix d'une âme, de la défaite et d'une visite, aux trois tailles. Les comparer à `docs/art/wood-menus.webp`.
- [ ] **Step 2: Contraste.** Adapter `contrast.mjs` des quêtes à ces écrans, états d'erreur compris. Attendu : aucun texte sous la limite.
- [ ] **Step 3: Format iPhone.** Dans WebKit à 393 × 852 : la planche défile avec Mes âmes et la Collection, et le bois monte sous l'encoche.
- [ ] **Step 4: Corriger ce qui échoue**, chaque correction avec son test dans `wood.spec.ts`.
- [ ] **Step 5: Écrire le résultat dans la spec** : mesures, défauts corrigés, et ce qui n'a pas été vérifié.
- [ ] **Step 6: Commit** `docs: record how the wooden menus were checked`

---

## Avant la pull request

- [ ] `npm run typecheck`. Attendu : aucune erreur.
- [ ] `git fetch origin`, puis remettre la branche à jour si `main` a bougé, et relancer les tests des tâches 1 à 3, en 4 groupes au plus.
- [ ] Vérifier les adresses de tous les commits, puis demander l'accord avant d'envoyer.
- [ ] La pull request dit : suite complète non lancée, une ligne dans `main.ts`, `iphone.spec.ts` changé pour « Mon compte », essai sur un vrai iPhone à faire avant la fusion.

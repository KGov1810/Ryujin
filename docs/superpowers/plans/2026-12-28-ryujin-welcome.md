# Ryujin accueille le nouveau joueur : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** montrer Ryujin, en costume de dragon du Nouvel An, sur la page « Bienvenue » du tutoriel.

**Architecture:** une image rendue dans Blender, posée en fond de `#lesson-dragons`. Cette boîte est vide à la première page seulement, donc `:empty` suffit : aucun code TypeScript ne change.

**Tech Stack:** Blender 5.3 (Python), CSS, Vite 8, vitest, Playwright.

**Spec:** [2026-12-28-ryujin-welcome-design.md](../specs/2026-12-28-ryujin-welcome-design.md)

## Global Constraints

- Branche `feat/ryujin-welcome`. Rien n'est envoyé sans l'accord de SamsGhDev.
- Commits : auteur **et** committer avec l'adresse GitHub no-reply.
- Aucun commentaire dans le code. Aucune dépendance de plus.
- Ne pas toucher : `lesson.ts`, `lesson-texts.ts`, `index.html`, `main.ts`, `style.css`, la 3D, le serveur.
- `ryujin.webp` : fond transparent, 900 px de haut, 160 Ko au plus.
- Ryujin fait 64 % de la hauteur de `#lesson-dragons`, posé en bas, centré.
- Écrans : 320 × 568, 393 × 852, 852 × 393.
- `npm run build -w packages/client` avant chaque test Playwright. Vitest se lance depuis `C:/` avec un C majuscule.

## Review Focus

- Le joueur sort du tutoriel puis ouvre l'invocation : ni Ryujin, ni son image demandée.
- Le joueur reprend le tutoriel à l'étape 1 ou 2 : les dragons sont là, Ryujin non.
- Le décor 3D ne se charge pas : Ryujin est quand même visible.
- L'image arrive tard ou jamais : le titre, le texte et le bouton ne bougent pas.
- Animations réduites : il apparaît sans glisser (déjà réglé pour tout le jeu dans `style.css`).

---

### Task 1: L'image de Ryujin

**Files:**
- Create: `docs/art/ryujin-welcome/kit.py`, `docs/art/ryujin-welcome/ryujin.py`, `docs/art/ryujin-welcome/render.mjs`, `packages/client/src/icons/ryujin.webp`
- Test: `packages/client/test/ryujin.test.ts`

**Interfaces:**
- Consumes: les fichiers validés de la maquette, dans `.superpowers/ryujin/model/` : `kit.py`, `toonkit.py`, `ryujin-final.py`, lancés avec `MASK=1`.
- Produces: `packages/client/src/icons/ryujin.webp`, repris par la tâche 2.

- [ ] **Step 1: Écrire le test qui échoue**

```ts
it('Ryujin stays light', () => {
  expect(statSync(new URL('../src/icons/ryujin.webp', import.meta.url)).size).toBeLessThanOrEqual(160 * 1024);
});
```

- [ ] **Step 2: Le lancer.** `npx vitest run packages/client/test/ryujin.test.ts`. Attendu : échec, fichier absent.
- [ ] **Step 3: Ranger les scripts.** `kit.py` réunit `kit.py` et `toonkit.py`. `ryujin.py` ne garde que la version sans visage : ni `MASK`, ni les parties du visage humain, ni les caméras `face`, `side`, `back`. Aucun commentaire.
- [ ] **Step 4: Écrire `render.mjs`**, lancé par `node docs/art/ryujin-welcome/render.mjs <blender>`. Il rend l'image à 1600 px et 128 passes, coupe le vide autour, la ramène à 900 px de haut et écrit le `.webp` en qualité 0,86. Reprendre la découpe de `.superpowers/ryujin/welcome.mjs`.
- [ ] **Step 5: Lancer le script et relancer le test.** Attendu : réussi. Comparer l'image à `docs/art/ryujin-welcome.webp` : même personnage, aucun morceau manquant.
- [ ] **Step 6: Commit** `feat: paint Ryujin in his New Year costume`

---

### Task 2: Ryujin sous le torii

**Files:**
- Modify: `packages/client/src/ui/lesson.css`, `docs/step-6.md` (ligne « Ryujin qui accueille le nouveau joueur »)
- Test: `e2e/lesson.spec.ts`

**Interfaces:**
- Consumes: `icons/ryujin.webp` ; l'animation `lesson-join`, déjà dans `lesson.css`.

- [ ] **Step 1: Écrire les tests qui échouent**, avec `openAs` et `newcomer` du même fichier

| Test | Vérifie |
|---|---|
| `Ryujin greets the newcomer, then leaves his place to the dragon` | étape 0 : le `background-image` de `#lesson-dragons` contient `ryujin` ; étape 1 : il vaut `none`, et un portrait est affiché |
| `Ryujin keeps clear of the title on every phone` | aux trois tailles, étape 0 : 64 % de la hauteur de la boîte, moins de 100 % de sa largeur, et la boîte finit au-dessus de `#lesson-title` (en largeur : à gauche de `#lesson`) |
| `a player past the lesson never downloads Ryujin` | `lesson: null`, invocation ouverte : aucune requête vers `/ryujin-` |

- [ ] **Step 2: Les lancer.** `npm run build -w packages/client`, puis `npx playwright test e2e/lesson.spec.ts --project=android`. Attendu : les deux premiers échouent ; le troisième réussit déjà et protège la suite.
- [ ] **Step 3: Ajouter une règle** `#lesson-dragons:empty` : fond `ryujin.webp`, `center bottom / auto 64% no-repeat`, ombre portée `0 10px 12px rgb(6 8 18 / 0.6)`, animation `lesson-join` identique à celle des portraits.
- [ ] **Step 4: Relancer la commande de l'étape 2.** Attendu : tout réussit.
- [ ] **Step 5: Captures** aux trois tailles, avec le décor 3D puis sans la classe `has-sanctuary`. Les comparer à `docs/art/ryujin-welcome.webp`.
- [ ] **Step 6: Mettre à jour les documents.** `docs/step-6.md` : Ryujin est fait. Spec : état « construit », mesures, et ce qui n'a pas été vérifié.
- [ ] **Step 7: Commit** `feat: let Ryujin welcome the new player`

---

## Avant la pull request

- [ ] `npm run typecheck`. Attendu : aucune erreur.
- [ ] `git fetch origin`, puis remettre la branche à jour si `main` a bougé, et relancer les deux commandes de test.
- [ ] Vérifier les adresses de tous les commits, puis demander l'accord avant d'envoyer.
- [ ] La pull request dit : suite complète non lancée, lignes ajoutées dans `lesson.css`, essai sur un vrai iPhone à faire avant la fusion.

# Okibi, Shizuku et Hibana : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** rendre dans le jeu les trois films validés et le nouveau modèle de Shizuku, sans ralentir le jeu avec 9 dragons.

**Architecture:** un nouveau dessin de sol, `Spreads`, fait grandir puis disparaître une forme irrégulière le long des cases du chemin, avec deux aspects : eau et sol brûlé. Chaque dragon a son fichier dans `casts/`, comme les 17 autres. Les anciens effets des trois dragons sont supprimés s'ils ne servent plus.

**Tech Stack:** TypeScript, three.js 0.188, vitest, Blender 5.3 (en arrière-plan).

**Spec:** [2026-12-24-starter-dragons-design.md](../specs/2026-12-24-starter-dragons-design.md)

## Global Constraints

- `packages/sim` et `packages/server` ne changent pas. Aucune dépendance de plus.
- Limites par attaque : 40 particules, 24 rubans, 24 cristaux, 5 anneaux, 16 pièces, 6 coulées. Par pouvoir : 400, 130, 200, 40, 160 pièces, 40 coulées.
- Un pouvoir dure 2,5 s au plus, sauf sa trace au sol : 4 s au plus. Une attaque touche en 0,26 s au plus.
- Un seul dessin de plus par image pour l'eau et le sol brûlé, aucun au repos. Les 17 autres sorts dépassent déjà la limite de 12 (jusqu'à 30 de plus avec neuf pouvoirs au même instant).
- Dessin sur 60 à 65 % du rayon. Aucune forme ne se lit comme un cercle.
- Mouvements réduits (`isCalm()`) : même sol, ni secousse, ni obscurité, 30 % des débris.
- Pièces 3D : 500 Ko au maximum au total. Modèle de Shizuku : fichiers plus légers que les actuels.
- Les dossiers `films/` et `models/` de `docs/superpowers` restent sur la machine.

## Review Focus

- Ennemis loin les uns des autres sous l'Orage : aucun éclair ne traverse la carte (tâche 4).
- Cristal qui tomberait sur un ennemi, un dragon ou au milieu du chemin : il se décale (tâche 4).
- Chemin qui tourne ou avec un détour : la nappe d'eau n'a ni trou ni coupure droite (tâche 1).
- Deux Déluges qui se recouvrent : pas de bande plus sombre à la jonction (tâche 1).
- Partie quittée ou recommencée pendant un pouvoir : aucune eau ni braise ne reste (tâche 1).

---

### Task 1: Le dessin de sol partagé (Opus)

**Files:** Create `packages/client/src/scene/spreads.ts` ; Modify `scene/effects.ts` ; Test `packages/client/test/spreads.test.ts`

**Interfaces:**
- Consumes: `Pool`, `Road`, `roadPath` de `casts/ground.ts`.
- Produces: `effects.spreads.cover(look: 'water' | 'scorch', cells: readonly THREE.Vector3[], { from, reach, grow, hold, fade }: SpreadStyle): void`. `from` est le point de départ, les trois durées sont en secondes.

- [ ] Écrire les tests : une case par point reçu ; une case proche de `from` s'ouvre avant une case lointaine ; plus rien de visible après `grow + hold + fade` ; un seul dessin pour les deux aspects ; rien au repos ; `effects` vidé quand la partie recommence. Lancer : échec.
- [ ] Écrire `spreads.ts` : eau à bord d'écume, puis sol mouillé qui s'éclaircit ; sol brûlé à bord de braise qui palpite, puis cendre. Les tests passent.
- [ ] Filmer l'eau et le sol brûlé dans un virage et comparer avec les films.

### Task 2: Okibi (Opus)

**Files:** Create `casts/okibi.ts`, `test/okibi.test.ts` ; Modify `spells.ts`, `reactions.ts` (`okibi: both('char')`)

**Interfaces:** Consumes `effects.spreads.cover('scorch', …)`.

- [ ] Écrire les tests : l'attaque reste dans son cône et brûle le sol sous la cible ; le Brasier brûle les cases du chemin de la zone, garde au plus 60 % des flammes du film au moment le plus fort, et sa trace finit à 4 s. Lancer : échec.
- [ ] Écrire le sort jusqu'à ce que ces tests, `budget.test.ts` et `signatures.test.ts` passent.
- [ ] Filmer, comparer avec `films/okibi.png`, corriger.

### Task 3: Shizuku, le sort (Opus)

**Files:** Create `casts/shizuku.ts`, `test/shizuku.test.ts` ; Modify `spells.ts`

**Interfaces:** Consumes `effects.spreads.cover('water', …)`.

- [ ] Écrire les tests : la goutte touche en 0,26 s au plus et laisse une flaque étirée ; le Déluge couvre les cases du chemin de la zone ; l'eau est partie à 2,5 s et le sol finit de sécher à 4 s. Lancer : échec.
- [ ] Écrire le sort jusqu'à ce que ces tests, `budget.test.ts` et `signatures.test.ts` passent.
- [ ] Filmer, comparer avec `films/shizuku.png`, corriger.

### Task 4: Hibana (Opus)

**Files:** Create `casts/hibana.ts`, `test/hibana.test.ts` ; Modify `spells.ts`, `reactions.ts`, `enemies.ts` (réaction `crystal`, teinte turquoise)

- [ ] Écrire les tests : un cristal tombe à plus de 0,8 d'un ennemi et à plus de 1,2 d'un dragon ; aucun éclair ne dépasse 4 de long ; au plus 8 cristaux et 10 éclairs à la fois ; tout éclate avant 2,5 s. Lancer : échec.
- [ ] Écrire le sort jusqu'à ce que ces tests, `budget.test.ts` et `signatures.test.ts` passent.
- [ ] Filmer, comparer avec `films/hibana.png`, corriger.

### Task 5: Le modèle de Shizuku (Sonnet)

**Files:** Modify `scripts/models.ts` (`shizuku: { height: 2.6, turn: 0, depth: 1, detail: dragon }`), `scene/dragons.ts` (bouche en `(0.04, 1.67, 1.27)`, retrait de `slender` et de son code), `public/models/shizuku.*`, `public/portraits/shizuku.webp`, `public/models/SOURCES.md`

- [ ] Écrire le test : la goutte part de la nouvelle bouche et Shizuku fait face à sa cible. Lancer : échec.
- [ ] Poser les fichiers déjà convertis, retirer `slender`, refaire le portrait. Le test passe.
- [ ] Comparer avant et après en jeu, au repos et en attaque.

### Task 6: Vérification

- [ ] Supprimer `breathe`, `blaze`, `surge`, `lob`, `strike` et `storm` de `effects.ts` s'ils ne servent plus.
- [ ] Lancer `npm run build`, `npm test`, `npm run e2e`, puis la mesure avec 9 dragons (Haiku).
- [ ] Faire relire l'ensemble par un assistant neuf (Opus) et corriger ce qu'il trouve.
- [ ] **Envoyer une vidéo du jeu par dragon et attendre la validation de l'utilisateur**, puis enregistrer sur `feat/starter-dragons`.

La tâche 1 passe d'abord. Les tâches 2, 3, 4 et 5 se font ensuite en parallèle, chacune dans ses fichiers ; `spells.ts` et `reactions.ts` sont branchés à la fin, en une fois.

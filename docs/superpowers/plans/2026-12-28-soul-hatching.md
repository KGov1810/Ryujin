# L'éclosion d'une âme : plan de construction

> **Pour les agents :** SOUS-COMPÉTENCE OBLIGATOIRE : superpowers:executing-plans ou superpowers:subagent-driven-development, tâche par tâche. Les étapes utilisent des cases (`- [ ]`).

**But :** remplacer l'ouverture d'une âme par une vraie éclosion : autel en cèdre, fissures qui montent, coquille en morceaux, dragon de lumière qui devient le médaillon.

**Architecture :** `hatch-shots.ts` calcule l'état de la scène à partir du temps et de la rareté, sans rien dessiner. `hatch-scene.ts` dessine cet état dans un `canvas`. `soul-ceremony.ts` garde la fenêtre, les boutons, le médaillon et les mots, et gagne une étape `flight`.

**Technique :** TypeScript, canvas 2D, Blender 5.3 pour les images, vitest, Playwright.

**Spec :** `docs/superpowers/specs/2026-12-28-soul-hatching-design.md`

## Contraintes globales

- Le décor est immobile jusqu'au sceau brisé. Ensuite, une seule avancée de 8 % vers l'œuf, toute l'image ensemble, finie à l'ouverture et gardée jusqu'à l'œuf suivant. Aucune secousse.
- Attente avant l'ouverture : 4000, 5000, 6000, 7500, 9000 ms. Vol : 1350, 1350, 1600, 1900, 2250 ms.
- Sceau brisé avant l'ouverture : 950 ms (commune, peu commune), 500 ms (rare, épique), 1050 ms (légendaire).
- Œufs suivants : tout est multiplié par 0,4, vol compris.
- 620 Ko au plus pour `public/souls/hatch/`, demandés à la première ouverture seulement.
- 50 images par seconde au moins sur un vrai iPhone.
- Pas de `context.filter` : Safari l'ignore.
- Aucun commentaire dans le code. Aucune dépendance ajoutée.
- `soul-ceremony.ts`, `soul-ceremony.css` et `e2e/hoard.spec.ts` sont à Kévin : le prévenir avant la tâche 4, n'y changer que le nécessaire.
- Commits signés avec l'adresse GitHub no-reply. Rien n'est envoyé sans accord.
- Tests touchés seulement ; la pull request dira que la suite complète n'a pas été lancée.

## Points à surveiller

| Situation | Attendu | Tâche |
|---|---|---|
| Le jeu passe en arrière-plan pendant l'attente, puis revient | L'œuf s'ouvre, les mots sont là, rien ne reste bloqué | 4 |
| Un toucher pendant le vol | Le médaillon apparaît, l'âme ne se ferme pas | 4 |
| Une image de la scène ne vient jamais | L'âme s'ouvre quand même, avec son médaillon | 4 |
| L'écran tourne pendant l'ouverture | La scène se replace, l'œuf reste entier | 3 |
| Une deuxième ouverture juste après la première | Aucun reste de la précédente | 4 |

---

### Tâche 1 : La fluidité sur un vrai iPhone

**Rien d'autre ne commence avant ce résultat.**

**Fichiers :** `.superpowers/egg/` seulement (essai jetable, hors du dépôt).

- [ ] **Étape 1 :** dans l'essai, réunir la pièce, l'autel et l'encens en une image, et leur lumière en une autre. Remplacer chaque `filter` par une copie réduite à 1/8 puis agrandie, faite au chargement.
- [ ] **Étape 2 :** afficher sur la page les images par seconde, moyennes et les plus basses, pendant l'attente, l'éclatement et le vol, à la définition 2 puis 1,3.
- [ ] **Étape 3 :** servir la page sur le réseau de la maison et donner l'adresse à SamsGhDev, qui l'ouvre sur son iPhone et rend les chiffres.
- [ ] **Étape 4 :** décider.
  - 50 ou plus à la définition 2 : continuer.
  - 50 ou plus à 1,3 seulement : continuer, avec 1,3 comme définition de départ.
  - Moins de 50 partout : **arrêter et en parler.**

---

### Tâche 2 : Les images

**Fichiers :**
- Créer : `docs/art/soul-hatching/` (`kit.py`, `scene.py`, `cracks.py`, `layers.py`, `shards.py`, `dragon.py`, `render.mjs`)
- Créer : `packages/client/public/souls/hatch/` : `room`, `room-light`, `petals`, `egg`, `band`, `seal`, `egg-open`, `egg-open-light`, `crack-1` à `crack-5`, `shards`, `dragon` (`.webp`)
- Créer : `packages/client/src/ui/hatch-pieces.ts`, écrit par `render.mjs`
- Test : `packages/client/test/hatch-pieces.test.ts`

**Interfaces :**
- Produit :
  - `type PieceName` (les noms ci-dessus)
  - `pieces: Readonly<Record<PieceName, readonly [x: number, y: number, width: number, height: number]>>`, dans une scène de 1000 × 1704
  - `shell: readonly { at: Point; row: number }[]`, avec `type Point = readonly [number, number, number]`

- [ ] **Étape 1 : écrire le test qui échoue**

| Test | Vérifie |
|---|---|
| `every picture of the hatching is there, and they weigh 620 KB at most` | chaque `PieceName` a son fichier, la somme est ≤ 620 × 1024 |
| `every piece stays inside the scene` | chaque cadre tient dans 1000 × 1704, sauf `shards` et `dragon` |
| `the shell has a picture for every piece` | chaque `row` existe dans `shards.webp` (8 vues de 160 px par rangée, 12 rangées) |

- [ ] **Étape 2 :** `npx vitest run packages/client/test/hatch-pieces.test.ts`. Attendu : échec, module absent.
- [ ] **Étape 3 :** ranger les scripts de l'essai dans `docs/art/soul-hatching/`, sans la version 3D. Le bois lit `packages/client/src/icons/cedar.webp`. `node docs/art/soul-hatching/render.mjs <blender>` refait tout.
- [ ] **Étape 4 :** lancer le rendu, comparer `room` et `egg` à `docs/art/soul-hatching.webp`, relancer le test. Attendu : 3 réussis.
- [ ] **Étape 5 :** commit `feat: paint the altar, the egg and the spirit dragon of the hatching`

---

### Tâche 3 : Le déroulé et le dessin

**Fichiers :**
- Créer : `packages/client/src/ui/hatch-shots.ts`, `packages/client/src/ui/hatch-scene.ts`
- Test : `packages/client/test/hatch-shots.test.ts`

**Interfaces :**
- Utilise : `pieces`, `shell` ; `lightsOf` de `summon-texts.ts` ; `tones` de `scene/shrine.ts` recopié en couleurs simples pour ne pas charger la 3D.
- Produit :
  - `waits`, `flights` et `gatherings: Readonly<Record<Rarity, number>>`
  - `knocksOf(rarity: Rarity): number[]` (l'attente de chaque couleur moins 2000 ms)
  - `hatchAt(time: number, rarity: Rarity): Hatch`, où `time` est sans accélération et `Hatch` contient au moins `colour: Rarity | null`, `cracks: readonly number[]` (5 valeurs de 0 à 1), `tilt`, `swell`, `glow`, `lanterns`, `near: number` (1 à 1,08), `isSealed: boolean`, `burst: number` (temps depuis l'ouverture, négatif avant), `head: number` (0 à 1)
  - `class HatchScene { constructor(canvas: HTMLCanvasElement); load(): Promise<void>; play(rarity: Rarity, pace: number): void; land(rarity: Rarity): void; stop(): void }`. `land` montre la fin du vol, sans mouvement si `isCalm()`.

- [ ] **Étape 1 : écrire les tests qui échouent**

| Test | Vérifie |
|---|---|
| `never shows a colour before its knock` | pour chaque rareté, toutes les 10 ms : `colour` est `null` avant 2000 ms, puis la dernière de `lightsOf` dont le coup est passé |
| `looks the same for every rarity until the next colour could come` | `hatchAt(t, rare)` égale `hatchAt(t, legendary)` pour tout `t` avant le coup suivant (5500 ms), de même pour les autres |
| `opens the cracks and never closes them` | chaque valeur de `cracks` ne descend jamais ; toutes valent 1 à l'ouverture |
| `breaks the seal just before the burst` | `isSealed` passe à `false` à `waits - gatherings` |
| `moves closer once, after the seal breaks` | `near` vaut 1 jusqu'à `waits - gatherings`, ne redescend jamais, vaut 1,08 à l'ouverture et jusqu'à la fin |
| `lets the dragon out only after the burst, and home at the end of its flight` | `head` vaut 0 jusqu'à l'ouverture, 1 à `waits + flights` |
| `keeps the lengths of today` | `waits` vaut 4000, 5000, 6000, 7500, 9000 |

- [ ] **Étape 2 :** `npx vitest run packages/client/test/hatch-shots.test.ts`. Attendu : échec, module absent.
- [ ] **Étape 3 :** écrire `hatch-shots.ts` à partir de `story.js` de l'essai, en corrigeant le moment du sceau.
- [ ] **Étape 4 :** relancer. Attendu : 7 réussis.
- [ ] **Étape 5 :** écrire `hatch-scene.ts` à partir de `a.js` et `fx.js` :
  - la scène se place d'après `--size`, `--middle` et `--level`, relus à chaque changement de taille ; les côtés se fondent dans `#0a0712` ;
  - les images teintées et les halos sont préparés une fois par couleur ;
  - la définition de départ vient de la tâche 1 ; après 30 images de plus de 22 ms en moyenne, elle passe à 1,3 ;
  - une image absente est sautée ;
  - rien n'est dessiné après `stop()`, ni quand la page est cachée.
- [ ] **Étape 6 :** `npm run typecheck`. Attendu : aucune erreur.
- [ ] **Étape 7 :** commit `feat: tell the hatching of a soul, from the first knock to the medal`

---

### Tâche 4 : La cérémonie

**Prévenir Kévin avant de commencer.**

**Fichiers :**
- Modifier : `packages/client/src/ui/soul-ceremony.ts`, `packages/client/src/ui/soul-ceremony.css`
- Supprimer : `public/souls/egg-lid.webp`, `egg-shell.webp`, `light-*.webp`
- Test : `e2e/hoard.spec.ts`, `e2e/buttons.spec.ts`

**Interfaces :**
- Utilise : `HatchScene`, `waits`, `flights`.
- Produit : l'étape `flight` entre `sleep` et `reveal`. `#hatching-dragon`, `#hatching-symbol`, `#hatching-words`, `#hatching-next` et `#hatching-all` gardent leur nom et leur rôle.

- [ ] **Étape 1 : écrire les tests qui échouent dans `hoard.spec.ts`**

| Test | Vérifie |
|---|---|
| `a tap during the flight shows the soul without closing it` | légendaire ; à 9000 ms, `data-phase` vaut `flight` et le bouton dit « Passer » ; un toucher donne `reveal` et « Continuer » ; un deuxième, après `CALM`, ferme |
| `the words are announced as soon as the egg bursts` | à 6000 ms (rare), le texte est dans `#hatching-words`, avant la fin du vol |
| `without the pictures of the scene, the soul still opens` | `**/souls/hatch/**` coupé : médaillon et mots présents |
| `coming back from the background finds the soul open` | page cachée puis visible 20 s plus tard : `reveal`, mots présents |
| `the scene is asked for at the first opening only` | aucune demande vers `souls/hatch/` avant de toucher « Ouvrir » ; une seule par image après deux ouvertures |

- [ ] **Étape 2 : adapter les tests existants**
  - `one egg sleeps…` et `ten eggs…` : un toucher ou la durée du vol en plus avant « Continuer ».
  - `the light takes the colours one by one…` : les couleurs sont maintenant vérifiées dans `hatch-shots.test.ts` ; garder ici la partie « opacity et transform seulement ».
  - `buttons.spec.ts` : « Passer » est aussi un simple lien pendant `flight`.
- [ ] **Étape 3 :** les lancer (voir « Commandes »). Attendu : les cinq nouveaux échouent.
- [ ] **Étape 4 :** changer `soul-ceremony.ts` :
  - `#hatching-lights` et `#hatching-egg` deviennent un `<canvas id="hatching-scene">` ; `HALVES`, `struggle`, `kindle`, `lightOf`, `lengths`, `CLIMAX` et l'éclair partent ;
  - à la fin de l'attente : `flight`, mots écrits, `shown()` appelé ; à la fin du vol : `reveal` ;
  - « Passer » pendant `sleep` va directement à `reveal` ;
  - animations réduites : `reveal` tout de suite, `land(rarity)` ;
  - `end()` appelle `stop()`.
- [ ] **Étape 5 :** changer `soul-ceremony.css` : le médaillon et les mots restent transparents pendant `flight` ; les règles des moitiés, des lueurs et de l'éclair partent.
- [ ] **Étape 6 :** relancer `hoard`, `gacha` et `buttons`. Attendu : tout réussit.
- [ ] **Étape 7 :** commit `feat: hatch a soul on its altar`

---

### Tâche 5 : Mesures et captures

**Fichiers :** la spec (état et résultat), `docs/art/soul-hatching.webp`.

- [ ] **Étape 1 :** captures des cinq raretés aux trois tailles, dans Chromium et WebKit : repos, dernier coup, éclatement, vol, médaillon.
- [ ] **Étape 2 :** le décor est immobile : comparer la pièce au repos et au dernier coup, avant le sceau brisé, lumière mise à part. Attendu : aucun bord déplacé.
- [ ] **Étape 3 :** contraste des mots sur ces captures. Attendu : 4,5 pour 1 au moins.
- [ ] **Étape 4 :** filmer peu commune, rare et épique, et les montrer à SamsGhDev. **Attendre son accord.**
- [ ] **Étape 5 :** SamsGhDev ouvre dix œufs d'affilée sur son iPhone.
- [ ] **Étape 6 :** corriger ce qui échoue, chaque correction avec son test. Écrire le résultat dans la spec. Commit `docs: record how the hatching was checked`

## Commandes

```
npm run build -w packages/client
E2E_PORT=4361 npx playwright test e2e/hoard.spec.ts --project=android --workers=2
E2E_PORT=4362 npx playwright test e2e/gacha.spec.ts e2e/buttons.spec.ts --project=android --workers=2
```

Les deux derniers en même temps : quatre navigateurs au plus.

## Avant la pull request

- [ ] `npm run typecheck`, puis les tests des tâches 2 à 4 sur le code final.
- [ ] `git fetch origin`, reprendre `main` s'il a bougé, relancer.
- [ ] Vérifier les adresses de tous les commits, puis demander l'accord avant d'envoyer.
- [ ] La pull request dit : suite complète non lancée, fichiers de Kévin touchés, essai sur iPhone fait ou non.

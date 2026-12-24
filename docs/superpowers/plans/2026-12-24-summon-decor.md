# Le décor de l'écran d'invocation : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** remplacer le portail plat et le fond noir de l'invocation par un sanctuaire de nuit en 3D, que la caméra traverse quand le dragon apparaît.

**Architecture:** le sanctuaire a sa propre scène et sa propre caméra, dessinées par le moteur 3D du jeu à la place du terrain. Un fichier sans affichage (`summon-shots.ts`) décide du plan, de la lumière et des lanternes à chaque instant. `Scenery` lit la page et l'animation, puis les transmet à `Shrine`, qui dessine. La page existante reste par-dessus, avec un fond transparent.

**Tech Stack:** TypeScript, three.js 0.188, vitest, Playwright, Blender 5.3 (en arrière-plan, jamais la fenêtre ouverte de l'utilisateur).

**Spec:** [2026-12-24-summon-decor-design.md](../specs/2026-12-24-summon-decor-design.md)

## Global Constraints

- `packages/sim` et `packages/server` ne changent pas. Aucune dépendance de plus. `summon-texts.ts` (dont `climbs`) et `e2e/summon.spec.ts` ne changent pas.
- Branche `feat/summon-decor` à partir de `origin/main` (`ab65da4` ou plus récent), dans son propre dossier de travail.
- Fichiers dans `packages/client/public/summon/`, 800 Ko au total : `shrine.glb` 240, `shrine.webp` 320, `shrine-light.webp` 90, `sky.webp` 90, `clouds.webp` 60. 14 000 triangles au plus. Aucun n'est demandé avant l'ouverture de l'écran.
- GLB sans image intégrée, avec `KHR_mesh_quantization` pour seule extension (règle de sécurité du site).
- Dans la page, seuls `transform`, `translate`, `scale` et `opacity` sont animés. Jamais d'ombre, de filtre ni de fond en boucle.
- La lumière 3D suit `climbs` à la milliseconde. Elle n'annonce jamais une rareté en avance.
- Contraste des textes : 4,5 pour 1 au moins. « Tes chances » visible sans défiler en 390×844. Les deux boutons visibles en 320×568.
- Mouvements réduits : caméra, nuages et lanternes immobiles.
- Pendant le travail, seuls les tests des fichiers touchés tournent. La suite complète et `npm run e2e` tournent une fois, à la tâche 7.
- Commits avec l'adresse GitHub sans réponse. Aucun envoi sur la fork sans l'accord de l'utilisateur. Sources Blender gardées sur la machine, dans `docs/superpowers/models/shrine/`.

### Fixé par les images validées le 24 décembre

- **Référence :** `ecran.png` et `animation.png` dans `docs/superpowers/models/shrine/` sur la machine de travail, hors du dépôt, avec `shrine.py`, `backdrop.py`, `compose.py` et `page.mjs` qui les produisent. Modèle : 13 936 triangles.
- **Caméra :** elle regarde droit devant, sans s'incliner, un peu au-dessus du centre de l'ouverture : 1,3 unité dans la vue de l'écran, 1,0 dans la vue de face. `frameOf` reçoit donc cette hauteur en troisième paramètre, et le centre de l'ouverture tombe quand même sur la cible.
- **Cadrage en 390×844 :** vue de l'écran, ouverture de 92 px centrée en (195, 296), avec `.gateway` haute de 306 px (haut à 139) ; vue de face, ouverture de 153 px centrée en (195, 380).
- **Couches :** `sky.webp` contient le ciel, la lune, les montagnes et les nuages lointains. Trois couches de nuages mobiles au plus : une derrière le portail, deux devant le bas des marches.
- **Couleurs des couches :** celles de `compose.py`. Le cœur du portail reste sombre au repos.

## Review Focus

- Réseau lent, décor prêt en pleine animation : rien ne change avant la fin, puis le décor apparaît (tâche 5).
- Téléphone tourné pendant la montée : la boule de lumière reste au centre du portail (tâches 4 et 5).
- « Passer » répété pendant une invocation de 10 : aucune couleur du dragon précédent sur la pierre (tâche 2).
- Retour au jeu après une invocation : terrain, ombres et netteté identiques (tâche 5).
- Fichier du décor introuvable ou abîmé : l'ancien portail reste et l'invocation va au bout (tâche 5).

## Qui fait quoi

| Tâche | Modèle | Skills | Dépend de |
| --- | --- | --- | --- |
| 1. Sanctuaire Blender et deux images | Opus | design, interaction | |
| **Arrêt : l'utilisateur valide les deux images** | | | 1 |
| 2. Plans de caméra et lumière dans le temps | Sonnet | test-driven-development | arrêt |
| 3. Fichiers légers pour le jeu | Opus | | arrêt |
| 4. Affichage 3D du sanctuaire | Opus | test-driven-development | 2, 3 |
| 5. Branchement dans la page | Opus | interaction-design, test-driven-development | 4 |
| 6. Essai sur iPhone et film | session principale | | 5 |
| **Arrêt : l'utilisateur mesure, puis valide le film** | | | 6 |
| 7. Relecture et contrôle final | Opus (relecture), session principale | requesting-code-review | 6 |

Les tâches 2 et 3 partent en même temps.

---

### Task 1: Le sanctuaire dans Blender (Opus)

**Files:** Create `docs/superpowers/models/shrine/shrine.py`, `shrine.blend`, `ecran.png`, `animation.png` (sur la machine, hors du dépôt)

**Interfaces:**
- Produces: une scène dont le centre de l'ouverture du portail est à l'origine. L'ouverture mesure 2 unités de large, le portail fait face à +Z et +Y est le haut (axes du jeu, convertis à l'export). La caméra arrive par +Z. Objets nommés `shrine` (pierre, bois, corde, lanternes), `mountains`, `clouds`, `sky`.

- [ ] **Step 1:** Créer la branche et son dossier de travail, y copier la spec et ce plan, et faire le premier commit : `docs: spec and plan of the summoning sanctuary`.
- [ ] **Step 2:** Modéliser le lieu de la spec : portail rouge écaillé au toit bleu nuit à liseré d'or, corde et papiers blancs, 7 marches usées avec mousse, 4 lanternes de pierre, mer de nuages, montagnes, lune derrière le toit. 14 000 triangles au plus pour `shrine`. Rien qui ressemble à un dragon ou à un œuf. Une montée vue de face doit rester possible jusqu'à traverser l'ouverture : rien derrière le portail à moins de 6 unités.
- [ ] **Step 3:** Rendre `ecran.png` et `animation.png` en 1170×2532, avec la vraie page capturée par-dessus (titre, éclats, boutons ; puis boule de lumière et « Passer »). Dans `animation.png`, la lumière est celle d'un épique (`#b679ff`).
- [ ] **Step 4:** Regarder les deux images en entier et réduites à 390 de large : portail lisible, centre sombre, matière au niveau des dragons, texte lisible. Corriger avant de montrer.
- [ ] **Step 5: Arrêt.** Montrer les deux images à l'utilisateur. Aucun code avant son accord.

### Task 2: Les plans dans le temps (Sonnet)

**Files:** Create `packages/client/src/ui/summon-shots.ts` ; Test `packages/client/test/summon-shots.test.ts`

**Interfaces:**
- Consumes: `climbs` de `ui/summon-texts.ts`.
- Produces (temps en millisecondes depuis le début de la phase) :

```ts
export type Moment =
  | { phase: 'rest' | 'calling'; time: number }
  | { phase: 'climb'; time: number; rarity: Rarity; isFirst: boolean }
  | { phase: 'reveal'; time: number; rarity: Rarity }
  | { phase: 'haul'; time: number };

export interface Shot {
  advance: number;   // 0 : vue de l'écran, 1 : portail de face
  cross: number;     // 0 : devant le portail, 1 : derrière
  from: Rarity | null; // couleur d'avant sur la pierre
  to: Rarity | null;   // couleur qui arrive
  blend: number;     // 0 : from, 1 : to
  light: number;     // force de la lumière du portail
  lanterns: number;  // force des lanternes
  tint: number;      // couleur de la rareté dans le ciel
  veil: number;      // noir par-dessus la scène
}

export function shotAt(moment: Moment, isCalm: boolean): Shot;
```

Durées : avancée 800, traversée 620, changement de couleur 650, fondu 400. Les lanternes d'un légendaire s'éteignent en 420 à partir de `burst - 620`, comme la lumière du portail dans `summon.css`.

- [ ] **Step 1: Écrire les tests**

```ts
const climb = (rarity: Rarity, time: number, isFirst = true) => shotAt({ phase: 'climb', time, rarity, isFirst }, false);

it('never lights the stone with a colour before the portal shows it', () => {
  for (const rarity of rarities) for (let time = 0; time <= climbs[rarity].burst; time += 10) {
    const { from, to } = climb(rarity, time);
    for (const colour of [from, to]) if (colour) expect(climbs[colour].light).toBeLessThanOrEqual(time);
  }
});

it('climbs the same way for every rarity until the next colour could come', () => {
  for (let time = 0; time < climbs.common.burst; time += 50) if (time < climbs.uncommon.light) expect(climb('legendary', time)).toEqual(climb('common', time));
});

it('walks to the gate once, then cuts back in front of it', () => {
  expect(climb('common', 0).advance).toBe(0);
  expect(climb('common', 800).advance).toBe(1);
  expect(climb('common', 0, false)).toMatchObject({ advance: 1, cross: 0, from: null, to: null, veil: 1 });
  expect(climb('common', 400, false).veil).toBe(0);
});

it('goes through the gate when the dragon appears, even after a skip', () => {
  const at = (time: number) => shotAt({ phase: 'reveal', time, rarity: 'epic' }, false);
  expect(at(0)).toMatchObject({ advance: 1, cross: 0 });
  expect(at(620)).toMatchObject({ cross: 1, tint: 1 });
  expect(at(60_000)).toEqual(at(620));
});

it('blows the lanterns out just before a legendary, and only then', () => {
  const { burst } = climbs.legendary;
  expect(climb('legendary', burst - 620).lanterns).toBe(1);
  expect(climb('legendary', burst - 200).lanterns).toBe(0);
  expect(climb('epic', climbs.epic.burst).lanterns).toBe(1);
});

it('keeps no colour on the summary', () => {
  expect(shotAt({ phase: 'haul', time: 0 }, false)).toMatchObject({ cross: 1, to: null, tint: 0 });
});

it('stands still with reduced motion', () => {
  expect(shotAt({ phase: 'reveal', time: 0, rarity: 'epic' }, true)).toEqual(shotAt({ phase: 'reveal', time: 9000, rarity: 'epic' }, true));
  expect(shotAt({ phase: 'rest', time: 0 }, true)).toEqual(shotAt({ phase: 'rest', time: 9000 }, true));
});
```

- [ ] **Step 2:** `npx vitest run packages/client/test/summon-shots.test.ts` échoue : module introuvable.
- [ ] **Step 3:** Écrire `shotAt`. `rest` part du noir (`veil` de 1 à 0) à l'ouverture et au retour d'une animation. `advance` ralentit à l'arrivée, `cross` accélère.
- [ ] **Step 4:** La même commande passe. Commit : `feat: time the camera and the light of the sanctuary`.

### Task 3: Les fichiers du jeu (Opus)

**Files:** Create `packages/client/public/summon/{shrine.glb,shrine.webp,shrine-light.webp,sky.webp,clouds.webp}` ; Modify `packages/client/public/_headers` ; Test `packages/client/test/shrine.test.ts` ; sur la machine : `docs/superpowers/models/shrine/{bake.py,pack.mjs}`

**Interfaces:**
- Produces: `shrine.glb` avec un maillage `shrine` (`POSITION`, `TEXCOORD_0`, sans normales). `shrine.webp` (2048) : couleur sous la lune seule, ombres douces comprises. `shrine-light.webp` (1024) : rouge = portée de la lumière du portail, vert = portée des lanternes. `sky.webp` : ciel, lune et montagnes. `clouds.webp` : nuages avec transparence.

- [ ] **Step 1: Écrire les tests** dans `shrine.test.ts`, sur le modèle de `models.test.ts` : poids de chaque fichier et total de 800 Ko, 14 000 triangles au plus, attributs `['POSITION', 'TEXCOORD_0']`, aucune image dans le GLB, `extensionsRequired` égal à `['KHR_mesh_quantization']`. Ils échouent : fichiers absents.
- [ ] **Step 2:** Calculer les trois lumières séparément dans Blender (lune, portail, lanternes), puis les réunir dans les deux images.
- [ ] **Step 3:** Écrire le GLB avec positions sur 16 bits et compresser les images. `npx vitest run packages/client/test/shrine.test.ts` passe.
- [ ] **Step 4:** Ajouter `/summon/*` à `_headers`, avec le même `Cache-Control` que `/models/*`.
- [ ] **Step 5:** Vérifier sur une image côte à côte que le modèle avec ses textures ressemble aux deux images validées. Commit : `feat: add the sanctuary model and its baked light`.

### Task 4: L'affichage du sanctuaire (Opus)

**Files:** Create `packages/client/src/scene/shrine.ts` ; Modify `packages/client/src/scene/stage.ts` ; Test `packages/client/test/shrine.test.ts`

**Interfaces:**
- Consumes: `Shot` (tâche 2), les fichiers (tâche 3).
- Produces:

```ts
export interface Target { x: number; y: number; width: number } // centre et largeur de l'ouverture, en pixels de page
export interface Frame { distance: number; shiftX: number; shiftY: number }
export function frameOf(target: Target, screen: { width: number; height: number }, height: number): Frame; // height : caméra au-dessus du centre

export class Shrine {
  static load(): Promise<Shrine>;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  resize(width: number, height: number): void;
  update(shot: Shot, wide: Target, front: Target, time: number): void; // time en secondes, 0 si immobile
}

// Stage
renderAside(scene: THREE.Scene, camera: THREE.PerspectiveCamera, elapsed: number): void;
```

- [ ] **Step 1: Écrire le test du cadrage** : pour 390×844, 320×568 et 852×393, avec une cible décentrée, projeter `(0, 0, 0)`, `(-1, 0, 0)` et `(1, 0, 0)` avec une caméra placée selon `frameOf` (`setViewOffset(width, height, shiftX, shiftY, width, height)`). Le centre tombe sur la cible à 0,5 px près et l'écart entre les bords vaut `target.width` à 0,5 px près. Le test échoue.
- [ ] **Step 2:** Écrire `frameOf` avec un champ vertical de 35°, et le test passe.
- [ ] **Step 3:** Écrire `Shrine`. Un seul matériau sans lumière en direct : `couleur + rouge × teinte de rareté × light + vert × #ffb15c × lanterns`. Les teintes sont celles de `--tone` dans `style.css`, et un test compare les deux listes. Une lueur additive derrière les piliers prend la même teinte. Trois couches de nuages au plus. `cross` mène la caméra de `front` jusqu'à 4 unités derrière l'ouverture.
- [ ] **Step 4:** Écrire `renderAside` avec une `Quality` à part, pour qu'une invocation lente ne fige pas ensuite le décor des combats. La netteté du terrain est remise au rendu suivant. La scène du sanctuaire n'a aucune lumière three.js : la mise à jour des ombres du terrain, si elle était demandée, reste ainsi en attente.
- [ ] **Step 5:** `npx vitest run packages/client/test/shrine.test.ts packages/client/test/quality.test.ts` et `npm run typecheck` passent. Commit : `feat: draw the sanctuary with the stage of the game`.

### Task 5: Le branchement dans la page (Opus)

**Files:** Create `packages/client/src/ui/summon-scenery.ts`, `e2e/summon-scenery.spec.ts` ; Modify `packages/client/src/ui/summon-ceremony.ts`, `summon.ts`, `summon.css`, `packages/client/src/main.ts`, `packages/client/index.html`

**Interfaces:**
- Consumes: `shotAt`, `Shrine`, `Stage.renderAside`.
- Produces:

```ts
// Ceremony : climb, reveal ou haul, sinon null. Summon : calling pendant la demande, sinon null. Scenery complète avec rest.
get moment(): Moment | null;

export class Scenery {
  constructor(game: Game, summon: Summon);
  open(): void;                // charge une seule fois, réessaie à la prochaine ouverture après un échec
  frame(now: number): boolean; // vrai quand le sanctuaire occupe l'écran : le jeu ne dessine pas le terrain
}
```

- [ ] **Step 1: Écrire les tests** dans `e2e/summon-scenery.spec.ts`, avec les mêmes réponses simulées que `summon.spec.ts` :
  - aucune demande vers `/summon/` à l'accueil ni en combat, puis cinq à l'ouverture de l'écran, et aucune de plus à la deuxième ouverture ;
  - `/summon/**` coupé, puis `shrine.glb` abîmé : le portail dessiné reste visible et l'invocation va jusqu'au dragon ;
  - réponse de `/summon/**` retenue puis libérée pendant la montée : la classe `has-sanctuary` n'arrive qu'après la fin de l'animation ;
  - passage de 390×844 à 844×390 pendant la montée : la boule est à moins de 4 px du centre de l'ouverture projeté ;
  - même combat (`start(1, …)`) avant et après une invocation : moins de 0,5 % de pixels différents, même netteté ;
  - en 390×844, « Tes chances » visible sans défiler ; en 320×568, les deux boutons visibles.
- [ ] **Step 2:** `npx playwright test summon-scenery --project=android` échoue.
- [ ] **Step 3:** Écrire `Scenery`. Elle ajoute `has-sanctuary` à `body` quand le modèle est prêt et qu'aucune animation ne joue. Elle lit la vue large dans `.gateway` (écran non défilé) et la vue de face dans `#stage` et `.orb`, à chaque image pendant la montée. L'ouverture vaut 1,15 fois la boule. Rien n'est redessiné quand les taux recouvrent le décor ni au bilan après sa première image, sauf si la taille de l'écran change.
- [ ] **Step 4:** Dans la boucle de `main.ts`, `scenery.frame(now)` passe avant `game.frame(now)`. `openSummon` appelle `scenery.open()`. Avec `?debug`, `window.ryujin` expose aussi `scenery`, pour les tests.
- [ ] **Step 5:** Adapter la page, uniquement sous `.has-sanctuary` : fonds de `#summon` et `#ceremony` transparents, panneau caché sous l'animation ouverte, `.gate`, `.halo` et étoiles dessinés masqués, lueurs `.glow` contenues dans l'ouverture pendant la montée. Regrouper les trois `.ledger` dans une feuille `.ledgers` opaque qui glisse par-dessus le décor. Les couleurs de la page ne changent pas sans le décor.
- [ ] **Step 6:** `npx playwright test summon --project=android` passe, `summon.spec.ts` compris et non modifié. Commit : `feat: summon the dragons from a sanctuary above the clouds`.
- [ ] **Step 7:** Capturer l'écran, la montée, la révélation d'un commun et d'un légendaire et le bilan, en 390×844, 320×568 et 852×393. Mesurer le contraste des textes sur ces images. Corriger ce qui passe sous 4,5.

### Task 6: L'essai sur iPhone et le film (session principale)

**Files:** outils dans le dossier temporaire, hors du dépôt

- [ ] **Step 1:** Vérifier sur PC : 60 images par seconde, nombre de dessins par image, aucune erreur.
- [ ] **Step 2:** Mettre la version sur le serveur d'essai local, avec des invocations simulées : 10 dragons dont un légendaire. La page enregistre images par seconde, pire image et netteté.
- [ ] **Step 3: Arrêt.** L'utilisateur fait 10 invocations de suite sur son iPhone.
  - **55 ou plus :** la 3D reste.
  - **Moins de 55 :** alléger une fois (nuages, lueur, netteté), puis une deuxième mesure.
  - **Encore moins de 55 :** passer aux images. `Shrine` devient quatre couches tirées du même fichier Blender (`sky`, `clouds`, `shrine`, lumière teintée par masque), déplacées par `transform` avec le même `shotAt`. 350 Ko au total. `Stage.renderAside` est retiré. Un complément de plan est montré à l'utilisateur avant.
- [ ] **Step 4: Arrêt.** Montrer le film du jeu : un commun, un légendaire, une invocation de 10. Corriger selon son avis.

### Task 7: Relecture et contrôle final

- [ ] **Step 1:** Relecture de toute la branche par Opus, sur la spec et les cinq points de « Review Focus ». Corriger, puis relancer seulement les tests des fichiers corrigés.
- [ ] **Step 2:** Fusionner à blanc avec `feat/starter-dragons` dans un dossier jetable : pas de conflit non résolu, `npm run typecheck` passe. Noter pour l’auteur les fichiers communs (`stage.ts`, `_headers`).
- [ ] **Step 3:** Lancer une fois `npm run build`, `npm test` et `npm run e2e`. Noter les résultats et la mesure iPhone dans la spec. Commit : `docs: record the fluidity of the sanctuary`.
- [ ] **Step 4: Arrêt.** Vérifier l'adresse des commits, puis demander à l'utilisateur l'accord pour envoyer la branche sur sa fork, avec le message pour l’auteur.

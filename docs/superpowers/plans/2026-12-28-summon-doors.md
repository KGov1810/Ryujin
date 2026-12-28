# Les portes du sanctuaire : plan de construction

> **Pour les agents :** SOUS-COMPÉTENCE OBLIGATOIRE : superpowers:executing-plans ou superpowers:subagent-driven-development, tâche par tâche. Les étapes utilisent des cases (`- [ ]`).

**But :** fermer le portail d'invocation par deux portes que le dragon frappe, entrouvre puis ouvre en grand, avant de devenir le portrait gagné.

**Architecture :** `summon-shots.ts` calcule l'état de la scène à partir du temps et de la rareté, avec les fonctions de `hatch-shots.ts`. Trois nouveaux fichiers de `scene/` dessinent les portes, le dragon et les lumières dans la scène de `Shrine`. `summon-ceremony.ts` gagne une étape `flight`.

**Technique :** TypeScript, three.js, vitest, Playwright.

**Spec :** `docs/superpowers/specs/2026-12-28-summon-doors-design.md`

**Référence :** `.superpowers/summon-doors/` (hors du dépôt), la scène d'essai du film validé. `main-mix.ts` tient le déroulé, `doors.ts` les portes, `spirit.ts` le dragon et ses trajets. Reprendre ses valeurs et ses shaders, pas sa structure.

## Contraintes globales

- Ouverture à 4000, 5000, 6000, 7500, 9000 ms. Vol de 1350, 1350, 1600, 1900, 2250 ms. Coups à 2000, 3000, 4000, 5500, 7000 ms.
- Dragons suivants : tout est multiplié par 0,4, vol compris.
- Décor immobile entre l'approche et le sceau, puis une seule avancée de 8 %.
- Aucun nouveau fichier image. `public/summon/` ne change pas.
- 55 images par seconde en moyenne sur un vrai iPhone.
- La 3D tourne dans un worker : pas de `document` ni de `TextureLoader` dans `scene/`. Charger les images comme `premultipliedPictureOf` dans `shrine.ts`.
- La signature de `Shrine.update(shot, wide, front, time)` et `theatre/` ne changent pas.
- Aucun commentaire dans le code. Aucune dépendance ajoutée.
- `summon-ceremony.ts`, `summon-texts.ts` et les tests e2e sont à Kévin : le prévenir avant la tâche 2, n'y changer que le nécessaire.
- Commits signés avec l'adresse GitHub no-reply. Rien n'est envoyé sans accord.
- Tests touchés seulement. La pull request dira que la suite complète n'a pas été lancée.

## Points à surveiller

| Situation | Attendu | Tâche |
|---|---|---|
| Un toucher pendant le vol | Le portrait apparaît, l'invocation ne se ferme pas | 5 |
| Le sanctuaire n'est pas chargé | Le portail dessiné joue sans vol, l'invocation aboutit | 5 |
| Le jeu passe en arrière-plan pendant l'attente | Au retour, le dragon et ses mots sont là | 5 |
| Le téléphone tourne pendant les coups ou le vol | Le portail et ses portes restent entiers, à leur place | 5 |
| Une deuxième invocation juste après la première | Portes refermées, sceau entier, aucun reste de lumière | 4 |

---

### Tâche 1 : La fluidité sur un vrai iPhone

**Rien d'autre ne commence avant ce résultat.**

**Fichiers :** `.superpowers/summon-doors/` seulement.

- [ ] **Étape 1 :** faire jouer `main-mix.ts` en temps réel, en boucle sur les cinq raretés, à la définition 2.
- [ ] **Étape 2 :** afficher les images par seconde, moyennes et les plus basses, pour les coups, le vol et le portrait.
- [ ] **Étape 3 :** servir la page sur le réseau de la maison. SamsGhDev l'ouvre sur son iPhone et rend les chiffres.
- [ ] **Étape 4 :** 55 ou plus en moyenne : continuer. En dessous : réunir chaque porte en un seul maillage, réduire de moitié étincelles et rayons, mesurer à nouveau. Toujours en dessous : **arrêter et en parler.**

---

### Tâche 2 : Le déroulé

**Fichiers :**
- Modifier : `packages/client/src/ui/summon-texts.ts` (les nombres de `climbs`)
- Modifier : `packages/client/src/ui/summon-shots.ts`
- Tests : `packages/client/test/summon.test.ts`, `packages/client/test/summon-shots.test.ts`

**Interfaces :**
- Utilise, de `hatch-shots.ts` : `hatchAt`, `waits`, `flights`, `gatherings`, `knocksOf`, `smooth`, `easeOut`, `clamp`
- Produit :

```ts
export const HASTE = 0.4;
export const paceOf = (isFirst: boolean): number => (isFirst ? 1 : HASTE);

export type Moment =
  | { phase: 'rest'; time: number }
  | { phase: 'climb' | 'flight'; time: number; rarity: Rarity; isFirst: boolean }
  | { phase: 'reveal'; time: number; rarity: Rarity }
  | { phase: 'haul'; time: number };

export interface Doors {
  ajar: number;
  swing: number;
  hits: readonly number[];
  hush: number;
  seal: number;
}

export interface Opening {
  rarity: Rarity;
  time: number;
  head: number;
}
```

`Shot` garde ses champs et gagne `near: number`, `doors: Doors` et `opening: Opening | null`.
`ajar` : ouverture du milieu, 0 fermée, environ 1 après le dernier coup. `swing` : 0 fermée, 1 grande ouverte. `hits` : force restante de chacun des cinq coups, de 1 à 0. `seal` : millisecondes depuis la casse, négatif avant. `opening.time` : millisecondes depuis l'ouverture. `opening.head` : place de la tête sur le trajet, de 0 à 1.

`climbs` devient : commun 2000 / 4000 / 5350, peu commun 3000 / 5000 / 6350, rare 4000 / 6000 / 7600, épique 5500 / 7500 / 9400, légendaire 7000 / 9000 / 11250 (`light` / `burst` / `end`).

- [ ] **Étape 1 : adapter et écrire les tests**

```ts
const shot = (phase: 'climb' | 'flight', rarity: Rarity, time: number, isFirst = true) => shotAt({ phase, time, rarity, isFirst }, false);

it('keeps the pace of the egg', () => {
  for (const rarity of rarities) expect(climbs[rarity]).toEqual({ light: waits[rarity] - 2000, burst: waits[rarity], end: waits[rarity] + flights[rarity] });
});

it('opens the doors a little more at each knock, and never fully before the burst', () => {
  const rests = knocksOf('legendary').map((knock) => shot('climb', 'legendary', knock + 900).doors.ajar);
  expect(rests).toEqual([...rests].sort((a, b) => a - b));
  expect(new Set(rests).size).toBe(5);
  for (let time = 0; time <= 9000; time += 50) expect(shot('climb', 'legendary', time).doors.swing).toBe(0);
});

it('slams the doors in the dark just before they open', () => {
  for (const rarity of rarities) expect(shot('climb', rarity, waits[rarity] - 60).doors).toMatchObject({ ajar: 0, hush: 1 });
});

it('stands still until the seal breaks, then moves closer once', () => {
  expect(shot('climb', 'epic', 7500 - gatherings.epic).near).toBe(1);
  expect(shot('flight', 'epic', 0).near).toBeCloseTo(1.08);
  expect(shot('flight', 'epic', 1900).near).toBeCloseTo(1.08);
});

it('goes from the flight to the portrait without a jump', () => {
  for (const rarity of rarities) expect(shotAt({ phase: 'reveal', time: 0, rarity }, false)).toEqual(shot('flight', rarity, flights[rarity]));
});

it('plays the next dragons two and a half times faster', () => {
  expect(shot('climb', 'rare', 1600, false).doors).toEqual(shot('climb', 'rare', 4000).doors);
  expect(shot('flight', 'rare', 320, false).opening).toEqual(shot('flight', 'rare', 800).opening);
});

it('stays in front of the gate until the summary', () => {
  expect(shotAt({ phase: 'reveal', time: 60_000, rarity: 'epic' }, false)).toMatchObject({ advance: 1, cross: 0 });
  expect(shotAt({ phase: 'rest', time: 9000 }, false)).toMatchObject({ near: 1, opening: null, doors: { ajar: 0, swing: 0 } });
});
```

  Remplacer « goes through the gate when the dragon appears » par le dernier test, et les durées 3000 et 7000 de `summon.test.ts` par 5350 et 11250. Garder les tests sur les couleurs et adapter leurs temps. Les lanternes baissent maintenant aussi pour une épique (`hatchAt(...).lanterns`).
- [ ] **Étape 2 :** `npx vitest run packages/client/test/summon.test.ts packages/client/test/summon-shots.test.ts` : échec.
- [ ] **Étape 3 :** écrire `shotAt`. Le temps de l'attente est divisé par `paceOf(isFirst)` avant `hatchAt`. `ajar`, `swing` et la lumière reprennent les formules de `main-mix.ts`. `reveal` lit l'ouverture à `flights[rarity] + time`. En mouvements réduits, `reveal` rend l'état final.
- [ ] **Étape 4 :** même commande : tout passe.
- [ ] **Étape 5 :** commit `feat: tell the summon from the first knock to the portrait`.

---

### Tâche 3 : Les portes fermées

**Fichiers :**
- Créer : `packages/client/src/scene/shrine-doors.ts`
- Modifier : `packages/client/src/scene/shrine.ts`
- Tests : `packages/client/test/shrine.test.ts`, `e2e/summon-scenery.spec.ts`

**Interfaces :**
- Utilise : `Doors` (tâche 2)
- Produit :

```ts
export class ShrineDoors {
  readonly group: THREE.Group;
  constructor(cedar: THREE.Texture, seal: THREE.Texture);
  update(doors: Doors, tone: THREE.Color, time: number): void;
}
```

  `shrine.ts` exporte aussi `pictureOf(path: string): Promise<THREE.Texture>`, utilisé par la tâche 4.

- [ ] **Étape 1 : écrire les tests** dans `shrine.test.ts` : portes fermées au repos (les deux battants à un angle de 0 et bord à bord en x = 0 à 0,01 près) ; portes ouvertes à la révélation (angle d'au moins 1,5 radian, vers le joueur) ; sceau visible au repos, absent à la révélation, de retour au repos suivant ; au plus 10 appels de dessin pour les portes et le sceau ; `release()` libère aussi `cedar` et `seal`. Dans `summon-scenery.spec.ts`, `PICTURES` passe de 4 à 6, et toujours 5 fichiers demandés dans `/summon/`.
- [ ] **Étape 2 :** `npx vitest run packages/client/test/shrine.test.ts` : échec.
- [ ] **Étape 3 :** construire les battants comme `doors.ts`, fusionnés en un maillage par battant. Un attribut de sommet porte la planche, et un uniform de 8 valeurs la pousse au moment du coup. Charger `cedar.webp` et `souls/hatch/seal.webp` dans `Shrine.load`. Appliquer `shot.near` à la largeur de `front` dans `Shrine.update`.
- [ ] **Étape 4 :** même commande, puis `npx playwright test summon-scenery --project=android` : tout passe.
- [ ] **Étape 5 :** montrer à SamsGhDev l'écran d'invocation aux trois tailles, portes fermées. **Attendre son accord.**
- [ ] **Étape 6 :** commit `feat: close the gate of the sanctuary with two cedar doors`.

---

### Tâche 4 : La lumière et le dragon

**Fichiers :**
- Créer : `packages/client/src/scene/shrine-spirit.ts`, `packages/client/src/scene/shrine-glow.ts`
- Modifier : `packages/client/src/scene/shrine.ts`
- Test : `packages/client/test/shrine.test.ts`

**Interfaces :**
- Utilise : `Shot`, `Opening`, `Doors` (tâche 2), `pictureOf` (tâche 3)
- Produit :

```ts
export class ShrineSpirit {
  readonly group: THREE.Group;
  constructor(strip: THREE.Texture);
  update(opening: Opening | null, tone: THREE.Color, eye: THREE.Vector3): void;
}

export class ShrineGlow {
  readonly group: THREE.Group;
  constructor();
  update(shot: Shot, tone: THREE.Color, time: number): void;
}
```

  `ShrineGlow` tient la lumière derrière les portes, l'ouverture du milieu, les rayons, le reflet sur les marches, l'éclair, la colonne de la légendaire, le halo du portrait, le voile sombre, les étincelles, la poussière et les éclats de bois.

- [ ] **Étape 1 : écrire les tests** : dragon invisible avant l'ouverture et 300 ms après la fin du vol ; tête du dragon devant le portail (z > 0) à la fin du vol pour les cinq raretés ; colonne de lumière pour la légendaire seulement ; aucune lumière colorée au repos qui suit une révélation ; deux `update` avec le même état donnent les mêmes sommets ; aucun `NaN` avec un écran de taille 0.
- [ ] **Étape 2 :** `npx vitest run packages/client/test/shrine.test.ts` : échec.
- [ ] **Étape 3 :** reprendre `spirit.ts` (sans la silhouette de la glace) et les lumières de `main-mix.ts`. Calculer chaque trajet une seule fois, avec ses longueurs, et ne créer aucun objet à chaque image. Charger `souls/hatch/dragon.webp` ; `PICTURES` passe à 7 dans `summon-scenery.spec.ts`.
- [ ] **Étape 4 :** même commande : tout passe.
- [ ] **Étape 5 :** commit `feat: let the dragon of light out of the gate`.

---

### Tâche 5 : La cérémonie

**Fichiers :**
- Modifier : `packages/client/src/ui/summon-ceremony.ts`, `packages/client/src/ui/summon.css`
- Tests : `e2e/summon.spec.ts`, `e2e/summon-scenery.spec.ts`, `e2e/buttons.spec.ts`

**Interfaces :**
- Utilise : `Moment`, `paceOf` (tâche 2), `flights`
- Produit : `data-phase="flight"` sur `#ceremony`, et la variable CSS `--pace`

- [ ] **Étape 1 : adapter et écrire les tests**
  - `summon.spec.ts`, peu commun : mots vides à 4900 ms, annoncés à 5000 ms.
  - Nouveau, `summon-scenery.spec.ts` : « a tap during the flight shows the dragon without closing the summon ». Un toucher en `flight` donne `reveal`, et la fenêtre reste ouverte.
  - Nouveau : « the gate stays in place from the knocks to the portrait ». `lookAtGate` donne la même place (à 1 px près) juste avant le sceau et, une fois l'avancée de 8 % faite, la même entre le vol et le portrait, en 393 × 852 et 852 × 393.
  - Nouveau : « coming back from the background finds the dragon », sur le modèle du test de `hoard.spec.ts`.
  - « without its files the drawn gate stays » : la phase `flight` n'apparaît jamais.
  - « the light climbs a colour at a time » : instants 1900, 2900, 3900, 5400, 6900, 7700.
  - `buttons.spec.ts` : ajouter `['#ceremony', 'flight', '#ceremony-next']`.
- [ ] **Étape 2 :** `npx playwright test summon summon-scenery buttons --project=android` : échec des cas nouveaux.
- [ ] **Étape 3 : `summon-ceremony.ts`.** L'attente dure `climbs[rarity].burst * pace`. Ensuite, si `document.body` a la classe `has-sanctuary`, entrer en `flight` avec le libellé « Passer », écrire les mots tout de suite, puis passer en `reveal` après `flights[rarity] * pace`. Sinon, passer directement en `reveal`. Un toucher en `climb` ou en `flight` mène à `reveal`. Un minuteur en retard au retour de l'arrière-plan mène aussi à `reveal`.
- [ ] **Étape 4 : `summon.css`, sous `.has-sanctuary`.** Cacher `.orb`, `.glow`, `.wave`, `.rays`, `.beam`, `.flash` et `#sparks`, que la 3D dessine. Garder `#stage` à la même place du début à la fin, et remonter seulement `.dragon` de `--drop`. En `flight`, cacher les mots et faire apparaître la silhouette de lumière dans les 260 dernières ms. En largeur, `--middle: 29%` pendant toute la cérémonie.
- [ ] **Étape 5 :** même commande : tout passe. Puis `npx playwright test lesson squad gacha apart --project=android`.
- [ ] **Étape 6 :** commit `feat: open the doors of the sanctuary on the summoned dragon`.

---

### Tâche 6 : Vérifier et montrer

**Fichiers :** `docs/art/summon-doors.webp`, la spec (section « Résultat »)

- [ ] **Étape 1 :** `npm run build`, puis les tests touchés des tâches 2 à 5.
- [ ] **Étape 2 :** captures des cinq raretés aux trois tailles, dans Chromium et WebKit. Contraste des mots d'au moins 4,5 pour 1.
- [ ] **Étape 3 :** SamsGhDev joue dix invocations sur son iPhone, dont une légendaire, avec les images par seconde affichées. 55 ou plus en moyenne.
- [ ] **Étape 4 :** remplacer l'image de référence par des captures du jeu, et noter dans la spec les mesures et ce qui n'a pas été essayé.
- [ ] **Étape 5 :** commit `docs: record how the doors were checked`. Demander l'accord avant d'envoyer la branche et d'ouvrir la pull request.

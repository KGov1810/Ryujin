# Sorts de 17 dragons : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Statut :** validé par le propriétaire le 23 décembre 2026.

**But :** donner à chacun des 17 nouveaux dragons une attaque et un pouvoir reconnaissables à leur forme.

**Architecture :** les 4 réserves d'effets (`Rings`, `Ribbons`, `Crystals`, `Sparks`) gagnent de nouvelles formes dans leurs shaders. Les sorts sont rangés par famille dans `scene/casts/`, et `spells.ts` reste la table lue par `game.ts`.

**Outils :** TypeScript, three.js 0.188, Vitest, Playwright.

**Spec :** `docs/superpowers/specs/2026-12-23-dragon-spells-design.md`

## Contraintes globales

- Branche `feat/dragon-spells`. Ne pas toucher à `packages/sim`, `packages/server` ni `game.ts`. Aucune dépendance de plus.
- Attaque : impact en 0,25 s au plus, fin en 1 s au plus. Pouvoir : fin en 2,5 s au plus.
- Effets de zone sous 1,2 unité de haut, sauf sur un point précis.
- Maximum par attaque : 40 particules, 24 rubans, 24 cristaux, 5 anneaux. Nichirin, qui attaque 5 fois par seconde : 6, 3, 0 et 1. Exception : l’éruption de Kazan pose un anneau par ennemi, 14 au plus, avec 40 particules partagées.
- Maximum par pouvoir, même avec 40 cibles : 400 particules, 130 rubans, 200 cristaux, 40 anneaux. Inazuma est mesuré avec 20 cibles, son maximum réel.
- Les couleurs de `styles`, `palettes` et `tints` ne changent pas.
- Okibi, Shizuku et Hibana gardent leur rendu.
- Pas de commit sans l'accord du propriétaire.

## Points à surveiller

- Pouvoir sans aucune cible (Rempart, Jungle, Magma, Fureur, Légion) : il se voit quand même (tâches 3 à 6).
- 40 ennemis touchés à la fois : les plafonds tiennent (tâche 1).
- Ennemi volant : sa hauteur est respectée, et la marque au sol reste au sol (tâches 3 à 6).
- Animations réduites : la forme au sol reste visible (tâche 1).
- Attaquant et cible au même endroit : aucun `NaN` (tâche 1).

---

### Tâche 0 : préalables

- [x] Node.js 26.15 installé.
- [x] Base : `main` à `ebbba32`, qui contient `backdrop.ts`. Les fichiers des sorts, les cadences et les portées y sont inchangés ; seuls des dégâts ont baissé.
- [x] À partir de 4 dragons, le décor est une image figée, sans les sorts ni les zones (calque 0). Les effets et `zones.ts` ne doivent donc jamais rejoindre le calque `SCENERY`.
- [x] État de départ : build réussi, 599 tests réussis. `packages/server/test/realm.test.ts` échoue déjà sous Windows (chemin `C:\\C:\\`), sans rapport avec les sorts.

### Tâche 1 : les formes et le rangement

**Fichiers :** modifier `packages/client/src/scene/{rings,ribbons,crystals,sparks,effects,spells}.ts` ; créer `scene/casts/{earth,growth,sky,dusk}.ts` et `packages/client/test/{casts.ts,budget.test.ts}`.

**Produit :**
- `interface Spell { attack(effects: Effects, shot: Shot): void; power(effects: Effects, cast: Cast): void }`, exportée par `scene/casts/spell.ts` avec `Shot` et `Cast`. `spells.ts` réexporte ces deux types et garde `attacks` et `powers`.
- `casts/earth.ts` exporte `ishigaki`, `kurogane`, `kazan`, `ryusei` ; `growth.ts` : `wakaba`, `dokunuma`, `kodama`, `suigin`, `sango` ; `sky.ts` : `hayate`, `tsurara`, `inazuma`, `nichirin` ; `dusk.ts` : `tsukikage`, `shikkoku`, `gaikotsu`, `kurayami`. Au départ, chacun appelle les effets actuels.
- Dans `Effects`, `rings`, `ribbons`, `crystals`, `sparks`, `several` et `later` deviennent publics (les réserves en `readonly`). Les aides `spread`, `between`, `pick` et `around` vont dans `scene/casts/chance.ts`.
- `Rings.burst(element, center, radius, span?, ground?, look?: RingLook)` ; sans `look`, celui de l'élément.
- `RingLook` ajoute `slabs`, `bands`, `roots`, `swirl`, `frost`, `bog`, `eclipse`, `rifts`, `petals`, `crater`, `rays`.
- `SparkLook` ajoute `crescent`, `petal`, `wisp`, `hand`.
- `Ribbons.blade(element, at, { radius, tilt, turn }: { radius: number; tilt: number; turn: number }, width, span)` : un arc fin aux bouts, large au milieu, qui balaie 140° en suivant `turn`.
- `CrystalElement` ajoute `stone`, `iron`, `coral`, `bone`, `thorn`, `obsidian`, avec les teintes déjà présentes dans `rubble`, `tints` et `zones.ts`.

| Anneau | Dessin |
|---|---|
| `slabs` | grandes dalles hexagonales disjointes, bord clair |
| `bands` | deux cercles fins et durs, sans intérieur |
| `roots` | 7 lignes sinueuses qui partent du centre et se divisent |
| `swirl` | 3 bras en spirale ; un rayon négatif inverse le sens et resserre |
| `frost` | aiguilles à 6 branches qui poussent vers le bord |
| `bog` | nappe irrégulière avec des bulles rondes qui éclatent |
| `eclipse` | disque sombre plein, couronne fine et claire |
| `rifts` | 5 fentes larges au cœur brillant |
| `petals` | 8 fleurs de 5 pétales réparties sur le cercle |
| `crater` | rebord épais et 12 traits d'éjection |
| `rays` | 16 rayons de soleil pointus, longs et courts en alternance |

- [x] Dans `test/casts.ts`, écrire `trace(run: (effects: Effects) => void, seconds = 3): { rings: string[]; sparks: string[]; ribbons: string[]; crystals: string[] }`, qui espionne `burst`, `emit`, `trail`/`orbit`/`beam`/`blade` et `link`/`sprout`, et note le nom de chaque forme.
- [x] Dans `budget.test.ts`, écrire les tests. Les trois premiers portent sur chacun des 17 dragons (`dragonIds` sans `starterIds`) :
  - « stays within its budget » : plafonds ci-dessus, avec 2 cibles par attaque et 40 par pouvoir ;
  - « keeps its shape on the ground with reduced motion » : si le pouvoir dessine un anneau d'habitude, il en dessine un aussi en mode calme ;
  - « survives a target on the dragon itself » : `from` égal à `points[0]`, aucune valeur transmise à `Pool.add` n'est `NaN` ;
  - « never cuts an effect short with twenty dragons » : 10 s simulées à 30 images par seconde, chaque dragon attaquant toutes les `cooldown / TICKS_PER_SECOND` secondes ; pour chaque réserve, l'élément remplacé est toujours terminé.
- [x] Les lancer : `npx vitest run packages/client/test/budget.test.ts`. Noter les dragons en échec : les tâches 3 à 6 les corrigent.
- [x] Ajouter les formes et ranger les sorts. `spells.test.ts` et `effects.test.ts` passent sans modification.

### Tâche 2 : la planche d'images

**Fichiers :** créer `packages/client/spells.html`, `packages/client/spells.ts`, `scripts/spells.ts` ; modifier `package.json` (`"spells": "node scripts/spells.ts"`).

**Produit :** `npm run spells -- [ids]` écrit `docs/superpowers/captures/spells/<id>.png` : une ligne par sort (attaque, attaque spéciale si elle existe, pouvoir) et 5 instants (0,05, 0,15, 0,3, 0,6 et 1,2 s), puis `all.png` et `all-grey.png`, avec une vignette par dragon à 0,3 s.

- [x] Reprendre le modèle de `portraits.ts` : vrai `DragonView`, sol vert du biome forêt, 3 soldats placés à portée, caméra du jeu.
- [x] Le hasard est fixé (`Math.random` remplacé par une suite à graine) pour que deux planches se comparent.
- [x] Lancer sur les 20 dragons et garder `all.png` comme point de départ dans le scratchpad.

### Tâches 3 à 6 : les familles (en parallèle)

Chaque tâche ne modifie que son fichier de `scene/casts/` et crée son test. Un manque dans une forme commune est signalé, pas corrigé sur place.

Pour chacune :
- [x] Écrire le test : pour chaque dragon, `trace` contient les formes marquées **en gras** ci-dessous, et le pouvoir dessine quelque chose avec `points: []`.
- [x] Le lancer : il échoue sur ces formes.
- [x] Écrire les sorts, puis relancer ce test, `spells.test.ts` et `budget.test.ts` pour ces dragons.
- [x] `npm run spells -- <ids>`, regarder les images, corriger jusqu'à ce que la forme se lise à 0,15 s et sur la version grise.

**Tâche 3, `earth.ts`** (test `earth.test.ts`)

| Dragon | Attaque | Pouvoir |
|---|---|---|
| Ishigaki | anneau **`slabs`** au rayon de l'attaque, 0,5 s ; 8 cristaux **`stone`** larges (0,22) et courts (0,45) inclinés vers l'extérieur | 3 anneaux `slabs` à 40, 70 et 100 % du rayon, toutes les 0,12 s ; à chaque fois 10 dalles plus hautes (0,5 à 0,9) |
| Kurogane | anneau **`bands`**, 0,4 s ; 16 étincelles `shard` rasantes | 3 `bands` toutes les 0,16 s, au rayon complet ; 14 cristaux **`iron`** dressés au dernier |
| Kazan | boule `lob('magma')` et 6 éclats **`obsidian`** ; spéciale : `erupt` et un anneau **`rifts`** de 1,1 par ennemi | un anneau `rifts` au rayon du pouvoir, 1,2 s ; une flamme par case du chemin à portée, de la plus proche à la plus lointaine en 0,5 s |
| Ryūsei | 5 météores, une étincelle toutes les 0,09 s, traînée `comet`, petit **`crater`** (0,9) | un météore de taille 2,8, un `crater` au rayon 4,2 et 12 éclats en couronne |

**Tâche 4, `growth.ts`** (test `growth.test.ts`)

| Dragon | Attaque | Pouvoir |
|---|---|---|
| Wakaba | graine (`drop` allongée, vol de 0,2 s), puis 7 cristaux **`thorn`** en étoile et 5 **`petal`** vertes | anneau **`roots`** au rayon 5, 1 s ; `trail` de feuilles vers les 8 cases de `road` les plus proches, en 0,3 s ; 3 `thorn` à l'arrivée |
| Dokunuma | crachat, anneau **`bog`** de 1,3, 0,9 s ; 4 `bubble` | `bog` au rayon complet, 1,8 s ; 20 `bubble` ; 24 `smoke` sous 0,8 de haut |
| Kodama | 3 **`wisp`** aux départs décalés, arrivée en 0,25 s ; un `petal` chacun | anneau **`petals`** au rayon 6, 1,4 s ; 40 `petal` dorés qui montent à 1 unité |
| Suigin | 3 `trail` de mercure partant du museau, décalés de −0,7, 0 et +0,7 sur le côté ; gouttes à l'arrivée, sans anneau | 3 anneaux `ripples` à 3, 2,3 et 1,6, toutes les 0,15 s ; 3 `orbit` lents et épais |
| Sango | `jet` actuel, plus 5 cristaux **`coral`** sur la ligne | `tide` actuel, 5 gouttes par case au lieu de 9, et 2 `coral` une case sur deux |

**Tâche 5, `sky.ts`** (test `sky.test.ts`)

| Dragon | Attaque | Pouvoir |
|---|---|---|
| Hayate | un **`crescent`** (0,55) lancé en 0,18 s et un `trail` fin ; spéciale : 3 croissants et un anneau `ripples` de 1,4 | anneau **`swirl`** au rayon complet, 1,1 s ; 24 `petal` blancs emportés en tournant ; 6 `orbit` sous 1 unité |
| Tsurara | `spear` actuel ; spéciale : `freeze` actuel avec un anneau **`frost`** | `frost` au rayon complet, 1,8 s ; 5 stalagmites `ice` par ennemi, 14 ennemis au plus ; neige basse, sous 1,2 |
| Inazuma | `strike('storm')` : 8 segments au plus pour le premier trait, 3 par saut, largeur de 0,11 à 0,05 | 20 éclairs de 6 segments ; au sol, un anneau **`rays`** de 0,9 par impact, 3 cristaux |
| Nichirin | 2 `beam` et un `sun` sur la cible, selon `heat` ; à partir de `heat` 0,5, un petit anneau `rays` | anneau `rays` au rayon 6, 1,6 s ; rayons vers 14 ennemis au plus, triés par angle autour du dragon, balayés en 0,9 s |

**Tâche 6, `dusk.ts`** (test `dusk.test.ts`)

| Dragon | Attaque | Pouvoir |
|---|---|---|
| Tsukikage | un **`blade`** `moon` de rayon 1,2 sur la cible et 5 éclats clairs ; plus de rayon | anneau **`eclipse`** au rayon 5, 1,4 s ; un `crescent` de 0,6 se pose sur chaque dragon à 0,3 s |
| Shikkoku | 3 `blade` `shadow` parallèles, écartés de 0,28, à 0,04 s d'écart | un grand `blade` de rayon 1,5 par ennemi achevé, 14 au plus, toutes les 0,05 s ; anneau `ripples` au rayon 4 |
| Gaikotsu | une **`hand`** (0,7) qui monte du sol en 0,2 s, et 4 cristaux **`bone`** qui se referment | 8 `hand` en cercle à 2 unités ; 12 `wisp` verts qui montent à 1 unité ; anneau `cloud` |
| Kurayami | fente : 2 `blade` `void` face à face et un `beam` fin ; spéciale : `swirl` au rayon −9, 0,9 s | `eclipse` `void` au rayon 2,6, 1,4 s ; `swirl` au rayon −4 ; `trail` depuis 14 ennemis au plus vers le centre |

### Tâche 7 : les vraies zones (en parallèle des tâches 3 à 6)

**Fichiers :** modifier `packages/client/src/scene/zones.ts` et `packages/client/test/zones.test.ts`.

- [x] Ajouter un test : nombre de lots inchangé (6), rayons et durées identiques pour les trois zones, et le haut du rempart reste entre 0,9 et 1,4 au-dessus du sol.
- [x] Ronces : remplacer le cône par une tige courbe (`curvedCone` de `models/parts.ts`, 5 côtés), 11 par case.
- [x] Lave : remplacer le disque de croûte par un disque à 5 fentes découpées, posé au-dessus de la lave.
- [x] Rempart : remplacer les cailloux par des dalles (boîte de 0,75 × 1,1 × 0,3, coins biseautés) tournées vers le centre.

### Tâche 8 : assemblage et contrôle

**Fichiers :** modifier `effects.ts` ; créer `packages/client/test/signatures.test.ts`.

- [x] Écrire « gives each dragon a shape of its own » : la liste des formes de `trace` avec leur nombre, sans les couleurs, est différente pour chaque paire de dragons, d'abord sur les attaques, puis sur les pouvoirs. Corriger les doublons.
- [x] Supprimer de `effects.ts` les effets qui ne servent plus (`grep` de chaque nom).
- [ ] En parallèle : `npm run build`, `npm test`, puis `npm run e2e`.
- [x] `npm run spells` ; comparer Okibi, Shizuku et Hibana au point de départ : aucun changement.
- [x] Entraînement avec 9 dragons : captures, et dessins par image comparés à la tâche 0.
- [x] Relecture du code par un agent neuf (`superpowers:requesting-code-review`), puis corrections.
- [ ] Montrer `all.png` et `all-grey.png` au propriétaire. **Étape bloquante :** il teste 9 dragons sur son iPhone et donne son accord.
- [ ] Après accord : commit, envoi sur la fork, et message à Kévin.

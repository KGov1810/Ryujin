# Des sorts sur mesure pour les 17 dragons : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** rendre dans le jeu les 17 films Blender validés, sans ralentir le jeu avec 9 dragons.

**Architecture:** Blender produit une seule image grise de 4 empreintes de sol. `Rings` la pose au sol et colore les fissures, `Crystals` lance des pierres, `Sparks` ajoute une poussière basse. `Pieces` montre les pièces 3D tirées des films, `Streams` fait pousser des bandes courbes le long d'un tracé. Chaque dragon a son fichier dans `casts/` ; `game.ts` relie les secousses, l'obscurité et les réactions à la caméra, à la lumière et aux ennemis.

**Tech Stack:** TypeScript, three.js 0.188, vitest, Blender 5.3 (Python, en arrière-plan).

**Spec:** [2026-12-23-living-ground-design.md](../specs/2026-12-23-living-ground-design.md)

## Global Constraints

- `packages/sim` et `packages/server` ne changent pas. Aucune dépendance de plus.
- Okibi, Shizuku et Hibana : mêmes effets qu'aujourd'hui dans ce plan. Leur refonte a sa propre branche.
- Le film de chaque dragon dans `docs/superpowers/films/` est la référence, avec la colonne « À régler dans le jeu » de la spec. Ne jamais envoyer ce dossier sur GitHub.
- Image du sol : 300 Ko au maximum. Pièces 3D : 500 Ko au maximum. Fichier absent : le jeu marche sans.
- 12 dessins de plus par image au maximum pendant les pouvoirs, aucun au repos.
- Limites par attaque : 40 particules, 24 rubans, 24 cristaux, 5 anneaux, 16 pièces, 6 coulées (Nichirin : 6, 3, 0, 1, 0, 1). Par pouvoir : 400, 130, 200, 40, 160 pièces, 40 coulées. L'éruption de Kazan garde son exception.
- Les pierres lancées comptent comme des cristaux, les empreintes comme des anneaux.
- Mouvements réduits (`isCalm()`) : mêmes empreintes et mêmes coulées, ni secousse, ni obscurité, ni ennemi déplacé, 30 % des débris.
- Aucun commit sans l'accord de l'utilisateur : chaque tâche se termine par ses tests, pas par un commit.
- Blender tourne en arrière-plan avec `--factory-startup`. Ne jamais toucher à la fenêtre Blender ouverte de l'utilisateur.

## Review Focus

- Image du sol absente ou lente : le sort se joue sans fissures et sans erreur (tâche 2).
- Cible posée sur le dragon : aucune direction invalide pour une entaille (tâche 2, puis `budget.test.ts`).
- Ennemi volant au-dessus de l'impact : la marque reste au sol (`budget.test.ts`, test des volants).
- Neuf pouvoirs lancés ensemble : aucun effet coupé (`budget.test.ts`).
- Deux secousses ou deux obscurités rapprochées : la plus forte gagne, elles ne s'ajoutent pas (tâche 7).
- Chemin qui tourne, ou niveau avec un détour : la coulée suit chaque tronçon sans trou ni pli (tâche 6).
- Ennemi qui meurt pendant sa réaction : rien ne reste à l'écran (tâche 7).

## Fichiers

| Fichier | Rôle | Branche |
|---|---|---|
| `scripts/ground.py` (nouveau) | modélise les 4 empreintes et écrit l'image | `feat/dragon-spells` |
| `packages/client/public/effects/ground.webp` (nouveau) | l'image | `feat/dragon-spells` |
| `scene/rings.ts`, `crystals.ts`, `sparks.ts`, `effects.ts` | empreintes, pierres, poussière, secousse | `feat/dragon-spells` |
| `scripts/pieces.py`, `public/effects/pieces.glb`, `scene/pieces.ts` (nouveaux) | les pièces 3D | `feat/dragon-spells` |
| `scene/streams.ts` (nouveau) | les coulées | `feat/dragon-spells` |
| `scene/casts/<id>.ts` et leurs tests | un sort par fichier | `feat/dragon-spells` |
| `scene/zones.ts` | forteresse, haie, lave et effets qui durent | `feat/dragon-spells` |
| `scene/camera.ts`, `stage.ts`, `enemies.ts`, `reactions.ts`, `game.ts` | tremblement, obscurité, réactions | `feat/fight-motion` |

---

### Task 1: L'image du sol

**Files:** Create `scripts/ground.py`, `packages/client/public/effects/ground.webp` ; Test `packages/client/test/marks.test.ts`

**Interfaces:**
- Produces: une image grise de 2048 × 1536, 4 colonnes de 512 dans l'ordre `rupture`, `crater`, `plates`, `gash`. Lignes 1 et 2 : pente en x et en z (128 = plat). Ligne 3 : 255 = sol intact, au-dessus de 128 = ombre, en dessous = fissure, 0 = fond. La pente remplace la lumière prévue au départ : une empreinte peut ainsi tourner et rester bien éclairée. `gash` est orientée selon +x. 16 pixels neutres au bord de chaque case.

- [x] Écrire le test : le fichier existe, commence par `RIFF`…`WEBP`, mesure 2048 × 1536 et pèse au plus 300 × 1024 octets. Le lancer : échec.
- [x] Écrire `scripts/ground.py`, à partir de la maquette du Séisme : `rupture` = 7 à 9 failles ramifiées et plaques basculées ; `crater` = cuvette et bord relevé ; `plates` = plaques irrégulières jusqu'au bord ; `gash` = longue entaille aux lèvres soulevées.
- [x] Lancer `blender --background --factory-startup --python scripts/ground.py`, regarder l'image, puis relancer le test : il passe.

### Task 2: Empreintes, pierres, poussière

**Files:** Modify `rings.ts`, `crystals.ts`, `sparks.ts`, `effects.ts`, `test/casts.ts` ; Test `test/marks.test.ts`

**Interfaces:**
- Consumes: l'image de la tâche 1.
- Produces:
  - `type GroundMark = 'rupture' | 'crater' | 'plates' | 'gash'`
  - `Rings.mark(kind: GroundMark, at: THREE.Vector3, style: { radius: number; span: number; turn?: number; ground?: number; fill?: readonly [string, string] }): void`. `turn` en radians, au hasard s'il manque. `fill` = couleur du fond et des parois des fissures, de la terre par défaut.
  - `Rings.paint(texture: THREE.Texture): void`
  - `Crystals.toss(element: CrystalElement, at: THREE.Vector3, velocity: THREE.Vector3, size: number, span: number, gravity = 9): void`. Pierre qui tourne sur elle-même et garde sa taille jusqu'à 85 % de sa vie.
  - Nouvel aspect `'dust'` dans `SparkLook` : opacité 0,55 au maximum, bords irréguliers, aplatie.
  - `Effects.debris(element: CrystalElement, at: THREE.Vector3, count: number, pace: number, size: number): void` et `Effects.dust(at: THREE.Vector3, radius: number, count: number, color: string): void`, tous deux via `several`.
  - `Effects.quake(at: THREE.Vector3, reach: number, seconds: number): void`, qui appelle `Effects.onQuake`, une fonction vide par défaut, sauf en mouvements réduits.
  - `Effects.load(): Promise<void>` : charge l'image en `RedFormat`. Un échec est ignoré.
  - `Trace.rings` contient aussi les empreintes sous la forme `mark:<nom>`, `Trace.crystals` les pierres sous la forme `toss:<élément>`.

- [x] Écrire les tests : `mark` ajoute un seul anneau avec des valeurs finies, même avec `turn: NaN` ; sans image, l'uniforme pointe sur un pixel neutre et rien ne lève d'erreur ; `load()` se termine quand le chargement échoue ; `debris(…, 10, …)` lance 10 pierres, 3 en mouvements réduits ; `quake` n'appelle pas `onQuake` en mouvements réduits. Les lancer : échec.
- [x] Écrire le code. Dans le shader : la fissure est visible là où `distance au centre < front` ; pour `gash`, la distance se mesure le long de l'entaille. Couleur du fond = `mix(deep, bright, chaleur)`, avec une chaleur qui baisse pendant la vie de l'empreinte.
- [x] Relancer les tests et `npx tsc --noEmit` : tout passe.

### Task 3: Le Séisme d'abord

**Files:** Modify `casts/earth.ts` (Kurogane), `packages/client/spells.ts` (appel à `load()`) ; Test `test/earth.test.ts`

- [x] L'attaque et le pouvoir posent une `rupture`, le pouvoir appelle `quake(center, radius, 0.8)` et lance dix rochers qui retombent entre les ennemis.
- [x] Montré à l'utilisateur, corrigé (rochers arrondis, poussière plus dense), validé.

### Task 4: Un fichier par dragon

**Files:** Create `scene/casts/<id>.ts` pour les 17 dragons, `scene/casts/ground.ts` (aides partagées) ; Delete `casts/{earth,growth,sky,dusk}.ts` ; Modify `scene/spells.ts` et les imports des tests

**Interfaces:**
- Produces: chaque dragon exporte son `Spell` sous son nom depuis son fichier. `casts/ground.ts` exporte les aides utilisées par plusieurs dragons (`onGround`, `headingOf`, `boulder`, `DUST`).

- [x] Déplacer le code sans le changer. `npx vitest run` dans `packages/client` donne le même nombre de tests réussis qu'avant.

### Task 5: Les pièces 3D

**Files:** Create `scripts/pieces.py`, `packages/client/public/effects/pieces.glb`, `scene/pieces.ts` ; Modify `scene/effects.ts`, `test/casts.ts` ; Test `test/pieces.test.ts`

**Interfaces:**
- Produces:
  - `type PieceShape` : `column`, `block`, `tile`, `tower`, `mushroom`, `bubble`, `blossom`, `spirit`, `leaf`, `lotus`, `thorn`, `grave`, `skull`, `hand`, `crow`, `reaper`, `scythe`, `star`, `coral`, `starfish`, `volcano`, `sun`, `moon`, `eye`, `icecube`, `tuft`. Une forme = un maillage du même nom dans le fichier, couleurs aux sommets, pied à l'origine, hauteur 1.
  - `Pieces.show(shape: PieceShape, at: THREE.Vector3, style: { size: number | THREE.Vector3; span: number; turn?: number; tint?: string; rise?: number; fall?: number; from?: THREE.Vector3; sway?: number }): void`. `rise` et `fall` = parts de la durée pour apparaître et disparaître, 0,15 par défaut ; `from` = point de départ d'une pièce qui vole vers sa place.
  - `Pieces.fill(geometries: ReadonlyMap<string, THREE.BufferGeometry>): void`, appelé par `Effects.load()`. Forme absente : `show` ne fait rien.
  - `Trace.pieces: string[]` dans les tests.
- Un `InstancedMesh` par forme, créé au premier usage, invisible quand il est vide. Matière commune : couleurs aux sommets, `MeshLambertMaterial`.

- [x] Écrire les tests : le fichier existe, pèse au plus 500 × 1024 octets et contient toutes les formes de `PieceShape`, chacune de 400 triangles au plus (2 500 pour `reaper`, `volcano`, `hand`, `lotus`) ; `show` avant `fill` ne lève pas d'erreur ; une pièce finie rend sa place ; toutes les pièces finies, aucun maillage n'est visible ; `rise` donne une taille de 0 au début et pleine ensuite. Lancer : échec.
- [x] Écrire `scripts/pieces.py` à partir des formes des films (`docs/superpowers/films/*.py`), puis `pieces.ts`. Les tests passent.

### Task 6: Les coulées

**Files:** Create `scene/streams.ts` ; Modify `scene/effects.ts`, `scene/casts/spell.ts`, `test/casts.ts` ; Test `test/streams.test.ts`

**Interfaces:**
- Produces:
  - `type StreamLook = 'mud' | 'lava' | 'frost' | 'bark' | 'void' | 'gouge' | 'wind' | 'ink' | 'mercury' | 'molten' | 'sand'`
  - `Streams.run(look: StreamLook, path: readonly THREE.Vector3[], style: { width: number; tip?: number; span: number; grow: number; fade?: number; ragged?: number; height?: number }): void`. Bande posée au sol le long du tracé : elle pousse du premier point vers le dernier pendant `grow` secondes, se retire dans l'autre sens pendant `fade`. `tip` = largeur au bout, `ragged` = irrégularité du bord de 0 à 1, `height` = 0 au sol, plus haut pour le vent.
  - `roadPath(road: Cast['road'], from: THREE.Vector3, reach: number): THREE.Vector3[][]` dans `casts/ground.ts` : les tronçons du chemin dans la zone, dans l'ordre de marche, un par chemin.
  - `Shot.road: Cast['road']`.
  - `Trace.streams: string[]` dans les tests.
- Un seul dessin par image pour toutes les coulées. Tracé découpé en segments courbes qui se raccordent, 256 segments au plus.

- [x] Écrire les tests : valeurs finies avec un tracé d'un seul point ou de points confondus ; deux segments voisins partagent exactement leur point de jonction ; un chemin avec un virage et un détour donne deux tronçons ordonnés ; un tracé de plus de 256 segments garde le début. Lancer : échec.
- [x] Écrire le code jusqu'à ce que les tests passent.

### Task 7: Les ennemis, l'écran et la lumière

**Files:** Modify, dans `feat/fight-motion`, `scene/camera.ts`, `scene/enemies.ts`, `scene/stage.ts`, `game.ts` ; Modify, dans `feat/dragon-spells`, `scene/effects.ts` ; Create `scene/reactions.ts` ; Test `test/quake.test.ts`, `test/reactions.test.ts`

**Interfaces:**
- Consumes: `Effects.onQuake`, `Effects.load`, `Crowd.hurt`, `Crowd.ice`.
- Produces:
  - `CameraRig.jolt(seconds = 0.3): void` et `Crowd.quake(at: THREE.Vector3, reach: number): void`.
  - `Effects.dim(level: number, seconds: number): void`, qui appelle `Effects.onDim` sauf en mouvements réduits ; `Stage.dim(level, seconds)` baisse les deux lumières de `level` au plus, 0,33 au maximum.
  - `type Reaction = 'freeze' | 'sicken' | 'char' | 'toss' | 'shake' | 'pull'`, `reactions: Readonly<Partial<Record<DragonId, { attack?: Reaction; power?: Reaction }>>>` et `Crowd.react(id: number, reaction: Reaction, toward: THREE.Vector3): void`.

- [x] Écrire les tests : `jolt(0.8)` puis `jolt(0.3)` garde 0,8 s ; deux obscurités qui se croisent gardent la plus forte, et la lumière revient exactement à sa valeur ; après chaque réaction, l'ennemi revient exactement à sa place et à sa couleur en 0,9 s au plus ; un volant n'est pas soulevé ; un colosse l'est moitié moins ; en mouvements réduits, seule la couleur change ; un ennemi mort pendant sa réaction ne laisse rien derrière lui. Lancer : échec.
- [x] Écrire le code et relier le tout dans `game.ts`. Les tests et `npx tsc --noEmit` passent.

### Task 8: Trois dragons d'abord, puis la mesure

**Files:** Modify `casts/{tsurara,dokunuma,ishigaki}.ts`, `scene/zones.ts` (la forteresse) ; Test `test/{tsurara,dokunuma,ishigaki}.test.ts`

**Interfaces:** Consumes: tâches 5 à 7. Produces: la façon de faire que suivent les tâches 9 et 10.

Ces trois dragons utilisent chacun une technique différente : coulées de givre, coulées le long du chemin, pièces qui s'assemblent.

- [x] Écrire les tests de chaque dragon : Tsurara pose 6 branches `frost` et un `icecube` par ennemi, 20 au plus ; Dokunuma pose au moins une coulée `mud` par tronçon de chemin et au moins 6 bras ; Ishigaki lève au moins 7 `column` alignées sur le chemin, et sa forteresse a 4 `tower` et des murs qui coupent le chemin à moins de 0,3 du bord de la zone. Lancer : échec.
- [x] Écrire les trois sorts, lancer `npm run spells tsurara dokunuma ishigaki` et comparer chaque planche avec son film.
- [x] Réunir les branches dans la copie d'essai et mesurer sur PC avec 9 dragons qui lancent leurs pouvoirs : au plus 12 dessins de plus par image et au moins 55 images par seconde.
- [x] **(Accord donné le 2026-12-23 sur la vidéo ; essai sur iPhone encore à faire.)** **Montrer une vidéo du jeu à l'utilisateur, et lui faire tester 9 dragons sur iPhone. Attendre son accord avant les tâches 9 et 10.** Si l'iPhone ralentit, réduire d'abord le nombre de pièces.

### Tasks 9 et 10: Les 13 autres

Un assistant par groupe, chacun avec ses fichiers `casts/<id>.ts` et `test/<id>.test.ts`. Kurogane est déjà fait.

| Groupe | Dragons | Techniques | Modèle |
|---|---|---|---|
| **9a** | Wakaba, Kodama | coulées `bark`, `thorn`, `leaf`, `blossom`, `spirit`, `lotus` ; la haie dans `zones.ts` | Opus |
| **9b** | Kazan, Ryūsei | coulées `lava` et `gouge`, `volcano`, `star` ; la lave dans `zones.ts` | Opus |
| **9c** | Hayate, Inazuma | coulées `wind`, `tuft`, brûlures en branches, cadence des éclairs | Sonnet |
| **10a** | Sango | vague : maillage à part qui avance le long du chemin, coulée `sand`, `coral`, `starfish` | Opus |
| **10b** | Suigin, Nichirin, Tsukikage | flaque `mercury`, rayons et sol `molten`, `sun`, `moon` ; effets qui durent dans `zones.ts` | Sonnet |
| **10c** | Shikkoku, Gaikotsu, Kurayami | coulées `ink` et `void`, `reaper`, `scythe`, `crow`, `hand`, `grave`, `skull`, `eye` | Sonnet, puis Opus si un film n'est pas rendu |

`zones.ts` est partagé : les groupes 9a et 9b passent l'un après l'autre sur ce fichier, puis 10b.

Pour chaque dragon :

- [x] Écrire un test qui vérifie les pièces et les coulées principales de sa ligne de la spec, et sa secousse ou son obscurité s'il en a une. Lancer : échec.
- [x] Écrire le sort jusqu'à ce que ce test, `budget.test.ts` et `signatures.test.ts` passent.
- [x] Lancer `npm run spells <id>`, comparer avec le film et corriger ce qui cache les ennemis ou se lit comme un cercle.

- [x] **Envoyer à l'utilisateur une vidéo du jeu par groupe terminé.**

### Task 11: Vérification d'ensemble

- [x] Réunir les branches dans la copie d'essai, puis lancer `npm run build`, `npm test` et `npm run e2e`.
- [ ] Mesurer avec 9 dragons sur PC, puis reconstruire la page de test pour l'iPhone de l'utilisateur.
- [ ] Faire relire l'ensemble par un assistant neuf (Opus) et corriger ce qu'il trouve.
- [ ] Demander l'accord de l'utilisateur avant tout commit, puis une branche par sujet.

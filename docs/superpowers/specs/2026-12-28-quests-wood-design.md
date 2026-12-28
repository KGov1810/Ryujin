# Les quêtes gravées dans le bois

**État : construit le 28 décembre 2026. Reste un essai sur un vrai iPhone.** Image de référence : `docs/art/quests-wood.webp`.

## Pourquoi

Les quêtes sont en ligne avec un habillage simple : des cases bleu nuit, sans symbole par famille. Tous les menus partagent ce voile bleu, qui ne dit rien du sanctuaire.

**But :** ouvrir les quêtes comme on lit une vieille planche de cèdre, où tout est gravé au fer chaud. C'est aussi le premier menu du nouveau fond commun.

## Ce que voit le joueur

### L'écran des quêtes

- **Le fond :** une seule planche de cèdre usée : veines, taches, clous, fentes. Les fentes restent sur les bords, jamais derrière un texte. Les bords s'assombrissent vers la nuit.
- **L'écriture :** brun brûlé, avec un léger halo roussi. Un petit dragon est gravé à côté du titre, un grand ferme la page.
- **Les familles :** un nuage brûlé les sépare, et chacune a son symbole.

| Famille | Symbole |
|---|---|
| Du jour | Lanterne rouge |
| Voyage | Montagne et son chemin |
| Succès | Daruma |

- **Une quête :** un cadre brûlé, une barre de braise dans une rainure noircie, le gain en chiffres avec l'éclat ou l'œuf d'âme.
- **Une quête finie :** le tampon rouge 済 (« fait ») remplace le mot « Terminé », et le gain pâlit.
- **Un succès :** un petit daruma sans œil au départ, avec un œil une fois commencé, avec les deux une fois fini.
- **Les nouvelles** (« 8 quêtes finies : +335 éclats ! ») : texte doré sur une plaque noircie.

### L'accueil

- La ligne « Quêtes du jour » devient un petit panneau du même bois. Ses trois losanges deviennent trois lanternes, allumées quand la quête est finie.
- La carte du joueur, juste au-dessus, prend le même bois. Sinon, les deux se contrediraient.

### L'invocation

- Le sanctuaire de nuit et les deux boutons ne changent pas.
- En descendant, la nuit se fond dans du bois noirci, puis dans la planche claire. Le passage suit les veines : aucune ligne droite visible.
- « Tes chances » et les textes sont gravés. Les cadres de rareté gardent leurs couleurs.
- Le tableau « Tes invocations » et l'historique ont des noms colorés, illisibles sur le bois clair. Ils sont posés sur une plaque noircie. **Ce point n'était pas sur les images.**

## Ce qui ne change pas

- Les règles, les gains, les textes et leur ordre, et ce que fait chaque toucher.
- Mes âmes, Collection, Entraînement, Mon compte, l'équipe et la fin de combat gardent le voile bleu pour l'instant. Ils passeront au bois dans une deuxième étape, avec l'accord de Kévin.
- Le tutoriel : ses étapes sur la page d'invocation restent dans la nuit, sans planche.
- Quand le décor 3D ne se charge pas, la page d'invocation garde son fond bleu, avec un peu plus d'espace au-dessus de « Tes chances ».
- Aucune animation ajoutée.

**Ce serait raté si** un texte devenait plus dur à lire, si le défilement ralentissait sur iPhone, ou si le raccord de l'invocation se voyait.

## Les approches

### Le fond

| Approche | Pour | Contre |
|---|---|---|
| **A. Cèdre usé, écriture brûlée (choisie)** | Le plus chaud, le plus fait main | Plus clair que les scènes de nuit |
| B. Bois noirci, gravure dorée | Sombre, très lisible | Perd l'idée de l'encre brûlée |
| C. Nuit du sanctuaire, panneaux de bois | Même lieu que l'invocation | Le bois n'est que sur les panneaux |

### La fabrication

| Approche | Pour | Contre |
|---|---|---|
| **Images pour le bois, le cadre et les gravures ; dessins vectoriels pour les symboles (choisie)** | Grain réaliste, symboles nets | Quelques images à charger |
| Tout en vectoriel | Très léger | Le bois a l'air dessiné |
| Une grande image par écran | Fidèle au pixel près | Lourde, et ne suit pas la taille du téléphone |

## Comment

- **Style :** `quests.css` pour les quêtes et l'accueil, `summon.css` pour l'invocation. Les symboles des familles, le tampon, les nuages et les dragons passent par le style : `index.html`, `style.css`, `main.ts` et la 3D ne sont pas touchés.
- **`quests.ts` (fichier de Kévin) :** seule `createLine` change. Elle met l'éclat et l'œuf à la place des mots dans le gain, et signale une quête commencée pour le daruma.
- **Images :** dans `packages/client/src/icons/`. Une texture de bois sert aux trois écrans. Tout le lot pèse 200 Ko au plus.
- **Kanji :** des tracés, comme sur les plaquettes. Aucune police ajoutée.
- **Scripts qui peignent les images :** rangés dans `docs/art/quests-wood/`, pour pouvoir refaire la teinte plus tard.

### Contraintes

- Les mots remplacés par un dessin (« éclats », « âme », « Terminé ») restent dans la page pour les lecteurs d'écran.
- Contraste d'au moins 4,5 pour 1 pour les textes, 3 pour 1 pour les grands titres, mesuré sur le bois.
- Rien ne déborde sur 320 × 568, 393 × 852 et 852 × 393. La ligne de l'accueil garde au moins 44 px de haut.
- En largeur, la texture garde ses proportions : les taches rondes restent rondes.
- Le petit dragon ne passe pas sous la plaque des nouvelles.
- Le bois défile avec la page. Si un iPhone ne le permet pas, il reste fixe et tout reste lisible.
- Le haut de l'écran reste propre sous l'encoche quand le jeu est installé.

## Vérification

- Un test : le gain montre les dessins, et son texte lu reste « +50 éclats, 1 âme ».
- Un test : le daruma suit l'avancée (pas commencé, commencé, fini).
- Tests de navigateur des pages touchées seulement : `quests`, `summon`, `summon-scenery` et `lesson`. La pull request dira que la suite complète n'a pas été lancée.
- Captures des trois écrans aux trois tailles, et de la page d'invocation pendant le tutoriel.
- Contraste mesuré sur ces captures.
- Défilement, haut d'écran et raccord essayés sur un vrai iPhone avant la fusion.

## Livraison

Branche `feat/quests-wood`, partie du `main` du 28 décembre 2026. Aucune branche en cours ne touche ces fichiers. La pull request signale les lignes changées dans `quests.ts`, `quests.css` et la carte du joueur.

## Laissé au constructeur

La force du halo brûlé, la place exacte des dragons gravés, et la taille des symboles sur petit écran.

## Résultat

Mesuré le 28 décembre 2026, sur le dernier `main`.

- Types corrects ; 3 752 tests unitaires et 312 tests de navigateur réussis. La suite complète a été lancée à la demande de SamsGhDev, et non les seules pages touchées.
- Les cinq images pèsent 136 Ko ensemble.
- Contraste de 294 textes sur les trois écrans aux trois tailles : 4,6 au moins.
- Essayé dans WebKit au format iPhone : la planche défile avec la page, le raccord s'affiche et le bois monte sous l'encoche.
- Trois défauts trouvés et corrigés avec un test : le texte gravé restait sombre sur fond sombre tant que le fondu n'était pas chargé (il voyage maintenant dans le style), la barre d'une quête finie glissait sous le tampon, et le panneau de l'accueil poussait le titre sur le dragon.
- Pas encore vérifié : un vrai iPhone, surtout la fluidité du défilement.

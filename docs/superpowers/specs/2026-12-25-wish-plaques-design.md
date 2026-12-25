# Les plaquettes de vœux

**État : construit et relu le 25 décembre 2026. Reste un essai sur un vrai iPhone.**

## Pourquoi

Les boutons viennent maintenant du sanctuaire. Juste en dessous, les tuiles de dragons et le curseur de difficulté sont encore des cases bleu nuit et un curseur de navigateur.

**But :** choisir ses dragons comme on accroche des plaquettes de vœux (ema) dans un sanctuaire, et voir d'un coup d'œil si l'entraînement sera dur.

## Ce que voit le joueur

### Les tuiles de dragons

Écrans concernés : l'entraînement et l'équipe, qui partagent la même tuile.

- Une plaquette de bois sous un petit toit rouge, avec un anneau doré pour l'accrocher.
- Le bois est usé : veines, nœuds, rayures, petites fentes, bords ébréchés. Trois motifs alternent, pour que deux voisines ne soient pas identiques.
- Le dragon apparaît dans une fenêtre creusée dans le bois. Son nom est écrit dessous.

| | Pas choisi | Choisi |
|---|---|---|
| Bois | Vieux, gris-brun | Clair, frais |
| Toit | Rouge éteint | Rouge vif |
| Portrait | Presque gris, fond noir | En couleur, fond de son élément |
| Nom | Blanc | Encre sombre |
| Autour | Rien | Lueur de son élément |

Sur l'écran d'équipe, la plaquette garde tout ce qu'elle montre déjà : niveau, fusions, âme portée et coche.

### Le curseur de difficulté

- La barre devient une corde tressée. La partie déjà parcourue prend la couleur de la difficulté.
- La poignée est une plaquette du même bois usé, avec un kanji au pinceau et un toit de la couleur de la difficulté.
- À côté du nombre, le mot déjà utilisé sur la carte : « 8, à ton niveau ».

| Difficulté | Kanji | Sens | Couleur (celle de la carte) |
|---|---|---|---|
| Facile | 易 | facile | `#8fdc7c` |
| À ton niveau | 並 | normal | `#ffd84a` |
| Difficile | 難 | difficile | `#ff9838` |
| Très difficile | 鬼 | démon | `#ff5140` |

Le kanji est un décor. Le mot et la couleur suffisent à comprendre.

**La difficulté dépend du niveau du joueur seulement**, pas du nombre de dragons choisis. La règle de la carte est pensée pour de petites équipes : au niveau 7, avec neuf dragons, elle dirait « facile » pour les 20 difficultés. Au niveau 7, on obtient : facile de 1 à 4, à ton niveau de 5 à 8, difficile à 9, très difficile dès 10.

## Ce qui ne change pas

- Les règles du jeu, le serveur, les choix enregistrés et ce que fait chaque toucher.
- La collection, les lignes d'âmes, les cartes pendant le combat, les petits portraits de la ligne « Équipe ».
- Les trois barres de progression (expérience, collection, gains).
- Rien ne bouge tout seul : aucune animation ajoutée.

**Ce serait raté si** un nom devenait plus dur à lire, si on reconnaissait moins bien les dragons, si la liste défilait moins bien sur iPhone, ou si le curseur devenait plus difficile à attraper.

## Les approches

### L'aspect

| Approche | Pour | Contre |
|---|---|---|
| **Plaquettes au bois usé (choisie)** | Du caractère, portraits nets | Tuiles un peu plus hautes |
| Plaquettes sacrées, dragon peint sur le bois | Plus d'ambiance | Encore plus hautes ; les bandes de papier ressemblent à des éclairs |
| Laque et ferrures | Identiques aux boutons | Peu de surprise |
| Niches de pierre et lanternes | Rappellent les tours | Un deuxième style à côté des boutons |

Pour la poignée, le dragon doré, le masque d'oni et les flammes ont été écartés au profit du kanji écrit. Un seul kanji fixe (難 ou 龍) ne disait rien de la difficulté.

### La fabrication

| Approche | Pour | Contre |
|---|---|---|
| **Dessins vectoriels (choisie)** | Comme les boutons : nets et légers | Bois dessiné, pas peint |
| Images de bois peintes | Plus réalistes | Plus lourdes, floues une fois étirées |
| Police japonaise dans le jeu | Texte modifiable | Un téléchargement pour quatre signes |

## Comment

- Les dessins rejoignent ceux des boutons dans `packages/client/src/icons/` : trois planches en deux teintes, un toit en deux teintes, quatre poignées.
- Les quatre kanji sont des tracés tirés de la police Yuji Boku (licence libre SIL OFL 1.1). La police elle-même n'entre pas dans le jeu.
- Le style va dans la règle commune `.recruit`. `squad.css` ne garde que ce qui est propre à l'écran d'équipe.
- La difficulté vient de `effortOf(difficulté, niveau)` et les mots de `effortTexts`, qui existent déjà. Seul `training.ts` change côté code.
- Le curseur reste un vrai `<input type="range">` : clavier et lecteur d'écran continuent de marcher. Le lecteur d'écran lit aussi le mot (`aria-valuetext`).

### Contraintes

- Le toit reste dans la zone de la tuile. `squad.spec.ts` refuse tout ce qui en dépasse.
- La poignée fait au moins 44 px, et on peut toujours faire défiler la page en glissant verticalement dessus.
- Le contour doré du clavier reste visible sur les tuiles et sur la poignée.
- Pas d'ombre calculée par filtre sur chaque tuile : vingt filtres peuvent ralentir le défilement sur iPhone.
- `game.ts`, `main.ts` et la 3D ne sont pas touchés.

## Vérification

- Un test : la poignée, la couleur et le mot suivent la difficulté, à chaque changement de palier, et ne changent pas quand on ajoute des dragons.
- Un test : les vingt noms tiennent dans leur plaquette sur 320 × 568, à l'entraînement et dans l'équipe.
- Contraste des noms d'au moins 4,5 pour 1, choisis ou non, mesuré sur le bois.
- Captures des deux écrans : 320 × 568, 393 × 852 et 852 × 393, avec 3, 9 et 20 dragons dans l'équipe.
- Toute la suite une seule fois, sur la branche finale.
- Défilement et curseur essayés sur un vrai iPhone avant de fusionner.

## Livraison

Branche `feat/wish-plaques`, posée sur `feat/training-choices`. Les choix de l'entraînement peuvent donc être fusionnés sans attendre.

## Laissé au constructeur

Le dessin exact des veines et des rayures, la taille de la fenêtre selon le nombre de colonnes, et la place exacte de l'âme et de la coche sur la plaquette de l'équipe.

## Résultat

Mesuré le 25 décembre 2026, après avoir repris le dernier `main`.

- Types corrects ; 1 865 tests unitaires réussis.
- 216 tests de navigateur (Chromium, format téléphone) : 213 réussis pendant le passage complet, en quatre parties lancées ensemble, processeur à 98 %. Les trois autres (`account.spec.ts:34`, `apart.spec.ts:133`, `summon-scenery.spec.ts:190`) ont échoué pendant ce passage et réussi relancés seuls, sans rien changer.
- La relecture a trouvé deux défauts, corrigés avec un test : faire défiler la page depuis la corde changeait la difficulté, et « Dokunuma » était trop serré à 360 px de large. Les tuiles passent donc à quatre colonnes jusqu'à 380 px.
- Pas encore vérifié : Safari et un vrai iPhone, surtout le défilement qui part de la corde ou de la poignée.

Deux points mineurs restent : un lecteur d'écran peut lire la difficulté deux fois, et Firefox montre sans doute une poignée simple, sans la corde.

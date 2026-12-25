# Les plaquettes pendant le combat

**État : construit et relu le 25 décembre 2026. Reste un combat sur un vrai iPhone.**

## Pourquoi

Les dragons de l'entraînement et de l'équipe sont maintenant des plaquettes de vœux en bois usé. Pendant le combat, les mêmes dragons redeviennent des cartes bleu nuit.

**But :** retrouver ses plaquettes en bas de l'écran pendant le combat, et savoir d'un coup d'œil lesquelles on peut toucher.

## Ce que voit le joueur

### Les cartes de dragons

Une plaquette de bois sous son toit, comme à l'entraînement. Le portrait est dans une fenêtre creusée dans le bois, le nom dessous. La couleur de l'élément reste derrière le dragon et n'entoure plus la carte.

Le bois et le toit disent ce qu'on peut faire :

| État | Bois | Toit | Le reste |
|---|---|---|---|
| Assez d'énergie pour le poser | Clair, frais | Rouge vif | Portrait en couleur, texte à l'encre sombre |
| Trop cher | Vieux, gris-brun | Éteint | Portrait presque gris, prix en rouge clair |
| Choisi | Clair, frais | Rouge vif | Carte levée, lueur de son élément autour |
| Posé, pouvoir en recharge ou trop cher | Vieux | Éteint | Voile et secondes sur le portrait seulement ; portrait presque gris et prix en rouge clair s'il est trop cher |
| Pouvoir prêt | Laqué rouge | Doré | Texte blanc, halo doré qui bat comme aujourd'hui |
| Pris dans un filet | Vieux | Éteint | Filet sur le portrait, « Libérer » dessous |

Le filet passe avant tout le reste. Ensuite vient le pouvoir prêt.

Avec trois dragons, le prix reste sous le nom. Avec quatre ou plus, il passe sur une petite étiquette sombre, accrochée au coin gauche du toit.

### Le compteur d'énergie

Il prend le bois sombre et les coins dorés des compteurs du haut de l'écran. Sa taille et ses chiffres ne changent pas.

## Ce qui ne change pas

- Les règles, les prix, les temps de recharge et ce que fait chaque toucher.
- La hauteur des cartes et du compteur : 128 px, 100 px dès quatre dragons, 74 px sur deux rangées ; en paysage, 98 et 64 px. Le terrain visible reste donc le même.
- L'effet de l'élément au toucher et le badge de l'âme portée.
- Les autres panneaux du combat : compteurs du haut, fiche du dragon, boutons.
- Rien ne bouge en plus : le halo du pouvoir prêt reste la seule animation des cartes.

**Ce serait raté si** on hésitait entre « prêt » et « pas prêt », si un dragon devenait plus dur à reconnaître sur deux rangées, si un prix ou un nom se lisait moins bien, ou si le combat perdait des images par seconde.

## Les approches

| Approche | Pour | Contre |
|---|---|---|
| **Plaquette complète, toit compris (choisie)** | La même tuile partout ; le toit aide à lire l'état | Portrait un peu moins haut |
| Bois sans toit | Portrait plus grand | On ne reconnaît plus la plaquette |
| Garder les cartes, changer seulement les bords | Presque aucun risque | Le combat reste à part |

Pour la fabrication, les dessins des plaquettes servent à nouveau. L'autre voie, partager une seule règle de style avec les tuiles de l'entraînement, a été écartée : une carte de combat a six états et trois hauteurs, une tuile n'a que deux états.

## Comment

- Tout se passe dans le style : `style.css` pour les cartes et le compteur, `souls.css` pour la place du badge. Les classes que `hud.ts` pose déjà suffisent.
- Deux dessins s'ajoutent dans `packages/client/src/icons/` : la planche laquée rouge et le toit doré. Le reste existe déjà : planches, toits, et `timber.svg` pour le compteur.
- Le toit et la planche sont dessinés par `::after`, au-dessus du halo (`::before`) et sous le contenu. Le filet, qui occupait `::after`, passe dans `.card-recharge`, déjà posé sur le portrait. *(Changé en préparant le plan : dans le fond de la carte, le toit reste toujours sous la lueur.)*
- Chaque état change les dessins par des variables.
- En paysage, la rangée de cartes a une largeur fixe de 344 px, celle d'aujourd'hui avec trois dragons. Sinon elle se resserre selon la longueur des noms.

### Contraintes

- La lueur d'une carte choisie reste derrière elle. Sur l'esquisse, elle délavait le toit : c'est à corriger.
- Ni la carte levée ni l'étiquette du prix ne cachent le prix, le nom ou le portrait d'une voisine.
- Aucune ombre calculée par filtre sur les cartes. Le halo n'anime que l'opacité, comme aujourd'hui.
- Avec trois dragons, le prix reste dans la moitié basse du portrait ou dessous, comme l'exige `interface.spec.ts`.
- Le contour doré du clavier reste visible.
- `game.ts`, `main.ts` et la 3D ne sont pas touchés.

## Vérification

- Un test : chaque état a son bois et son toit, y compris quand deux états se cumulent (posé et trop cher, prêt et pris dans un filet).
- Un test : les hauteurs restent celles d'aujourd'hui avec 3, 4, 5 et 9 dragons, en portrait et en paysage.
- Un test : le nom et le pouvoir des vingt dragons tiennent dans la carte à neuf dragons, sur 320 × 568.
- Contraste d'au moins 4,5 pour 1 pour les noms et les prix, dans chaque état, mesuré sur le bois.
- Captures avec 3, 4, 5 et 9 dragons en 320 × 568, 393 × 852 et 852 × 393, à comparer avec l'esquisse.
- Fluidité mesurée avant et après, sur le même combat.
- Toute la suite une seule fois, sur la branche finale.
- Un combat sur un vrai iPhone avant de fusionner.

## Livraison

Branche `feat/battle-plaques`, posée sur `feat/wish-plaques`, dont elle reprend les dessins. Elle se fusionne donc après elle.

## Laissé au constructeur

La hauteur exacte du toit et de la fenêtre pour chaque taille de carte, la place exacte du badge de l'âme, et les teintes du bois laqué tant que le contraste est respecté.

## Résultat

Mesuré le 25 décembre 2026, sur le dernier `main`.

- Types corrects ; 1 871 tests unitaires réussis.
- 236 tests de navigateur (Chromium, format téléphone) : 235 réussis pendant le passage complet, en quatre parties lancées ensemble. Le dernier (`summon-scenery.spec.ts:235`, le décor de l'invocation) a échoué pendant ce passage et réussi deux fois relancé seul, sans rien changer.
- Fluidité, sur PC avec le processeur ralenti six fois, neuf dragons dont trois posés, un pouvoir prêt : 60 images par seconde avant et après. Le travail de dessin baisse un peu (peinture 5,1 → 2,5 ms par seconde, carte graphique 31,9 → 27,6).
- La relecture a trouvé deux défauts, corrigés avec un test : « Dokunuma » dépassait de sa planche entre 351 et 375 px de large avec trois dragons, et un test restait vert sans le bois.
- Pas encore vérifié : Safari sur un vrai iPhone, et une carte glissée au doigt.

Trois points mineurs restent : sur tablette et ordinateur, le portrait large et bas de cinq dragons coupe certains visages ; l'effet du toucher suit le rectangle de la carte et se voit une demi-seconde dans les coins au-dessus du toit ; une ligne de style ne sert plus.

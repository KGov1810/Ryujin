# Tenkaku : la page, la question Oui/Non et la tour sur la carte

**État : à valider, 29 décembre 2026.** Image de référence : `docs/art/tenkaku.webp`. C'est une maquette jetable posée sur les vrais écrans : le dessin final peut bouger dans les détails.

## Pourquoi

Tenkaku est jouable, mais sa page montre un tableau de cases noires, la question Oui/Non est une boîte bleue, et la tour n'existe pas sur la carte du monde.

**But :** donner envie de monter la tour entre amis, et voir d'un coup d'œil jusqu'où on est arrivé.

## Ce que voit le joueur

### La page : une pagode de 20 fenêtres

Cinq étages de bois sous des toits rouges, un par biome, la forêt en bas. La tour se resserre vers le haut et porte une flèche dorée. Le nom du biome est écrit sur son toit.

| Fenêtre | Aspect |
|---|---|
| Gagnée | Allumée, chiffre sombre, coche verte |
| Ouverte | Sombre, chiffre blanc |
| Fermée | Volets de bois, chiffre clair bien lisible |
| Choisie | Cadre doré, quel que soit son état |
| Boss | Le mot « Boss » sous le numéro, comme aujourd'hui |

La pagode est plus haute que le tableau. À l'ouverture, la page défile donc jusqu'à l'étage choisi s'il n'est pas visible : sur un petit téléphone, un débutant verrait sinon seulement les étages fermés. Les salons ouverts restent dessous ; leur titre reste visible sans défiler sur un écran de 393 × 852.

L'intérieur du salon (code, joueurs, dragons) garde son aspect.

### La question Oui/Non : une plaquette de vœu

Une plaquette de bois clair sous un petit toit rouge, comme les cartes de dragons. Le temps restant est un bâton d'encens : il raccourcit pendant les 8 secondes, avec une braise au bout. Il a la couleur du joueur qui demande.

La place, les textes et la taille des boutons ne changent pas.

### La carte du monde : la pagode derrière le torii

Une pagode à cinq toits, sur un socle de pierre, derrière le sanctuaire.

- **Un toit s'allume par boss battu :** étage 4 pour la forêt, 8 pour le marais, 12 pour le récif, 16 pour le volcan, 20 pour l'orage, de bas en haut.
- **Allumé :** toit rouge, bord doré et fenêtres qui brillent. **Éteint :** toit ardoise, fenêtres noires.
- **Chaque toit suit son propre boss.** En jouant chez un ami plus avancé, on peut battre l'étage 8 sans l'étage 4 : le deuxième toit s'allume alors seul.
- **Toucher la pagode** ouvre la fiche du sanctuaire, qui a déjà son bouton « Tenkaku ». Le bouton « Tenkaku 9/20 » en haut reste.

## Ce qui ne change pas

- Les règles, le serveur, les gains, les textes et ce que fait chaque bouton.
- Pas d'animation quand un toit s'allume, et rien qui bouge tout seul sur la carte.

**Ce serait raté si** un numéro devenait plus dur à lire, si la pagode cachait une carte ou volait son toucher, si la plaquette gênait plus le combat que la boîte actuelle, ou si la carte devenait moins fluide sur iPhone.

## Les approches

### La progression sur la carte

| Approche | Pour | Contre |
|---|---|---|
| **Un toit par boss battu (choisie)** | On voit sa progression, chaque boss compte | Quelques lignes chez Kévin |
| Toujours allumée | Aucun fichier du côté code | Ne dit rien de plus que « 9/20 » |

### La forme de la page

| Approche | Pour | Contre |
|---|---|---|
| **Pagode, nom sur le toit (choisie)** | Ressemble à une tour ; seul le style change | Plus haute, d'où le défilement à l'ouverture |
| Tableau actuel avec des cases en bois | Même hauteur | Ne ressemble pas à une tour |

### La fabrication de la pagode sur la carte

| Approche | Pour | Contre |
|---|---|---|
| **Formes en code, comme le sanctuaire (choisie)** | Rien à télécharger, même style que le torii voisin | Moins détaillée que les tours peintes |
| Modèle Blender | Plus riche | Un fichier de plus à charger |
| Empiler les morceaux des tours de cartes | Rien à dessiner | Se confond avec une carte difficile |

## Comment

| Fichier | Côté | Changement |
|---|---|---|
| `client/src/icons/tower-roof.svg` | Design | Nouveau : le toit de la page |
| `client/src/scene/pagoda.ts` | Design | Nouveau : formes, place et zone de toucher de la pagode |
| `client/src/scene/stands.ts` | Design | `sanctuaryAt` reconnaît aussi la pagode |
| `client/src/scene/worldmap.ts` | Commun | Pose la pagode, reçoit les étages gagnés |
| `client/src/ui/tenkaku.css` | Code | Styles de la tour et de la plaquette |
| `client/src/ui/tenkaku.ts` | Code | Une ligne : défiler jusqu'à l'étage choisi |
| `client/src/ui/wish.ts` | Code | Une ligne : le bâton glisse au lieu d'être écrasé, sinon la braise se déforme |
| `client/src/scene/map-sight.ts`, `client/src/theatre/remote.ts`, `client/src/ui/atlas.ts` | Code | `explore` transmet `feats.climbed` jusqu'à la carte |

- `explore` reçoit un dernier paramètre `climbed`, vide par défaut : les appels existants restent valables.
- Un toit est allumé si `climbed` contient l'étage du boss de ce biome, d'après `lands` et `floorsOf`. `feats.bosses` ne convient pas : il compte les boss des cartes.
- La pagode suit le chemin de dessin du décor (`put` puis `scatter`). Trois formes suffisent : socle et flèche, étage allumé, étage éteint.
- `tower-picker.ts` et `index.html` ne changent pas.

### Contraintes

- Fenêtres d'au moins 44 px et aucun débordement à 320, 393 et 852 px de large (déjà testé par `e2e/tenkaku.spec.ts`).
- La pagode ne couvre aucune pancarte. Sur la maquette, sa flèche touche le bas de la tour de la carte juste derrière : la version finale sera un peu plus basse.
- Le contour doré du clavier reste visible sur les fenêtres et les boutons.
- Aucun commentaire dans le code.

## Vérification

- Test : les bons toits s'allument pour aucun boss, pour les étages 1 à 9, pour l'étage 8 sans l'étage 4 et pour les 20 étages.
- Test : toucher la pagode choisit le sanctuaire ; la pancarte de la carte juste derrière reste touchable.
- Test : la carte dessinée à part reçoit bien les étages gagnés (`remote.test.ts`).
- Test : à 320 × 568, l'étage choisi est visible à l'ouverture.
- Contraste d'au moins 4,5 pour 1 pour les numéros, dans chaque état, et pour le texte de la plaquette.
- Captures de la page, de la question et de la carte en 320 × 568, 393 × 852 et 852 × 393.
- Seulement les tests touchés, comme pour les autres branches de design. La pull request dira ce qui n'a pas été lancé.
- Fluidité de la carte sur un vrai iPhone, avant de fusionner.

## Livraison

Branche `feat/tenkaku-look`, partie de `main` (`4ca61c7`), donc avec les changements récents de `models.ts`, `dragons.ts` et `casts/sango.ts`. Une pull request en brouillon signale à Kévin les six fichiers de son côté et `worldmap.ts`. La mise en ligne attend son accord.

## Laissé au constructeur

Les proportions exactes de la pagode, le dessin du toit et le détail des fenêtres.

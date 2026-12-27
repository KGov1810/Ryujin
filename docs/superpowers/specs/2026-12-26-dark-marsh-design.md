# Le marais sombre

**État : validé le 26 décembre 2026.** Branche `feat/marsh-style`, à partir de `main`.

## Pourquoi

Le marais actuel est lumineux et fleuri. Ses bords sont réussis, mais le centre ressemble à la pelouse de la forêt, et ses deux ennemis n'ont pas la qualité des autres. L'utilisateur a choisi de tout refaire dans une ambiance sombre.

**But :** en entrant dans le marais, on sait tout de suite qu'on a quitté la forêt, et on s'y sent moins à l'abri.

**Ce serait raté si** on voyait moins bien les dragons, les ennemis, le chemin ou la vase qu'aujourd'hui.

## L'ambiance

Une nuit bleu-vert. L'eau est presque noire. La lumière vient de la lune, des lanternes et de champignons qui brillent.

| Couleur | Réservée à |
|---|---|
| Bleu-vert sombre | Le sol, l'eau et la brume |
| Turquoise vif | Les champignons, les lucioles et les reflets |
| Gris pâle | Le chemin, toujours la zone la plus claire du sol |
| Brun | La vase, jamais ailleurs |
| Violet | La fiole de l'Apothicaire, jamais ailleurs dans le décor |
| Orange | Les lanternes et le sanctuaire |

## Ce que voit le joueur

### 1. Le combat

- Des arbres morts et tordus, couverts de mousse pendante, remplacent les arbres verts. Quelques cyprès sombres restent.
- Des champignons lumineux remplacent les fleurs violettes.
- Le sol est sombre et humide. Les cases où l'on pose un dragon restent sèches et sans décor.
- La vase garde son brun, ses bulles et ses reflets : elle se lit d'un coup d'œil sur le chemin gris.

### 2. La fiole

- Chaque dragon touché a sa propre éclaboussure, plus petite et plus transparente. La grande flaque qui cache tout disparaît.
- On voit toujours le chemin, les ennemis et les dragons au travers.
- La durée du ralentissement et la zone touchée ne changent pas.

### 3. La carte du monde

- Des mares sombres, plus grandes, avec des reflets turquoise.
- Le marais se distingue de la forêt au premier regard, même sous la brume.
- La forêt autour du sanctuaire garde exactement ses couleurs.

### 4. L'Apothicaire et le Porte-cage

- Même idée et mêmes accessoires : masque à bec, chapeau, étagère de fioles, bâton pour l'un, cage de bêtes et chapeau de paille pour l'autre.
- Ils sont sculptés dans Blender et texturés, comme les six ennemis courants.
- Leurs yeux et leurs fioles brillent, pour qu'on les suive dans la pénombre.
- Leur taille, leur démarche, leur lancer et la cage qui casse ne changent pas.

## Approches

| Approche | Pour | Contre |
|---|---|---|
| A. Retoucher le marais actuel | Rapide, rien à télécharger | Les ennemis restent à facettes |
| B. Garder le marais lumineux et sculpter les ennemis | Le moins de risques pour la lisibilité | Reste proche de la forêt |
| **C. Tout refaire dans une ambiance sombre (choisie)** | Un marais qu'on n'oublie pas | Dragons et ennemis à surveiller de près |

## Deux livraisons

1. **Le décor, la fiole et la carte.** Tout tient dans `marsh.ts`, `vials.ts` et `marsh-dusk.ts`. Rien à télécharger en plus.
2. **Les deux ennemis**, sur une autre branche. Leurs images Blender sont validées avant d'entrer dans le jeu. Quelques lignes changent hors des fichiers du marais, là où le jeu charge et anime ses ennemis.

## Limites

- `packages/sim` et `packages/server` ne changent pas. Aucune dépendance de plus.
- Le décor du marais ne pèse pas plus que celui de la forêt. Le test existant le vérifie et n'est pas assoupli.
- Les deux ennemis : 200 Ko au plus à télécharger, en tout. Si un fichier manque, la version actuelle s'affiche.
- Mouvements réduits : rien de nouveau ne bouge.

## Hors sujet

- Les bois de cerf sur la tanière de l'Apothicaire, qui sont dans le modèle des tours.
- Le Grand Veneur, qui reste à facettes.
- Le son et les règles du marais.

## Terminé quand

- Les 20 dragons et les ennemis du marais se détachent du sol, vérifiés sur des captures de près.
- La vase et le chemin se distinguent sur les 393 et 320 pixels de large, et sur une capture en gris.
- Pendant une fiole, on compte encore les ennemis et les dragons touchés.
- Les tests du marais, de la carte et du décor passent, puis la suite complète une fois à la fin.
- L'utilisateur a validé les captures, puis essayé le marais sur son iPhone.

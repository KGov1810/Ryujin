# La carte des tours

**État : construite sur `feat/tower-map`, captures du jeu validées le 25 décembre 2026. Le dessin à part de Kévin y est intégré.**

## Pourquoi

La carte du monde est une forêt en 3D, mais chaque niveau y est un rond avec un numéro. Elle se lit comme un menu. Le modèle est la carte de fin de jeu de Path of Exile 2 : un pays sombre et détaillé, qu'on dévoile peu à peu.

**But :** donner envie d'explorer. Chaque niveau devient une tour qu'on voit, et chaque victoire fait reculer la brume.

## Ce que voit le joueur

La carte passe au crépuscule : forêt sombre et lanternes chaudes. La brume est gris-blanc et un peu transparente, à la demande de l’utilisateur. Des crêtes rocheuses sortent de la brume. La caméra regarde vers le bas, donc il n'y a ni horizon ni ciel. Elle est un peu moins plongeante qu'aujourd'hui (48° au lieu de 58°) : sinon, on ne voyait que les toits. Les combats et l'accueil restent en plein jour.

```
   ░░░░░░░░░░░░░░░░░░░░░░░░░
   ░░░▒░░░░░░▒▒░░░░░░▒░░░░░░    brume : rien n'est visible
   ▒▒▓▒▒   ▒▓▒     ▒▓▓▒▒▒▒▒▒    silhouettes : les prochaines tours
      ▲        ▲
      █ (12)   █ (13)           tours à jouer, lanternes allumées
        ╲     ╱
         ▲···▲                  tours gagnées, reliées par un chemin
          ╲ ╱
           ⛩                    ton sanctuaire
   ┌───────────────────────┐
   │ fiche du niveau       │
   └───────────────────────┘
```

### Les cinq tours

| Niveau | Tour | Ce qui la distingue de loin |
|---|---|---|
| Horde | Tour de guet entourée de palissades | Toit de chaume, large et basse, pieux tout autour |
| Cavalcade | Tour-porte à cheval sur la route | Toit rouge, grande arche ouverte |
| Raid aérien | Tour élancée à plateformes ouvertes | Toit turquoise, fine, balcons et perches |
| Siège | Donjon de pierre | Toit gris, murs clairs sur un gros socle de pierre |
| Tanière du Grand Veneur | Forteresse noire | Plus grande, bois de cerf et bannières rouges |

Une tour gagne des étages avec la difficulté : 1 étage jusqu'à 4, 2 jusqu'à 11, 3 jusqu'à 24, 4 jusqu'à 44, puis 5. La forteresse garde toujours la même taille.

### Les états

| État | Tour | Autour |
|---|---|---|
| **À jouer** | Entière, lanternes allumées, plaque avec le numéro au pied | Clairière sombre, sans brume |
| **Gagnée** | Feu doré au sommet, bannière du joueur, pas de plaque | Cerisiers et chemin pavé vers la tour voisine |
| **Prochaine** | Silhouette dans la brume, la même pour tous les niveaux | Brume épaisse |
| **Cachée** | Rien | Brume dense, qui ne laisse voir que le sol |
| **Choisie** | Cercle de lumière dorée au pied | Inchangé |

La silhouette ne dit pas quel type d'ennemis attend, car la fiche écrit encore « Terre inconnue ». Comme aujourd'hui, seule la tanière d'un boss se reconnaît de loin et garde son numéro.

### Tout lire d'un coup d'œil

| Information | Aujourd'hui | Demain |
|---|---|---|
| Difficulté | Numéro dans le rond | Numéro sur la plaque, et nombre d'étages |
| Type d'ennemis | Petit symbole | Forme de la tour, et le même symbole sur la plaque |
| Facile ou dur pour toi | Couleur du bord | Même couleur, sur le bord de la plaque et les lanternes |
| Règle spéciale | Rond violet | Plaque violette et flammes violettes |
| Boss | Rond rouge | Forteresse et plaque rouge |

La plaque reste face au joueur et passe devant les arbres et les tours.

### La victoire

De retour sur la carte, la tour gagnée s'allume, puis la brume recule et découvre les suivantes. Cela dure environ 1,5 seconde et ne bloque rien : on peut toucher la carte pendant ce temps.

## Ce qui ne change pas

- Les règles, la difficulté, les gains, le monde commun à tous et la progression enregistrée : `packages/sim` et `packages/server` ne sont pas touchés.
- La fiche du niveau, ses textes et ses boutons.
- Les gestes : glisser, zoomer, toucher.
- Les drapeaux des amis, qui passent simplement au-dessus des toits.

**Ce serait raté si** on ne savait plus en un coup d'œil quel niveau jouer, si les tours se cachaient entre elles, si l'écran était trop sombre en plein jour, ou si le téléphone ramait.

## Les approches

| Approche | Pour | Contre |
|---|---|---|
| **1. Modèles Blender affichés en 3D (choisie)** | Détails et vrai relief, la brume entoure les tours | Plusieurs tours à la fois : chacune doit rester simple |
| 2. Formes simples écrites en code | Rien à télécharger, le plus rapide à faire | Aspect proche de la carte actuelle |
| 3. Images Blender posées sur la carte | Le plus fin et le plus léger à afficher | Tours figées, floues de près, une image par état |

L'utilisateur a aussi choisi une tour pour chaque niveau. L'autre idée, quelques tours rares qui dissipent une grande zone de brume, changeait la façon d'explorer.

Si l'essai sur iPhone échoue, on passe à l'approche 3 avec les mêmes modèles.

## Comment

- **Tours empilables :** chaque tour est faite d'un pied, d'un étage répété et d'un toit. L'ombre douce et la lumière des lanternes sont peintes d'avance dans Blender, comme pour le sanctuaire d'invocation.
- **Tours penchées :** elles penchent un peu vers l'arrière, pour que leurs murs se voient d'en haut.
- **Lumière à part :** la carte calcule elle-même son crépuscule et sa brume. Les combats ne changent pas, et aucun fichier réservé n'est touché.
- **Une seule série par forme :** les tours identiques sont dessinées ensemble.
- **Hauteur limitée :** une tour ne couvre jamais la plaque de celle de derrière.
- **Toucher :** toucher le toit choisit cette tour, pas la case située derrière.
- **Bande du haut sur iPhone :** elle prend le gris de la brume sur la carte, et garde celle du jour ailleurs.
- **Fichiers réservés :** `game.ts`, `main.ts`, `scene/stage.ts` et `ui/summon-scenery.ts` ne sont pas modifiés. La carte se construit sans eux.
- **Chargement :** les modèles arrivent à l'ouverture de la carte. En attendant, ou s'ils ne viennent pas, les plaques sont là et la carte se joue normalement.
- **Mouvements réduits :** la brume est immobile, et une tour gagnée est allumée tout de suite.

### Avec le dessin à part

Depuis que Kévin dessine la 3D dans un worker, la carte existe en deux exemplaires : `WorldMap` dessine dans le worker, et `MapSight` répond au doigt dans la page.

- La règle du toucher (plaque, puis tour ou sanctuaire, puis sol) est dans `MapSight`, donc la même des deux côtés.
- La page ne charge pas les modèles. Le worker lui envoie la hauteur des pièces (`rises`) quand les tours sont là. Avant ce message, seuls les plaques et le sol répondent.
- La géométrie des tours est dans `stands.ts`, séparée du chargement des modèles (`towers.ts`), pour garder la page légère.

## Limites

- **Poids :** 800 Ko au maximum pour les cinq tours. Le démarrage du jeu ne change pas.
- **Fluidité :** 55 images par seconde ou plus sur iPhone, en faisant glisser une carte de 60 niveaux gagnés, au zoom le plus large.
- **Lecture :** contraste d'au moins 4,5 pour 1 sur les plaques. Le numéro se lit à 320 px de large, au zoom le plus large.

## Fluidité sur iPhone

Mesurée avec `map.html?won=60&zoom=24` : 60 tours gagnées, zoom le plus large, carte en mouvement pendant 45 secondes.

| Essai | Moyenne | Pire seconde | Image la plus longue | Calcul le plus long | Netteté |
| --- | --- | --- | --- | --- | --- |
| 1. Première version | 44 | non notée | non notée | non noté | 1,30 |
| 2. Shaders gardés d'une carte à l'autre | 43 | 0 | 4 624 ms | 178 ms | 1,30 |
| 3. Terrain gardé en mémoire, reconstruction répartie sur plusieurs images | 58 | 56 | 50 ms | 36 ms | 2,00 |

- **La cause principale :** reconstruire la carte tous les deux niveaux bloquait la page. Chaque point du sol était comparé à tous les chemins.
- **Sans effet mesuré :** le dessin d'une image prend 19 ms avant et après l'allègement des arbres.
- **Reste à mesurer :** ces essais datent d'avant le dessin à part.
- **Tout est gardé :** 5 arbres par tour gagnée et silhouettes complètes. L'approche 3 n'est pas nécessaire.

## Hors sujet

- Les tours à plusieurs de l'étape 7. Elles auront leur propre forme, et ces cinq-là ne leur sont pas réservées.
- Les quatre autres biomes et les événements du jour.
- Le son.

## Validation

1. **Images Blender à valider avant d'écrire du code :** la carte au format iPhone, et une planche des cinq tours avec leurs états. Validées le 24 décembre 2026.
2. **Plan de construction :** validé le 24 décembre 2026.
3. **Essai sur iPhone** avec les tours les plus lourdes : réussi au troisième essai, voir plus haut.
4. **Captures du jeu** au départ, en partie avancée, au boss et après une victoire, en 320 × 568, 393 × 852 et 852 × 393 : validées le 25 décembre 2026.
5. Les tests actuels de la carte (`e2e/map.spec.ts`) passent sans être modifiés. Dans `e2e/iphone.spec.ts`, seule la couleur attendue en haut de la carte change. De nouveaux tests vérifient les états, le toucher du toit, la carte sans modèles, les mouvements réduits et la bande du haut.
6. La suite complète, une fois à la fin : 1 798 tests unitaires et 175 tests dans le navigateur (172 sur Android, 3 sur le moteur de Safari). Deux tests de cette branche ont échoué à cause de leur propre écriture : un trop lent, un qui touchait à côté du toit. Corrigés, puis leurs fichiers relancés avec succès.
7. L'accueil et un combat, comparés pixel par pixel à `main` : aucune différence.

Le travail se fait sur sa propre branche, `feat/tower-map`, à partir de `main`. Elle ne dépend pas des nouveaux boutons.

## Laissé au constructeur

Les couleurs exactes du crépuscule, le nombre de crêtes, l'épaisseur de la brume et la forme des bannières. Les images Blender les montreront.

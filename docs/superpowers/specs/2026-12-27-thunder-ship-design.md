# Le navire du tonnerre

**État : à valider.** L'apparence est approuvée depuis le 27 décembre 2026, ce document ne l'est pas encore. Branche `feat/thunder-ship`, à partir de `main`.

![Le navire du tonnerre](../../art/thunder-ship.webp)

## Pourquoi

Le boss du ciel d'orage est un amiral européen sous un ballon. Les quatre autres boss et les soldats viennent d'une Asie féodale : il détonne. Le ballon cache aussi son navire et une partie du personnage.

**But :** un navire de guerre volant, d'inspiration chinoise, commandé par un samouraï, avec le même niveau de détail que les autres boss.

**Ce serait raté si** on le reconnaissait moins bien qu'aujourd'hui depuis la caméra du jeu, ou s'il ralentissait un téléphone.

## Ce que voit le joueur

### Le navire

- **La proue :** un dragon chinois sculpté dans le bois, qui prolonge la coque. Bois dorés, moustaches enroulées, crocs, et une perle de foudre bleue dans la gueule. La tête reste basse, pour laisser voir le visage du samouraï.
- **Le bois :** des planches peintes. On voit les joints, les clous, les veines, et le bois nu là où la peinture est usée.
- **La poupe :** la queue du dragon, dans le même style.
- **Le pont :** en bois naturel, avec un cercle de sept tambours de guerre derrière le samouraï.
- **La voile :** bleue, en jonque, avec des nuages et le caractère 雷 (« tonnerre »).
- **À l'arrière :** deux paratonnerres surmontés d'une boule bleue.
- **Les hélices :** deux, verticales, une de chaque côté. Elles tournent.

| Couleur | Réservée à |
|---|---|
| Vert jade | La tête, le cou et la queue du dragon, le bas de la coque |
| Ocre | Le ventre et la mâchoire du dragon |
| Rouge cinabre | La crinière, les tambours, la cape et les cordons |
| Indigo | Les flancs, la voile et l'armure |
| Or | Les bordures, les bois du dragon et les éclairs du casque |
| Bleu clair | La foudre : perle, yeux du dragon, sabre et paratonnerres |

### Le samouraï

Trapu, comme les autres boss. Armure sombre à lacets dorés, masque de guerre rouge à moustache blanche, casque orné de deux éclairs dorés, cape rouge. Il lève un sabre couleur de foudre.

## Ce qui ne change pas

- Sa vie, sa vitesse, ses dégâts et son vol en ligne droite.
- Les petits ballons qui larguent des soldats.
- Son nom dans le jeu, « Le Commodore », et son identifiant `commodore`. Le nom ne va plus à un samouraï, mais il se trouve dans des fichiers du côté code. Le changer se décide avec Kévin, à part.
- Pas de vapeur, d'éclairs animés ni de nouvel effet.

## Limites

| Mesure | Limite | Maquette |
|---|---|---|
| Triangles | 3 500 | 3 499 |
| Modèle et texture | 250 Ko | 249 Ko |
| Largeur | 3,04 aujourd'hui | 3,36, ramenée à 3,02 |
| Longueur | 4,08 aujourd'hui | 5,13, ramenée à 4,6 |

Le navire est réduit à 90 % pour garder la largeur actuelle. Il reste plus long de 13 %, à cause de la proue et de la queue.

## Approches

| Approche | Pour | Contre |
|---|---|---|
| A. Jonque à vapeur, rouge et cuivre | La chaudière explique les hélices | Proche du Forgeron, le plus de triangles |
| **B. Navire du tonnerre (choisie)** | Lié à l'orage, silhouette nette grâce aux tambours | Reste bleu, comme le boss actuel |
| C. Navire du chasseur de dragons | Menaçant, très lisible | Os et harpons déjà pris par deux autres boss |
| D. Palais impérial volant | Le plus chinois | Le palais attire l'œil plus que le boss |

## Où ça se passe

| Fichier | Changement |
|---|---|
| `scripts/bosses.py` | La fonction `commodore` construit le nouveau navire |
| `scripts/painting.py` | Nouvelles matières (planches peintes, lamelles d'armure, nuages) et plus de place dans la texture pour les parties importantes |
| `packages/client/public/models/commodore.glb` et `.webp` | Remplacés |
| `packages/client/src/scene/commodore.ts` | Version simple montrée pendant le téléchargement : même silhouette, mêmes couleurs, sans ballon. Position et taille des hélices mises à jour |
| `packages/client/src/scene/hunters.ts` | Point d'équilibre du vol, et arrêt de l'ondulation des ailes de toile, qui déformerait les hélices |
| `packages/client/src/scene/enemies.ts` (fichier commun) | Au plus deux valeurs : longueur de l'ombre et hauteur de la barre de vie |
| `packages/client/test/storm.test.ts` | Seulement si une mesure du boss change |

Les quatre autres boss utilisent aussi `painting.py`. Leurs fichiers ne sont pas régénérés, et les nouvelles options n'ont aucun effet quand on ne les demande pas.

## Comment on vérifie

- Les tests de la scène et des modèles touchés : triangles, poids, hélices qui tournent sans déchirer le navire, ombre au sol.
- Le boss dans le vrai jeu : en vol, touché, gelé, mort, et pendant le téléchargement du modèle.
- Des captures en taille ordinateur et en taille téléphone, à approuver avant l'envoi.
- La suite complète et les tests navigateur ne sont pas lancés sur cette branche de design. La pull request le dira.

## Laissé au constructeur

- Les détails de la version simple, tant que la silhouette et les couleurs correspondent.
- La fine bordure dorée sous la coque : la recoller au bois si elle s'en écarte encore.
- La qualité de compression de la texture, sous la limite de poids.

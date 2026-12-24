# Les boutons du sanctuaire

**État : construit et vérifié le 24 décembre 2026.**

## Pourquoi

Les boutons sont des blocs de couleur unie à liseré doré. À côté des dragons et de la forêt, ils font penser à une application ordinaire. Le thème n'apparaît qu'au toucher, avec les écailles, les cornes et les flammes.

**But :** des boutons qui semblent venir du sanctuaire, même au repos.

## Ce que voit le joueur

| Bouton | Aujourd'hui | Demain |
|---|---|---|
| Principal (Jouer, Combattre, Invoquer) | Rouge uni | Planche laquée rouge, ferrures dorées aux quatre coins |
| Secondaire (Retour, Collection) | Gris uni | Pierre taillée, ferrures de fer |
| Suppression du compte | Rouge sombre uni | Laque brûlée, ferrures de fer |
| Petits boutons et compteurs du haut (pause, vague, vies, vitesse, éclats) | Carrés bleu nuit | Bois sombre, petites ferrures dorées |

Pas de cornes au repos : elles restent réservées à l'effet du toucher.

### Les états

- **Appuyé :** le bouton s'enfonce et s'assombrit un peu. Les écailles et les flammes ne changent pas.
- **Indisponible :** les couleurs et l'or se ternissent. Le texte reste lisible.
- **Vague à lancer :** le bouton de la vague devient doré, comme aujourd'hui, avec les mêmes ferrures.
- **Suppression à confirmer :** la laque brûlée devient la laque rouge à ferrures dorées.
- **Amis en ligne :** bois sombre, avec un texte turquoise pour garder sa couleur de repère.

## Ce qui ne change pas

- La place, la taille, le texte et le rôle de chaque bouton.
- Les cartes de dragon, les tuiles d'équipe et de collection, les âmes, la ligne « Équipe » et les liens soulignés.
- Les panneaux et les fonds d'écran.

**Ce serait raté si** un texte devenait plus dur à lire, si un bouton débordait sur un petit écran, ou si les ferrures se déformaient sur un bouton large.

## Les approches

| Approche | Pour | Contre |
|---|---|---|
| **Dessins vectoriels (choisie)** | Nets sur tous les téléphones, légers, une seule série pour toutes les tailles | Aspect graphique, pas peint |
| Textures peintes | Plus proches des portraits de dragons | Plus lourdes, floues une fois étirées, à refaire à chaque changement de couleur |
| Style simple, sans dessin | Aucun fichier | Ne sait pas faire les ferrures dentelées |

L'utilisateur a choisi la laque et l'or, sans cornes, parmi trois maquettes. Les deux autres étaient un torii et une enseigne de sanctuaire. Il a ensuite choisi les dessins vectoriels.

## Comment

- Un dessin par matière, dans `packages/client/src/icons/` : laque rouge, pierre, laque brûlée, bois sombre et bois doré pour la vague. Environ 2 Ko chacun.
- `border-image` garde les quatre coins intacts et étire seulement le milieu. Les coins rétrécissent sur les petits boutons.
- Les règles communes `.button` et `.chip` portent le nouveau style. Les écrans qui les redéfinissent (invocation, âmes) reprennent les mêmes dessins.
- L'arrondi du bouton passe à 8 px, comme celui du dessin. L'effet du toucher lit cet arrondi et suit donc la nouvelle forme sans modification.
- Le contour doré du clavier reste visible.

## Vérification

- Captures de tous les écrans avec boutons : 320 × 568, iPhone, et téléphone tenu à l'horizontale.
- Aucun texte coupé ni posé sur une ferrure, surtout « Entraînement », « Retrouver ma partie » et les deux boutons d'invocation.
- Contraste du texte d'au moins 4,5 pour 1 sur les boutons actifs.
- Les tests existants passent, une seule fois, sur la branche finale.

### Résultats

- 15 écrans regardés à chacune des 3 tailles : aucun texte coupé, aucun bouton qui déborde.
- Contraste mesuré : 5,0 au plus bas sur les boutons actifs, 4,9 sur les boutons indisponibles.
- Toute la suite passe : 1 706 tests unitaires et 151 tests dans le navigateur.
- La relecture a trouvé trois oublis, corrigés et testés : « Passer » illisible pendant une invocation et l’ouverture d’une âme, les vies qui ne rougissaient plus, un bouton indisponible qui s’allumait au toucher.
- Les 17 tests des boutons passent aussi dans WebKit, le moteur de l'iPhone. Reste à regarder sur un vrai iPhone.

## Laissé au constructeur

La taille exacte des ferrures selon la hauteur du bouton, et la force du veinage si le texte y gagne en lisibilité.

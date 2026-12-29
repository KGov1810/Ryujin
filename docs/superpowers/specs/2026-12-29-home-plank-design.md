# L'accueil sur une planche, avec Ryujin

**État : construit le 29 décembre 2026. Reste un essai sur un vrai iPhone.** Image de référence : `docs/art/home-plank.webp`.

## Pourquoi

Sur l'accueil, Okibi est minuscule et à moitié caché sur téléphone. Les autres menus sont gravés dans le bois, pas celui-ci.

**But :** un accueil avec un vrai visage, celui de Ryujin, et le même style que les autres menus.

## Ce que voit le joueur

- **Ryujin** remplace Okibi. Il est debout sur le bord de la planche, 250 px de haut au plus (environ 20 % de moins que sur la première maquette).
- **La planche de cèdre** porte tout le reste, dans l'ordre actuel : titre, profil, quêtes, Jouer, les quatre boutons, les liens.
- **Le titre** est gravé. Les deux kanjis disparaissent.
- **Les quêtes** n'ont plus de contour jaune, ni de cadre. La bulle d'aide qui en parle reste.
- **Une bulle d'aide** s'affiche au-dessus de Ryujin. Il se fait plus petit (72 %) le temps qu'elle est là, pour garder son visage visible.
- **Une légère respiration**, coupée si les animations sont réduites.
- **En largeur :** Ryujin à gauche, la planche à droite.

## Ce qui ne change pas

- Les textes, l'ordre et le rôle de chaque bouton.
- Le contour jaune des autres boutons montrés par une aide (Jouer, Mes âmes, Collection, Tenkaku).
- Okibi partout ailleurs. Ryujin pendant le tutoriel.
- Le décor 3D derrière la page.

**Ce serait raté si** la page défilait sur un petit téléphone, si la bulle cachait le visage de Ryujin, ou si un texte devenait dur à lire sur le bois.

## Les approches

| Approche | Pour | Contre |
|---|---|---|
| 1. Même page, Ryujin au-dessus du titre | Très peu de changements | La forme ne change presque pas |
| **2. Tout sur une planche (choisie)** | Même style que les autres menus | Ryujin un peu moins grand que dans la 3 |
| 3. Ryujin géant, quatre boutons à symboles | La plus spectaculaire | Titre caché, « Entraînement » très serré |

Ryujin reste l'image déjà faite, pas un modèle 3D : rien à télécharger de lourd, et l'accueil n'a plus de dragon 3D à dessiner.

## Contraintes

- Rien ne défile ni ne déborde sur 320 × 568, 393 × 852 et 852 × 393, connecté, sans compte et hors ligne.
- Zones à toucher d'au moins 44 px. Contraste d'au moins 4,5 pour 1 pour les textes.
- Ryujin est un décor : les lecteurs d'écran l'ignorent.
- Aucune nouvelle image dans le jeu, aucune dépendance, aucun commentaire dans le code.

## À signaler à Kévin

La mise en page des écrans et `theatre/` sont de son côté, et `index.html` est partagé. La branche retire le dragon 3D de l'accueil : `theatre/hero.ts`, `ui/hero-room.ts`, `ui/room.ts` et le champ `hero` de la vue. Le prévenir avant de commencer, et le dire dans la pull request.

## Hors de ce lot

Ryujin animé ou en 3D, de nouveaux symboles, les autres pages.

## Résultat

Mesuré le 29 décembre 2026, sur le dernier `main`.

- Types corrects. Tests de navigateur réussis : les 8 de l'accueil, et ceux du tutoriel, des boutons, de l'interface, des quêtes et de l'iPhone. La suite complète n'a pas été lancée.
- Contraste des textes sur le bois : au moins 4,4 pour 1 sur le pire point d'une fente, 5 à 6 ailleurs.
- Ajouté après relecture : le résultat de « Tester ce téléphone » est sur une plaque noircie, le badge des quêtes est dans sa ligne, et les bulles d'aide sont plus petites sur les écrans courts.
- Okibi n'est plus gardé en mémoire quand il n'est pas dans l'équipe. Il se recharge s'il est repris.
- Pas encore vérifié : un vrai iPhone.
- Styles devenus inutiles dans `style.css` et `quests.css` (accueil), laissés à Kévin.

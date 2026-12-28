# Ryujin accueille le nouveau joueur

**État : construit le 28 décembre 2026. Reste un essai sur un vrai iPhone.** Image de référence : `docs/art/ryujin-welcome.webp`.

## Pourquoi

La page « Bienvenue » dit « je suis Ryujin, le dieu dragon », mais personne n'apparaît : le joueur voit un torii vide.

**But :** que le nouveau joueur rencontre Ryujin dès la première page, et retienne son visage.

## Ce que voit le joueur

- **Ryujin :** quelqu'un dans un costume de dragon du Nouvel An. Seul le masque est visible, jamais de visage humain. Deux mains nues rappellent qu'il y a une personne dessous.
- **Le masque :** gros yeux ronds, gueule ouverte avec la langue, bois dorés à pompons rouges, moustaches, barbe crème.
- **Le reste :** écailles rouges et or, ceinture verte, queue enroulée. Il tient le bâton à la perle et tend un éclat, comme ceux qu'il offre à la fin du tutoriel.
- **Le style :** dessin animé, formes épaisses, grosses touffes sculptées, couleurs franches, peinture mate à la main.
- **Sa place :** debout sous le torii, sur les marches. Il occupe 64 % de la hauteur du décor, donc le toit et l'écriteau du torii restent visibles.
- **Son arrivée :** le même petit glissement que les portraits des dragons, qui le remplacent à l'étape suivante.

## Ce qui ne change pas

- Les textes, les boutons, les étapes et le cadeau du tutoriel.
- La page d'invocation hors tutoriel : Ryujin n'y est pas.
- Le décor de nuit et la 3D.

**Ce serait raté si** Ryujin cachait le torii, faisait peur, ou retardait l'affichage du bouton « Invoquer mon dragon ».

## Les approches

### Son allure

| Approche | Pour | Contre |
|---|---|---|
| **A. Le masque seul (choisie)** | Se lit d'un coup d'œil sur un téléphone | Le côté « humain déguisé » est plus discret |
| B. Un visage humain dans la gueule | Le déguisement est évident | Deux visages se disputent l'attention |

### La fabrication

| Approche | Pour | Contre |
|---|---|---|
| **Une image rendue dans Blender (choisie)** | Très détaillée, aucun coût pour la 3D | Ryujin ne bouge pas |
| Un modèle 3D dans le décor | Il pourrait bouger | Lourd pour une page vue une seule fois |

## Comment

- **Image :** `ryujin.webp`, fond transparent, dans `packages/client/src/icons/`. 160 Ko au plus.
- **Style :** quelques lignes dans `lesson.css` (fichier de Kévin). À la première page, `#lesson-dragons` est vide : le style y pose Ryujin. `lesson.ts`, `index.html`, `main.ts` et la 3D ne sont pas touchés.
- **Chargement :** l'image n'est demandée que pendant le tutoriel. Le texte et le bouton n'attendent pas.
- **Script Blender :** rangé dans `docs/art/ryujin-welcome/`, pour pouvoir le refaire ou l'animer plus tard.

### Contraintes

- Ryujin ne touche ni le titre ni le bord de l'écran sur 320 × 568, 393 × 852 et 852 × 393.
- C'est un décor : les lecteurs d'écran l'ignorent, le texte le présente déjà.
- Si le décor 3D ne se charge pas, Ryujin reste visible devant le torii simple.
- Avec les animations réduites, il apparaît sans glisser.

## Vérification

- Un test : Ryujin est là à la première page, disparaît quand le premier dragon arrive, et n'est jamais chargé hors du tutoriel.
- Un test : l'image pèse 160 Ko au plus.
- Tests de navigateur : `lesson` seulement. La pull request dira que la suite complète n'a pas été lancée.
- Captures aux trois tailles, avec et sans décor 3D.
- Un essai sur un vrai iPhone avant la fusion.

## Livraison

Branche `feat/ryujin-welcome`, partie du `main` du 28 décembre 2026. La pull request signale les lignes ajoutées dans `lesson.css` et coche « Ryujin qui accueille le nouveau joueur » dans `docs/step-6.md`.

## Hors de ce lot

Ryujin animé, Ryujin aux autres étapes du tutoriel, et la page où le joueur choisit son pseudo.

## Résultat

Mesuré le 28 décembre 2026, sur le dernier `main`.

- L'image pèse 125 Ko. Une ligne ajoutée dans `lesson.css`.
- Types corrects ; le test du poids et les 11 tests de navigateur du tutoriel réussis. La suite complète n'a pas été lancée.
- Captures vérifiées aux trois tailles, et avec le torii simple quand le décor 3D manque.
- Pas encore vérifié : un vrai iPhone.

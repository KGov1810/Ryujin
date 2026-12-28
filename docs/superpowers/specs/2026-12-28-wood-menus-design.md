# Les autres menus gravés dans le bois

**État : construit le 28 décembre 2026. Reste un essai sur un vrai iPhone.** Image de référence : `docs/art/wood-menus.webp`.

## Pourquoi

Les quêtes et l'invocation sont gravées dans du cèdre usé. Les autres menus gardent le voile bleu : le jeu a deux styles. Kévin a donné son accord pour passer le reste au bois.

**But :** un seul fond pour tous les menus, celui de `2026-12-28-quests-wood-design.md`.

## Ce que voit le joueur

Partout : la planche de cèdre usée, les textes en brun brûlé, les barres de braise. Les listes à plusieurs couleurs sont sur des plaques noircies, pour rester lisibles.

| Écran | Ce qui change en plus |
|---|---|
| Mes âmes | L'œuf dans un cadre brûlé, les âmes et « Tes chances » sur des plaques noircies |
| Collection | Les dragons manquants en silhouette sur bois sombre |
| Fiche d'un dragon | Le portrait garde sa scène sombre, les textes sont gravés, les fusions dans un cadre brûlé |
| Choix d'une âme | Le panneau qui monte est en bois |
| Entraînement | Fond et textes seulement |
| Ton équipe | La menace dans un cadre brûlé, le pied de page en bois |
| Victoire et défaite | Les gains dans un cadre brûlé, le bilan des âmes sur une plaque noircie |
| Ta partie, Te revoilà, Ton code, Compte | Champs couleur parchemin, dragon gravé sous les boutons, contenu centré au lieu d'être en bas |
| Visite guidée | La bulle devient un petit panneau de bois. **Pas sur les images.** |

**La défaite n'est pas sur les images non plus.** Elle suit la victoire.

## Ce qui ne change pas

- Les textes, les règles, l'ordre des éléments et ce que fait chaque toucher.
- Les couleurs de rareté et d'élément, les portraits, les boutons rouges et gris, les plaquettes des dragons.
- La carte du monde et sa fiche de combat, la pause, le combat, les cérémonies d'invocation et d'ouverture d'âme.
- Aucune animation ajoutée.

**Ce serait raté si** un texte devenait plus dur à lire, si une rareté se reconnaissait moins bien, ou si le défilement ralentissait sur iPhone.

## Les approches

| Approche | Pour | Contre |
|---|---|---|
| **Un fichier de style commun, `wood.css` (choisie)** | Une seule règle par matière, facile à relire et à retirer | Il passe par-dessus les styles de Kévin |
| Modifier le style de chaque écran | Chaque écran reste chez lui | Six fichiers à toucher, et des règles répétées |
| Remplacer le bleu dans tout le jeu | Très court | Toucherait aussi le combat et la carte |

## Comment

- **`packages/client/src/ui/wood.css` :** nouveau fichier, chargé après les autres. Il réutilise les images et les couleurs déjà posées dans `quests.css`. Aucune image ajoutée.
- **Une ligne dans `main.ts`** (fichier partagé) pour le charger. `index.html`, la 3D et les règles du jeu ne sont pas touchés.
- Un écran que Kévin ajoutera plus tard prend le bois en ajoutant son nom à une seule liste.

### Contraintes

- Contraste d'au moins 4,5 pour 1 pour les textes, 3 pour 1 pour les grands titres, mesuré sur le bois.
- Rien ne déborde sur 320 × 568, 393 × 852 et 852 × 393.
- Les messages d'erreur sont sur une plaque noircie : le rouge clair est illisible sur le bois.
- Les zones à toucher gardent au moins 44 px.
- Le haut de l'écran reste propre sous l'encoche quand le jeu est installé.

### Défauts déjà vus sur les essais, à corriger

- En largeur, une fente du bois passe derrière quelques titres (« Communs » dans la collection).
- En largeur, le nombre d'âmes scellées est trop près du cadre.

## Vérification

- Un test : chaque menu de la liste a la planche, et le combat et la carte ne l'ont pas.
- Tests de navigateur des pages touchées : `account`, `collection`, `hoard`, `souls`, `squad`, `training`, `quests`, `visits` et `back`. La pull request dira que la suite complète n'a pas été lancée.
- Captures de tous les écrans aux trois tailles, y compris la défaite, la visite guidée et les messages d'erreur.
- Contraste mesuré sur ces captures.
- Défilement et haut d'écran essayés sur un vrai iPhone avant la fusion.

## Livraison

Branche `feat/wood-menus`, partie du `main` du 28 décembre 2026, séparée de celle de Ryujin : les deux peuvent être fusionnées dans n'importe quel ordre.

## Laissé au constructeur

La teinte exacte des plaques noircies, et la taille du dragon gravé sur petit écran.

## Résultat

Mesuré le 28 décembre 2026, sur le dernier `main`.

- Un fichier, `ui/wood.css`, et une ligne dans `main.ts`. Aucune image de plus.
- Types corrects ; 127 tests de navigateur réussis au format Android : les pages touchées, `iphone`, `buttons` et le nouveau `wood`. La suite complète n'a pas été lancée.
- `iphone.spec.ts` change pour « Mon compte » : le haut de l'écran est en bois, plus en brume.
- Contraste mesuré sur 792 textes, dans Chromium et WebKit. Seul « Niveau 8 », sur la vignette d'un dragon, est à 4,49 pour une limite de 4,5 : ses couleurs n'ont pas changé.
- Dans WebKit, au format iPhone : le bois défile avec la page et monte sous l'encoche.

Corrigé pendant la construction :

- les deux défauts vus sur les essais (fente derrière les titres, nombre d'âmes trop près du cadre) ;
- le message d'erreur de « Mes âmes » et le bouton « Passer » de la visite, illisibles ;
- les comptes de la collection, pris dans le bord sombre de la planche ;
- le code de récupération, qui débordait déjà sur un écran de 320 px ;
- le dragon gravé, caché sur les écrans de moins de 600 px de haut, où il devenait une tache.

### La page Guide

Arrivée dans `main` après la validation, ajoutée à la demande de SamsGhDev avec l'accord de Kévin. Même planche, chapitres dans le cadre brûlé, depuis l'accueil comme depuis la pause. Tout est dans `ui/handbook.css`. Image : `docs/art/wood-handbook.webp`. 268 textes mesurés, aucun sous la limite.

Pas encore vérifié : un vrai iPhone.

# Les portes du sanctuaire

**État : construit et essayé par SamsGhDev sur son iPhone le 28 décembre 2026.** Image de référence : `docs/art/summon-doors.webp`, prise dans le jeu, une ligne par rareté, de commune à légendaire.

## Pourquoi

L'œuf d'une âme se fissure, éclate et laisse sortir un dragon. À côté, l'invocation d'un dragon est plate : une boule de lumière change de couleur, puis un éclair blanc cache l'arrivée du portrait. C'est pourtant le moment le plus attendu du jeu.

**But :** que l'attente monte à chaque coup, comme pour l'œuf, sans changer le portail rouge, son toit, sa corde ni ses marches.

## Ce que voit le joueur

1. **L'écran d'invocation.** Le portail est fermé par deux portes en cèdre, avec des ferrures noires, des clous dorés et le sceau rouge 封 pendu à la corde. Un fil de lumière pâle respire entre les portes. Il respire plus vite pendant l'appel au serveur.
2. **L'approche.** La vue avance vers le portail, comme aujourd'hui, puis ne bouge plus.
3. **Les coups.** Quelque chose frappe derrière les portes. À chaque coup, elles sursautent, la poussière tombe et l'ouverture du milieu s'élargit. La lumière qui en sort prend la couleur atteinte et descend sur les marches.
4. **Le sceau.** Il casse en deux et tombe. La vue avance de 8 %, en un seul mouvement. Les portes tremblent, puis se referment d'un coup : tout devient sombre pendant un instant.
5. **L'ouverture.** Les portes s'ouvrent en grand vers le joueur, dans la lumière de la rareté.
6. **Le dragon.** Le dragon de lumière de l'œuf sort du portail, tourne devant lui et s'enroule. Au centre apparaît la silhouette du dragon gagné, puis son portrait. Le portail reste visible derrière, assombri, portes ouvertes.
7. **Les mots.** Rareté, nom et « Nouveau dragon ! » ou doublon, aux mêmes endroits et avec le même style qu'aujourd'hui. Pas de carte.

### Ce que change la rareté

| Dragon | Avant l'ouverture | Aujourd'hui | Vol | En plus |
|---|---|---|---|---|
| Commun | 4 s | 1,9 s | 1,35 s | |
| Peu commun | 5 s | 2,75 s | 1,35 s | Rayons légers |
| Rare | 6 s | 3,65 s | 1,6 s | Le dragon passe autour du pilier droit |
| Épique | 7,5 s | 4,55 s | 1,9 s | Dragon plus grand, les lanternes baissent |
| Légendaire | 9 s | 5,4 s | 2,25 s | Colonne de lumière, passage tout près de l'écran, pluie d'étincelles d'or |

Ce sont les durées de l'œuf. La lumière n'annonce jamais une couleur avant son coup.

### Passer

- **Pendant l'attente :** « Passer » mène tout de suite au dragon et aux mots.
- **Pendant le vol :** un toucher mène au dragon, sans fermer l'invocation.
- **Invoquer 10 :** les portes se referment entre deux dragons. À partir du deuxième, tout va 2,5 fois plus vite, vol compris. « Tout passer » et le bilan des 10 ne changent pas.

## Ce qui ne change pas

- Le modèle du portail et ses images, les chances, les prix, les textes, l'enregistrement et le bilan des 10.
- Le téléphone sans 3D ou sans les images du sanctuaire : le portail dessiné et son animation actuelle restent, avec les nouvelles durées et sans vol.
- Aucun son ajouté.

**Ce serait raté si** l'animation saccadait sur un iPhone, si le décor bougeait pendant l'attente, si dix invocations devenaient pénibles, ou si l'on devinait la rareté avant le bon coup.

## Les approches

### Ce qui cède dans le portail

| Approche | Pour | Contre |
|---|---|---|
| **Des portes frappées par le dragon (choisie)** | L'attente se lit d'un coup d'œil, différente de l'œuf | Ajoute des portes au portail |
| Une vitre de glace qui éclate | Le portail reste nu, éclats vers l'écran | Répète la coquille de l'œuf |

SamsGhDev a comparé les deux films, choisi les portes et gardé la fin de la glace, sans carte.

### La technique

| Approche | Pour | Contre |
|---|---|---|
| **De la 3D dans la scène du sanctuaire (choisie)** | Les portes et le dragon passent vraiment derrière les piliers, la lumière touche la pierre | Plus de calcul pour le téléphone |
| Des images animées par-dessus la 3D | Moins de calcul | Rien ne passe derrière les piliers, deux horloges à garder ensemble |

## Contraintes

- **Fluidité :** au moins 55 images par seconde en moyenne sur un vrai iPhone, le seuil déjà fixé pour cet écran. Mesurée en premier.
- **Poids :** aucun nouveau fichier image. Les portes sont construites par le code avec `cedar.webp`. Le dragon et le sceau viennent de `souls/hatch/`. `public/summon/` reste sous 800 Ko.
- **Chargement :** seulement à l'ouverture de l'écran, et l'invocation n'attend jamais le décor.
- **Mémoire :** tout quitte la mémoire graphique avec l'écran.
- **Mouvements réduits :** portes fermées et immobiles, puis portes ouvertes, dragon et mots tout de suite.
- **Lecteurs d'écran :** les mots sont annoncés dès l'ouverture, sans attendre la fin du vol.
- **Éclair :** un seul par dragon, coloré, parti du portail. L'écran entier ne passe pas au blanc.
- **Tailles :** 320 × 568, 393 × 852 et 852 × 393. En largeur, le portail est à gauche du début à la fin et les mots à droite, comme pour l'œuf.

## Vérification

- **En premier :** la scène d'essai sur l'iPhone. Sous 55 images par seconde, on allège une fois, on mesure à nouveau, et sinon on en reparle.
- **Tests du déroulé :** couleurs, durées, vitesse des dragons suivants, passage de l'attente au vol puis au portrait sans saut.
- **Tests de navigateur :** invocation, sanctuaire, leçon, boutons, équipe et `gacha`. La pull request dira que la suite complète n'a pas été lancée.
- **Captures :** les cinq raretés aux trois tailles, montrées à SamsGhDev avant l'envoi.
- **À la main :** dix invocations de suite sur l'iPhone, dont une légendaire.

## Résultat du 28 décembre 2026

- **iPhone, jeu complet, définition 2 :** 56 à 60 images par seconde en moyenne à chaque étape, pour un commun, un peu commun accéléré et une légendaire. Le plus bas : 43, au tout début des coups ; à partir de l'ouverture, jamais sous 56.
- **Contraste des mots :** 6,6 pour 1 au plus bas (cinq raretés, trois tailles, Chromium et WebKit). Aucun mot ne sort de l'écran.
- **Dessin :** 15 appels au plus par image.
- **Vérifié aussi :** les animations réduites, le portail dessiné sans 3D, « Passer » pendant l'attente et pendant le vol, trois dragons d'affilée dans WebKit.
- **Pas mesuré sur l'iPhone :** rare, épique, et dix invocations jusqu'au bout.
- **Pas essayé :** un téléphone Android, un lecteur d'écran.

## Livraison

Branche `feat/summon-doors`, partie du `main` du 28 décembre 2026, puis pull request. Côté Kévin, elle touche `summon-ceremony.ts` (l'étape du vol), `summon-texts.ts` (les durées) et les tests e2e : il est prévenu avant le début, et la pull request signale ces lignes.

## Laissé au constructeur

Le nombre d'étincelles et d'éclats de bois, et le réglage fin des courbes, en restant fidèle au film.

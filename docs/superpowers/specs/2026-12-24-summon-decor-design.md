# Le décor de l'écran d'invocation

Demandé dans [l'étape 3](../../step-3.md) : « Pour la livraison 3 : le décor de l'écran d'invocation. » L'écran et son animation existent déjà. Il leur manque un lieu.

**État : validé le 24 décembre 2026.** L'essai sur iPhone a confirmé la 3D en direct : 59,9 images par seconde. Les mesures sont dans « Résultats ».

## Pourquoi

Les dragons sont en volume, avec des écailles et de la lumière. Le portail d'où ils sortent est un dessin plat, posé sur un fond noir presque vide. Le joueur quitte une forêt vivante pour un écran sans lieu, au moment le plus attendu du jeu.

## Le lieu

Un sanctuaire au sommet d'une montagne, la nuit, au-dessus d'une mer de nuages. Le portail rouge et son toit à liseré d'or restent, cette fois en volume.

```
        Écran d'invocation                    Animation

   ‹  Invocation                       1 sur 10       Tout passer
      .    lune      .                    .         .      lune
   ~ montagnes au loin ~               ~~ montagnes au loin ~~
      ╔═══════════╗                     ╔═══════════════════╗
       ║  lueur  ║                        ║               ║
   lanternes   lanternes                  ║  boule de     ║
   ▁▂▃ marches de pierre ▃▂▁             ║   lumière     ║
  ┌───────────────────────┐          lanternes          lanternes
  │      1 340 éclats     │            ▁▂▃ marches de pierre ▃▂▁
  │ [Invoquer] [Invoquer 10]│          ~~~~ mer de nuages ~~~~
  └───────────────────────┘
      Tes chances                               Passer
```

- **Pierre et bois :** marches usées, mousse, socles sombres, bois rouge écaillé, corde tressée et papiers blancs.
- **Lumière :** lune froide derrière, lanternes chaudes devant. Le centre du portail reste sombre, car la lumière de l'invocation doit s'y voir.
- **Couleurs :** celles du jeu, bleu nuit, rouge du portail et or.
- **Aucun dragon ni œuf dans le décor**, pour ne pas laisser croire à un résultat.

## Ce que le joueur voit

| Moment | Décor |
| --- | --- |
| **L'écran s'ouvre** | Le sanctuaire occupe le haut de l'écran, derrière le titre, et se fond dans le bleu nuit sous les boutons. La caméra bouge à peine, les nuages glissent et les lanternes respirent. |
| **L'invocation part** | La caméra avance vers le portail pendant que la lueur s'accélère. |
| **La lumière monte** | Le portail est de face, tout près. À chaque couleur, la lumière éclaire les marches, les piliers et le dessous du toit. |
| **Le dragon apparaît** | La caméra traverse le portail. Derrière, il reste le ciel et la mer de nuages, teintés par la rareté. |
| **Un légendaire** | Les lanternes s'éteignent juste avant l'éclat, avec la lumière du portail, qui faiblit déjà aujourd'hui. |
| **Le bilan des 10** | Le ciel seul, assombri et immobile, pour que les 10 cartes restent lisibles. |

Dans une invocation de 10, chaque dragon repart du portail de face. L'avancée depuis l'écran ne se joue qu'une fois. « Passer » et « Tout passer » coupent aussi le mouvement de la caméra.

La lumière sur la pierre suit exactement celle du portail. Elle n'annonce jamais une rareté en avance.

## Trois façons de le faire

| | Principe | Pour | Contre |
| --- | --- | --- | --- |
| **A. Images Blender en couches (repli)** | Le même sanctuaire, découpé en images : ciel, montagnes et nuages, sanctuaire, lumière sur la pierre | La plus belle image fixe. Presque rien à calculer pour le téléphone | On ne traverse pas vraiment le portail |
| **B. 3D en direct (premier choix)** | Le sanctuaire est un modèle affiché par le moteur du jeu | La caméra traverse le portail, et la lumière de la rareté éclaire vraiment la pierre | Un peu moins fin que Blender, plus lourd à charger. L'animation dessinée par-dessus s'ajoute au calcul |
| **C. Dessin actuel enrichi (écartée)** | Plus de détails dans le dessin plat | Le plus rapide et le plus léger | Reste plat à côté des dragons |

### Comment la 3D reste légère

- Les ombres douces, la lune et les lanternes sont calculées d'avance dans Blender et peintes sur le modèle. Seule la lumière de la rareté est calculée en direct.
- Le jeu affiche soit le terrain, soit le sanctuaire, jamais les deux. Il garde un seul moteur 3D.
- L'affichage s'arrête quand le joueur descend lire les taux, pendant le bilan des 10 et quand l'application passe en arrière-plan.
- La netteté baisse toute seule si le téléphone peine, comme en combat.

### L'essai qui décide

Le sanctuaire tourne sur l'iPhone, avec l'animation actuelle par-dessus, pendant 10 invocations de suite dont un légendaire.

- **55 images par seconde ou plus :** on garde la 3D.
- **En dessous :** on allège une fois, puis on mesure à nouveau. Si cela ne suffit pas, on passe aux images. Elles sont tirées du même modèle Blender, qui n'est donc pas perdu.

## Règles

- **Ce qui ne change pas :** les textes, les boutons, les prix, les taux, l'ordre et la durée de l'animation, `packages/sim` et `packages/server`.
- **Place :** « Tes chances » reste visible sans faire défiler sur un iPhone 14. Sur un petit téléphone, le décor rétrécit et les deux boutons restent visibles.
- **Lecture :** le contraste des textes posés sur le décor est d'au moins 4,5 pour 1.
- **Poids :** 800 Ko au total au maximum en 3D, 350 Ko en images, chargés seulement quand on ouvre l'écran d'invocation. Le démarrage du jeu ne change pas.
- **Réseau lent :** tant que le décor n'est pas arrivé, le fond bleu nuit actuel reste. L'invocation n'attend jamais le décor.
- **Téléphone sans 3D disponible :** même fond bleu nuit, et l'invocation marche normalement.
- **Safari :** dans la page, seules la position, la taille et l'opacité sont animées. Jamais d'ombre, de filtre ou de fond en boucle.
- **Mouvements réduits :** la caméra et le décor sont immobiles, et le dragon apparaît tout de suite comme aujourd'hui.
- **Tous les écrans :** le portail reste centré et entier en portrait, en paysage et sur ordinateur. La boule de lumière reste au milieu du portail.

## Hors sujet

- Le dragon invoqué en 3D : son portrait actuel reste.
- L'animation d'ouverture des âmes et une animation d'invocation plus longue : c'est l'étape 4.
- Le son.
- Les portraits des dragons et la collection.

## Validation

1. **Deux images Blender à valider avant d'écrire du code :** l'écran d'invocation et l'animation, au format iPhone. Validées le 24 décembre 2026.
2. **L'essai sur iPhone**, qui choisit entre la 3D et les images.
3. **Un film du jeu** à valider : un commun, un légendaire et une invocation de 10.
4. Les tests actuels de l'écran passent sans être modifiés. De nouveaux tests vérifient que le décor ne se charge qu'à l'ouverture de l'écran, que l'invocation marche sans lui, que le terrain revient intact ensuite et que la lumière sur la pierre n'annonce rien en avance.
5. `npm run build`, `npm test` et `npm run e2e` une seule fois, à la fin.

Le travail se fait sur sa propre branche, `feat/summon-decor`, à partir de `main`. Elle ne dépend pas des dragons déjà envoyés. Comme eux, elle touche à l'affichage 3D du jeu : les changements y restent petits, et la fusion des deux est vérifiée avant l'envoi.

## Résultats

### Fluidité sur iPhone

Mesurée le 24 décembre 2026 : 10 invocations de suite, dont un légendaire, sur un iPhone de 390 × 844 points, dans Safari.

| | Images par seconde | Image la plus lente |
| --- | --- | --- |
| Montée | 60 | 26 ms |
| Apparition | 59,9 | 25 ms |
| Montée d'un légendaire | 59,9 | 24 ms |
| Apparition d'un légendaire | 59,4 | 41 ms |
| **Toute l'animation** | **59,9** | **41 ms** |

La netteté est restée au maximum. Le seuil était de 55 : la 3D reste.

Cette mesure date d'avant les dernières corrections : les boutons ne bougent plus à l'arrivée du décor, et ses images quittent la mémoire graphique quand on sort de l'écran. La fluidité d'un combat lancé après une invocation n'est pas mesurée.

### Tests

La suite complète (`npm test` et `npm run e2e`) n'a pas été lancée sur la version finale. Ce qui l'a été :

- `npm run build` passe sur la version finale.
- Juste avant la dernière correction, 57 tests unitaires et 50 tests e2e des écrans d'invocation et des âmes passaient.
- La dernière correction supprime un clignotement de l'ancien portail au retour sur l'écran. Les 14 tests e2e du décor passent avec elle.

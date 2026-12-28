# L'éclosion d'une âme

**État : construit et essayé par SamsGhDev sur son iPhone le 28 décembre 2026.** Image de référence : `docs/art/soul-hatching.webp`, prise dans le jeu, une ligne par rareté, de commune à légendaire.

## Pourquoi

Aujourd'hui l'œuf garde les deux mêmes fissures pendant 4 à 9 secondes, puis disparaît en moins d'une seconde derrière un éclair, en deux moitiés. Il n'y a pas de décor. Le moment le plus attendu du jeu est aussi le plus simple.

**But :** que l'attente monte à chaque coup, et que l'ouverture d'une légendaire donne envie d'être montrée à un ami.

## Ce que voit le joueur

1. **Le repos.** L'œuf est posé sur un autel en cèdre, dans une fleur de lotus rouge, devant une fenêtre ronde sur la nuit. Deux lanternes éclairent, l'encens fume.
2. **Les coups.** À chaque couleur atteinte, l'œuf bascule et de nouvelles fissures s'ouvrent. La lumière prend la couleur de la rareté, sur l'œuf et dans la pièce.
3. **Le sceau.** Juste avant l'ouverture, le sceau 封 casse et tombe : une seconde avant, ou une demi-seconde pour une rare et une épique. Plus tôt, on devinerait qu'aucune autre couleur ne viendra. L'œuf gonfle, puis tout s'éteint presque pendant un instant.
4. **L'éclatement.** La coquille part en vrais morceaux qui tournent. Quelques-uns passent tout près de l'écran.
5. **Le dragon.** Un dragon de lumière sort en spirale et s'enroule. Il devient le médaillon de l'âme, le même qu'aujourd'hui.
6. **Les mots.** La rareté, le nom et l'effet apparaissent sous le médaillon.

### Le décor ne bouge pas, sauf une fois

La pièce, l'autel et tout le bois restent fixes pendant toute l'attente. Quand le sceau casse, la vue avance doucement vers l'œuf, de 8 %, en un seul mouvement. Elle s'arrête à l'ouverture et y reste jusqu'à l'œuf suivant. Toute l'image avance ensemble : le bois ne glisse jamais par rapport à l'œuf. Aucune secousse. À part cela, bougent seulement l'œuf, le sceau, les morceaux, le dragon, la fumée et la lumière. La profondeur vient de l'éclairage, des pétales qui passent devant l'œuf et des morceaux qui s'approchent de l'écran.

### La matière

Tout est mat et peint, comme le reste du jeu. Rien ne brille comme du vernis.

- **Bois :** la planche de cèdre des menus (`cedar.webp`) est posée sur l'autel, le sol et les murs. Les arêtes et les motifs sont brûlés.
- **Œuf :** celui des menus en relief, avec ses écailles bleues au contour sombre, sa bande dorée et son sceau rouge.
- **Or et laque :** couleur peinte, sans reflet.
- Seuls les fissures, le dragon et les lanternes éclairent.

### Ce que change la rareté

| Âme | Avant l'ouverture | Vol du dragon | En plus |
|---|---|---|---|
| Commune | 4 s | 1,35 s | |
| Peu commune | 5 s | 1,35 s | |
| Rare | 6 s | 1,6 s | Un tour de plus |
| Épique | 7,5 s | 1,9 s | Dragon plus grand, les lanternes baissent |
| Légendaire | 9 s | 2,25 s | Colonne de lumière, le dragon passe tout près, pluie d'écailles d'or |

Les durées avant l'ouverture sont celles d'aujourd'hui. Les cinq raretés ont été montrées à SamsGhDev, qui les a acceptées.

### Passer

- **Pendant l'attente :** « Passer » mène tout de suite au médaillon et aux mots.
- **Pendant le vol du dragon :** un toucher mène au médaillon. Il ne ferme pas l'âme : personne ne doit manquer ce qu'il a gagné.
- **Ensuite :** « Continuer », comme aujourd'hui.
- **Plusieurs œufs :** à partir du deuxième, tout va 2,5 fois plus vite, vol compris. « Tout passer » ne change pas.

## Ce qui ne change pas

- Les chances, les âmes, l'enregistrement de l'ouverture et les textes.
- Les médaillons, les symboles des âmes et le tableau final de plusieurs âmes.
- L'œuf des menus (`sealed.webp`).
- Aucun son ajouté.

**Ce serait raté si** l'animation saccadait sur un iPhone, si le décor bougeait pendant l'attente, si l'ouverture de dix œufs devenait pénible, ou si l'on devinait la rareté avant le bon coup.

## Les approches

### La technique

| Approche | Pour | Contre |
|---|---|---|
| **A. Des morceaux peints, animés dans la page (choisie)** | La plus belle matière, léger, marche sans 3D | La vue ne peut pas tourner autour de l'œuf |
| B. De la vraie 3D | La caméra tourne autour de l'œuf | Environ 2 Mo sur l'essai, matière plus simple, version de secours à faire |
| C. Un film | Le plus proche d'un dessin animé | Lourd, et un film par rareté |

### L'affichage

| Approche | Pour | Contre |
|---|---|---|
| **Une seule zone de dessin (`canvas`) (choisie)** | L'image ne dépend que du temps : facile à tester, à passer et à accélérer | Le téléphone redessine tout à chaque image |
| Des images animées par la page | Moins de travail pour le téléphone | Ne sait pas courber le dragon ; deux horloges à garder ensemble |

La fluidité sur téléphone est le seul vrai risque de ce choix. Elle est donc mesurée en premier (voir « Vérification »).

## Comment

- **`ui/hatch-shots.ts` (nouveau) :** le déroulé. Une fonction reçoit le temps, la rareté et la vitesse, et rend l'état de la scène. Aucun dessin, comme `summon-shots.ts`.
- **`ui/hatch-scene.ts` (nouveau) :** le dessin de cet état.
- **`ui/soul-ceremony.ts` et `.css` (fichiers de Kévin) :** les anciennes moitiés, lueurs et l'éclair laissent la place à la scène. Le vol du dragon devient une étape de plus, avec son toucher. Le reste ne bouge pas : la fenêtre, les boutons, le médaillon, les mots, le tableau.
- **`ui/hatch-pieces.ts` (nouveau) :** la place de chaque image dans la scène, écrite par le script Blender.
- **`public/souls/hatch/` :** les nouvelles images. `egg-lid`, `egg-shell` et les cinq `light-*` ne servent plus et sont supprimées. Les `open-*` restent.
- **`docs/art/soul-hatching/` :** les scripts Blender, pour pouvoir tout refaire.

`index.html`, `main.ts`, la 3D et les règles du jeu ne sont pas touchés.

### Contraintes

- **Poids :** 620 Ko au plus pour toutes les nouvelles images (580 Ko à l'arrivée). Elles sont demandées à la première ouverture, pas au lancement du jeu.
- **Fluidité :** au moins 50 images par seconde sur un vrai iPhone. Si le téléphone n'y arrive pas, la scène passe seule à une définition plus basse.
- **Flous préparés d'avance :** Safari ignore les flous dessinés à la volée. Les halos sont donc calculés une fois au chargement, en réduisant puis en agrandissant l'image.
- **Image en retard :** au bout de 2 s, l'ouverture commence quand même. Une image qui manque laisse son plan vide et ne bloque ni le médaillon ni les mots.
- **Animations réduites :** la pièce sans mouvement ni avancée, le médaillon et les mots tout de suite.
- **Éclair :** un seul par œuf. Sa lumière est colorée et part de l'œuf, l'écran entier ne passe pas au blanc.
- **Lecteurs d'écran :** la scène est ignorée. Les mots sont annoncés dès l'ouverture, sans attendre la fin du vol.
- **Tailles :** 320 × 568, 393 × 852 et 852 × 393. Les mots restent lisibles : contraste d'au moins 4,5 pour 1, grâce à un fondu sombre derrière eux.
- **En largeur :** la pièce se fond dans le noir sur les côtés, le médaillon à gauche et les mots à droite, comme aujourd'hui. La scène reste à gauche du début à la fin, pour que le décor ne saute pas à l'arrivée des mots.
- **Arrêt :** plus rien n'est dessiné une fois la fenêtre fermée ou le jeu en arrière-plan.

## Vérification

- **En premier, avant le reste :** une scène d'essai mesurée sur un vrai iPhone. Si elle ne tient pas 50 images par seconde, même en définition réduite, on s'arrête et on en reparle.
- **Tests du déroulé :** l'ordre des couleurs, les fissures qui ne reculent jamais, les durées par rareté, la vitesse des œufs suivants, et une couleur qui n'apparaît jamais avant son coup.
- **Tests de navigateur :** `hoard` (adapté à la nouvelle scène), `gacha` et `buttons`. Nouveaux cas : un toucher pendant le vol, une image manquante, les animations réduites, le poids des images. La pull request dira que la suite complète n'a pas été lancée.
- **Captures :** les cinq raretés, aux trois tailles, dans Chromium et WebKit.
- **À la main :** dix œufs d'affilée sur un iPhone.

## Résultat du 28 décembre 2026

- **iPhone, jeu complet, définition 2 :** 60 images par seconde pour les cinq raretés, à l'attente, au vol et au médaillon. Le plus bas : 57, pendant un vol de dragon commun en accéléré.
- **Un premier essai de la scène seule était à 30 images par seconde,** le suivant à 60 sur le même téléphone. La cause n'est pas connue ; le mode économie d'énergie est possible. La définition baisse seule si le téléphone ralentit, ce qui n'a pas été vu sur un vrai téléphone lent.
- **Décor :** aucun déplacement entre le repos et le dernier coup.
- **Contraste des mots :** 6,3 pour 1 au plus bas, sur 150 mesures (cinq raretés, trois tailles, Chromium et WebKit).
- **Vérifié aussi :** l'écran qui tourne, les animations réduites, dix œufs d'affilée.
- **Pas essayé :** un téléphone Android, un lecteur d'écran.

## Livraison

Branche `feat/egg-hatch`, partie du `main` du 28 décembre 2026. `soul-ceremony.ts`, son style et `hoard.spec.ts` sont à Kévin : il est prévenu avant le début, et la pull request signale ces lignes.

## Laissé au constructeur

Le découpage exact des morceaux, le nombre d'étincelles, et le réglage fin des courbes entre deux étapes.

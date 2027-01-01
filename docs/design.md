# Ryujin : document de conception

Version du 28 décembre 2026. Plan en cours : [étape 7](step-7.md).

## L’essentiel

Ryujin est un tower defense 3D pour mobile : tu défends ton sanctuaire avec des dragons, seul ou jusqu’à 4 joueurs. C’est une application web gratuite, prévue pour 10 joueurs au maximum.

```mermaid
flowchart TD
  choose[Choisir une carte et son équipe] --> win[Gagner le combat]
  win --> exp["Exp<br>à chaque victoire"] --> level["Monter de niveau<br>équipe de 3 à 9 dragons"] --> stronger[Une équipe plus forte]
  win --> shards["Éclats draconiques<br>victoires et quêtes"] --> summon["Invoquer et fusionner<br>40 dragons, 5 fusions chacun"] --> stronger
  win --> soul["Âme scellée<br>12 % des victoires"] --> equip["Ouvrir et équiper<br>30 âmes, 1 par dragon"] --> stronger
  stronger --> choose
```

Les points cochés sont validés.

- [x] **Dragons du tuto :** Okibi, Shizuku et Hibana, les mêmes pour tous.
- [x] **Taux du gacha :** 50 % commun, 28 % peu commun, 15 % rare, 5,5 % épique, 1,5 % légendaire.
- [x] **Fusion :** 5 fusions au maximum par dragon. Les doublons en trop se recyclent en éclats draconiques.
- [x] **Événement sur les âmes :** 20 % de chances au lieu de 12 % sur les niveaux concernés, affiché avant de jouer.
- [x] **Tours :** 20 dragons au maximum pour toute l’équipe : 9 par joueur à 2, 6 à 3 joueurs, 5 à 4 joueurs.
- [ ] **Contenu de la V1 :** une carte infinie avec 5 biomes, 20 étages de tour, 40 dragons et 30 âmes.

## Combat

Des chasseurs de dragons avancent par vagues sur un chemin fixe. Le sanctuaire a 20 points de vie : à 0, le niveau est perdu.

- **Terrain :** des cases hexagonales. Les dragons se posent à côté du chemin, sauf Ishigaki, qui se pose dessus.
- **Équipe :** tu la choisis avant le niveau. Chaque dragon ne peut être posé qu’une fois.
- **Énergie :** une réserve de départ propre à chaque niveau (5 pour le premier), puis uniquement en tuant des ennemis. Si le dragon le moins cher de l’équipe coûte plus que cette réserve, le combat commence avec son prix, pour toujours pouvoir poser un premier dragon. Elle sert à poser les dragons, puis à déclencher leurs pouvoirs spéciaux.
- **Pas d’amélioration pendant le niveau :** la puissance se gagne en dehors, par les niveaux, les fusions et les âmes.
- **Retrait :** retirer un dragon rend la moitié de l’énergie payée pour le poser.
- **Attaque de base :** tous les dragons attaquent, même ceux de soutien ou de blocage.
- **Durée :** 3 à 5 minutes par niveau, avec une vitesse ×2. À plusieurs, il faut que tout le monde l’accepte.

| Ennemi | Particularité | Vie | Énergie donnée | Dégâts au sanctuaire |
| --- | --- | --- | --- | --- |
| Fantassin | Aucune | ×1 | 1 | 1 |
| Nuée | Arrive en très grand nombre | ×0,3 | 1 pour 3 tués | 1 |
| Coureur | 2 fois plus rapide | ×0,7 | 1 | 1 |
| Planeur | Vole : ignore le blocage et les ronces | ×0,8 | 2 | 1 |
| Porte-bouclier | Armure : 50 % de dégâts en moins, sauf les brûlures et le poison | ×1,5 | 2 | 2 |
| Guérisseur | Soigne les ennemis proches | ×1,2 | 3 | 1 |
| Colosse | Lent, repoussé 2 fois moins | ×6 | 5 | 5 |
| Porte-cage (marais) | Quand il tombe, 4 nuées s’échappent de sa cage | ×1,6 | 1 | 4 |
| Plongeur (récif) | Passe sous l’eau 2,5 secondes toutes les 6 secondes : personne ne peut le toucher ni l’arrêter | ×1,1 | 1 | 1 |
| Cuirassier (volcan) | Son armure absorbe 85 % des dégâts et casse après 6 coups | ×1,3 | 2 | 2 |
| Ballon (ciel d’orage) | Vole tout droit et largue jusqu’à 4 soldats sur le chemin | ×2 | 2 | 2 |
| Enragé | Insensible aux ralentissements (sauf la vase), au gel, aux étourdissements, aux reculs, à Ishigaki et aux murs. Présent partout à partir de la difficulté 10 | ×1,4 | 2 | 2 |
| Boss | Un pouvoir propre à chaque biome | ×10 à ×14 | 15 | 20, la partie est perdue |

Les dégâts exacts des dragons seront réglés au premier jalon, avec des parties simulées automatiquement.

## Les 40 dragons

Chaque dragon a une portée et une capacité uniques. Une fusion renforce la capacité, jusqu’à 5 fois. Elle demande 1 doublon, puis 2, 4, 8 et 16, donc 31 en tout ([fiches illustrées](https://claude.ai/artifact/Jx37WYKaAHf1SLrNr9H1C9)).

**Style :** des dragons lisses, générés avec Meshy, remplacent peu à peu les dragons à facettes des premières planches. Noms, éléments et capacités ne changent pas.

| Dragon | Rareté | Portée (cases) | Coût (énergie) | Capacité | Après 5 fusions |
| --- | --- | --- | --- | --- | --- |
| Okibi | Commun | 2 | 3 | Cône de feu, brûlure de 3 s | +50 % de dégâts |
| Ishigaki | Commun | 1 | 2 | Retient 2 ennemis sur le chemin | 4 ennemis |
| Shizuku | Commun | 3 | 3 | Ralentit la cible de 25 % pendant 2 s | 40 % |
| Wakaba | Commun | 3 | 3 | Ronces sur le chemin | +50 % de dégâts |
| Hayate | Commun | 5 | 4 | Repousse d’une case toutes les 5 attaques | 2 cases |
| Hibana | Commun | 3 | 3 | Éclair qui touche un 2e ennemi | +50 % de dégâts |
| Tsurara | Peu commun | 3 | 5 | Gèle 1 s, une attaque sur 4 | 1,5 s |
| Dokunuma | Peu commun | 2 | 5 | Flaque de poison cumulable | +50 % de dégâts |
| Kurogane | Peu commun | 1 | 5 | Ignore l’armure et étourdit autour de lui | +50 % de dégâts |
| Tsukikage | Peu commun | 3 | 5 | Dragons à portée 15 % plus rapides | 25 % |
| Sango | Peu commun | 4 | 6 | Vague en ligne droite | +50 % de dégâts |
| Kazan | Rare | 2 | 8 | Éruption sous tous les ennemis, toutes les 12 s | +50 % de dégâts |
| Inazuma | Rare | 5 | 9 | Éclair sur 5 ennemis, −15 % à chaque saut | +50 % de dégâts |
| Shikkoku | Rare | 3 | 8 | Achève sous 12 % de vie, hors boss | 18 % |
| Kodama | Rare | 3 | 7 | +1 énergie par ennemi vaincu à portée, pour son joueur | +2 énergie |
| Suigin | Épique | 4 | 12 | Attaque 3 cibles à la fois | +50 % de dégâts |
| Ryūsei | Épique | 6 | 13 | 5 météores sur le plus gros groupe | +50 % de dégâts |
| Gaikotsu | Épique | 2 | 12 | Relève un ennemi vaincu pendant 6 s | 10 s |
| Nichirin | Légendaire | 5 | 18 | Rayon : +10 % de dégâts par seconde sur la même cible | +50 % de dégâts |
| Kurayami | Légendaire | Toute la carte | 20 | Ramène tous les ennemis de 3 cases toutes les 25 s | 5 cases |
| Tsubame | Commun | 4 | 4 | Vise d’abord les ennemis volants, +60 % de dégâts sur eux | +120 % |
| Sabi | Peu commun | 3 | 5 | Chaque attaque ronge l’armure | 2 fois plus vite |
| Hotaru | Peu commun | 3 | 5 | Marque sa cible : tous les dragons lui font +10 % de dégâts | +25 % |
| Kitsunebi | Rare | 3 | 7 | Pose des feux follets sur le chemin, 5 au maximum | 8 au maximum |
| Tatsuko | Rare | 2, 3 puis 4 | 6 | Grandit après 10 puis 30 ennemis vaincus à sa portée | Après 6 puis 18 |
| Ibuki | Rare | 3 | 8 | Rend 1 vie au sanctuaire tous les 20 ennemis vaincus à sa portée, 5 au maximum | Tous les 12 |
| Kagami | Épique | 4 | 12 | Copie l’attaque du dragon le plus rare posé à côté, à 70 % de ses dégâts | 90 % |
| Enishi | Légendaire | 5 | 18 | Relie 4 ennemis : les autres reçoivent 35 % des dégâts de celui qui est frappé | 6 ennemis |
| Kinoko | Commun | 2 | 3 | Ses spores explosent à la mort de l’ennemi qui les porte | +50 % de dégâts d’explosion |
| Kiba | Commun | 2 | 4 | Vise l’ennemi qui a le plus de vie, +40 % de dégâts s’il en a plus de la moitié | +80 % |
| Kumo | Peu commun | 3 | 5 | Tend des toiles qui arrêtent un ennemi, 3 au maximum | 5 au maximum |
| Renge | Peu commun | 2 | 5 | Pouvoirs des dragons à 2 cases rechargés 30 % plus vite | 50 % |
| Mogura | Rare | 3 | 7 | Recrache un ennemi 4 cases en arrière toutes les 10 s | Toutes les 7 s |
| Taiko | Rare | 3 | 7 | Blesse tous les ennemis à portée toutes les 10 attaques autour de lui | Toutes les 7 attaques |
| Mamori | Rare | 3 | 7 | Protège les dragons à 1 case des filets, fioles, harpons, marée et lave | À 2 cases |
| Goshiki | Épique | 4 | 12 | Change de souffle à chaque attaque : feu, glace, foudre, venin, vent | Mélange deux souffles |
| Iai | Épique | 3 | 12 | Un coup énorme toutes les 6 s, qui ignore l’armure | Toutes les 4,5 s |
| Kogane | Épique | 4 | 11 | +2 % de dégâts par énergie en réserve, jusqu’à +80 % | +120 % |
| Toki | Légendaire | 4 | 18 | Renvoie les ennemis 3 s en arrière toutes les 15 s | 5 s en arrière |
| Suzaku | Légendaire | 5 | 18 | Brûle, et relève une fois le sanctuaire tombé avec 5 vies, sauf contre un boss | 10 vies |

Les dégâts augmentent de 10 % par fusion. Les colosses et les boss résistent aux reculs de Hayate et de Kurayami.

### Les pouvoirs spéciaux

Un dragon posé peut dépenser de l’énergie pour déclencher une attaque puissante. Le pouvoir se recharge ensuite pendant 15 à 30 secondes, même si le dragon quitte le terrain. Il n’améliore pas le dragon.

Les pouvoirs des 40 dragons sont jouables à l’entraînement. Ceux des 8 dragons de Tsubame à Enishi sont dans l’[étape 9](step-9.md), et ceux des 12 derniers dans l’[étape 10](step-10.md).

| Dragon | Pouvoir | Coût (énergie) | Effet |
| --- | --- | --- | --- |
| Okibi | Brasier | 10 | Embrase tous les ennemis à 3 cases ou moins |
| Ishigaki | Rempart | 8 | Bloque tout le chemin à 2 cases ou moins pendant 4 s |
| Shizuku | Déluge | 8 | Ralentit de 80 % les ennemis à 4 cases ou moins pendant 4 s |
| Wakaba | Jungle | 10 | Couvre 8 cases du chemin de ronces pendant 6 s |
| Hayate | Cyclone | 10 | Repousse de 3 cases tous les ennemis à portée |
| Hibana | Orage | 12 | Foudroie les 8 ennemis les plus avancés, partout |
| Tsurara | Blizzard | 14 | Gèle les ennemis à 4 cases ou moins pendant 3 s |
| Dokunuma | Peste | 12 | Ajoute 3 doses de poison aux ennemis à 4 cases ou moins pendant 5 s |
| Kurogane | Séisme | 12 | Étourdit et blesse à 3 cases ou moins, puis 4 à 10 rochers retombent 1 seconde après sur des ennemis au hasard, 2 au plus par ennemi. Sans tenir compte de l’armure |
| Tsukikage | Éclipse | 14 | Tous les dragons attaquent 2 fois plus vite pendant 6 s |
| Sango | Tsunami | 14 | Une vague remonte tout le chemin |
| Kazan | Magma | 18 | La lave recouvre le chemin à portée pendant 8 s |
| Inazuma | Foudre | 18 | 20 éclairs frappent au hasard sur la carte |
| Shikkoku | Fauche | 18 | Achève tous les ennemis sous 30 % de vie, hors boss |
| Kodama | Floraison | 12 | Les ennemis vaincus donnent 2 fois plus d’énergie à son joueur pendant 6 s |
| Suigin | Fureur | 22 | Les 3 têtes attaquent 3 fois plus vite pendant 6 s |
| Ryūsei | Comète | 24 | Une comète écrase la zone la plus remplie |
| Gaikotsu | Légion | 22 | Relève les 10 derniers ennemis vaincus pendant 10 s |
| Nichirin | Aurore | 30 | Un rayon balaie toute la carte |
| Kurayami | Néant | 30 | Aspire tous les ennemis vers un même point et les blesse |

Un ennemi ne subit que 2 fois l’effet de Déluge, Blizzard, Séisme, Cyclone, Rempart, Piqué, Gouffre, Arc-en-ciel et Temps figé, tous confondus : la première fois en entier, la seconde à moitié. Ensuite, il y résiste jusqu’à la fin, et un bouclier doré le montre. Il subit quand même les dégâts. Les attaques normales des dragons ne comptent pas. Un boss est toujours 2 fois moins ralenti que les autres ennemis.

Temps figé, Rempart et Barrière sont refusés, sans rien coûter, quand ils ne changeraient rien pour aucun ennemi : par exemple face à des Enragés, ou à un boss seul pour Rempart et Barrière.

## Gacha et éclats draconiques

Une invocation coûte 100 éclats draconiques et donne un dragon. Les taux sont fixes, sans garantie, et rien ne s’achète avec de l’argent réel.

| Rareté | Chance par invocation | Dragons | Chance par dragon | Doublon en trop recyclé |
| --- | --- | --- | --- | --- |
| Commun | 50 % | 9 | 5,56 % | 10 éclats |
| Peu commun | 28 % | 9 | 3,11 % | 15 éclats |
| Rare | 15 % | 10 | 1,50 % | 25 éclats |
| Épique | 5,5 % | 7 | 0,79 % | 50 éclats |
| Légendaire | 1,5 % | 5 | 0,30 % | 100 éclats |

### Gagner des éclats

| Source | Éclats |
| --- | --- |
| Carte gagnée | 12 |
| Tanière de boss gagnée | 60 |
| Quête quotidienne | 20 chacune, plus 20 si les 3 sont finies |
| Quête unique | 20 à 500 selon la quête, 6 730 en tout |
| Étage de tour, première victoire | 60 |
| Roue du jour | 10 à 200, environ 19 par jour en moyenne |

En jouant 6 cartes par jour, un joueur fait environ 77 invocations le premier mois, et 6 de plus avec la roue du jour. Le premier légendaire arrive vers le 17e jour (médiane sur 1 500 parties simulées, sans compter les tours). Comme il n’y a pas de garantie, 22 % des joueurs n’en auront aucun après 100 invocations.

### Tout est affiché

Le taux de chaque rareté est écrit sous les boutons d’invocation. Les deux autres onglets de la page donnent le reste :

- **Chances :** le taux de chaque dragon ;
- **Historique :** ton nombre d’invocations, ta répartition réelle par rareté et tes 100 derniers tirages.

Le tirage se fait sur le serveur. Personne ne peut donc le modifier depuis son téléphone.

## Âmes de dragon

Chaque victoire a 12 % de chances de donner une âme de dragon. Ce taux ne change jamais selon ta chance ou tes échecs.

L’âme gagnée est **scellée** : c’est un œuf endormi, à écailles bleu nuit, fermé par une ceinture dorée et un sceau rouge. Il est le même pour toutes les raretés. Tu appuies dessus pour l’ouvrir, une animation se lance, puis tu découvres sa rareté et son effet. Les taux ci-dessous sont affichés sur l’écran d’ouverture.

| Rareté | Chance à l’ouverture | Niveau normal (12 %) | Niveau événement (20 %) |
| --- | --- | --- | --- |
| Commun | 48 % | 1 pour 17 victoires | 1 pour 10 |
| Peu commun | 27 % | 1 pour 31 victoires | 1 pour 19 |
| Rare | 15 % | 1 pour 56 victoires | 1 pour 33 |
| Épique | 7 % | 1 pour 119 victoires | 1 pour 71 |
| Légendaire | 3 % | 1 pour 278 victoires | 1 pour 167 |

Une âme ouverte est un dragon spectral dans l’hexagone doré du logo. Sa couleur donne la rareté : gris, vert, bleu, violet ou or. Un petit symbole, à dessiner au jalon 4, distinguera les 30 effets. Les dessins validés sont dans [docs/art/souls](art/souls).

### L’animation d’ouverture

C’est un des moments forts du jeu : elle doit être spectaculaire, et d’autant plus longue que l’âme est rare. Elle dure de 4 secondes pour une âme commune à 9 secondes pour une légendaire.

1. **L’autel :** l’œuf de la page grandit et rejoint l’autel pendant que la salle apparaît, sans coupure.
2. **La montée :** le sceau se fissure et la lumière monte de couleur en couleur, du gris jusqu’à la rareté obtenue. Tant qu’elle monte, tout reste possible.
3. **L’éclatement :** l’œuf éclate et un dragon spectral jaillit. Il reste fantomatique, pour ne pas faire croire à un nouveau dragon. Il tourne autour de l’écran puis plonge dans la carte.
4. **La carte :** elle se retourne et montre la rareté, l’effet et les dragons qui peuvent la porter.

Pour une âme légendaire, le ciel se déchire et Ryujin traverse tout l’écran. Un appui passe l’animation, et on peut ouvrir plusieurs âmes d’un coup.

### Les 30 âmes

Un dragon porte une seule âme. Tu peux la retirer ou la donner à un autre dragon gratuitement, en dehors des niveaux. Une âme en trop se recycle contre 10, 15, 25, 50 ou 100 éclats selon sa rareté. Les cartes ne deviennent pas plus dures quand tes dragons portent des âmes.

| Âme | Rareté | Effet sur le dragon |
| --- | --- | --- |
| Force | Commun | +8 % de dégâts |
| Vivacité | Commun | Attaque 8 % plus vite |
| Économie | Commun | Son pouvoir coûte 15 % d’énergie en moins |
| Brume | Commun | Ses attaques ralentissent de 20 % |
| Sagesse | Commun | Gagne 50 % d’exp en plus |
| Perçante | Peu commun | +10 % de dégâts, et ignore la moitié de l’armure |
| Chasseresse | Peu commun | +50 % de dégâts sur les coureurs et les planeurs |
| Moisson | Peu commun | 25 % de chances de donner 1 énergie par ennemi vaincu à sa portée |
| Braises | Peu commun | Ses attaques brûlent pendant 3 s, pour 50 % de leurs dégâts en plus |
| Longue-vue | Rare | +1 case de portée, et +12 % de dégâts |
| Fureur | Rare | 32 % de chances de doubler les dégâts |
| Tueuse de géants | Rare | +20 % de dégâts, et +50 % de plus sur les colosses et les boss |
| Jumelle | Épique | 35 % de chances d’attaquer deux fois |
| Meute | Épique | +12 % de dégâts par dragon posé à 2 cases ou moins |
| Ryujin | Légendaire | Compte comme 5 fusions de plus, même au-delà de 5, et +20 % de dégâts |
| Gourmande | Commun | +12 % de dégâts, mais coûte 20 % de plus à poser |
| Entraide | Commun | Les dragons à 1 case ou moins : +6 % de dégâts |
| Cadence | Commun | Le pouvoir se recharge 30 % plus vite |
| Croissance | Commun | +1 % de dégâts par ennemi vaincu à portée, jusqu’à +10 % |
| Téméraire | Peu commun | +35 % de dégâts, mais 1 case de portée en moins |
| Pesante | Peu commun | +45 % de dégâts par coup, mais attaque 20 % moins vite |
| Étendard | Peu commun | Les dragons à 1 case ou moins attaquent 12 % plus vite |
| Résonance | Peu commun | Le pouvoir est 40 % plus fort |
| Solitaire | Rare | +40 % de dégâts si aucun dragon n’est à 2 cases ou moins |
| Rancune | Rare | +5 % de dégâts par vie perdue par le sanctuaire, jusqu’à +60 % |
| Sablier | Rare | Le pouvoir coûte 25 % d’énergie en moins, et chaque ennemi vaincu à portée avance sa recharge de 1 s |
| Démon | Épique | +80 % de dégâts, mais le pouvoir est scellé |
| Phare | Épique | Les dragons à 2 cases ou moins : +1 case de portée et +10 % de dégâts |
| Dévoreuse | Légendaire | +0,75 % de dégâts par ennemi vaincu à portée, sans limite |
| Double souffle | Légendaire | +30 % de dégâts, et le pouvoir se répète 2 s plus tard, gratuitement |

## Progression et carte

Ton personnage et tes dragons montent jusqu’au niveau 60. En jouant 6 cartes par jour, on atteint ce maximum en 50 jours environ.

- **Taille d’équipe :** 3 dragons au départ, puis 1 de plus aux niveaux 10, 20, 30, 40, 50 et 60. Le maximum est donc de 9.
- **Exp du personnage :** chaque victoire en donne. Plus la carte est loin du sanctuaire, plus elle en donne.
- **Exp des dragons :** ceux de l’équipe reçoivent la même quantité que ton personnage. Un dragon ne peut pas dépasser le niveau de ton personnage.
- **Effet d’un niveau de dragon :** +4 % de dégâts, qui s’ajoutent à ceux des niveaux précédents. Un dragon de niveau 60 frappe 10 fois plus fort qu’au niveau 1. La capacité, elle, se renforce par les fusions.
- **Les améliorations décident de la distance :** les ennemis gagnent 4 % de vie par difficulté, plus un supplément qui suit la taille de l’équipe. À 3 niveaux près, la même carte passe de facile à difficile. Niveaux, fusions et âmes permettent donc d’aller plus loin du sanctuaire.
- **Dragons laissés de côté :** aucun dragon ne descend à plus de 3 niveaux sous ton personnage.

### La carte

La carte du monde est infinie, avec ton sanctuaire au centre. Elle mélange 5 biomes : la forêt, le marais, le récif, le volcan et le ciel d’orage. Gagner une carte dévoile ses voisines, et la difficulté augmente avec la distance au sanctuaire. Une carte gagnée ne se rejoue pas. Le monde est le même pour tous les joueurs, mais chacun fait sa propre exploration.

La forêt est seule jusqu’à la difficulté 5. Plus loin, le monde est découpé en régions d’environ 40 cartes. Trois marais et trois récifs entourent la première forêt. Le volcan et le ciel d’orage commencent plus loin.

| Biome | Terrain | Ennemi | Boss |
| --- | --- | --- | --- |
| Forêt | Aucune particularité | Aucun | Le Grand Veneur : son filet immobilise un dragon, touche-le pour le libérer |
| Marais | Peu de place : 12 à 15 cases, en îlots. Des ennemis sortent de l’eau au milieu du chemin. La vase ralentit de moitié les ennemis à pied | Porte-cage | L’Apothicaire : toutes les 7 secondes, sa fiole ralentit de 75 % un dragon pendant 4 secondes. 8 secondes s’il en touche 2, 12 s’il en touche 3 ou plus. Il change de cible à chaque fois |
| Récif | La marée : toutes les 13 secondes, elle couvre le sable mouillé pendant 5 secondes. Les dragons qui y sont posés n’attaquent plus, mais leur pouvoir reste utilisable | Plongeur | Le Harponneur : toutes les 12 secondes, son harpon renvoie le dragon le plus proche dans la main, à reposer gratuitement |
| Volcan | La lave : toutes les 15 secondes, elle descend le chemin et brûle les ennemis à pied. Les dragons posés au bord n’attaquent plus quand elle passe | Cuirassier | Le Forgeron : toutes les 10 secondes, il donne une armure de 4 coups aux ennemis proches, ou à lui-même s’il est seul |
| Ciel d’orage | La foudre : elle frappe 4 paratonnerres chacun leur tour. Le dragon posé là attaque 2 fois plus vite pendant 8 secondes | Ballon | Raiko : il vole tout droit, ni Ishigaki ni les ronces ne l’arrêtent |

Chaque boss utilise son pouvoir dans les 5 secondes après son arrivée, sauf le Grand Veneur, qui attend 12 secondes. L’entraînement permet de les affronter tous, sans rien gagner.

Le défi d’une tanière suit son boss :

| Biome | Défi |
| --- | --- |
| Forêt | Libérer chaque dragon en moins de 2 secondes |
| Marais | Ne jamais laisser une fiole toucher 3 dragons |
| Récif | Reposer chaque dragon renvoyé en moins de 4 secondes |
| Volcan | Ne jamais laisser armer plus de 3 ennemis à la fois |
| Ciel d’orage | Ne laisser passer aucun ballon |

### Les événements

Chaque jour à minuit, 2 cartes que tu peux atteindre reçoivent un événement, jamais sur une carte « très difficile ». Le bonus est affiché sur la carte avant de jouer, et disparaît à minuit.

| Événement | Effet |
| --- | --- |
| Boss errant | Un boss en dernière vague, 60 éclats à la victoire. À partir de la difficulté 6 |
| Pluie d’éclats | Éclats draconiques ×2 |
| Nuit des âmes | 20 % de chances d’obtenir une âme |
| Entraînement | Exp ×2 pour le personnage et les dragons |

### La roue du jour

Un tour gratuit par jour, jusqu’à minuit. La roue s’ouvre toute seule à la première visite du jour, sauf avant la première victoire. Un bouton sur l’accueil permet de la tourner plus tard.

| Lot | Chances |
| --- | --- |
| 10 éclats | 34 % |
| 15 éclats | 23 % |
| 25 éclats | 16 % |
| Expérience d’une carte de ton niveau, pour toi et ton équipe | 12 % |
| 50 éclats | 6 % |
| Âme scellée | 5 % |
| Invocation gratuite | 3 % |
| 200 éclats | 1 % |

- **Fidélité :** chaque 7e tour offre une âme scellée en plus, même si le joueur saute des jours.
- **Taux affichés :** chaque part de la roue a la taille de sa chance, et la liste des taux est sous la roue.
- **Tirage :** le serveur choisit le lot et le paie tout de suite. Une coupure de réseau ne fait donc rien perdre et ne donne pas un second tour.
- **Niveau maximum :** si toute l’équipe est au niveau 60, l’expérience devient 25 éclats.

## Quêtes et tutoriel

Trois familles de quêtes donnent des éclats ou des âmes scellées. Celles qui dépendent de la chance sont dans les succès, pour ne jamais bloquer une journée. La liste complète est dans le [plan de l’étape 6](step-6.md).

| Famille | Exemples | Récompense |
| --- | --- | --- |
| Voyage | Gagner une carte de difficulté 5 à 60, gagner 10 à 200 cartes, battre le boss de chaque biome | 20 à 100 éclats |
| Voyage | Atteindre le niveau 10, 20, 30… avec son personnage | 50 éclats et 1 âme scellée |
| Voyage | Battre chaque boss de Tenkaku, la tour à plusieurs | 1 âme scellée par boss |
| Quotidienne | 3 par jour, tirées parmi 8 : gagner 3 cartes, vaincre 600 ennemis, réussir un défi… Seules comptent les cartes à 2 niveaux du joueur ou plus dures | 20 éclats chacune, 20 de plus pour les 3 |
| Succès | Réussir des défis, réunir les 40 dragons et les 30 âmes, fusionner 5 fois le même dragon | 30 à 500 éclats |
| Succès | Fusionner 5, 10 puis 15 fois des dragons rares | 50, 100 puis 200 éclats |
| Succès | Fusionner 1, 3 puis 6 fois des dragons épiques | 75, 150 puis 300 éclats |
| Succès | Ouvrir 10, 25 puis 50 âmes de dragon | 50, 100 puis 200 éclats |

### Le tutoriel

Il dure environ 5 minutes et laisse le joueur avec une équipe complète de 3 dragons.

1. Ryujin accueille le joueur, qui choisit son pseudo.
2. Première invocation offerte : Okibi.
3. Niveau guidé : poser le dragon, gagner de l’énergie, utiliser son pouvoir.
4. Deux autres invocations offertes : Shizuku et Hibana.
5. 100 éclats offerts pour un quatrième dragon, visite guidée de la carte du monde, puis premier niveau de la forêt.
6. Visite guidée des âmes à la première ouverture, puis présentation des fusions et des quêtes, chacune au moment où elle devient utile.

Le niveau guidé donne assez d’énergie pour poser le dragon reçu, et presque assez pour son pouvoir. Il se gagne avec les 40 dragons et ne peut pas se perdre.

## Tours multijoueur

Tenkaku, « le pavillon du ciel », compte 20 étages de plus en plus durs, à faire en direct de 2 à 4 joueurs. Tous défendent le même sanctuaire. Chaque biome a 4 étages, avec son boss au dernier. Tenkaku s’ouvre depuis la carte du monde. Le détail est dans le [plan de l’étape 7](step-7.md).

- **Rejoindre :** un joueur ouvre un salon. Les autres le choisissent dans la liste, ou entrent son code de 4 lettres.
- **Dragons par joueur :** 20 au maximum pour toute l’équipe, soit 9 chacun à 2 joueurs, 6 à 3 joueurs et 5 à 4 joueurs. Chacun reste limité par sa propre taille d’équipe, 9 au niveau 60.
- **Énergie :** chacun a la sienne. Un ennemi vaincu rapporte à tous les joueurs.
- **Difficulté :** la vie des ennemis est multipliée par le nombre de joueurs.
- **Doublons :** deux joueurs peuvent poser le même dragon. Les bonus identiques, comme celui de Tsukikage, ne se cumulent pas.
- **Récompense :** 60 éclats par étage à la première victoire, puis la moitié de l’exp.
- **Déconnexion :** les dragons du joueur restent en place. Il peut revenir jusqu’à la fin du combat. Si tout le monde est parti, le combat attend 2 minutes.

## Écrans

Une page longue est coupée en onglets, placés en haut sous le titre. Un seul onglet s’affiche à la fois, et le bas de l’écran reste libre pour le bouton principal.

| Page | Onglets |
| --- | --- |
| Invocation | Invoquer, Chances, Historique |
| Mes âmes | Ouvrir, Mes âmes, Chances |
| Collection | Une rareté par onglet, avec le nombre de dragons à fusionner |
| Entraînement | Combat, Équipe, Âmes |
| Quêtes | Du jour, Voyage, Succès |

- **Longueur :** sur un écran de 393 × 852, chaque onglet tient en moins de 1,35 écran, même pour un joueur qui possède tout.
- **Historique :** les tirages sont rangés par jour, à déplier. Un dragon tiré plusieurs fois le même jour n’apparaît qu’une fois, avec son nombre. Au-delà de 4 jours, tout est réuni sous « Avant ».
- **Mes âmes :** une case par sorte d’âme. En toucher une montre son effet, qui la porte et le bouton pour la recycler.
- **Carte du monde :** les amis et Tenkaku sont deux ronds à droite, en face des événements.

## Technique et hébergement

Le jeu tourne dans le navigateur du téléphone et s’ajoute à l’écran d’accueil. Un petit serveur Cloudflare gratuit garde les sauvegardes, fait les tirages et relie les joueurs.

| Partie | Choix | Pourquoi |
| --- | --- | --- |
| Langage | TypeScript partout | Les règles de combat servent au téléphone et au serveur |
| 3D | Three.js | Les 40 dragons sont déjà modélisés avec |
| Construction | Vite | Application web installable |
| Serveur | Cloudflare Workers et Durable Objects | Gratuit, avec temps réel et base de données |
| Tests | Vitest et Playwright | Règles de jeu, puis parcours complets sur écran mobile |

### Rester à 0 €

L’offre gratuite accorde [100 000 requêtes et 13 000 Go-secondes par jour](https://developers.cloudflare.com/durable-objects/platform/pricing). Une partie à 4 consommerait environ 720 requêtes et 450 Go-secondes par heure, soit près de 29 heures de partie possibles par jour. En cas de dépassement, le service s’arrête jusqu’au lendemain sans facturer.

Pour rester aussi léger, chaque téléphone calcule le combat et le serveur ne transmet que les actions des joueurs. Les calculs du combat doivent donc être identiques sur iPhone et Android : c’est le principal risque technique, testé dès le premier jalon.

### Compte et sauvegarde

Pas d’e-mail ni de mot de passe : chaque joueur entre avec un lien d’invitation, choisit un pseudo et reçoit un code de récupération. Ce code sert à retrouver sa partie sur un autre téléphone. Le pseudo se change ensuite dans « Mon compte ».

### Organisation du code

```
packages/sim      dragons, âmes, ennemis, niveaux, quêtes, combat, gacha, exp : règles pures, sans affichage
packages/client   écrans, 3D, sons
packages/server   sauvegardes, tirages, salons
e2e               parcours complets sur écran mobile
```

```
npm run dev      lancer le jeu en local
npm test         tests des règles
npm run e2e      parcours complets
npm run balance  parties simulées pour l'équilibrage
npm run deploy   mise en ligne
```

Le code est en anglais et sans commentaires, avec des fonctions courtes et des types explicites :

```
export function soulDropRate(level: Level): number {
  return level.event === 'soul-night' ? 0.2 : 0.12;
}
```

### Règles de travail

- **Toujours :** lancer les tests avant chaque livraison, faire les tirages sur le serveur, afficher les vrais taux.
- **Demander avant :** faire un commit ou un push, ajouter une dépendance, changer un taux ou une récompense.
- **Jamais :** mettre un secret dans le code, dépasser l’offre gratuite, supprimer un test qui échoue.

## Ordre de développement

Le jeu avance en 8 jalons. Chacun donne une version à essayer sur ton téléphone, et le suivant ne commence qu’après ton accord.

| Jalon | Dépend de | Ce que tu peux essayer | Terminé quand |
| --- | --- | --- | --- |
| 1. Combat | Rien | Un niveau 3D avec Okibi, Shizuku et Hibana | 1 000 parties simulées donnent le même résultat sur iPhone et Android |
| 2. Comptes et progression | 1 | Pseudo, sauvegarde, niveaux 1 à 60, carte infinie avec la forêt et son boss | La partie se retrouve sur un autre téléphone avec le code |
| 3. Gacha et fusion | 2 | Les 20 premiers dragons, invocations et taux affichés | 1 million de tirages tombent à 0,2 point ou moins des taux affichés |
| 4. Âmes | 3 | Ouverture et équipement des 15 premières âmes | Même contrôle des taux, chaque effet testé, et tu as validé l’animation d’ouverture |
| 5. Biomes et événements | 2 | Les 4 autres biomes, leurs boss et les événements | Tous les terrains sont gagnables en simulation à la difficulté prévue |
| 6. Quêtes et tutoriel | 3, 4, 5 | Le parcours d’un nouveau joueur | Le tutoriel est gagnable avec chaque dragon |
| 7. Tours | 1, 2 | 20 étages à plusieurs | 4 téléphones finissent un étage, avec une déconnexion en cours de partie |
| 8. Mise en ligne | Tous | Le jeu complet, avec tes proches | 10 joueurs jouent une semaine sans dépasser l’offre gratuite |

À chaque jalon, le jeu doit aussi tenir 30 images par seconde sur vos téléphones et se charger en moins de 5 secondes en 4G.

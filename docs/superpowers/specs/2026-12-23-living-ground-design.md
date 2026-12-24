# Des sorts sur mesure pour les 17 dragons

Complète [les 17 sorts](2026-12-23-dragon-spells-design.md) : même liste de dragons, mêmes couleurs, mêmes règles de jeu. Seul l'aspect des attaques et des pouvoirs change.

## Pourquoi

Les sorts actuels dessinent surtout des cercles de couleur posés sur l'herbe. Rien ne casse, rien ne pèse, et tous se ressemblent.

## Principe

Chaque dragon a sa propre idée, montrée dans un film Blender que l'utilisateur a validé. **Le film est la référence** : le jeu en reprend la forme, la matière, le rythme et la réaction des ennemis. Les films et leurs scripts sont dans `docs/superpowers/films/`.

- L'attaque de base reste petite et brève. Le grand spectacle est pour le pouvoir.
- Aucun sort ne se lit comme un cercle, sauf Suigin, choisi rond.
- On voit toujours les ennemis et le dragon.
- La zone touchée ne change pas. Chaque ennemi touché porte donc sa propre marque (glace, vase, brûlure…), même s'il se trouve entre deux branches du dessin.
- Le chemin tourne dans le jeu, pas dans les films : les formes qui le suivent sont construites le long de ses cases.
- Aucun dragon ne fait un tour sur lui-même.

## Les 17 dragons

| Dragon | Attaque de base | Pouvoir | À régler dans le jeu |
|---|---|---|---|
| **Kurogane** | Étoile de fissures, pierres et étincelles | **Séisme :** grandes failles, écran qui tremble, puis les 4 à 10 rochers de la règle retombent sur leurs victimes | Déjà fait |
| **Ishigaki** | Des colonnes de pierre sortent en ligne sur le chemin, comme des touches de piano | **Rempart :** une forteresse rectangulaire à quatre tours se construit pierre par pierre | Trous aux bords de terre cassée. Murs placés là où les ennemis s'arrêtent vraiment, l'avant plus bas |
| **Wakaba** | Une graine germe, des ronces serrent la cible puis se fanent | **Jungle :** des lianes plongent dans le sol et ressortent en haie fleurie sur le chemin | La haie dure autant que les ronces de la règle |
| **Hayate** | Une lame de vent couche l'herbe. La 5e en lance trois et repousse | **Cyclone :** de longues vagues de vent remontent le chemin et balaient les ennemis | Moins de rubans au-dessus du chemin. 120 touffes d'herbe au plus |
| **Tsurara** | La lance gèle la cible, qui prend la couleur de la glace | **Blizzard :** un flocon géant à six branches, un bloc de glace par ennemi | Blocs irréguliers, pas des cubes. Ennemis bleu givré aussi pendant le pouvoir |
| **Dokunuma** | Un crachat éclabousse la cible, qui verdit | **Peste :** des coulées de vase suivent le chemin et se ramifient, bulles et champignons | Aucun |
| **Tsukikage** | Un croissant coupe en deux l'ombre de la cible | **Éclipse :** la lune rongée devient un grand croissant, un petit croissant se pose sur chaque allié | Les petits croissants restent toute la durée de l'effet |
| **Sango** | Un jet en vrille traverse les ennemis, des coraux poussent | **Tsunami :** une vague striée remonte le chemin et laisse sable, coraux et étoiles de mer | La vague suit les virages |
| **Kazan** | Une bombe de lave s'écrase et durcit en plaques noires. La 6e est une éruption | **Magma :** un volcan pousse derrière lui, ses coulées couvrent le chemin | La lave dure autant que la règle. L'éruption reprend la matière de la bombe |
| **Inazuma** | L'éclair rebondit et laisse des brûlures en branches | **Foudre :** les pierres se soulèvent, 20 éclairs tombent de plus en plus vite, le dernier est triple | Brûlures plus fines, pour ne pas charger le chemin |
| **Shikkoku** | Trois griffures d'encre noire et rouge | **Fauche :** une faucheuse géante fauche les ennemis affaiblis, qui partent en corbeaux | Cape plus claire derrière le dragon |
| **Kodama** | Trois esprits sautent sur la cible et partent en pétales | **Floraison :** une grande branche fleurie se ramifie, un petit lotus s'ouvre sous lui | Grosses branches au bord du chemin, seulement de fines branches basses en travers |
| **Suigin** | Trois gouttes de mercure éclatent en billes et se reforment | **Fureur :** une flaque ronde se hérisse de pointes, puis le couvre de chrome | Le battement s'accélère. Le chrome reste toute la durée de l'effet |
| **Ryūsei** | Cinq étoiles filantes se plantent dans le sol | **Comète :** la nuit tombe, une comète creuse une tranchée en biais et projette des éclats | Tout reste dans la zone touchée |
| **Gaikotsu** | Une main de squelette saisit la cible | **Légion :** des tombes sortent, les morts marchent contre l'ennemi | La main relâche la cible si elle survit. Les morts de la règle prennent l'aspect de squelettes à chapeau de paille |
| **Nichirin** | Un rayon grossit et fait fondre le sol sous la cible, qui noircit | **Aurore :** un soleil se lève, puis un rayon par ennemi, tous ensemble | 12 rayons au plus, les autres ennemis s'enflamment sans rayon |
| **Kurayami** | Un œil s'ouvre et aspire la cible. La 20e attire tout le monde | **Néant :** une longue déchirure s'ouvre sur le chemin, aspire puis relâche les ennemis regroupés | L'œil relâche la cible si elle survit |

Okibi, Shizuku et Hibana ne changent pas ici : Kévin les a exclus de sa demande. L'utilisateur veut aussi les reprendre (films des trois, nouveau modèle de Shizuku). Ce travail a sa propre branche, envoyée seulement si Kévin est d'accord.

## Ce que font les ennemis

Leur vraie position ne change jamais : seul leur dessin bouge, puis revient en place.

| Réaction | Pour |
|---|---|
| gelé | Tsurara |
| empoisonné, enfoncé | Dokunuma |
| calciné | Nichirin, Kazan |
| soulevé puis reposé | Ishigaki, Ryūsei, Séisme, Rempart, Magma, Tsunami |
| secoué | Gaikotsu, Kodama, Wakaba |
| étiré vers un point | Kurayami |

Les volants ne sont jamais soulevés. Les plus gros le sont moitié moins. Un ennemi tué disparaît comme aujourd'hui.

## Écran

- **Tremblement :** Séisme 0,8 s, Comète 0,6 s, Rempart, Magma et Tsunami 0,5 s, les autres pouvoirs 0,3 s comme aujourd'hui. Jamais pour une attaque de base.
- **Obscurité :** Foudre, Aurore, Éclipse et Comète assombrissent la scène d'un tiers au plus. Si plusieurs pouvoirs se croisent, le plus sombre gagne : ils ne s'ajoutent pas. Aucun flash blanc sur tout l'écran.
- **Mouvements réduits :** ni tremblement, ni obscurité, ni ennemi déplacé, 30 % des débris. La forme principale du sort reste.

## Approches

- **A. Des pièces fabriquées dans Blender et des coulées dessinées par le jeu (retenue).** Les pierres, fleurs, champignons, tours ou crânes des films sont simplifiés et réunis dans un seul fichier. Les formes longues (vase, lave, givre, branches, déchirure, vent) sont des bandes courbes que le jeu fait pousser le long d'un tracé.
- **B. Jouer les films comme des vidéos posées au sol.** Fidèle, mais lourd à télécharger, plat, et incapable de suivre un chemin qui tourne.
- **C. Garder les outils actuels.** Rien de neuf à écrire, mais les cercles et les cristaux ne peuvent pas rendre ces films.

## Limites

- `packages/sim` et `packages/server` ne changent pas. Aucune dépendance de plus.
- À télécharger en plus : 300 Ko au plus pour l'image du sol, 500 Ko au plus pour les pièces. Si un fichier manque, le jeu marche et le sort se joue sans lui.
- Rien de dessiné en plus au repos. Pendant un pouvoir, 12 dessins de plus par image au maximum, tous dragons confondus.
- Fluidité avec 9 dragons : mesurée sur PC et iPhone dès les trois premiers dragons, avant de coder les autres.
- **À faire accepter par Kévin :** il voulait des effets qui restent au sol. Le nuage d'Inazuma, le soleil de Nichirin, le volcan de Kazan, la faucheuse de Shikkoku et les tours d'Ishigaki montent plus haut.

## Terminé quand

- Chaque sort du jeu, mis à côté de son film, se reconnaît au premier regard.
- Les ennemis restent visibles pendant tous les pouvoirs.
- `npm run build`, `npm test` et `npm run e2e` passent, et le jeu reste fluide avec 9 dragons sur PC puis sur iPhone.

## Fluidité mesurée

Sur l'iPhone, le 24 décembre 2026 : 45 secondes de combat avec 9 dragons (Kazan, Inazuma, Shikkoku, Kodama, Suigin, Ryūsei, Gaikotsu, Nichirin, Kurayami), un pouvoir toutes les 2 secondes. Netteté ×2 sans baisse pendant toutes les mesures.

| Version | Images par seconde | Images de plus de 25 ms |
|---|---|---|
| `main` (`ab65da4`), trois passages | 59,6, 59,9 et 59,9 | 0,2 %, 0 % et 0 % |
| Avant allègement (`05fc830`), deux passages | 52,1 et 50,1 | 0,5 % et 2,2 % |
| Après allègement (`c509d14`), deux passages | 57,9 et 57,3 | 0,1 % et 0,1 % |

L'allègement : seuls les effets vivants sont dessinés, l'intérieur des dragons sculptés et le vide autour des coulées ne le sont plus, et seuls les ennemis présents sont envoyés à la carte graphique.

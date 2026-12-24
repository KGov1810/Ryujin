# Sorts de 17 dragons : design

**Statut :** validé par le propriétaire le 23 décembre 2026.

## Pourquoi

Les 17 nouveaux dragons se partagent quelques effets recolorés. Wakaba, Dokunuma, Kodama et Suigin lancent la même boule ; Ishigaki, Kurogane et Kazan font le même séisme. Avec 9 dragons posés, on ne sait plus qui a fait quoi.

**But :** reconnaître un dragon à la forme de son sort, même sans voir sa couleur, et comprendre ce que le sort fait aux ennemis.

## Règles de design

1. **Une forme par dragon.** Deux dragons n'ont jamais la même combinaison de formes. La couleur aide, mais ne suffit pas : certains joueurs distinguent mal le rouge du vert.
2. **L'effet dit la vérité.** Les dégâts tombent dès que le dragon attaque : l'impact se voit donc en 0,25 s au plus (0,66 s pour le dernier des 5 météores). Un décor qui reste au sol sans blesser s'efface en 1 s au plus. Seules les vraies zones du jeu (ronces, lave, rempart) durent.
3. **L'intensité suit l'importance.** L'attaque de base, vue des centaines de fois, est brève et petite. Le pouvoir, payé en énergie, est le moment fort.
4. **Trois temps pour un pouvoir :** un appel (0,1 s), un impact, une retombée. Tout est fini en 2,5 s.
5. **Le terrain reste lisible.** Les effets de zone restent au sol, sous 1,2 unité, la taille d'un soldat. Seuls peuvent monter les effets posés sur un point précis : éclairs, météores, rayons, vague et colonnes sur une cible.
6. **Animations réduites.** Si le téléphone le demande : 30 % des particules, pas de tourbillon, mais la forme au sol reste, car elle porte l'information.

## Les 17 sorts

La couleur de chaque dragon ne change pas.

| Dragon | Attaque de base | Pouvoir |
|---|---|---|
| **Ishigaki** | Des dalles se soulèvent en cercle autour de lui, puis retombent | **Rempart :** les dalles se lèvent vague après vague jusqu'au mur, qui sort du sol |
| **Wakaba** | Une graine tombe et éclate en ronces courbes | **Jungle :** des racines courent du dragon vers les 8 cases couvertes de ronces |
| **Hayate** | Une lame de vent en croissant. La 5e, triple, repousse avec un anneau d'air | **Cyclone :** une spirale au sol s'ouvre du centre vers le bord et emporte des feuilles |
| **Tsurara** | Une lance de glace. La 4e enferme la cible dans des cristaux | **Blizzard :** le givre gagne le sol, des stalagmites percent sous chaque ennemi |
| **Dokunuma** | Un crachat épais laisse une flaque qui fait des bulles, 0,9 s | **Peste :** un marais bouillonne sur toute la zone, avec une brume basse |
| **Kurogane** | Un coup de marteau : une onde de métal nette et des étincelles | **Séisme :** trois ondes l'une après l'autre, des éclats de fer se dressent |
| **Tsukikage** | Un seul grand croissant de lune tranche la cible | **Éclipse :** un disque sombre bordé de lumière au sol, puis un croissant se pose sur chaque dragon accéléré |
| **Sango** | Un jet d'eau droit, où pousse du corail sur la ligne | **Tsunami :** la vague remonte le chemin et laisse du corail et de l'écume |
| **Kazan** | Une boule de magma aux éclats noirs. L'éruption : une colonne sous chaque ennemi | **Magma :** des fissures partent de lui vers le chemin, puis la lave s'étale |
| **Inazuma** | Un éclair doré, épais, qui s'affine à chaque saut | **Foudre :** 20 éclairs en rafale, chacun marqué au sol par une étoile brûlée |
| **Shikkoku** | Trois griffures parallèles | **Fauche :** une grande faux passe sur chaque ennemi achevé |
| **Kodama** | De petits esprits flottants se posent sur la cible | **Floraison :** un cercle de fleurs dorées s'ouvre et des pétales montent |
| **Suigin** | Trois filets de mercure, un par tête | **Fureur :** trois anneaux liquides se resserrent autour de lui |
| **Ryūsei** | Cinq météores à traînée bleue | **Comète :** un impact unique, un cratère et des éclats en couronne |
| **Gaikotsu** | Une main d'os sort du sol et se referme sur la cible | **Légion :** un cercle de mains et des âmes vertes sortent autour de lui |
| **Nichirin** | Un rayon qui s'épaissit avec la chaleur, avec un halo sur la cible | **Aurore :** un soleil se dessine au sol, puis le rayon balaie les ennemis en tournant |
| **Kurayami** | Une fente noire s'ouvre sur la cible. La 20e, une spirale tire tout le monde en arrière | **Néant :** un trou noir au sol, vers lequel filent des traînées |

**Vraies zones, redessinées sans changer leur taille ni leur durée :** les ronces deviennent des tiges courbes, la lave a une croûte fendue, et le rempart est fait de dalles dressées au lieu de cailloux ronds.

## Approches

- **A. De nouvelles formes dans les 4 effets existants (retenue).** Anneaux, rubans, cristaux et particules gagnent de nouvelles formes, dessinées par la carte graphique. Le nombre de dessins par image ne change pas.
- **B. Un objet 3D par sort.** Plus de détail, mais jusqu'à 17 dessins de plus par image : trop pour 9 dragons sur iPhone.
- **C. Des planches d'images animées.** Belles, mais plusieurs Mo à télécharger et floues de près.

## Limites

- `packages/sim`, `packages/server` et `game.ts` ne changent pas. Aucune dépendance de plus.
- Effets : 4 dessins par image au plus, comme aujourd'hui, et rien au repos.
- Aucun effet n'est coupé par manque de place, même si les 20 dragons attaquent chacun à son rythme.
- Okibi, Shizuku et Hibana gardent leurs sorts, à l'image près.
- Les textes de `bestiary.ts` décrivent les règles, qui ne changent pas : ils restent tels quels.

## Terminé quand

- Une planche d'images montre les 20 attaques et les 20 pouvoirs, en couleur et en gris, et chaque dragon se reconnaît sur la version grise.
- `npm run build`, `npm test` et `npm run e2e` passent.
- Un combat à 9 dragons reste fluide sur ton iPhone, avec ton accord sur le rendu.

## Hors de ce travail

Les modèles 3D, l'écran d'invocation, les sons, et les ennemis relevés par Gaikotsu.

## Choix faits en écrivant, à vérifier

- Le Cyclone est une spirale basse, pas une haute tornade : la règle « les effets de zone restent au sol » l'emporte.
- La flaque de Dokunuma disparaît vite : dans le jeu, elle ne blesse pas ceux qui passent ensuite.
- Le coup de marteau de Kurogane se voit par son onde et ses étincelles ; aucun marteau n'est dessiné.

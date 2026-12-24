# Okibi, Shizuku et Hibana : sorts sur mesure et nouveau modèle de Shizuku

Suite des [sorts sur mesure des 17 dragons](2026-12-23-living-ground-design.md) : mêmes principes, mêmes limites, mêmes réactions des ennemis.

## Pourquoi

Les 17 autres dragons ont maintenant un sort dessiné pour eux. Les trois dragons de départ, que tout joueur voit en premier, gardent les anciens effets en cercles. Le modèle de Shizuku est plat et ressemble à un autocollant.

## Ce qui change

Les films validés sont la référence (`docs/superpowers/films/okibi`, `shizuku`, `hibana`).

| Dragon | Attaque de base | Pouvoir | Corrections demandées à la validation des films |
|---|---|---|---|
| **Okibi** | **Souffle ardent :** un cône de flammes, puis le sol noirci aux bords de braise | **Brasier :** le feu part du dragon, s'étale en langues irrégulières et laisse un sol brûlé en griffes | Moins de flammes au moment le plus fort. Braises qui palpitent, un peu de fumée. Ennemis plus noircis, bien visibles sur le sol sombre |
| **Shizuku** | **Goutte :** une goutte éclate sur la cible et laisse une flaque étirée | **Déluge :** la pluie tombe, l'eau monte sur le chemin et déborde en nappes aux bords d'écume, puis se retire | L'eau se retire et le sol sèche peu à peu, jamais d'un coup |
| **Hibana** | **Éclair ricochet :** l'éclair touche deux ennemis, un bouquet de cristaux pousse à côté de chacun | **Orage :** huit cristaux tombent du ciel, se relient par des éclairs, puis éclatent | Moins d'éclairs au moment le plus fort. Cristaux moins gros, à côté des ennemis, jamais sur eux ni sur un dragon. Éclairs courts même quand les ennemis sont loin les uns des autres |

Les couleurs ne changent pas : feu orange, eau bleue, cristal turquoise. Les dégâts, les portées et les durées non plus.

## Le modèle de Shizuku

La version sans pattes, choisie le 2026-12-23, remplace l'actuelle : corps enroulé en volume, nageoires corail, tête dressée. Son portrait et son image de présentation sont refaits. Okibi et Hibana gardent leur modèle.

## Deux règles à préciser

- **Durée :** le spectacle tient en 2,5 s, comme pour les autres. Seule la trace au sol reste plus longtemps, sans rien cacher : le sol mouillé de Shizuku sèche pendant les 4 s où les ennemis sont ralentis, et les braises d'Okibi s'éteignent pendant les 4 s de brûlure.
- **Taille :** le dessin occupe environ 95 % de la zone touchée, quelle que soit la portée, sans en déborder. L'eau et le feu suivent les cases du chemin et ses virages.

## Approches

1. **Un seul nouveau dessin de sol, partagé par l'eau et le sol brûlé (retenu).** Les deux font la même chose : une forme irrégulière grandit depuis le chemin, puis disparaît morceau par morceau. Un seul dessin de plus par image pour les deux.
2. **Réutiliser les coulées de Dokunuma.** Rien à créer, mais l'inondation se lirait comme des rubans et non comme une nappe d'eau, et le séchage progressif serait impossible.
3. **Un dessin par dragon.** Plus libre, mais deux fois plus de travail et un dessin de plus par image sur iPhone.

## Hors sujet

Les règles du jeu (`packages/sim`), le serveur, les 17 autres sorts, l'écran d'invocation.

## Livraison

Kévin avait exclu ces trois dragons. Le travail va dans sa propre branche, `feat/starter-dragons`, posée au-dessus des sorts, des modèles et des mouvements. Elle part seulement après son accord.

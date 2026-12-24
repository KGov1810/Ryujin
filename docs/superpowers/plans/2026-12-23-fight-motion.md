# Mouvements de combat : plan

**Conception :** `docs/superpowers/specs/2026-12-23-fight-motion-design.md`
**Branche :** `feat/fight-motion`, depuis `main` (ebbba32). Deux tâches indépendantes, fichiers séparés, en parallèle.

**Règles pour les deux :** rien dans `packages/sim` ni `packages/server` ; mouvement calculé dans le vertex shader ou par la matrice de l'objet ; même nombre de dessins ; poses fluides (pas de saut entre deux images) ; `isCalm()` coupe tout ; aucun commentaire dans le code si le fichier n'en a pas.

## Tâche 1 : ennemis

**Fichiers :** `scene/enemies.ts`, `scene/hunters.ts`, nouveau `scene/joints.ts` ; tests `crowd.test.ts`, nouveau `joints.test.ts`.

- [ ] `joints.ts` : pour chaque ennemi, volumes placés à la main (segments avec rayon, plans) qui donnent à chaque sommet le poids de ses parties : jambes, bras, arme, bouclier, tête, tissu. Calcul unique au remplacement du modèle, et pour la forme de secours.
- [ ] Test : la pointe de la lance et le bord du bouclier suivent leur partie à 100 % ; les pieds suivent leur jambe ; le torse ne suit rien ; aucun poids hors de 0 à 1.
- [ ] `hunters.ts` : marche par ennemi, d'après `stride`, avec les pivots de `joints.ts`. Le pied posé ne glisse pas.
- [ ] `enemies.ts` : attribut par ennemi pour le sursaut et le vertige ; rythme de marche accordé à la distance.
- [ ] Test : touché → sursaut puis retour à 0 ; gelé → immobile ; étourdi → vacille ; mode calme → rien.
- [ ] Images : planche de 8 instants d'un cycle, par ennemi, de face et de côté.

## Tâche 2 : dragons

**Fichiers :** `scene/dragons.ts`, `scene/celestial.ts`, `scene/bake.ts`, `game.ts`, nouveau `scene/strikes.ts` ; tests `unleash.test.ts`, nouveau `strikes.test.ts`.

- [ ] `strikes.ts` : table dragon → geste, et courbes pures (temps → recul, détente, retour).
- [ ] Test : courbes continues, recul nul au repos, retour à 0 en 0,45 s au plus, chaque dragon a un geste.
- [ ] Pliage de la tête, des ailes et de la queue dans le vertex shader, commun aux modèles sculptés et aux formes de secours, d'après la bouche et la taille du modèle.
- [ ] `game.ts` : prévenir la vue quand le tir approche et qu'une cible est à portée, d'après l'état du combat, sans le modifier.
- [ ] Pouvoir : plus de tour à 360°.
- [ ] Images : planche de 8 instants d'une attaque, par dragon.

## Tâche 3 : ensemble

- [ ] `npm run build`, `npm test`, `npm run e2e` ; dessins par image avec 9 dragons comparés à `main` ; moteur de Safari.
- [ ] Relecture par un agent neuf ; images montrées au commanditaire ; essai sur iPhone avant tout envoi.

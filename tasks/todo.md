# Étape 1 : le combat

## Tâche 1 : Socle du projet

**Description :** projet TypeScript avec tests, contrôle automatique à chaque envoi et mise en ligne sur GitHub Pages.

- [ ] Une page « Ryujin » s'ouvre sur téléphone depuis un lien
- [ ] Un envoi dont les tests échouent n'est pas mis en ligne

**Vérification :** `npm test`, `npm run build`, ouverture du lien sur téléphone
**Dépend de :** rien
**Fichiers :** `package.json`, `tsconfig.json`, `packages/client/index.html`, `.github/workflows/ci.yml`
**Taille :** M

## Tâche 2 : Moteur de combat et empreinte de partie

**Description :** terrain hexagonal, chemin fixe, vagues d'ennemis et points de vie du sanctuaire.

- [x] Fantassins, nuées et coureurs suivent le chemin et blessent le sanctuaire
- [x] La même graine donne toujours la même empreinte
- [ ] 1 000 parties donnent les mêmes empreintes sur les moteurs de Chrome et de Safari

**Vérification :** `npm test -w packages/sim`, `npm run e2e -- determinism`
**Dépend de :** tâche 1
**Fichiers :** `packages/sim/src/{hex,random,battle,hash}.ts`, `e2e/determinism.spec.ts`
**Taille :** M

### Point de contrôle A

- [ ] Résultats identiques sur les deux moteurs. Sinon, on corrige avant d'aller plus loin

## Tâche 3 : Dragons et énergie

**Description :** poser, retirer et faire attaquer Okibi, Shizuku et Hibana.

- [x] Énergie de départ fixée par le niveau (5 pour le premier), puis uniquement en tuant des ennemis
- [x] Portées, coûts et capacités conformes au document de conception
- [x] Un dragon n'est présent qu'une fois sur le terrain, et son retrait rend la moitié de son coût

**Vérification :** `npm test -w packages/sim`
**Dépend de :** tâche 2
**Fichiers :** `packages/sim/src/{dragons,abilities,energy,battle}.ts`
**Taille :** M

## Tâche 4 : Équilibrage automatique

**Description :** des robots jouent le niveau pour régler les dégâts et la vie des ennemis.

- [x] Sans aucun dragon, le niveau est toujours perdu
- [x] Un robot qui place bien ses dragons et utilise ses pouvoirs gagne au moins 90 % des parties
- [x] Un robot qui les place au hasard gagne entre 40 et 80 % des parties

**Vérification :** `npm run balance`
**Dépend de :** tâche 3
**Fichiers :** `packages/sim/src/bots.ts`, `packages/sim/src/levels.ts`, `scripts/balance.ts`
**Taille :** S

### Point de contrôle B

- [x] Tous les tests passent
- [x] Bilan des 1 000 parties présenté et relu

## Tâche 5 : Scène 3D

**Description :** terrain, sanctuaire, ennemis et les 3 dragons affichés à partir du moteur de combat.

- [x] Les 3 dragons ressemblent aux fiches validées
- [x] La caméra se déplace et zoome au doigt, sans perdre le terrain de vue

**Vérification :** captures d'écran au format téléphone, comparées aux fiches
**Dépend de :** tâche 3
**Fichiers :** `packages/client/src/scene/{stage,terrain,dragons,enemies,camera}.ts`
**Taille :** M

## Tâche 6 : Commandes tactiles

**Description :** jouer une partie entière au doigt.

- [x] On glisse un dragon depuis la barre du bas vers une case, et sa portée s'affiche
- [x] Les cases interdites et l'énergie manquante sont clairement signalées
- [x] Pause, vitesse ×2 et retrait d'un dragon fonctionnent

**Vérification :** `npm run e2e -- play`
**Dépend de :** tâche 5
**Fichiers :** `packages/client/src/ui/{hud,drag,controls}.ts`, `e2e/play.spec.ts`
**Taille :** M

## Tâche 7 : Effets et fin de partie

**Description :** rendre les attaques lisibles et conclure la partie.

- [x] Feu, bulles et éclairs se distinguent au premier coup d'œil
- [x] Écran de victoire ou de défaite, avec l'empreinte de la partie et un bouton « Rejouer »

**Vérification :** captures d'écran, `npm run e2e -- play`
**Dépend de :** tâche 6
**Fichiers :** `packages/client/src/scene/effects.ts`, `packages/client/src/ui/result.ts`
**Taille :** S

## Tâche 8 : Fluidité et installation

**Description :** préparer le jeu pour de vrais téléphones.

- [ ] 30 images par seconde ou plus avec 60 ennemis à l'écran
- [ ] Premier chargement en moins de 5 secondes en 4G
- [ ] Le jeu s'ajoute à l'écran d'accueil et s'ouvre en plein écran

**Vérification :** mesures sur les téléphones de test
**Dépend de :** tâche 7
**Fichiers :** `packages/client/vite.config.ts`, `packages/client/src/scene/quality.ts`, icônes
**Taille :** S

## Tâche 9 : Pouvoir spécial

**Description :** un dragon posé peut dépenser de l'énergie pour déclencher une attaque puissante.

- [x] Brasier, Déluge et Orage ont chacun un coût, une recharge et une animation
- [x] Un appui sur la carte d'un dragon posé déclenche son pouvoir, et un refus est expliqué
- [x] Bien jouer sans pouvoir gagne environ une partie sur deux, et avec pouvoirs au moins 90 %

**Vérification :** `npm test`, `npm run balance`, `npm run e2e -- play`
**Dépend de :** tâches 4 et 7
**Fichiers :** `packages/sim/src/{battle,dragons,bots,levels}.ts`, `packages/client/src/scene/effects.ts`, `packages/client/src/ui/{hud,controls}.ts`
**Taille :** M

### Point de contrôle final

- [ ] Au moins une partie jouée sur téléphone
- [ ] La même partie affiche la même empreinte sur un iPhone et un Android
- [ ] Étape 1 validée

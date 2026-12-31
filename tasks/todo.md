# Étape 7 : la tour à plusieurs

## Livraison 1 : un étage ensemble

- [x] Tâche 1 : plusieurs joueurs dans un combat, solo inchangé
- [x] Tâche 2 : salon sur le serveur
- [x] Tâche 3 : combat en direct et retour après une coupure
- [x] Tâche 4 : écrans du salon, couleurs des joueurs, résultat

**Vérification :** `npm test`, `npm run e2e -- tenkaku`

- [ ] Point de contrôle : un étage gagné à deux, avec un départ et un retour
- [ ] Point de contrôle : combat à 20 dragons fluide sur l'iPhone (57 images par seconde, validé) et le Galaxy A54 (à essayer)

## Livraison 2 : les 20 étages

- [x] Tâche 5 : 20 terrains, boss et difficulté
- [x] Tâche 6 : gains et avancement sur le serveur
- [x] Tâche 7 : Tenkaku sur la carte du monde et sa page
- [x] Après l'essai à deux : vague suivante et ×2 acceptées par tous
- [x] Tsunami de Sango dessiné là où sont les ennemis
- [x] Bouton « Recommencer le niveau » dans la pause
- [x] Après l'essai à deux : dragons allégés de loin, presque 3 fois moins de triangles à 20 dragons

**Vérification :** `npm test`, `npm run e2e -- tenkaku`

- [ ] Point de contrôle : le boss de l'étage 4 battu

## Livraison 3 : les finitions

- [x] Tâche 8 : Guide et conseil (la quête des 5 boss est faite)
- [x] Tâche 9 : fluidité avec 20 dragons (57 images par seconde au plus bas sur l'iPhone) et coût mesuré

- [ ] Point de contrôle : 4 téléphones finissent un étage, avec une déconnexion

## Reste de l'étape 6

- [x] Image nette et fluide sur le Galaxy A54 en économie d'énergie

# Étape 8 : ouvrir le jeu aux proches

Référence : [plan de l'étape 8](../docs/step-8.md)

- [x] Tâche 1 : changement de pseudo et suppression des comptes de test
- [x] Tâche 2 : chargement en 4G mesuré, 2,6 secondes sur un réseau moyen
- [x] Tâche 3 : parcours d'un nouveau joueur
- [x] Tâche 4 : restauration des parties, essayée sur une copie avec `npm run drill`
- [x] Tâche 5 : erreurs du serveur visibles dans les journaux, confirmées par `npm run drill`

**Vérification :** `npm test`, `npm run e2e -- account tenkaku buttons`, `npm run drill`

- [x] Retirer `eraseTrialAccounts` de `schema.ts` : les 3 comptes sont supprimés
- [ ] Point de contrôle : 10 joueurs jouent une semaine sans dépasser l'offre gratuite

# Étape 9 : 8 nouveaux dragons

Référence : [plan de l'étape 9](../docs/step-9.md)

- [x] Livraison 1 : Tsubame, Sabi, Hotaru et Kitsunebi à l'entraînement
- [x] Livraison 2 : Tatsuko, Ibuki, Kagami et Enishi à l'entraînement
- [x] Livraison 3 : les 8 dans les invocations

**Vérification :** `npm test`, `npm run balance:dragons`, `npm run e2e`

# Roue du jour et ouverture des âmes

Référence : « La roue du jour » et « L’animation d’ouverture » dans [la conception](../docs/design.md)

- [x] Ouverture d'une âme : entrée, enchaînement et retour en fondu
- [x] Roue : un tour par jour, 8 lots, une âme offerte tous les 7 tours
- [x] Roue : page, bouton sur l'accueil, ouverture à la première visite du jour
- [ ] Habillage de la roue par le côté design, si besoin

**Vérification :** `npm test`, `npm run e2e -- wheel hoard`

# Pages plus courtes

Référence : « Écrans » dans [la conception](../docs/design.md)

- [x] Onglets communs aux cinq pages longues
- [x] Invocation : taux sous les boutons, chances et historique à déplier
- [x] Mes âmes : une case par sorte d'âme, avec sa fiche
- [x] Collection : une rareté à la fois
- [x] Entraînement : combat, équipe et âmes, avec « Commencer » toujours visible
- [x] Quêtes : du jour, voyage et succès
- [x] Carte du monde : amis et Tenkaku en ronds, face aux événements
- [ ] Habillage des onglets et des deux ronds par le côté design

**Vérification :** `npm test`, `npm run e2e -- tabs summon hoard collection training quests`

# Étape 10 : 12 dragons et 15 âmes de plus

Référence : [plan de l'étape 10](../docs/step-10.md)

- [x] Règles des 12 dragons, un test par capacité
- [x] Règles des 15 âmes, un test par effet
- [x] Force réglée par rareté
- [x] Formes, portraits, effets et symboles provisoires
- [x] Invocations, collection, entraînement, Guide et succès
- [ ] Essai sur les vrais téléphones
- [ ] Habillage par le côté design : 12 dragons, leurs effets, 15 symboles d'âmes

**Vérification :** `npm test`, `npm run balance:dragons`, `npm run balance:souls`, `npm run e2e`

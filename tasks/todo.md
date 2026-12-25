# Étape 4 : les âmes de dragon

## Livraison 1 : essayer les 15 âmes

- [x] Tâche 1 : moteur prêt pour les âmes et les 5 communes, combats sans âme inchangés
- [x] Tâche 2 : les 4 peu communes et les 3 rares, un test par effet
- [x] Tâche 3 : les 2 épiques et Ryujin, avec les 20 dragons
- [x] Tâche 4 : force réglée, une âme rare vaut plus qu'une âme commune
- [x] Tâche 5 : choix des âmes à l'entraînement, symbole pendant le combat

**Vérification :** `npm test`, `npm run balance:souls`, `npm run e2e -- training`

- [x] Premier essai : symboles lisibles et jeu fluide, mais écart entre raretés trop faible
- [x] Écarts agrandis entre les raretés, et bilan de fin d'entraînement
- [x] Point de contrôle : la différence entre une âme commune et Ryujin se voit un peu, le jeu reste fluide

## Livraison 2 : gagner, ouvrir, équiper

- [x] Tâche 6 : gain, ouverture et recyclage sur le serveur, 1 million de tirages à 0,2 point ou moins des taux
- [x] Tâche 7 : écran des âmes et ouverture, sans perte si le réseau coupe
- [x] Tâche 8 : équiper une âme et la voir dans l'équipe

**Vérification :** `npm test`, `npm run e2e -- hoard souls`

- [x] Premier essai : âme ouverte et équipée, écrans compris, mais l'ouverture n'est pas fluide
- [x] Ouverture refaite : des mouvements plus doux, et des images légères à la place des dessins calculés
- [x] Point de contrôle : l'ouverture est fluide sur iPhone

## Fluidité en économie d'énergie

- [x] Garder l'image nette et le décor vivant quand le téléphone se limite à 30 images par seconde
- [x] Page d'essai `/fluidity.html` : le même combat dessiné par la page, puis à part de deux façons
- [x] Essai sur iPhone en économie d'énergie : 24 images par seconde aujourd'hui, 58 et 60 avec le dessin à part. Méthode 2 retenue, méthode 3 en secours, page d'essai retirée
- [x] Combat, carte, accueil et invocation dessinés à part, avec retour automatique au dessin dans la page
- [ ] Point de contrôle : le jeu est fluide sur iPhone en économie d'énergie, et poser un dragon reste immédiat

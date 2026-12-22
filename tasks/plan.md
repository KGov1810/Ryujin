# Plan de l'étape 1 : le combat

## Objectif

Un niveau de tower defense jouable en 3D sur téléphone, avec Okibi, Shizuku et Hibana. Il sert à vérifier trois choses avant de construire le reste : le combat est amusant, il est fluide, et il donne exactement le même résultat sur iPhone et Android.

Référence : document « Ryujin : document de conception ».

## Hors de cette étape

Comptes, sauvegarde, gacha, âmes, carte, quêtes, multijoueur et sons.

## Décisions techniques

- **Deux paquets pour commencer :** `packages/sim` (règles du combat, sans affichage) et `packages/client` (3D et commandes). `server` et `content` arriveront quand une étape en aura besoin.
- **Combat à pas fixe :** 20 calculs par seconde, indépendants de la fluidité de l'affichage.
- **Nombres entiers uniquement dans le combat :** positions et dégâts en millièmes, hasard généré à partir d'une graine. Les fonctions comme `Math.sin` ou `Math.random` y sont interdites, car leur résultat peut varier d'un téléphone à l'autre.
- **Empreinte de partie :** chaque partie produit un code calculé sur tout son déroulé. Deux téléphones d'accord affichent le même code.
- **Modèles 3D :** reprise des dragons déjà validés, renommés en japonais et allégés pour le téléphone.
- **Mise en ligne :** GitHub Pages pour cette étape, sans serveur. Cloudflare arrive à l'étape 2 avec les comptes.

## Ordre des tâches

```
1 Socle
└─ 2 Moteur et empreinte
   └─ 3 Dragons et énergie
      ├─ 4 Équilibrage automatique
      └─ 5 Scène 3D
         └─ 6 Commandes tactiles
            └─ 7 Effets et fin de partie
               └─ 8 Fluidité et installation
```

Le point le plus risqué, le résultat identique partout, est vérifié dès la tâche 2.

## Risques

| Risque | Impact | Réponse |
| --- | --- | --- |
| Résultats différents entre iPhone et Android | Élevé | Entiers uniquement, puis 1 000 parties comparées à chaque envoi de code sur les moteurs de Chrome et de Safari |
| 3D trop lourde sur un vieux téléphone | Moyen | Modèles fusionnés en un seul objet par dragon, ombres simplifiées, mesure sur vos téléphones |
| Combat trop facile ou impossible | Moyen | 1 000 parties jouées par des robots avant de te le faire essayer |
| Dépôt public | Faible | Aucun secret ni donnée de joueur dans le code |

## À confirmer

- Modèles des téléphones de test : au moins un iPhone et un Android.
- Dépôt laissé public pour l'étape 1.

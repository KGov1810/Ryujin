# Étape 8 : ouvrir le jeu aux proches

Le jeu est complet et en ligne. Cette étape le fait jouer pour de vrai pendant une semaine, puis corrige ce qui en ressort.

**Terminée quand :** 10 joueurs jouent une semaine sans dépasser l’offre gratuite.

## Décidé le 28 décembre 2026

1. **Tout le monde garde sa partie.** Personne ne repart de zéro.
2. **Pas de bouton « Signaler un problème ».** Les messages entre amis suffisent.
3. **10 comptes au maximum.** Les invitations sont déjà parties.
4. **Les 3 comptes de test sont supprimés**, pour libérer leurs places.
5. **Changer de pseudo** devient possible dans « Mon compte », avec les mêmes règles qu’à l’inscription : 2 à 16 lettres ou chiffres, et un pseudo que personne n’a.

## Avant et pendant la semaine

| N° | Tâche | Terminée quand |
| --- | --- | --- |
| 1 | Changement de pseudo et suppression des comptes de test | Les amis voient le nouveau pseudo, et 3 places sont libres |
| 2 | Chargement en 4G | Le jeu s’ouvre en moins de 5 secondes |
| 3 | Parcours d’un nouveau joueur, du lien d’invitation au premier combat à plusieurs | Il se fait sans aide sur iPhone et sur Android |
| 4 | Restaurer les parties après un accident | Une restauration a été essayée sur une copie, jamais sur les vraies parties |
| 5 | Repérer les erreurs du serveur sans attendre un message | Une erreur provoquée exprès se retrouve dans les journaux de Cloudflare |

Pendant la semaine, les bugs sont corrigés au fur et à mesure. Les règles, les taux et les récompenses ne changent pas, sauf gros problème.

## Chargement mesuré

Sur le site en ligne, le 28 décembre 2026, avec un réseau ralenti. Un vrai téléphone peut être un peu plus lent à préparer la 3D.

| Réseau | Première visite | Visites suivantes |
| --- | --- | --- |
| 4G bonne (25 Mb/s) | 2,3 s | 1,5 s |
| 4G moyenne (9 Mb/s) | 2,6 s | 1,6 s |
| 4G lente (1,6 Mb/s) | 6 à 8 s | 2 s |

## Le bilan

À la fin de la semaine, on regarde :

1. **La difficulté :** où les joueurs perdent, et où ils s’arrêtent.
2. **Le rythme :** environ 70 invocations le premier mois, et le niveau 60 en 50 jours.
3. **La consommation :** le tableau de bord de Cloudflare, comparé aux [limites gratuites](step-7.md#le-coût-reste-à-0-).

Les retouches décidées ensuite ferment la version 1.

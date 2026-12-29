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

## Parcours d’un nouveau joueur

Refait en entier le 29 décembre 2026, en 375 × 667 et en 412 × 915 : invitation, combat guidé, visite de la carte, première carte, première âme et sa visite, puis un étage de Tenkaku à deux. Aucune erreur. Trois détails corrigés : le conseil sur la première âme se coupait mal, un message passait sur le bouton « Tenkaku », et un pseudo long cachait le niveau sur la carte.

## Restaurer les parties après un accident

Cloudflare garde l’historique des parties pendant 30 jours. On peut donc remettre toutes les parties comme elles étaient à un moment choisi.

**À savoir avant :** la restauration concerne tout le monde à la fois. Ce qui a été joué après le moment choisi est perdu. Un compte créé après ce moment disparaît, et un joueur connecté depuis doit utiliser son code de récupération. L’historique a une ou deux minutes de retard : les parties peuvent revenir un peu avant le moment choisi. Après un accident tout récent, attendre 3 minutes avant de commencer.

1. Dans le tableau de bord de Cloudflare, ouvrir **Workers & Pages**, puis `ryujin`, puis **Settings**.
2. Sous **Variables and Secrets**, choisir **Add**. Type : texte. Nom : `RESCUE`. Valeur : le moment voulu, à l’heure de Paris, par exemple `2026-12-29 14:30`.
3. Choisir **Deploy**, puis demander à tout le monde de fermer le jeu. Cloudflare peut attendre jusqu’à 5 minutes avant de changer de version si quelqu’un joue encore.
4. Ouvrir le jeu, vérifier sa partie, puis chercher la ligne « Rescue: the games go back to… » dans le [journal du serveur](#lire-les-erreurs-du-serveur). **Ne pas passer à la suite sans cette ligne :** retirer la variable trop tôt annule la restauration, sans rien dire.
5. Retirer la variable `RESCUE`, dans tous les cas. Une mise en ligne depuis GitHub la retire aussi : ne rien envoyer sur `main` avant la fin.

Un même moment ne sert qu’une fois : tant que la variable reste en place, les parties ne reviennent pas en arrière une deuxième fois.

**Annuler :** la ligne du journal donne un code. Mettre ce code dans `RESCUE` remet les parties comme juste avant la restauration.

| Dans le journal | Ce qui s’est passé | Que faire |
| --- | --- | --- |
| « Rescue: the games go back to… » | Les parties sont restaurées | Étape 5 |
| « Rescue to … failed » et la raison | Les parties ne sont pas touchées | Corriger la valeur et recommencer |
| Rien | La nouvelle version n’a pas encore démarré, ou ce moment a déjà servi | Attendre 5 minutes, puis changer le moment d’une minute |

### L’essai sur une copie

`npm run drill` met en ligne une copie vide du serveur, `ryujin-drill`, avec ses propres données. Il y crée un joueur, provoque un accident, restaure, vérifie, annule avec le code du journal, puis supprime la copie. Les vraies parties ne sont jamais touchées. GitHub le lance quand le code de la restauration change, et à la demande depuis l’onglet **Actions**, « Rehearse a rescue ».

## Lire les erreurs du serveur

Dans le tableau de bord de Cloudflare : **Workers & Pages**, puis `ryujin`, puis **Observability**. Les journaux restent 7 jours au plus. Une nouvelle ligne arrive en moins d’une minute.

Le serveur y écrit :

- toute erreur pendant une demande d’un joueur ou pendant un combat à plusieurs ;
- une victoire envoyée par un téléphone mais refusée par le serveur ;
- un téléphone qui ne voit pas le même combat que les autres ;
- une restauration, réussie ou non.

## Le bilan

À la fin de la semaine, on regarde :

1. **La difficulté :** où les joueurs perdent, et où ils s’arrêtent.
2. **Le rythme :** environ 70 invocations le premier mois, et le niveau 60 en 50 jours.
3. **La consommation :** le tableau de bord de Cloudflare, comparé aux [limites gratuites](step-7.md#le-coût-reste-à-0-).

Les retouches décidées ensuite ferment la version 1.

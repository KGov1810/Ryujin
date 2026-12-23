# Plan de l'étape 2 : ta partie et la carte du monde

Référence validée le 22 décembre 2026 : [plan de l'étape 2](../../docs/step-2.md). Ce fichier garde les décisions techniques.

## Livraisons

1. Compte et progression
2. Carte du monde, terrains automatiques, règles spéciales, défis et planeurs
3. Nouveaux ennemis, tanières de boss et exploration à plusieurs

Chaque livraison attend l'accord du joueur avant la suivante.

## Décisions techniques

- **Une seule adresse :** Cloudflare sert le jeu et le serveur. La session est un cookie que le code de la page ne peut pas lire, refusé aux autres sites.
- **Une seule base :** l'objet durable `Realm`, avec SQLite, contient les 10 joueurs.
- **Victoires rejouées :** le téléphone envoie ses actions, le serveur rejoue la partie avec `packages/sim` et décide des gains. Une partie ne peut être payée qu'une fois.
- **Version des règles :** `RULES` vient de l'empreinte de référence. Un téléphone et un serveur qui n'ont pas les mêmes règles ne se comprennent pas, et le jeu demande à être rechargé.
- **Niveaux des dragons dans la référence :** les 1 000 parties comparées à chaque envoi utilisent des niveaux de 1 à 60.
- **Secrets :** le code de récupération, les sessions et l'invitation ne sont jamais écrits en clair dans la base ni dans le dépôt.

## Risques encore ouverts

| Risque | Vérification |
| --- | --- |
| Temps de calcul autorisé dans l'offre gratuite | Première partie gagnée sur le serveur en ligne |
| Restauration d'une sauvegarde dans l'offre gratuite | Après la première mise en ligne, sinon copie quotidienne |

import { ServerError } from '../account.ts';

const messages: Record<ServerError['code'], string> = {
  battle: 'Cette partie n’est plus reconnue par le serveur.',
  closed: 'Les inscriptions ne sont pas encore ouvertes.',
  code: 'Ce code ne correspond à aucune partie. Vérifie chaque caractère.',
  full: 'Les 10 places sont déjà prises.',
  fusion: 'Ce dragon n’a pas de doublon à fusionner.',
  internal: 'Le serveur a rencontré un problème. Réessaie dans un instant.',
  invite: 'Ce code d’invitation n’est pas le bon.',
  member: 'Tu as déjà une partie sur ce téléphone. Recharge la page.',
  name: 'Choisis un pseudo de 2 à 16 lettres ou chiffres.',
  offline: 'Le serveur ne répond pas. Vérifie ta connexion et réessaie.',
  origin: 'Ouvre le jeu depuis son adresse habituelle.',
  outdated: 'Une nouvelle version du jeu est disponible. Recharge la page.',
  request: 'Le serveur n’a pas compris la demande. Recharge la page.',
  sealed: 'Tu n’as plus assez d’âmes scellées à ouvrir.',
  shards: 'Il te manque des éclats. Gagne des cartes pour en obtenir.',
  'signed-out': 'Ta session a expiré. Retrouve ta partie avec ton code de récupération.',
  soul: 'Cette âme n’est plus disponible. Choisis-en une autre.',
  taken: 'Ce pseudo est déjà pris.',
  team: 'Cette équipe n’est plus valable. Choisis de nouveau tes dragons.',
  unknown: 'Le serveur n’a pas compris la demande. Recharge la page.',
  unreachable: 'Cette carte n’est plus accessible. Choisis-en une autre.',
  wait: 'Trop d’essais. Attends 15 minutes avant de recommencer.',
};

export function explain(error: unknown): string {
  return messages[error instanceof ServerError ? error.code : 'internal'];
}

export function explainOutcome(error: unknown): string {
  if (!(error instanceof ServerError) || error.code !== 'outdated') return explain(error);
  return 'Ta victoire n’a pas pu être comptée\u00a0: le jeu a été mis à jour. Tu peux rejouer la carte.';
}

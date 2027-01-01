import type { Outcome } from '@ryujin/server/protocol';
import { dragonOf } from '@ryujin/sim';
import type { BattleEvent, Fighter } from '@ryujin/sim';
import { ServerError } from '../account.ts';
import type { Verdict } from '../account.ts';

const messages: Record<ServerError['code'], string> = {
  battle: 'Cette partie n’est plus reconnue par le serveur.',
  busy: 'Le combat a déjà commencé dans ce salon. Attends la fin pour le rejoindre.',
  closed: 'Les inscriptions ne sont pas encore ouvertes.',
  code: 'Ce code ne correspond à aucune partie. Vérifie chaque caractère.',
  crowded: 'Il n’y a plus de place dans ce salon.',
  elsewhere: 'Ce salon est ouvert sur un autre écran.',
  event: 'Il est minuit passé : les événements ont changé.',
  full: 'Les 10 places sont déjà prises.',
  fusion: 'Ce dragon n’a pas assez de doublons pour fusionner.',
  internal: 'Le serveur a rencontré un problème. Réessaie dans un instant.',
  invite: 'Ce code d’invitation n’est pas le bon.',
  member: 'Tu as déjà une partie sur ce téléphone. Ferme le jeu et rouvre-le.',
  name: 'Choisis un pseudo de 2 à 16 lettres ou chiffres.',
  offline: 'Le serveur ne répond pas. Vérifie ta connexion et réessaie.',
  origin: 'Ouvre le jeu depuis son adresse habituelle.',
  outdated: 'Une nouvelle version du jeu est disponible. Ferme le jeu et rouvre-le.',
  request: 'Le serveur n’a pas compris la demande. Ferme le jeu et rouvre-le.',
  room: 'Aucun salon ouvert avec ce code. Vérifie les 4 lettres.',
  sealed: 'Tu n’as plus assez d’âmes scellées à ouvrir.',
  shards: 'Il te manque des éclats. Gagne des cartes pour en obtenir.',
  'signed-out': 'Ta session a expiré. Retrouve ta partie avec ton code de récupération.',
  soul: 'Cette âme n’est plus disponible. Choisis-en une autre.',
  taken: 'Ce pseudo est déjà pris.',
  team: 'Cette équipe n’est plus valable. Choisis de nouveau tes dragons.',
  unknown: 'Le serveur n’a pas compris la demande. Ferme le jeu et rouvre-le.',
  unreachable: 'Cette carte n’est plus accessible. Choisis-en une autre.',
  wait: 'Trop d’essais. Attends 15 minutes avant de recommencer.',
};

export function explain(error: unknown): string {
  return messages[error instanceof ServerError ? error.code : 'internal'];
}

const keptVictories: Partial<Record<ServerError['code'], string>> = {
  internal: 'Le serveur a rencontré un problème, mais ta victoire est gardée. Elle repartira toute seule.',
  offline: 'Pas de réseau, mais ta victoire est gardée. Elle partira dès que possible.',
  'signed-out': 'Ta session a expiré, mais ta victoire est gardée. Retrouve ta partie avec ton code de récupération.',
};

export const disputed = 'Cette victoire ne compte pas : le serveur a rejoué ta partie et trouvé une autre fin.';

export function explainOutcome({ code }: ServerError): string {
  const reason = code === 'outdated' ? 'le jeu a été mis à jour. Tu peux rejouer la carte' : 'le serveur ne reconnaît plus cette partie';
  return keptVictories[code] ?? `Ta victoire n’a pas pu être comptée : ${reason}.`;
}

function describeGains({ experience, shards, soul }: Outcome): string {
  const gains = [`+${experience} d’expérience`, `+${shards} éclats`, ...(soul ? ['une âme scellée !'] : [])];
  return `Ta victoire est comptée : ${gains.slice(0, -1).join(', ')} et ${gains.at(-1)}${soul ? '' : '.'}`;
}

export function explainLateVerdict(verdict: Verdict): string {
  if (verdict instanceof ServerError) return verdict.code === 'offline' || verdict.code === 'internal' ? '' : explainOutcome(verdict);
  if (!verdict.won) return disputed;
  return verdict.experience > 0 ? describeGains(verdict) : '';
}

export function explainRenewal(error: unknown): string {
  if (!(error instanceof ServerError) || error.code !== 'offline') return explain(error);
  return 'Le serveur ne répond pas. Ton ancien code ne marche peut-être plus : demandes-en un nouveau dès que la connexion revient.';
}

export function warnOf(event: BattleEvent): string {
  if (event.type === 'vial') return warnOfVial(event.dragons);
  if (event.type === 'harpoon') return `Le harpon te renvoie ${dragonOf(event.dragon).name} : repose-le, c’est gratuit !`;
  if (event.type === 'forge') return event.enemies.length === 1 ? 'Le Forgeron donne une armure à un ennemi !' : `Le Forgeron donne une armure à ${event.enemies.length} ennemis !`;
  return '';
}

export function warnOfVial(splashed: readonly Fighter[]): string {
  const [first, second] = splashed.map((id) => dragonOf(id).name);
  if (splashed.length === 1) return `La fiole ralentit ${first} !`;
  return splashed.length === 2 ? `La fiole ralentit ${first} et ${second} : écarte tes dragons !` : `La fiole ralentit ${splashed.length} dragons : écarte-les !`;
}

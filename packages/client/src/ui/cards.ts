import { shardsFor } from '@ryujin/sim';
import type { Biome, Card, ChallengeId, Effort, EnemyKind, EventId, RuleId, ThreatId } from '@ryujin/sim';
import { formatChance } from './soul-offers.ts';

export const ruleTexts: Readonly<Record<RuleId, { name: string; effect: string }>> = {
  fog: { name: 'Brouillard', effect: 'Tes dragons ont 1 case de portée en moins.' },
  march: { name: 'Marche forcée', effect: 'Les ennemis avancent 20 % plus vite.' },
  pack: { name: 'Meute', effect: 'Les nuées sont 2 fois plus nombreuses.' },
  twin: { name: 'Deux entrées', effect: 'Les ennemis arrivent de deux côtés.' },
  famine: { name: 'Disette', effect: 'Tu commences avec 2 énergies de moins.' },
  fury: { name: 'Fureur', effect: 'Les pouvoirs coûtent 30 % de moins, mais les ennemis ont un peu plus de vie.' },
};

export const challengeTexts: Readonly<Record<ChallengeId, string>> = {
  untouched: 'ne perdre aucune vie',
  steadfast: 'ne retirer aucun dragon',
  powerful: 'utiliser 5 pouvoirs',
  burst: 'toucher 8 ennemis avec un seul pouvoir',
  duo: 'gagner avec 2 dragons',
  swift: 'lancer 3 vagues en avance',
  grounded: 'ne laisser passer aucun planeur',
  toppled: 'ne laisser passer aucun colosse',
  untangled: 'libérer chaque dragon en moins de 2 secondes',
  apart: 'ne jamais laisser une fiole toucher 3 dragons',
  ashore: 'reposer chaque dragon renvoyé en moins de 4 secondes',
  unforged: 'ne jamais laisser armer plus de 3 ennemis à la fois',
  cloudless: 'ne laisser passer aucun ballon',
};

export interface BiomeTexts {
  name: string;
  within: string;
  unknown: string;
  ground: { name: string; brief: string; effect: string } | null;
  den: { name: string; advice: string };
  wanderer: string;
}

export const biomeTexts: Readonly<Record<Biome, BiomeTexts>> = {
  forest: {
    name: 'Forêt',
    within: 'en forêt',
    unknown: 'Terre inconnue',
    ground: null,
    den: { name: 'Tanière du Grand Veneur', advice: 'Toutes les 12 secondes, son filet immobilise un dragon : touche vite le dragon pour le libérer. S’il atteint le sanctuaire, tu perds.' },
    wanderer: 'Le Grand Veneur arrive en dernière vague. Touche vite les dragons pris dans son filet.',
  },
  marsh: {
    name: 'Marais',
    within: 'au marais',
    unknown: 'Marais inconnu',
    ground: { name: 'Eau', brief: 'peu de cases, et des ennemis en sortent.', effect: 'peu de cases pour tes dragons, et des ennemis en sortent au milieu du chemin. La vase les ralentit.' },
    den: { name: 'Tanière de l’Apothicaire', advice: 'Toutes les 7 secondes, sa fiole ralentit un dragon, et plus longtemps ceux qui sont côte à côte : écarte-les. S’il atteint le sanctuaire, tu perds.' },
    wanderer: 'L’Apothicaire arrive en dernière vague. Écarte tes dragons : sa fiole ralentit surtout les groupes.',
  },
  reef: {
    name: 'Récif',
    within: 'sur le récif',
    unknown: 'Récif inconnu',
    ground: { name: 'Marée', brief: 'le sable mouillé est parfois inondé.', effect: 'toutes les 13 secondes, l’eau monte 5 secondes sur le sable mouillé : les dragons qui y sont posés n’attaquent plus.' },
    den: { name: 'Tanière du Harponneur', advice: 'Toutes les 12 secondes, son harpon renvoie un dragon dans ta main : repose-le vite, c’est gratuit. S’il atteint le sanctuaire, tu perds.' },
    wanderer: 'Le Harponneur arrive en dernière vague. Repose vite les dragons qu’il te renvoie.',
  },
  volcano: {
    name: 'Volcan',
    within: 'au volcan',
    unknown: 'Volcan inconnu',
    ground: { name: 'Lave', brief: 'elle arrête les dragons au bord du chemin.', effect: 'toutes les 15 secondes, elle descend le chemin et brûle les ennemis. Au bord, tes dragons n’attaquent plus quand elle passe.' },
    den: { name: 'Tanière du Forgeron', advice: 'Toutes les 10 secondes, il met une armure aux ennemis proches : bats vite son escorte. S’il atteint le sanctuaire, tu perds.' },
    wanderer: 'Le Forgeron arrive en dernière vague. Bats vite les ennemis qui l’entourent.',
  },
  storm: {
    name: 'Ciel d’orage',
    within: 'dans l’orage',
    unknown: 'Ciel inconnu',
    ground: { name: 'Foudre', brief: 'elle renforce les cases à paratonnerre.', effect: 'elle frappe les paratonnerres chacun leur tour : le dragon posé là attaque 2 fois plus vite pendant 8 secondes.' },
    den: { name: 'Tanière de Raiko', advice: 'Il vole tout droit, au-dessus d’Ishigaki et des ronces : place tes dragons sous sa ligne de vol. S’il atteint le sanctuaire, tu perds.' },
    wanderer: 'Raiko arrive en dernière vague. Place des dragons sous sa ligne de vol.',
  },
};

export const eventTexts: Readonly<Record<EventId, { name: string; effect: (biome: Biome) => string; gain: string }>> = {
  wanderer: { name: 'Boss errant', effect: (biome) => biomeTexts[biome].wanderer, gain: `${shardsFor(true)} éclats` },
  rain: { name: 'Pluie d’éclats', effect: () => 'Tu gagnes 2 fois plus d’éclats.', gain: 'éclats ×2' },
  spirits: { name: 'Nuit des âmes', effect: () => `Tu as ${formatChance('spirits')} de chances de gagner une âme, au lieu de ${formatChance()}.`, gain: `${formatChance('spirits')} de chances d’avoir une âme` },
  training: { name: 'Entraînement', effect: () => 'Toi et tes dragons gagnez 2 fois plus d’expérience.', gain: 'expérience ×2' },
};

export const highlandText = 'Rocher haut : portée +1.';
export const circleText = 'Cercle de pierres : dégâts +25 %.';
export const shoalText = 'Sable mouillé : aucune attaque à marée haute.';
export const rodText = 'Paratonnerre : attaque ×2 quand la foudre tombe.';
export const edgeText = 'Bord brûlant : aucune attaque quand la lave passe.';

export const threatTexts: Readonly<Record<ThreatId, { name: string; advice: string }>> = {
  horde: { name: 'Horde', advice: 'Des nuées énormes\u00a0: touche-les en groupe.' },
  stampede: { name: 'Cavalcade', advice: 'Des coureurs très rapides\u00a0: ralentis-les et couvre un long bout de chemin.' },
  raid: { name: 'Raid aérien', advice: 'Surtout des planeurs\u00a0: place tes dragons sous leur ligne de vol.' },
  siege: { name: 'Siège', advice: 'Des ennemis très résistants\u00a0: concentre tes attaques au même endroit.' },
};

export const noticeOf = ({ den, threat, biome }: Card): { name: string; advice: string } => (den ? biomeTexts[biome].den : { name: `${threatTexts[threat].name} ${biomeTexts[biome].within}`, advice: threatTexts[threat].advice });

export const effortTexts: Readonly<Record<Effort, string>> = {
  easy: 'facile',
  fair: 'à ton niveau',
  hard: 'difficile',
  brutal: 'très difficile',
};

export const enemyTexts: Readonly<Partial<Record<EnemyKind, { name: string; trait: string }>>> = {
  glider: { name: 'Planeurs', trait: 'ils volent tout droit vers le sanctuaire.' },
  bearer: { name: 'Porte-boucliers', trait: 'moitié moins de dégâts, sauf les brûlures et le poison.' },
  healer: { name: 'Guérisseurs', trait: 'ils soignent les ennemis proches.' },
  colossus: { name: 'Colosse', trait: 'très résistant, il prend 5 vies s’il passe.' },
  huntsman: { name: 'Le Grand Veneur', trait: 'libère tes dragons de ses filets et ne le laisse pas passer !' },
  cager: { name: 'Porte-cages', trait: 'quand l’un d’eux tombe, 4 nuées s’échappent de sa cage.' },
  apothecary: { name: 'L’Apothicaire', trait: 'écarte tes dragons les uns des autres et ne le laisse pas passer !' },
  diver: { name: 'Plongeurs', trait: 'sous l’eau, personne ne peut les toucher.' },
  harpooner: { name: 'Le Harponneur', trait: 'repose vite les dragons qu’il te renvoie et ne le laisse pas passer !' },
  plated: { name: 'Cuirassiers', trait: 'leur armure casse après 6 coups.' },
  smith: { name: 'Le Forgeron', trait: 'bats les ennemis à qui il donne une armure et ne le laisse pas passer !' },
  berserker: { name: 'Enragés', trait: 'aucun dragon ne les ralentit, ne les gèle ni ne les bloque.' },
  balloon: { name: 'Ballons', trait: 'ils larguent des soldats en chemin.' },
  commodore: { name: 'Raiko', trait: 'il vole au-dessus de tout : frappe-le et ne le laisse pas passer !' },
};

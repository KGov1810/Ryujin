import { shardsFor } from '@ryujin/sim';
import type { Card, ChallengeId, Effort, EnemyKind, EventId, RuleId, ThreatId } from '@ryujin/sim';
import { formatChance } from './soul-offers.ts';

export const ruleTexts: Readonly<Record<RuleId, { name: string; effect: string }>> = {
  fog: { name: 'Brouillard', effect: 'Tes dragons ont 1 case de portée en moins.' },
  march: { name: 'Marche forcée', effect: 'Les ennemis avancent 20 % plus vite.' },
  pack: { name: 'Meute', effect: 'Les nuées sont 2 fois plus nombreuses.' },
  twin: { name: 'Deux entrées', effect: 'Les ennemis arrivent de deux côtés.' },
  famine: { name: 'Disette', effect: 'Tu commences avec 2 énergies de moins.' },
  fury: { name: 'Fureur', effect: 'Les pouvoirs coûtent 30 % de moins, mais les ennemis ont 20 % de vie en plus.' },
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
};

export const denText = {
  name: 'Tanière du Grand Veneur',
  advice: 'Toutes les 12 secondes, son filet immobilise un dragon : touche vite le dragon pour le libérer. S’il atteint le sanctuaire, tu perds.',
};

export const eventTexts: Readonly<Record<EventId, { name: string; effect: string; gain: string }>> = {
  wanderer: { name: 'Boss errant', effect: 'Le Grand Veneur arrive en dernière vague. Touche vite les dragons pris dans son filet.', gain: `${shardsFor(true)} éclats` },
  rain: { name: 'Pluie d’éclats', effect: 'Tu gagnes 2 fois plus d’éclats.', gain: 'éclats ×2' },
  spirits: { name: 'Nuit des âmes', effect: `Tu as ${formatChance('spirits')} de chances de gagner une âme, au lieu de ${formatChance()}.`, gain: `${formatChance('spirits')} de chances d’avoir une âme` },
  training: { name: 'Entraînement', effect: 'Toi et tes dragons gagnez 2 fois plus d’expérience.', gain: 'expérience ×2' },
};

export const highlandText = 'Rocher haut : portée +1.';
export const circleText = 'Cercle de pierres : dégâts +25 %.';

export const threatTexts: Readonly<Record<ThreatId, { name: string; advice: string }>> = {
  horde: { name: 'Horde', advice: 'Des nuées énormes\u00a0: touche-les en groupe.' },
  stampede: { name: 'Cavalcade', advice: 'Des coureurs très rapides\u00a0: ralentis-les et couvre un long bout de chemin.' },
  raid: { name: 'Raid aérien', advice: 'Surtout des planeurs\u00a0: place tes dragons sous leur ligne de vol.' },
  siege: { name: 'Siège', advice: 'Des ennemis très résistants\u00a0: concentre tes attaques au même endroit.' },
};

export const noticeOf = ({ den, threat }: Card): { name: string; advice: string } => (den ? denText : { name: `${threatTexts[threat].name} en forêt`, advice: threatTexts[threat].advice });

export const effortTexts: Readonly<Record<Effort, string>> = {
  easy: 'facile',
  fair: 'à ton niveau',
  hard: 'difficile',
  brutal: 'très difficile',
};

export const enemyTexts: Readonly<Partial<Record<EnemyKind, { name: string; trait: string }>>> = {
  glider: { name: 'Planeurs', trait: 'ils volent tout droit vers le sanctuaire.' },
  bearer: { name: 'Porte-boucliers', trait: 'moitié moins de dégâts, sauf les brûlures.' },
  healer: { name: 'Guérisseurs', trait: 'ils soignent les ennemis proches.' },
  colossus: { name: 'Colosse', trait: 'très résistant, il prend 5 vies s’il passe.' },
  huntsman: { name: 'Le Grand Veneur', trait: 'libère tes dragons de ses filets et ne le laisse pas passer !' },
};

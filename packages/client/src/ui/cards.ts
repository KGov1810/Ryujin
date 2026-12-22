import type { ChallengeId, EnemyKind, RuleId } from '@ryujin/sim';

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
};

export const highlandText = 'Rocher haut : portée +1.';
export const circleText = 'Cercle de pierres : dégâts +25 %.';

export const enemyNames: Readonly<Record<EnemyKind, string>> = {
  soldier: 'fantassins',
  swarm: 'nuées',
  runner: 'coureurs',
  glider: 'planeurs',
};

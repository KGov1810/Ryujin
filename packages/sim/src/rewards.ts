import type { Battle } from './battle.ts';
import { isChallengeWon } from './challenges.ts';
import { RAIN_SHARDS, TRAINING_EXPERIENCE } from './events.ts';
import { CHALLENGE_EXPERIENCE, ruleOf } from './modifiers.ts';
import { experienceFor, shardsFor, withBonus } from './progression.ts';
import { hasBoss } from './world.ts';
import type { Card } from './world.ts';

export interface Reward {
  experience: number;
  shards: number;
  challenge: boolean;
}

export function rewardFor(card: Card, challenge: boolean): Reward {
  const bonus = ruleOf(card.rule ?? undefined);
  return {
    experience: withBonus(experienceFor(card.difficulty, card.den), bonus.experience + (challenge ? CHALLENGE_EXPERIENCE : 0)) * (card.event === 'training' ? TRAINING_EXPERIENCE : 1),
    shards: withBonus(shardsFor(hasBoss(card)), bonus.shards) * (card.event === 'rain' ? RAIN_SHARDS : 1),
    challenge,
  };
}

export function rewardOf(card: Card, battle: Battle): Reward {
  return battle.status === 'won' ? rewardFor(card, isChallengeWon(battle, card.challenge)) : { experience: 0, shards: 0, challenge: false };
}

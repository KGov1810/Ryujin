import type { Battle } from './battle.ts';
import { isChallengeWon } from './challenges.ts';
import { CHALLENGE_EXPERIENCE, ruleOf } from './modifiers.ts';
import { experienceFor, shardsFor, withBonus } from './progression.ts';
import type { Card } from './world.ts';

export interface Reward {
  experience: number;
  shards: number;
  challenge: boolean;
}

export function rewardFor(card: Card, challenge: boolean): Reward {
  const bonus = ruleOf(card.rule ?? undefined);
  return {
    experience: withBonus(experienceFor(card.difficulty, card.den), bonus.experience + (challenge ? CHALLENGE_EXPERIENCE : 0)),
    shards: withBonus(shardsFor(card.den), bonus.shards),
    challenge,
  };
}

export function rewardOf(card: Card, battle: Battle): Reward {
  return battle.status === 'won' ? rewardFor(card, isChallengeWon(battle, card.challenge)) : { experience: 0, shards: 0, challenge: false };
}

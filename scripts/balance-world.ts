import { careful, casual, describeCard, growthOf, healthOf, levelOf, playPlan, skilled, spiral, usualCompany } from '../packages/sim/src/index.ts';
import type { Card, Strategy } from '../packages/sim/src/index.ts';

const LAST_DIFFICULTY = Number(process.argv[2] ?? 10);
const CARDS = 30;
const GAMES = 12;
const GAPS = [-6, -3, 0, 3, 6];

function cardsAt(difficulty: number): Card[] {
  const size = 6 * difficulty;
  const count = Math.min(CARDS, size);
  return Array.from({ length: count }, (_, i) => describeCard(spiral(3 * difficulty * (difficulty - 1) + Math.trunc((i * size) / count))));
}

function winRate(card: Card, rank: number, strategy: Strategy): number {
  const level = levelOf(card);
  const { team, ranks, fusions } = usualCompany(rank);
  let wins = 0;
  for (let seed = 1; seed <= GAMES; seed++) if (playPlan(level, seed, strategy(level, seed, team), true, ranks, fusions).status === 'won') wins += 1;
  return wins / GAMES;
}

const average = (values: readonly number[]): string => (values.length ? `${Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100)}%` : '-').padStart(4);
const groups = new Map<string, number[]>();

for (let difficulty = 1; difficulty <= LAST_DIFFICULTY; difficulty++) {
  const cards = cardsAt(difficulty);
  const rates = cards.map((card) => winRate(card, difficulty, skilled));
  cards.forEach((card, i) => {
    if (difficulty >= 5) for (const key of [card.threat, card.rule ?? 'no rule']) groups.set(key, [...(groups.get(key) ?? []), rates[i]!]);
  });
  const sorted = [...rates].sort((a, b) => a - b);
  console.log(`difficulty ${String(difficulty).padStart(2)}  health ${healthOf(difficulty)}%  same level: skilled ${average(rates)} (hardest ${average(sorted.slice(0, 1))}, easiest ${average(sorted.slice(-1))}), casual ${average(cards.map((card) => winRate(card, difficulty, casual)))}, careful ${average(cards.map((card) => winRate(card, difficulty, careful)))}`);
}
for (const [key, rates] of groups) console.log(key.padEnd(12), average(rates), `(${rates.length} cards)`);
const middle = 12;
console.log(`difficulty ${middle}, skilled player:`, GAPS.map((gap) => `level ${middle + gap} ${average(cardsAt(middle).map((card) => winRate(card, middle + gap, skilled)))}`).join(', '), `(x${(growthOf(middle) / 10_000).toFixed(2)} at level ${middle})`);

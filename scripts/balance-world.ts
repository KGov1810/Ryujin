import { casual, describeCard, hexDistance, levelOf, playPlan, SANCTUARY } from '../packages/sim/src/index.ts';
import type { Card, Hex } from '../packages/sim/src/index.ts';

const LAST_DIFFICULTY = Number(process.argv[2] ?? 10);
const CARDS = 30;
const GAMES = 20;

function ring(radius: number): Hex[] {
  const cells: Hex[] = [];
  for (let q = -radius; q <= radius; q++) for (let r = -radius; r <= radius; r++) if (hexDistance({ q, r }, SANCTUARY) === radius) cells.push({ q, r });
  return cells;
}

function winRate(card: Card, rank: number): number {
  const level = levelOf(card);
  const ranks = { okibi: rank, shizuku: rank, hibana: rank };
  let wins = 0;
  for (let seed = 1; seed <= GAMES; seed++) if (playPlan(level, seed, casual(level, seed), true, ranks).status === 'won') wins += 1;
  return wins / GAMES;
}

const average = (values: readonly number[]): string => (values.length ? `${Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100)}%` : '-').padStart(4);
const byRule = new Map<string, number[]>();

for (let difficulty = 1; difficulty <= LAST_DIFFICULTY; difficulty++) {
  const cells = ring(difficulty);
  const pace = Math.max(1, cells.length / CARDS);
  const cards = Array.from({ length: Math.min(CARDS, cells.length) }, (_, i) => describeCard(cells[Math.trunc(i * pace)]!));
  const rates = cards.map((card) => winRate(card, difficulty));
  cards.forEach((card, i) => {
    const flies = levelOf(card).waves.some((wave) => wave.groups.some(({ enemy }) => enemy === 'glider'));
    for (const key of [card.rule ?? 'none', flies ? 'gliders' : 'no gliders']) byRule.set(key, [...(byRule.get(key) ?? []), rates[i]!]);
  });
  const worst = Math.min(...rates);
  console.log(`difficulty ${String(difficulty).padStart(2)}  wins ${average(rates)}  hardest card ${average([worst])}  easiest ${average([Math.max(...rates)])}`);
}
for (const [key, rates] of byRule) console.log(key.padEnd(12), average(rates), `(${rates.length} cards)`);

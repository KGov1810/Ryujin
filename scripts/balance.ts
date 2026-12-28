import { careful, casual, forestEdge, idle, playPlan, scattered } from '../packages/sim/src/index.ts';
import type { Strategy } from '../packages/sim/src/index.ts';

const GAMES = 1000;
const bots: [string, Strategy, boolean][] = [
  ['no dragon', idle, false],
  ['random', scattered, false],
  ['random + powers', scattered, true],
  ['casual + powers', casual, true],
  ['careful', careful, false],
  ['careful + powers', careful, true],
];

for (const [name, strategy, usePowers] of bots) {
  const battles = Array.from({ length: GAMES }, (_, i) => playPlan(forestEdge, i + 1, strategy(forestEdge, i + 1), usePowers));
  const wins = battles.filter((b) => b.status === 'won');
  const lives = wins.map((b) => b.lives).sort((a, b) => a - b);
  const energy = battles.map((b) => b.energy[0]!).sort((a, b) => a - b);
  const seconds = battles.map((b) => b.tick / 20).sort((a, b) => a - b);
  const lostAt = battles.filter((b) => b.status === 'lost').map((b) => b.wave);
  console.log(
    name.padEnd(18),
    `wins ${((wins.length / GAMES) * 100).toFixed(1)}%`.padEnd(14),
    `median lives ${lives[lives.length >> 1] ?? '-'}`.padEnd(18),
    `unused energy ${energy[energy.length >> 1]}`.padEnd(20),
    `median duration ${seconds[seconds.length >> 1]}s`.padEnd(24),
    `lost at wave ${lostAt.length ? (lostAt.reduce((a, b) => a + b, 0) / lostAt.length).toFixed(1) : '-'}`,
  );
}

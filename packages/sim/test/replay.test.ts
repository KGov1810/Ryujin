import { describe, expect, it } from 'vitest';
import { canPlace, careful, createBattle, forestEdge, MAX_TICKS, parseRecording, playPlan, replay, starterRanks, step } from '../src/index.ts';
import type { Command, Ranks, Recording } from '../src/index.ts';

function record(seed: number, ranks: Ranks): { recording: Recording; fingerprint: number; status: string } {
  const battle = createBattle(forestEdge, seed, ranks);
  const recording: Recording = [];
  const waiting = careful(forestEdge, seed);
  while (battle.status === 'running') {
    const next = waiting[0];
    const commands: Command[] = next && canPlace(battle, next.dragon, next.hex) === 'ok' ? [{ type: 'place', ...waiting.shift()! }] : [];
    if (waiting.length === 0 && battle.tick % 97 === 0) commands.push({ type: 'power', dragon: 'hibana' });
    for (const command of commands) recording.push({ tick: battle.tick, command });
    step(battle, commands);
  }
  return { recording, fingerprint: battle.fingerprint, status: battle.status };
}

describe('replay', () => {
  it('ends exactly like the recorded battle', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const ranks = { okibi: seed * 3, shizuku: 1, hibana: 60 };
      const { recording, fingerprint, status } = record(seed, ranks);
      const battle = replay(forestEdge, seed, ranks, recording);
      expect([battle.fingerprint, battle.status]).toEqual([fingerprint, status]);
    }
  });

  it('gives another result when the ranks are not the real ones', () => {
    const { recording, fingerprint } = record(7, { okibi: 60, shizuku: 60, hibana: 60 });
    expect(replay(forestEdge, 7, starterRanks, recording).fingerprint).not.toBe(fingerprint);
  });

  it('loses without any command', () => {
    expect(replay(forestEdge, 1, starterRanks, []).status).toBe('lost');
  });

  it('ignores commands the rules refuse', () => {
    const cheat: Recording = [{ tick: 0, command: { type: 'power', dragon: 'hibana' } }, { tick: 0, command: { type: 'place', dragon: 'okibi', hex: { q: 99, r: 99 } } }];
    expect(replay(forestEdge, 1, starterRanks, cheat).fingerprint).toBe(replay(forestEdge, 1, starterRanks, []).fingerprint);
  });
});

describe('parsing a recording', () => {
  const place = { tick: 3, command: { type: 'place', dragon: 'okibi', hex: { q: 1, r: 2 } } };
  const power = { tick: 9, command: { type: 'power', dragon: 'okibi' } };

  it('accepts what the game records', () => {
    expect(parseRecording([place, power])).toEqual([place, power]);
    expect(parseRecording(record(1, {}).recording)).not.toBeNull();
  });

  it('drops unknown fields', () => {
    expect(parseRecording([{ ...power, extra: 1, command: { ...power.command, damage: 9999 } }])).toEqual([power]);
  });

  it.each([
    ['something else than a list', { length: 0 }],
    ['an unknown command', [{ tick: 1, command: { type: 'win', dragon: 'okibi' } }]],
    ['an unknown dragon', [{ tick: 1, command: { type: 'power', dragon: 'constructor' } }]],
    ['a placement without a cell', [{ tick: 1, command: { type: 'place', dragon: 'okibi' } }]],
    ['a fractional cell', [{ tick: 1, command: { type: 'place', dragon: 'okibi', hex: { q: 0.5, r: 1 } } }]],
    ['a negative tick', [{ tick: -1, command: power.command }]],
    ['ticks going back in time', [power, place]],
    ['a tick after the longest battle', [{ tick: MAX_TICKS + 1, command: power.command }]],
    ['too many commands', Array.from({ length: 2001 }, () => power)],
    ['an empty entry', [null]],
  ])('refuses %s', (_, value) => {
    expect(parseRecording(value)).toBeNull();
  });
});

describe('ranks in battle', () => {
  it('changes nothing at the first rank', () => {
    const plan = careful(forestEdge, 1);
    expect(playPlan(forestEdge, 1, plan, true, { okibi: 1, shizuku: 1, hibana: 1 }).fingerprint).toBe(playPlan(forestEdge, 1, plan, true).fingerprint);
  });

  it('makes a battle easier at higher ranks', () => {
    const plan = careful(forestEdge, 1);
    const wins = (rank: number) => Array.from({ length: 30 }, (_, i) => playPlan(forestEdge, i + 1, plan, false, { okibi: rank, shizuku: rank, hibana: rank })).filter((b) => b.status === 'won').length;
    expect(wins(1)).toBe(0);
    expect(wins(20)).toBeGreaterThan(20);
  });
});

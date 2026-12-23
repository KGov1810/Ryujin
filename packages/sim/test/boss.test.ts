import { describe, expect, it } from 'vitest';
import { canUnleash, challengeState, createBattle, enemies, forestEdge, fromOffset, HOLD_FOR_CHALLENGE, NET, parseRecording, recordPlan, replay, skilled, starterRanks, step } from '../src/index.ts';
import type { Battle, BattleEvent, DragonId, Hex, Level } from '../src/index.ts';

const lair: Level = { ...forestEdge, startEnergy: 99, waves: [{ delay: 1, health: 100_000, groups: [{ enemy: 'huntsman', count: 1, every: 1 }] }] };
const near = fromOffset(0, 1);
const far = fromOffset(6, 9);

function huntOf(places: [DragonId, Hex][], level = lair): Battle {
  const battle = createBattle(level, 1);
  for (const [dragon, hex] of places) step(battle, [{ type: 'place', dragon, hex }]);
  return battle;
}

function untilNet(battle: Battle): Extract<BattleEvent, { type: 'net' }> {
  for (let i = 0; i < 2 * NET.every; i++) {
    const net = step(battle, []).find((event) => event.type === 'net');
    if (net) return net;
  }
  throw new Error('No net');
}

const heldOf = (battle: Battle, dragon: DragonId): number => battle.dragons.find((d) => d.id === dragon)!.held;

describe('the great huntsman', () => {
  it('throws his first net twelve seconds after he arrives, then every twelve seconds', () => {
    const battle = huntOf([['okibi', near]]);
    while (battle.enemies.length === 0) step(battle, []);
    const arrival = battle.tick;
    untilNet(battle);
    expect(battle.tick - arrival).toBe(NET.every);
    untilNet(battle);
    expect(battle.tick - arrival).toBe(2 * NET.every);
  });

  it('catches the closest dragon', () => {
    const battle = huntOf([['okibi', far], ['shizuku', near]]);
    expect(untilNet(battle).dragon).toBe('shizuku');
    expect(heldOf(battle, 'okibi')).toBe(0);
  });

  it('catches another dragon when the closest one is already held', () => {
    const battle = huntOf([['okibi', far], ['shizuku', near]]);
    untilNet(battle);
    battle.dragons.find((d) => d.id === 'shizuku')!.held = 10 * NET.every;
    expect(untilNet(battle).dragon).toBe('okibi');
  });

  it('stops a held dragon from attacking and from using its power, for five seconds', () => {
    const battle = huntOf([['hibana', near]]);
    untilNet(battle);
    expect(canUnleash(battle, 'hibana')).toBe('held');
    let ticks = 0;
    while (heldOf(battle, 'hibana') > 0) {
      expect(step(battle, []).some((event) => event.type === 'attack')).toBe(false);
      ticks += 1;
    }
    expect(ticks).toBe(NET.hold);
    expect(canUnleash(battle, 'hibana')).not.toBe('held');
  });

  it('loses his catch at once when the player frees the dragon', () => {
    const battle = huntOf([['hibana', near]]);
    untilNet(battle);
    step(battle, [{ type: 'free', dragon: 'hibana' }]);
    expect(heldOf(battle, 'hibana')).toBe(0);
    expect(battle.stats.freed).toBe(1);
    step(battle, [{ type: 'free', dragon: 'hibana' }]);
    expect(battle.stats.freed).toBe(1);
  });

  it('takes the sanctuary when he reaches it', () => {
    const battle = huntOf([]);
    while (battle.status === 'running') step(battle, []);
    expect(battle.status).toBe('lost');
    expect(battle.stats.leaks.huntsman).toBe(1);
    expect(enemies.huntsman.damage).toBe(lair.lives);
  });

  it('gives a different fingerprint when a dragon is freed', () => {
    const [left, right] = [huntOf([['hibana', near]]), huntOf([['hibana', near]])];
    untilNet(left);
    untilNet(right);
    step(left, []);
    step(right, [{ type: 'free', dragon: 'hibana' }]);
    expect(left.fingerprint).not.toBe(right.fingerprint);
  });
});

describe('the challenge of a den', () => {
  it('is failed as soon as a dragon stays held more than two seconds', () => {
    const battle = huntOf([['hibana', near]]);
    untilNet(battle);
    for (let i = 0; i < HOLD_FOR_CHALLENGE; i++) step(battle, []);
    expect(challengeState(battle, 'untangled')).toBe('open');
    step(battle, []);
    expect(challengeState(battle, 'untangled')).toBe('failed');
  });

  it('is won with the battle when every dragon was freed in time', () => {
    const level: Level = { ...lair, waves: [{ delay: 1, health: 100, groups: [{ enemy: 'huntsman', count: 1, every: 1 }] }] };
    const { battle } = recordPlan(level, 3, skilled(level, 3), { powers: true });
    expect(battle.status).toBe('won');
    expect(battle.stats.freed).toBeGreaterThan(0);
    expect(challengeState(battle, 'untangled')).toBe('met');
  });
});

describe('recordings of a hunt', () => {
  it('replay exactly like the original', () => {
    const { battle, recording } = recordPlan(lair, 5, skilled(lair, 5), { powers: true });
    expect(recording.some(({ command }) => command.type === 'free')).toBe(true);
    const received = parseRecording(JSON.parse(JSON.stringify(recording)))!;
    expect(replay(lair, 5, starterRanks, received).fingerprint).toBe(battle.fingerprint);
  });

  it('are refused when they free something that is not a dragon', () => {
    expect(parseRecording([{ tick: 1, command: { type: 'free', dragon: 'huntsman' } }])).toBeNull();
    expect(parseRecording([{ tick: 1, command: { type: 'free' } }])).toBeNull();
  });
});

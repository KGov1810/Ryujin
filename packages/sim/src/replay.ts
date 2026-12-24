import { createBattle, MAX_TICKS, step } from './battle.ts';
import type { Battle, Command, Ranks } from './battle.ts';
import { dragonIds } from './dragons.ts';
import type { DragonId } from './dragons.ts';
import type { Fusions } from './gacha.ts';
import type { Hex } from './hex.ts';
import type { Level } from './levels.ts';
import type { Souls } from './souls.ts';

const MAX_COMMANDS = 2000;

export type Recording = { tick: number; command: Command }[];

export function replay(level: Level, seed: number, ranks: Ranks, recording: Recording, fusions: Fusions = {}, souls: Souls = {}): Battle {
  const battle = createBattle(level, seed, ranks, fusions, souls);
  let next = 0;
  while (battle.status === 'running' && battle.tick < MAX_TICKS) {
    const commands: Command[] = [];
    while (recording[next]?.tick === battle.tick) commands.push(recording[next++]!.command);
    step(battle, commands);
  }
  return battle;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isDragonId(value: unknown): value is DragonId {
  return dragonIds.some((id) => id === value);
}

export function parseHex(value: unknown): Hex | null {
  if (!isRecord(value)) return null;
  const { q, r } = value;
  return Number.isSafeInteger(q) && Number.isSafeInteger(r) ? { q: q as number, r: r as number } : null;
}

function parseCommand(value: unknown): Command | null {
  if (!isRecord(value)) return null;
  if (value['type'] === 'call') return { type: 'call' };
  if (!isDragonId(value['dragon'])) return null;
  const { type, dragon } = value;
  if (type === 'retreat' || type === 'power' || type === 'free') return { type, dragon };
  const hex = parseHex(value['hex']);
  return type === 'place' && hex ? { type, dragon, hex } : null;
}

export function parseRecording(value: unknown): Recording | null {
  if (!Array.isArray(value) || value.length > MAX_COMMANDS) return null;
  const recording: Recording = [];
  let previous = 0;
  for (const entry of value as unknown[]) {
    if (!isRecord(entry)) return null;
    const tick = entry['tick'];
    const command = parseCommand(entry['command']);
    if (!command || !Number.isSafeInteger(tick) || (tick as number) < previous || (tick as number) > MAX_TICKS) return null;
    previous = tick as number;
    recording.push({ tick: previous, command });
  }
  return recording;
}

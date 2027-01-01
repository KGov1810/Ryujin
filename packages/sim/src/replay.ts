import { createBattle, MAX_TICKS, step } from './battle.ts';
import type { Battle, Command } from './battle.ts';
import { dragonIds } from './dragons.ts';
import type { DragonId } from './dragons.ts';
import type { Fighter, Roster } from './fighters.ts';
import type { Hex } from './hex.ts';
import type { Level } from './levels.ts';
import type { SoulId } from './souls.ts';

export const MAX_COMMANDS = 2000;
const PLENTY = 1000;
const TOUGH = 1_000_000_000;

export type Recording = { tick: number; command: Command }[];
export type Witness = { lives: number; felled: Roster<number> }[];

function run(battle: Battle, recording: Recording, ticks = MAX_TICKS, prepare?: (battle: Battle) => void): Battle {
  let next = 0;
  while (battle.status === 'running' && battle.tick < ticks) {
    const commands: Command[] = [];
    while (recording[next]?.tick === battle.tick) commands.push(recording[next++]!.command);
    prepare?.(battle);
    step(battle, commands);
  }
  return battle;
}

export function replay(level: Level, seed: number, ranks: Roster<number>, recording: Recording, fusions: Roster<number> = {}, souls: Roster<SoulId> = {}): Battle {
  return run(createBattle(level, seed, ranks, fusions, souls), recording);
}

export function witnessOf({ level, ranks, fusions, souls, tick }: Battle, seed: number, recording: Recording): Witness {
  const witness: Witness = [];
  run(createBattle(level, seed, ranks, fusions, souls), recording, tick, ({ lives, dragons }) => {
    witness.push({ lives, felled: Object.fromEntries(dragons.map(({ id, felled }) => [id, felled])) });
  });
  return witness;
}

function toughen(battle: Battle, { lives, felled }: Witness[number]): void {
  battle.energy = battle.energy.map(() => PLENTY);
  battle.lives = lives + PLENTY;
  for (const enemy of battle.enemies) enemy.health = enemy.maxHealth = TOUGH;
  for (const placed of battle.dragons) placed.felled = felled[placed.id] ?? 0;
}

export function rehearse(fought: Battle, seed: number, recording: Recording, souls: Roster<SoulId>, luck = seed, witness = witnessOf(fought, seed, recording)): Battle {
  const { level, ranks, fusions, tick } = fought;
  return run(createBattle({ ...level, lives: level.lives + PLENTY }, luck, ranks, fusions, souls), recording, tick, (battle) => toughen(battle, witness[battle.tick]!));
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

export function parseCommand(value: unknown, isKnown: (dragon: unknown) => dragon is Fighter): Command | null {
  if (!isRecord(value)) return null;
  if (value['type'] === 'call') return { type: 'call' };
  const { type, dragon } = value;
  if (!isKnown(dragon)) return null;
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
    const command = parseCommand(entry['command'], isDragonId);
    if (!command || !Number.isSafeInteger(tick) || (tick as number) < previous || (tick as number) > MAX_TICKS) return null;
    previous = tick as number;
    recording.push({ tick: previous, command });
  }
  return recording;
}

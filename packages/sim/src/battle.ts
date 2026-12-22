import { dragons } from './dragons.ts';
import type { DragonDefinition, DragonId } from './dragons.ts';
import { enemies } from './enemies.ts';
import type { EnemyKind } from './enemies.ts';
import { EMPTY_FINGERPRINT, mix } from './fingerprint.ts';
import { hexKey, sameHex, squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Hex, Point } from './hex.ts';
import { buildableCells } from './levels.ts';
import type { Level } from './levels.ts';
import { createRandom } from './random.ts';

export const TICKS_PER_SECOND = 20;
export const CELL_LENGTH = 1000;

const FIRST_ATTACK_DELAY = 10;
const SPAWN_JITTER = 5;

export type Command = { type: 'place'; dragon: DragonId; hex: Hex } | { type: 'retreat'; dragon: DragonId };

export type PlacementCheck = 'ok' | 'blocked' | 'energy' | 'placed';

export type BattleStatus = 'running' | 'won' | 'lost';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  health: number;
  maxHealth: number;
  progress: number;
  burnTicks: number;
  burnDamage: number;
  slowTicks: number;
  slowPercent: number;
}

export interface PlacedDragon {
  id: DragonId;
  hex: Hex;
  cooldown: number;
}

export type BattleEvent =
  | { type: 'wave'; wave: number }
  | { type: 'attack'; dragon: DragonId; targets: number[]; at: Point[] }
  | { type: 'death'; enemy: number; kind: EnemyKind; at: Point; energy: number }
  | { type: 'leak'; enemy: number }
  | { type: 'end'; status: BattleStatus };

interface Spawn {
  tick: number;
  wave: number;
  kind: EnemyKind;
  health: number;
}

export interface Battle {
  level: Level;
  tick: number;
  wave: number;
  lives: number;
  energy: number;
  status: BattleStatus;
  enemies: Enemy[];
  dragons: PlacedDragon[];
  kills: Record<EnemyKind, number>;
  spawns: Spawn[];
  spawned: number;
  buildable: Set<string>;
  fingerprint: number;
}

function scheduleSpawns(level: Level, seed: number): Spawn[] {
  const random = createRandom(seed);
  const spawns: Spawn[] = [];
  let start = 0;
  level.waves.forEach((wave, index) => {
    start += wave.delay;
    let end = start;
    for (const group of wave.groups) {
      for (let i = 0; i < group.count; i++) {
        const tick = start + i * group.every + random.below(SPAWN_JITTER);
        const health = Math.trunc((enemies[group.enemy].health * (wave.health ?? 100)) / 100);
        spawns.push({ tick, wave: index + 1, kind: group.enemy, health });
        end = Math.max(end, tick);
      }
    }
    start = end;
  });
  return spawns.map((spawn, order) => ({ spawn, order })).sort((a, b) => a.spawn.tick - b.spawn.tick || a.order - b.order).map(({ spawn }) => spawn);
}

export function createBattle(level: Level, seed: number): Battle {
  return {
    level,
    tick: 0,
    wave: 0,
    lives: level.lives,
    energy: level.startEnergy,
    status: 'running',
    enemies: [],
    dragons: [],
    kills: { soldier: 0, swarm: 0, runner: 0 },
    spawns: scheduleSpawns(level, seed),
    spawned: 0,
    buildable: new Set(buildableCells(level).map(hexKey)),
    fingerprint: mix(EMPTY_FINGERPRINT, seed),
  };
}

export function enemyPosition(level: Level, progress: number): Point {
  const last = level.path.length - 1;
  const index = Math.min(Math.trunc(progress / CELL_LENGTH), last);
  const from = toPlane(level.path[index]!);
  const to = toPlane(level.path[Math.min(index + 1, last)]!);
  const part = progress - index * CELL_LENGTH;
  return {
    x: from.x + Math.trunc(((to.x - from.x) * part) / CELL_LENGTH),
    z: from.z + Math.trunc(((to.z - from.z) * part) / CELL_LENGTH),
  };
}

export function canPlace(battle: Battle, dragon: DragonId, hex: Hex): PlacementCheck {
  if (battle.dragons.some((d) => d.id === dragon)) return 'placed';
  if (!battle.buildable.has(hexKey(hex)) || battle.dragons.some((d) => sameHex(d.hex, hex))) return 'blocked';
  return battle.energy < dragons[dragon].cost ? 'energy' : 'ok';
}

export function refundOf(dragon: DragonId): number {
  return Math.trunc(dragons[dragon].cost / 2);
}

function applyCommand(battle: Battle, command: Command): void {
  if (command.type === 'place') {
    if (canPlace(battle, command.dragon, command.hex) !== 'ok') return;
    battle.energy -= dragons[command.dragon].cost;
    battle.dragons.push({ id: command.dragon, hex: command.hex, cooldown: FIRST_ATTACK_DELAY });
    battle.fingerprint = mix(mix(battle.fingerprint, command.hex.q), command.hex.r);
    return;
  }
  const index = battle.dragons.findIndex((d) => d.id === command.dragon);
  if (index < 0) return;
  battle.dragons.splice(index, 1);
  battle.energy += refundOf(command.dragon);
  battle.fingerprint = mix(battle.fingerprint, index);
}

function spawnDue(battle: Battle, events: BattleEvent[]): void {
  let next = battle.spawns[battle.spawned];
  while (next && next.tick <= battle.tick) {
    if (next.wave > battle.wave) {
      battle.wave = next.wave;
      events.push({ type: 'wave', wave: next.wave });
    }
    battle.spawned += 1;
    battle.enemies.push({
      id: battle.spawned,
      kind: next.kind,
      health: next.health,
      maxHealth: next.health,
      progress: 0,
      burnTicks: 0,
      burnDamage: 0,
      slowTicks: 0,
      slowPercent: 0,
    });
    next = battle.spawns[battle.spawned];
  }
}

function moveEnemies(battle: Battle, events: BattleEvent[]): void {
  const goal = (battle.level.path.length - 1) * CELL_LENGTH;
  for (const enemy of battle.enemies) {
    const { speed, damage } = enemies[enemy.kind];
    enemy.progress += enemy.slowTicks > 0 ? Math.trunc((speed * (100 - enemy.slowPercent)) / 100) : speed;
    if (enemy.slowTicks > 0) enemy.slowTicks -= 1;
    if (enemy.burnTicks > 0) {
      enemy.burnTicks -= 1;
      enemy.health -= enemy.burnDamage;
    }
    if (enemy.health > 0 && enemy.progress >= goal) {
      battle.lives = Math.max(0, battle.lives - damage);
      events.push({ type: 'leak', enemy: enemy.id });
    }
  }
  battle.enemies = battle.enemies.filter((e) => e.health <= 0 || e.progress < goal);
}

function insideCone(origin: Point, aim: Point, point: Point): boolean {
  const ax = aim.x - origin.x;
  const az = aim.z - origin.z;
  const px = point.x - origin.x;
  const pz = point.z - origin.z;
  const dot = ax * px + az * pz;
  return dot > 0 && 4 * dot * dot >= 3 * (ax * ax + az * az) * (px * px + pz * pz);
}

function selectTargets(dragon: DragonDefinition, origin: Point, candidates: { enemy: Enemy; at: Point }[]) {
  const reach = squaredReach(dragon.range);
  const inRange = candidates.filter(({ enemy, at }) => enemy.health > 0 && squaredDistance(origin, at) <= reach);
  const first = inRange.reduce<(typeof inRange)[number] | undefined>((best, c) => (!best || c.enemy.progress > best.enemy.progress ? c : best), undefined);
  if (!first) return [];
  if (dragon.cone) return [first, ...inRange.filter((c) => c !== first && insideCone(origin, first.at, c.at))];
  if (dragon.bounce) {
    const jump = squaredReach(dragon.bounce);
    const second = candidates
      .filter((c) => c !== first && c.enemy.health > 0 && squaredDistance(first.at, c.at) <= jump)
      .reduce<(typeof candidates)[number] | undefined>((best, c) => (!best || squaredDistance(first.at, c.at) < squaredDistance(first.at, best.at) ? c : best), undefined);
    return second ? [first, second] : [first];
  }
  return [first];
}

function attack(battle: Battle, events: BattleEvent[]): void {
  const candidates = battle.enemies.map((enemy) => ({ enemy, at: enemyPosition(battle.level, enemy.progress) }));
  for (const placed of battle.dragons) {
    if (placed.cooldown > 0) {
      placed.cooldown -= 1;
      continue;
    }
    const dragon = dragons[placed.id];
    const targets = selectTargets(dragon, toPlane(placed.hex), candidates);
    if (targets.length === 0) continue;
    placed.cooldown = dragon.cooldown;
    for (const { enemy } of targets) {
      enemy.health -= dragon.damage;
      if (dragon.burn) {
        enemy.burnTicks = dragon.burn.ticks;
        enemy.burnDamage = dragon.burn.damage;
      }
      if (dragon.slow) {
        enemy.slowTicks = dragon.slow.ticks;
        enemy.slowPercent = dragon.slow.percent;
      }
    }
    events.push({ type: 'attack', dragon: placed.id, targets: targets.map((t) => t.enemy.id), at: targets.map((t) => t.at) });
  }
}

function collectDefeated(battle: Battle, events: BattleEvent[]): void {
  for (const enemy of battle.enemies) {
    if (enemy.health > 0) continue;
    const definition = enemies[enemy.kind];
    battle.kills[enemy.kind] += 1;
    const energy = battle.kills[enemy.kind] % definition.killsPerEnergy === 0 ? definition.energy : 0;
    battle.energy += energy;
    events.push({ type: 'death', enemy: enemy.id, kind: enemy.kind, at: enemyPosition(battle.level, enemy.progress), energy });
  }
  battle.enemies = battle.enemies.filter((e) => e.health > 0);
}

function updateStatus(battle: Battle, events: BattleEvent[]): void {
  if (battle.lives === 0) battle.status = 'lost';
  else if (battle.spawned === battle.spawns.length && battle.enemies.length === 0) battle.status = 'won';
  if (battle.status !== 'running') events.push({ type: 'end', status: battle.status });
}

function updateFingerprint(battle: Battle): void {
  let fingerprint = mix(mix(battle.fingerprint, battle.lives), battle.energy);
  for (const enemy of battle.enemies) fingerprint = mix(mix(fingerprint, enemy.progress), enemy.health);
  battle.fingerprint = fingerprint;
}

export function step(battle: Battle, commands: readonly Command[]): BattleEvent[] {
  const events: BattleEvent[] = [];
  if (battle.status !== 'running') return events;
  for (const command of commands) applyCommand(battle, command);
  battle.tick += 1;
  spawnDue(battle, events);
  moveEnemies(battle, events);
  attack(battle, events);
  collectDefeated(battle, events);
  updateStatus(battle, events);
  updateFingerprint(battle);
  return events;
}

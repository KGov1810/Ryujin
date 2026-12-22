import { dragonIds, dragons } from './dragons.ts';
import type { Burn, DragonDefinition, DragonId, Slow } from './dragons.ts';
import { enemies } from './enemies.ts';
import type { EnemyKind } from './enemies.ts';
import { EMPTY_FINGERPRINT, mix } from './fingerprint.ts';
import { hexKey, sameHex, squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Hex, Point } from './hex.ts';
import { buildableCells } from './levels.ts';
import type { Level } from './levels.ts';
import { strengthen } from './progression.ts';
import { createRandom } from './random.ts';

export const TICKS_PER_SECOND = 20;
export const CELL_LENGTH = 1000;
export const MAX_TICKS = TICKS_PER_SECOND * 60 * 15;

const FIRST_ATTACK_DELAY = 10;
const SPAWN_JITTER = 5;

export type Ranks = Partial<Record<DragonId, number>>;

export type Command = { type: 'place'; dragon: DragonId; hex: Hex } | { type: 'retreat' | 'power'; dragon: DragonId };

export type PlacementCheck = 'ok' | 'blocked' | 'energy' | 'placed';

export type PowerCheck = 'ok' | 'absent' | 'recharging' | 'energy' | 'empty';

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
  | { type: 'attack' | 'power'; dragon: DragonId; targets: number[]; at: Point[] }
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
  ranks: Ranks;
  tick: number;
  wave: number;
  lives: number;
  energy: number;
  status: BattleStatus;
  enemies: Enemy[];
  dragons: PlacedDragon[];
  recharge: Record<DragonId, number>;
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

export function createBattle(level: Level, seed: number, ranks: Ranks = {}): Battle {
  return {
    level,
    ranks,
    tick: 0,
    wave: 0,
    lives: level.lives,
    energy: level.startEnergy,
    status: 'running',
    enemies: [],
    dragons: [],
    recharge: Object.fromEntries(dragonIds.map((id) => [id, 0])) as Record<DragonId, number>,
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

interface Candidate {
  enemy: Enemy;
  at: Point;
}

function livingEnemies(battle: Battle): Candidate[] {
  return battle.enemies.filter((enemy) => enemy.health > 0).map((enemy) => ({ enemy, at: enemyPosition(battle.level, enemy.progress) }));
}

function powerTargets(battle: Battle, placed: PlacedDragon): Candidate[] {
  const { range, strikes } = dragons[placed.id].power;
  const origin = toPlane(placed.hex);
  const reach = range === undefined ? Infinity : squaredReach(range);
  const inReach = livingEnemies(battle).filter(({ at }) => squaredDistance(origin, at) <= reach);
  return inReach.sort((a, b) => b.enemy.progress - a.enemy.progress || a.enemy.id - b.enemy.id).slice(0, strikes);
}

export function countPowerTargets(battle: Battle, dragon: DragonId): number {
  const placed = battle.dragons.find((d) => d.id === dragon);
  return placed ? powerTargets(battle, placed).length : 0;
}

export function canUnleash(battle: Battle, dragon: DragonId): PowerCheck {
  if (!battle.dragons.some((d) => d.id === dragon)) return 'absent';
  if (battle.recharge[dragon] > 0) return 'recharging';
  if (battle.energy < dragons[dragon].power.cost) return 'energy';
  return countPowerTargets(battle, dragon) > 0 ? 'ok' : 'empty';
}

function damageOf(battle: Battle, dragon: DragonId, damage: number): number {
  return strengthen(damage, battle.ranks[dragon] ?? 1);
}

function wound(enemy: Enemy, damage: number, burn: Burn | undefined, slow: Slow | undefined): void {
  enemy.health -= damage;
  if (burn && (enemy.burnTicks === 0 || burn.damage >= enemy.burnDamage)) {
    enemy.burnTicks = burn.ticks;
    enemy.burnDamage = burn.damage;
  }
  if (slow && (enemy.slowTicks === 0 || slow.percent >= enemy.slowPercent)) {
    enemy.slowTicks = slow.ticks;
    enemy.slowPercent = slow.percent;
  }
}

function place(battle: Battle, dragon: DragonId, hex: Hex): void {
  if (canPlace(battle, dragon, hex) !== 'ok') return;
  battle.energy -= dragons[dragon].cost;
  battle.dragons.push({ id: dragon, hex, cooldown: FIRST_ATTACK_DELAY });
  battle.fingerprint = mix(mix(battle.fingerprint, hex.q), hex.r);
}

function retreat(battle: Battle, dragon: DragonId): void {
  const index = battle.dragons.findIndex((d) => d.id === dragon);
  if (index < 0) return;
  battle.dragons.splice(index, 1);
  battle.energy += refundOf(dragon);
  battle.fingerprint = mix(battle.fingerprint, index);
}

function unleash(battle: Battle, dragon: DragonId, events: BattleEvent[]): void {
  if (canUnleash(battle, dragon) !== 'ok') return;
  const { cost, recharge, damage, burn, slow } = dragons[dragon].power;
  const targets = powerTargets(battle, battle.dragons.find((d) => d.id === dragon)!);
  battle.energy -= cost;
  battle.recharge[dragon] = recharge;
  for (const { enemy } of targets) wound(enemy, damageOf(battle, dragon, damage), burn, slow);
  battle.fingerprint = mix(battle.fingerprint, targets.length);
  events.push({ type: 'power', dragon, targets: targets.map((t) => t.enemy.id), at: targets.map((t) => t.at) });
}

function applyCommand(battle: Battle, command: Command, events: BattleEvent[]): void {
  if (command.type === 'place') place(battle, command.dragon, command.hex);
  if (command.type === 'retreat') retreat(battle, command.dragon);
  if (command.type === 'power') unleash(battle, command.dragon, events);
}

function rechargePowers(battle: Battle): void {
  for (const id of dragonIds) if (battle.recharge[id] > 0) battle.recharge[id] -= 1;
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

function selectTargets(dragon: DragonDefinition, origin: Point, candidates: Candidate[]): Candidate[] {
  const reach = squaredReach(dragon.range);
  const inRange = candidates.filter(({ enemy, at }) => enemy.health > 0 && squaredDistance(origin, at) <= reach);
  const first = inRange.reduce<Candidate | undefined>((best, c) => (!best || c.enemy.progress > best.enemy.progress ? c : best), undefined);
  if (!first) return [];
  if (dragon.cone) return [first, ...inRange.filter((c) => c !== first && insideCone(origin, first.at, c.at))];
  if (dragon.bounce) {
    const jump = squaredReach(dragon.bounce);
    const second = candidates
      .filter((c) => c !== first && c.enemy.health > 0 && squaredDistance(first.at, c.at) <= jump)
      .reduce<Candidate | undefined>((best, c) => (!best || squaredDistance(first.at, c.at) < squaredDistance(first.at, best.at) ? c : best), undefined);
    return second ? [first, second] : [first];
  }
  return [first];
}

function attack(battle: Battle, events: BattleEvent[]): void {
  const candidates = livingEnemies(battle);
  for (const placed of battle.dragons) {
    if (placed.cooldown > 0) {
      placed.cooldown -= 1;
      continue;
    }
    const dragon = dragons[placed.id];
    const targets = selectTargets(dragon, toPlane(placed.hex), candidates);
    if (targets.length === 0) continue;
    placed.cooldown = dragon.cooldown;
    for (const { enemy } of targets) wound(enemy, damageOf(battle, placed.id, dragon.damage), dragon.burn, dragon.slow);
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
  for (const command of commands) applyCommand(battle, command, events);
  battle.tick += 1;
  rechargePowers(battle);
  spawnDue(battle, events);
  moveEnemies(battle, events);
  attack(battle, events);
  collectDefeated(battle, events);
  updateStatus(battle, events);
  updateFingerprint(battle);
  return events;
}

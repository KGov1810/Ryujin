import { dragonIds, dragons } from './dragons.ts';
import type { Burn, DragonDefinition, DragonId, Slow } from './dragons.ts';
import { enemies, NET } from './enemies.ts';
import type { EnemyKind } from './enemies.ts';
import { EMPTY_FINGERPRINT, mix } from './fingerprint.ts';
import { hexDistance, hexKey, sameHex, squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Hex, Point } from './hex.ts';
import { buildableCells } from './levels.ts';
import type { Level } from './levels.ts';
import { ruleOf } from './modifiers.ts';
import { strengthen } from './progression.ts';
import { createRandom } from './random.ts';

export const TICKS_PER_SECOND = 20;
export const CELL_LENGTH = 1000;
export const HEALTH_UNIT = 100;
export const MAX_TICKS = TICKS_PER_SECOND * 60 * 15;

const FIRST_ATTACK_DELAY = 10;
const SPAWN_JITTER = 5;
const CIRCLE_DAMAGE = 125;

export type Ranks = Partial<Record<DragonId, number>>;

export type Command = { type: 'place'; dragon: DragonId; hex: Hex } | { type: 'retreat' | 'power' | 'free'; dragon: DragonId } | { type: 'call' };

export type Route = 'path' | 'detour' | 'air';

export type PlacementCheck = 'ok' | 'blocked' | 'energy' | 'placed';

export type PowerCheck = 'ok' | 'absent' | 'held' | 'recharging' | 'energy' | 'empty';

export type BattleStatus = 'running' | 'won' | 'lost';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  route: Route;
  health: number;
  maxHealth: number;
  progress: number;
  burnTicks: number;
  burnDamage: number;
  slowTicks: number;
  slowPercent: number;
  born: number;
}

export interface PlacedDragon {
  id: DragonId;
  hex: Hex;
  cooldown: number;
  held: number;
}

export type BattleEvent =
  | { type: 'wave'; wave: number }
  | { type: 'attack' | 'power'; dragon: DragonId; targets: number[]; at: Point[] }
  | { type: 'death'; enemy: number; kind: EnemyKind; at: Point; energy: number }
  | { type: 'leak'; enemy: number }
  | { type: 'net'; dragon: DragonId; from: Point }
  | { type: 'free'; dragon: DragonId }
  | { type: 'end'; status: BattleStatus };

interface Spawn {
  tick: number;
  wave: number;
  kind: EnemyKind;
  route: Route;
  health: number;
}

export interface BattleStats {
  placed: DragonId[];
  retreats: number;
  powers: number;
  widestPower: number;
  calls: number;
  freed: number;
  longestHold: number;
  leaks: Record<EnemyKind, number>;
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
  ahead: number;
  stats: BattleStats;
  buildable: Set<string>;
  fingerprint: number;
}

const countEnemies = (): Record<EnemyKind, number> => Object.fromEntries(Object.keys(enemies).map((kind) => [kind, 0])) as Record<EnemyKind, number>;

function scheduleSpawns(level: Level, seed: number): Spawn[] {
  const random = createRandom(seed);
  const spawns: Spawn[] = [];
  let start = 0;
  let walkers = 0;
  level.waves.forEach((wave, index) => {
    start += wave.delay;
    let end = start;
    for (const group of wave.groups) {
      for (let i = 0; i < group.count; i++) {
        const tick = start + i * group.every + random.below(SPAWN_JITTER);
        const health = enemies[group.enemy].health * (wave.health ?? 100);
        const route: Route = enemies[group.enemy].flies ? 'air' : level.detour && walkers++ % 2 === 1 ? 'detour' : 'path';
        spawns.push({ tick, wave: index + 1, kind: group.enemy, route, health });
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
    kills: countEnemies(),
    spawns: scheduleSpawns(level, seed),
    spawned: 0,
    ahead: 0,
    stats: { placed: [], retreats: 0, powers: 0, widestPower: 0, calls: 0, freed: 0, longestHold: 0, leaks: countEnemies() },
    buildable: new Set(buildableCells(level).map(hexKey)),
    fingerprint: mix(EMPTY_FINGERPRINT, seed),
  };
}

interface RouteGeometry {
  points: Point[];
  stride: number;
  length: number;
}

const geometries = new WeakMap<Level, Record<Route, RouteGeometry>>();

function measure(cells: readonly Hex[]): RouteGeometry {
  return { points: cells.map(toPlane), stride: CELL_LENGTH, length: CELL_LENGTH * (cells.length - 1) };
}

function geometryOf(level: Level): Record<Route, RouteGeometry> {
  const known = geometries.get(level);
  if (known) return known;
  const ends = [level.path[0]!, level.path[level.path.length - 1]!] as const;
  const flight = CELL_LENGTH * hexDistance(...ends);
  const geometry = { path: measure(level.path), detour: measure(level.detour ?? level.path), air: { points: ends.map(toPlane), stride: flight, length: flight } };
  geometries.set(level, geometry);
  return geometry;
}

export function routeLength(level: Level, route: Route): number {
  return geometryOf(level)[route].length;
}

export function enemyPosition(level: Level, progress: number, route: Route = 'path'): Point {
  const { points, stride } = geometryOf(level)[route];
  const last = points.length - 1;
  const index = Math.min(Math.trunc(progress / stride), last);
  const from = points[index]!;
  const to = points[Math.min(index + 1, last)]!;
  const part = progress - index * stride;
  return { x: from.x + Math.trunc(((to.x - from.x) * part) / stride), z: from.z + Math.trunc(((to.z - from.z) * part) / stride) };
}

export function isHighland(level: Level, hex: Hex): boolean {
  return level.highlands?.some((cell) => sameHex(cell, hex)) ?? false;
}

export function isCircle(level: Level, hex: Hex): boolean {
  return level.circles?.some((cell) => sameHex(cell, hex)) ?? false;
}

function reachFrom(level: Level, hex: Hex, range: number): number {
  return Math.max(1, range + (isHighland(level, hex) ? 1 : 0) + ruleOf(level.rule).range);
}

export function rangeOf(level: Level, dragon: DragonId, hex: Hex): number {
  return reachFrom(level, hex, dragons[dragon].range);
}

export function powerRangeOf(level: Level, dragon: DragonId, hex: Hex): number {
  const { range } = dragons[dragon].power;
  return range === undefined ? Infinity : reachFrom(level, hex, range);
}

export function powerCostOf(level: Level, dragon: DragonId): number {
  return Math.trunc((dragons[dragon].power.cost * ruleOf(level.rule).powerCost) / 100);
}

export function canPlace(battle: Battle, dragon: DragonId, hex: Hex): PlacementCheck {
  if (battle.dragons.some((d) => d.id === dragon)) return 'placed';
  if (!battle.buildable.has(hexKey(hex)) || battle.dragons.some((d) => sameHex(d.hex, hex))) return 'blocked';
  return battle.energy < dragons[dragon].cost ? 'energy' : 'ok';
}

export function refundOf(dragon: DragonId): number {
  return Math.trunc(dragons[dragon].cost / 2);
}

export interface Candidate {
  enemy: Enemy;
  at: Point;
  remaining: number;
}

function livingEnemies(battle: Battle): Candidate[] {
  const candidates: Candidate[] = [];
  for (const enemy of battle.enemies) {
    if (enemy.health <= 0) continue;
    candidates.push({ enemy, at: enemyPosition(battle.level, enemy.progress, enemy.route), remaining: routeLength(battle.level, enemy.route) - enemy.progress });
  }
  return candidates;
}

export function powerTargets(battle: Battle, dragon: DragonId): Candidate[] {
  const placed = battle.dragons.find((d) => d.id === dragon);
  if (!placed) return [];
  const { strikes } = dragons[placed.id].power;
  const origin = toPlane(placed.hex);
  const reach = squaredReach(powerRangeOf(battle.level, placed.id, placed.hex));
  const inReach = livingEnemies(battle).filter(({ at }) => squaredDistance(origin, at) <= reach);
  return inReach.sort((a, b) => a.remaining - b.remaining || a.enemy.id - b.enemy.id).slice(0, strikes);
}

export function canUnleash(battle: Battle, dragon: DragonId): PowerCheck {
  const placed = battle.dragons.find((d) => d.id === dragon);
  if (!placed) return 'absent';
  if (placed.held > 0) return 'held';
  if (battle.recharge[dragon] > 0) return 'recharging';
  if (battle.energy < powerCostOf(battle.level, dragon)) return 'energy';
  return powerTargets(battle, dragon).length > 0 ? 'ok' : 'empty';
}

export function canCall(battle: Battle): boolean {
  const next = battle.spawns[battle.spawned];
  return battle.status === 'running' && next !== undefined && next.wave > battle.wave;
}

function damageOf(battle: Battle, { id, hex }: PlacedDragon, damage: number): number {
  const strengthened = strengthen(damage * HEALTH_UNIT, battle.ranks[id] ?? 1);
  return isCircle(battle.level, hex) ? Math.trunc((strengthened * CIRCLE_DAMAGE) / 100) : strengthened;
}

function wound(battle: Battle, placed: PlacedDragon, enemy: Enemy, { damage, burn, slow }: { damage: number; burn?: Burn; slow?: Slow }): void {
  enemy.health -= Math.trunc((damageOf(battle, placed, damage) * (100 - (enemies[enemy.kind].armor ?? 0))) / 100);
  if (burn) {
    const burnDamage = damageOf(battle, placed, burn.damage);
    if (enemy.burnTicks === 0 || burnDamage >= enemy.burnDamage) {
      enemy.burnTicks = burn.ticks;
      enemy.burnDamage = burnDamage;
    }
  }
  if (slow && (enemy.slowTicks === 0 || slow.percent >= enemy.slowPercent)) {
    enemy.slowTicks = slow.ticks;
    enemy.slowPercent = slow.percent;
  }
}

function place(battle: Battle, dragon: DragonId, hex: Hex): void {
  if (canPlace(battle, dragon, hex) !== 'ok') return;
  battle.energy -= dragons[dragon].cost;
  battle.dragons.push({ id: dragon, hex, cooldown: FIRST_ATTACK_DELAY, held: 0 });
  if (!battle.stats.placed.includes(dragon)) battle.stats.placed.push(dragon);
  battle.fingerprint = mix(mix(battle.fingerprint, hex.q), hex.r);
}

function retreat(battle: Battle, dragon: DragonId): void {
  const index = battle.dragons.findIndex((d) => d.id === dragon);
  if (index < 0) return;
  battle.dragons.splice(index, 1);
  battle.energy += refundOf(dragon);
  battle.stats.retreats += 1;
  battle.fingerprint = mix(battle.fingerprint, index);
}

function unleash(battle: Battle, dragon: DragonId, events: BattleEvent[]): void {
  if (canUnleash(battle, dragon) !== 'ok') return;
  const { power } = dragons[dragon];
  const placed = battle.dragons.find((d) => d.id === dragon)!;
  const targets = powerTargets(battle, dragon);
  battle.energy -= powerCostOf(battle.level, dragon);
  battle.stats.powers += 1;
  battle.stats.widestPower = Math.max(battle.stats.widestPower, targets.length);
  battle.recharge[dragon] = power.recharge;
  for (const { enemy } of targets) wound(battle, placed, enemy, power);
  battle.fingerprint = mix(battle.fingerprint, targets.length);
  events.push({ type: 'power', dragon, targets: targets.map((t) => t.enemy.id), at: targets.map((t) => t.at) });
}

function free(battle: Battle, dragon: DragonId, events: BattleEvent[]): void {
  const placed = battle.dragons.find((d) => d.id === dragon);
  if (!placed || placed.held === 0) return;
  battle.fingerprint = mix(battle.fingerprint, placed.held);
  battle.stats.freed += 1;
  placed.held = 0;
  events.push({ type: 'free', dragon });
}

function callWave(battle: Battle): void {
  if (!canCall(battle)) return;
  battle.ahead = Math.max(battle.ahead, battle.spawns[battle.spawned]!.tick - battle.tick - 1);
  battle.stats.calls += 1;
  battle.fingerprint = mix(battle.fingerprint, battle.ahead);
}

function applyCommand(battle: Battle, command: Command, events: BattleEvent[]): void {
  if (command.type === 'place') place(battle, command.dragon, command.hex);
  if (command.type === 'retreat') retreat(battle, command.dragon);
  if (command.type === 'power') unleash(battle, command.dragon, events);
  if (command.type === 'free') free(battle, command.dragon, events);
  if (command.type === 'call') callWave(battle);
}

function rechargePowers(battle: Battle): void {
  for (const id of dragonIds) if (battle.recharge[id] > 0) battle.recharge[id] -= 1;
}

function spawnDue(battle: Battle, events: BattleEvent[]): void {
  let next = battle.spawns[battle.spawned];
  while (next && next.tick <= battle.tick + battle.ahead) {
    if (next.wave > battle.wave) {
      battle.wave = next.wave;
      events.push({ type: 'wave', wave: next.wave });
    }
    battle.spawned += 1;
    battle.enemies.push({
      id: battle.spawned,
      kind: next.kind,
      route: next.route,
      health: next.health,
      maxHealth: next.health,
      progress: 0,
      burnTicks: 0,
      burnDamage: 0,
      slowTicks: 0,
      slowPercent: 0,
      born: battle.tick,
    });
    next = battle.spawns[battle.spawned];
  }
}

function moveEnemies(battle: Battle, events: BattleEvent[]): void {
  const routes = geometryOf(battle.level);
  const pace = ruleOf(battle.level.rule).speed;
  for (const enemy of battle.enemies) {
    const { damage } = enemies[enemy.kind];
    const speed = Math.trunc((enemies[enemy.kind].speed * pace) / 100);
    enemy.progress += enemy.slowTicks > 0 ? Math.trunc((speed * (100 - enemy.slowPercent)) / 100) : speed;
    if (enemy.slowTicks > 0) enemy.slowTicks -= 1;
    if (enemy.burnTicks > 0) {
      enemy.burnTicks -= 1;
      enemy.health -= enemy.burnDamage;
    }
    if (enemy.health > 0 && enemy.progress >= routes[enemy.route].length) {
      battle.stats.leaks[enemy.kind] += 1;
      battle.lives = Math.max(0, battle.lives - damage);
      events.push({ type: 'leak', enemy: enemy.id });
    }
  }
  battle.enemies = battle.enemies.filter((e) => e.health <= 0 || e.progress < routes[e.route].length);
}

function healEnemies(battle: Battle): void {
  let candidates: Candidate[] | undefined;
  for (const healer of battle.enemies) {
    const { heal } = enemies[healer.kind];
    if (!heal || healer.health <= 0 || (battle.tick + healer.id) % heal.every !== 0) continue;
    candidates ??= livingEnemies(battle);
    const origin = enemyPosition(battle.level, healer.progress, healer.route);
    const reach = squaredReach(heal.range);
    for (const { enemy, at } of candidates) {
      if (enemy === healer || squaredDistance(origin, at) > reach) continue;
      enemy.health = Math.min(enemy.maxHealth, enemy.health + Math.trunc((enemy.maxHealth * heal.percent) / 100));
    }
  }
}

function throwNets(battle: Battle, events: BattleEvent[]): void {
  for (const hunter of battle.enemies) {
    const { net } = enemies[hunter.kind];
    const age = battle.tick - hunter.born;
    if (!net || hunter.health <= 0 || age === 0 || age % net.every !== 0) continue;
    const from = enemyPosition(battle.level, hunter.progress, hunter.route);
    const away = ({ hex }: PlacedDragon): number => squaredDistance(from, toPlane(hex));
    const caught = battle.dragons.filter((d) => d.held === 0).reduce<PlacedDragon | undefined>((best, d) => (!best || away(d) < away(best) ? d : best), undefined);
    if (!caught) continue;
    caught.held = net.hold;
    battle.fingerprint = mix(battle.fingerprint, battle.dragons.indexOf(caught));
    events.push({ type: 'net', dragon: caught.id, from });
  }
}

function struggle(battle: Battle, placed: PlacedDragon): void {
  placed.held -= 1;
  battle.stats.longestHold = Math.max(battle.stats.longestHold, NET.hold - placed.held);
}

function insideCone(origin: Point, aim: Point, point: Point): boolean {
  const ax = aim.x - origin.x;
  const az = aim.z - origin.z;
  const px = point.x - origin.x;
  const pz = point.z - origin.z;
  const dot = ax * px + az * pz;
  return dot > 0 && 4 * dot * dot >= 3 * (ax * ax + az * az) * (px * px + pz * pz);
}

function selectTargets(dragon: DragonDefinition, range: number, origin: Point, candidates: Candidate[]): Candidate[] {
  const reach = squaredReach(range);
  const inRange = candidates.filter(({ enemy, at }) => enemy.health > 0 && squaredDistance(origin, at) <= reach);
  const first = inRange.reduce<Candidate | undefined>((best, c) => (!best || c.remaining < best.remaining ? c : best), undefined);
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
  let candidates: Candidate[] | undefined;
  for (const placed of battle.dragons) {
    if (placed.held > 0) {
      struggle(battle, placed);
      continue;
    }
    if (placed.cooldown > 0) {
      placed.cooldown -= 1;
      continue;
    }
    const dragon = dragons[placed.id];
    candidates ??= livingEnemies(battle);
    const targets = selectTargets(dragon, rangeOf(battle.level, placed.id, placed.hex), toPlane(placed.hex), candidates);
    if (targets.length === 0) continue;
    placed.cooldown = dragon.cooldown;
    for (const { enemy } of targets) wound(battle, placed, enemy, dragon);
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
    events.push({ type: 'death', enemy: enemy.id, kind: enemy.kind, at: enemyPosition(battle.level, enemy.progress, enemy.route), energy });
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
  healEnemies(battle);
  attack(battle, events);
  throwNets(battle, events);
  collectDefeated(battle, events);
  updateStatus(battle, events);
  updateFingerprint(battle);
  return events;
}

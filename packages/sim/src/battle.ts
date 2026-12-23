import { dragonIds, dragons, POISON_LIMIT, starterIds } from './dragons.ts';
import type { DragonId, Growth, Touch } from './dragons.ts';
import { enemies, NET } from './enemies.ts';
import type { EnemyKind } from './enemies.ts';
import { EMPTY_FINGERPRINT, mix } from './fingerprint.ts';
import { hexKey, sameHex, squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Hex, Point } from './hex.ts';
import { buildableCells } from './levels.ts';
import type { Level } from './levels.ts';
import { ruleOf } from './modifiers.ts';
import { strengthen } from './progression.ts';
import { createRandom } from './random.ts';
import { enemyPosition, progressAt, roadCells, routeLengths } from './routes.ts';
import type { Route } from './routes.ts';
import { isWalking, selectTargets } from './targets.ts';
import type { Candidate } from './targets.ts';

export const TICKS_PER_SECOND = 20;
export const HEALTH_UNIT = 100;
export const MAX_TICKS = TICKS_PER_SECOND * 60 * 15;

const FIRST_ATTACK_DELAY = 10;
const SPAWN_JITTER = 5;
const CIRCLE_DAMAGE = 125;
export const PACE = 100;
const STOP_BEFORE = 450;
const STEADY_SLOW = 50;

export type Ranks = Partial<Record<DragonId, number>>;

export function sameRank(team: readonly DragonId[], rank: number): Ranks {
  return Object.fromEntries(team.map((id) => [id, rank]));
}

export function teamOf(ranks: Ranks): DragonId[] {
  return dragonIds.filter((id) => ranks[id] !== undefined);
}

export const starterRanks: Ranks = sameRank(starterIds, 1);

export type Command = { type: 'place'; dragon: DragonId; hex: Hex } | { type: 'retreat' | 'power' | 'free'; dragon: DragonId } | { type: 'call' };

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
  poisonTicks: number;
  poisonDamage: number;
  poisonStacks: number;
  stunTicks: number;
  heldBy: DragonId | null;
  born: number;
}

export interface PlacedDragon {
  id: DragonId;
  hex: Hex;
  cooldown: number;
  held: number;
  attacks: number;
}

export interface Zone {
  id: number;
  kind: 'thorns' | 'wall';
  dragon: DragonId;
  at: Point;
  radius: number;
  left: number;
  age: number;
  every: number;
  damage: number;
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
  zones: Zone[];
  grown: number;
  haste: { percent: number; ticks: number };
  recharge: Record<DragonId, number>;
  kills: Record<EnemyKind, number>;
  spawns: Spawn[];
  spawned: number;
  ahead: number;
  stats: BattleStats;
  buildable: Set<string>;
  road: Set<string>;
  guards: DragonId[];
  singers: DragonId[];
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

export function createBattle(level: Level, seed: number, ranks: Ranks = starterRanks): Battle {
  const team = teamOf(ranks);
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
    zones: [],
    grown: 0,
    haste: { percent: 0, ticks: 0 },
    recharge: Object.fromEntries(dragonIds.map((id) => [id, 0])) as Record<DragonId, number>,
    kills: countEnemies(),
    spawns: scheduleSpawns(level, seed),
    spawned: 0,
    ahead: 0,
    stats: { placed: [], retreats: 0, powers: 0, widestPower: 0, calls: 0, freed: 0, longestHold: 0, leaks: countEnemies() },
    buildable: new Set(buildableCells(level).map(hexKey)),
    road: new Set(roadCells(level).map(hexKey)),
    guards: team.filter((id) => dragons[id].holds),
    singers: team.filter((id) => dragons[id].aura),
    fingerprint: mix(EMPTY_FINGERPRINT, seed),
  };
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
  const ground = dragons[dragon].holds ? battle.road : battle.buildable;
  if (battle.ranks[dragon] === undefined || !ground.has(hexKey(hex)) || battle.dragons.some((d) => sameHex(d.hex, hex))) return 'blocked';
  return battle.energy < dragons[dragon].cost ? 'energy' : 'ok';
}

export function refundOf(dragon: DragonId): number {
  return Math.trunc(dragons[dragon].cost / 2);
}

function livingEnemies(battle: Battle): Candidate[] {
  const routes = routeLengths(battle.level);
  const candidates: Candidate[] = [];
  for (const enemy of battle.enemies) {
    if (enemy.health <= 0) continue;
    candidates.push({ enemy, at: enemyPosition(battle.level, enemy.progress, enemy.route), remaining: routes[enemy.route].length - enemy.progress });
  }
  return candidates;
}

export function powerTargets(battle: Battle, dragon: DragonId): Candidate[] {
  const placed = battle.dragons.find((d) => d.id === dragon);
  if (!placed) return [];
  const { strikes, grounded, haste } = dragons[placed.id].power;
  if (haste) return [];
  const origin = toPlane(placed.hex);
  const reach = squaredReach(powerRangeOf(battle.level, placed.id, placed.hex));
  const inReach = livingEnemies(battle).filter((c) => squaredDistance(origin, c.at) <= reach && (!grounded || isWalking(c)));
  return inReach.sort((a, b) => a.remaining - b.remaining || a.enemy.id - b.enemy.id).slice(0, strikes);
}

export function canUnleash(battle: Battle, dragon: DragonId): PowerCheck {
  const placed = battle.dragons.find((d) => d.id === dragon);
  if (!placed) return 'absent';
  if (placed.held > 0) return 'held';
  if (battle.recharge[dragon] > 0) return 'recharging';
  if (battle.energy < powerCostOf(battle.level, dragon)) return 'energy';
  const isUseful = dragons[dragon].power.haste ? battle.enemies.length > 0 : powerTargets(battle, dragon).length > 0;
  return isUseful ? 'ok' : 'empty';
}

export function canCall(battle: Battle): boolean {
  const next = battle.spawns[battle.spawned];
  return battle.status === 'running' && next !== undefined && next.wave > battle.wave;
}

function damageOf(battle: Battle, { id, hex }: PlacedDragon, damage: number): number {
  const strengthened = strengthen(damage * HEALTH_UNIT, battle.ranks[id] ?? 1);
  return isCircle(battle.level, hex) ? Math.trunc((strengthened * CIRCLE_DAMAGE) / 100) : strengthened;
}

function wound(battle: Battle, placed: PlacedDragon, enemy: Enemy, { damage, burn, slow, poison, stun, push, pierces }: Touch): void {
  const { armor = 0, steady, heavy } = enemies[enemy.kind];
  enemy.health -= Math.trunc((damageOf(battle, placed, damage) * (100 - (pierces ? 0 : armor))) / 100);
  if (burn) {
    const burnDamage = damageOf(battle, placed, burn.damage);
    if (enemy.burnTicks === 0 || burnDamage >= enemy.burnDamage) {
      enemy.burnTicks = burn.ticks;
      enemy.burnDamage = burnDamage;
    }
  }
  if (poison) {
    enemy.poisonDamage = Math.max(enemy.poisonTicks > 0 ? enemy.poisonDamage : 0, damageOf(battle, placed, poison.damage));
    enemy.poisonStacks = Math.min(POISON_LIMIT, (enemy.poisonTicks > 0 ? enemy.poisonStacks : 0) + poison.stacks);
    enemy.poisonTicks = Math.max(enemy.poisonTicks, poison.ticks);
  }
  if (slow) slowDown(enemy, slow.percent, slow.ticks);
  if (stun && steady) slowDown(enemy, STEADY_SLOW, stun);
  if (stun && !steady) enemy.stunTicks = Math.max(enemy.stunTicks, stun);
  if (push && !steady) enemy.progress = Math.max(0, enemy.progress - (heavy ? Math.trunc(push / 2) : push));
}

function slowDown(enemy: Enemy, percent: number, ticks: number): void {
  if (enemy.slowTicks > 0 && percent < enemy.slowPercent) return;
  enemy.slowTicks = ticks;
  enemy.slowPercent = percent;
}

function zoneOf(battle: Battle, { id }: PlacedDragon, at: Point): Zone {
  battle.grown += 1;
  return { id: battle.grown, kind: 'thorns', dragon: id, at, radius: 0, left: 0, age: 0, every: 1, damage: 0 };
}

function grow(battle: Battle, placed: PlacedDragon, at: Point, { radius, ticks, every, damage }: Growth): void {
  battle.zones.push({ ...zoneOf(battle, placed, at), radius, left: ticks, every, damage: damageOf(battle, placed, damage) });
}

function nearestRoad(battle: Battle, { hex }: PlacedDragon, count: number): Point[] {
  const origin = toPlane(hex);
  return roadCells(battle.level)
    .map(toPlane)
    .map((at, order) => ({ at, order, distance: squaredDistance(origin, at) }))
    .sort((a, b) => a.distance - b.distance || a.order - b.order)
    .slice(0, count)
    .map(({ at }) => at);
}

function isInside(zone: Zone, at: Point): boolean {
  return squaredDistance(zone.at, at) <= zone.radius * zone.radius;
}

function tendZones(battle: Battle): void {
  if (battle.zones.length === 0) return;
  let candidates: Candidate[] | undefined;
  for (const zone of battle.zones) {
    zone.left -= 1;
    zone.age += 1;
    if (zone.kind !== 'thorns' || zone.age % zone.every !== 0) continue;
    candidates ??= livingEnemies(battle).filter(isWalking);
    for (const { enemy, at } of candidates) {
      if (isInside(zone, at)) enemy.health -= Math.trunc((zone.damage * (100 - (enemies[enemy.kind].armor ?? 0))) / 100);
    }
  }
  battle.zones = battle.zones.filter(({ left }) => left > 0);
}

function place(battle: Battle, dragon: DragonId, hex: Hex): void {
  if (canPlace(battle, dragon, hex) !== 'ok') return;
  battle.energy -= dragons[dragon].cost;
  battle.dragons.push({ id: dragon, hex, cooldown: FIRST_ATTACK_DELAY * PACE, held: 0, attacks: 0 });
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
  if (power.wall) battle.zones.push({ ...zoneOf(battle, placed, toPlane(placed.hex)), kind: 'wall', radius: Math.trunc(Math.sqrt(squaredReach(powerRangeOf(battle.level, dragon, placed.hex)))), left: power.wall });
  if (power.thorns) for (const cell of nearestRoad(battle, placed, power.thorns.cells)) grow(battle, placed, cell, power.thorns.growth);
  if (power.haste) battle.haste = { ...power.haste };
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
      poisonTicks: 0,
      poisonDamage: 0,
      poisonStacks: 0,
      stunTicks: 0,
      heldBy: null,
      born: battle.tick,
    });
    next = battle.spawns[battle.spawned];
  }
}

interface Barrier {
  dragon: DragonId;
  hex: Hex;
  room: number;
}

const weightOf = (enemy: Enemy): number => (enemies[enemy.kind].heavy ? 2 : 1);

function barriersOf(battle: Battle): Barrier[] {
  if (battle.guards.length === 0) return [];
  const barriers = battle.dragons.flatMap(({ id, hex, held }): Barrier[] => (dragons[id].holds && held === 0 ? [{ dragon: id, hex, room: dragons[id].holds }] : []));
  for (const enemy of battle.enemies) {
    if (!enemy.heldBy) continue;
    const barrier = barriers.find(({ dragon }) => dragon === enemy.heldBy);
    if (barrier && enemy.health > 0 && enemy.progress >= stopAt(battle, enemy, barrier)) barrier.room -= weightOf(enemy);
    else enemy.heldBy = null;
  }
  return barriers;
}

function stopAt(battle: Battle, enemy: Enemy, { hex }: Barrier): number {
  const progress = progressAt(battle.level, enemy.route, hex);
  return progress === null ? Infinity : progress - STOP_BEFORE;
}

function isStopped(battle: Battle, enemy: Enemy, walls: readonly Zone[]): boolean {
  if (enemy.stunTicks > 0 || enemy.heldBy) return true;
  const { flies, steady } = enemies[enemy.kind];
  if (walls.length === 0 || flies || steady) return false;
  const at = enemyPosition(battle.level, enemy.progress, enemy.route);
  return walls.some((wall) => isInside(wall, at));
}

function advance(battle: Battle, enemy: Enemy, pace: number, barriers: readonly Barrier[]): void {
  const { speed: base, steady } = enemies[enemy.kind];
  const speed = Math.trunc((base * pace) / 100);
  const from = enemy.progress;
  enemy.progress += enemy.slowTicks > 0 ? Math.trunc((speed * (100 - enemy.slowPercent)) / 100) : speed;
  if (steady) return;
  for (const barrier of barriers) {
    const stop = stopAt(battle, enemy, barrier);
    if (from > stop || enemy.progress < stop || barrier.room < weightOf(enemy)) continue;
    enemy.progress = stop;
    enemy.heldBy = barrier.dragon;
    barrier.room -= weightOf(enemy);
    return;
  }
}

function sicken(enemy: Enemy): void {
  if (enemy.slowTicks > 0) enemy.slowTicks -= 1;
  if (enemy.stunTicks > 0) enemy.stunTicks -= 1;
  if (enemy.burnTicks > 0) {
    enemy.burnTicks -= 1;
    enemy.health -= enemy.burnDamage;
  }
  if (enemy.poisonTicks > 0) {
    enemy.poisonTicks -= 1;
    enemy.health -= enemy.poisonDamage * enemy.poisonStacks;
  }
}

function moveEnemies(battle: Battle, events: BattleEvent[]): void {
  const { speed } = ruleOf(battle.level.rule);
  const routes = routeLengths(battle.level);
  const barriers = barriersOf(battle);
  const walls = battle.zones.length > 0 ? battle.zones.filter(({ kind }) => kind === 'wall') : battle.zones;
  for (const enemy of battle.enemies) {
    if (!isStopped(battle, enemy, walls)) advance(battle, enemy, speed, barriers);
    sicken(enemy);
    if (enemy.health > 0 && enemy.progress >= routes[enemy.route].length) {
      battle.stats.leaks[enemy.kind] += 1;
      battle.lives = Math.max(0, battle.lives - enemies[enemy.kind].damage);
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

export function paceOf(battle: Battle, { hex, id }: PlacedDragon): number {
  if (battle.singers.length === 0) return PACE;
  const at = toPlane(hex);
  let bonus = battle.haste.ticks > 0 ? battle.haste.percent : 0;
  for (const other of battle.dragons) {
    const { aura } = dragons[other.id];
    if (!aura || other.id === id || other.held > 0 || squaredDistance(toPlane(other.hex), at) > squaredReach(rangeOf(battle.level, other.id, other.hex))) continue;
    bonus = Math.max(bonus, aura);
  }
  return PACE + bonus;
}

function attack(battle: Battle, events: BattleEvent[]): void {
  let candidates: Candidate[] | undefined;
  for (const placed of battle.dragons) {
    if (placed.held > 0) {
      struggle(battle, placed);
      continue;
    }
    if (placed.cooldown > 0) {
      placed.cooldown = Math.max(0, placed.cooldown - paceOf(battle, placed));
      continue;
    }
    const dragon = dragons[placed.id];
    candidates ??= livingEnemies(battle);
    const targets = selectTargets(dragon, rangeOf(battle.level, placed.id, placed.hex), toPlane(placed.hex), candidates);
    if (targets.length === 0) continue;
    placed.cooldown = dragon.cooldown * PACE;
    placed.attacks += 1;
    const { rhythm } = dragon;
    const touch: Touch = rhythm && placed.attacks % rhythm.every === 0 ? { ...dragon, ...rhythm } : dragon;
    for (const { enemy } of targets) wound(battle, placed, enemy, touch);
    if (dragon.thorns) grow(battle, placed, targets[0]!.at, dragon.thorns);
    events.push({ type: 'attack', dragon: placed.id, targets: targets.map((t) => t.enemy.id), at: targets.map((t) => t.at) });
  }
  if (battle.haste.ticks > 0) battle.haste.ticks -= 1;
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
  tendZones(battle);
  attack(battle, events);
  throwNets(battle, events);
  collectDefeated(battle, events);
  updateStatus(battle, events);
  updateFingerprint(battle);
  return events;
}

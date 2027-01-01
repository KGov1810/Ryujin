import { aimOf } from './aims.ts';
import { doubled, isLucky } from './blows.ts';
import { cutWebs, tendWebs, weave } from './bonds.ts';
import type { Web } from './bonds.ts';
import { giftsTo, isPatron, isSheltered, refreshOf, sumOf } from './company.ts';
import { keepBeat, roll } from './drums.ts';
import { forgeShells, hurlHarpoons, throwNets, throwVials } from './bosses.ts';
import { dragonIds, starterIds } from './dragons.ts';
import type { Binds, DragonDefinition, DragonId, PowerDefinition } from './dragons.ts';
import { enemies, NET, VIAL } from './enemies.ts';
import type { EnemyKind } from './enemies.ts';
import { dragonOf, fightersOf, headcount, seatOf, seats } from './fighters.ts';
import type { Fighter, Roster, Seat } from './fighters.ts';
import { EMPTY_FINGERPRINT, mix } from './fingerprint.ts';
import { countFelled, mend, stageOf } from './forms.ts';
import { definitionOf } from './fusions.ts';
import { bury, raiseFallen, tendGhosts } from './ghosts.ts';
import type { Fallen, Ghost } from './ghosts.ts';
import { isHalted, isMolten, isStruck, LAVA } from './hazards.ts';
import { hexKey, sameHex, squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Hex, Point } from './hex.ts';
import { buildableCells } from './levels.ts';
import type { Level } from './levels.ts';
import { castingOf, prolonged } from './mirrors.ts';
import type { Casting } from './mirrors.ts';
import { ruleOf } from './modifiers.ts';
import { createRandom } from './random.ts';
import { castRangeOf, discounted, powerCostOf, rangeOf } from './reach.ts';
import { relight } from './revival.ts';
import { landRocks, throwRocks } from './rocks.ts';
import type { Rock, Volley } from './rocks.ts';
import { CELL_LENGTH, enemyPosition, footingOf, progressAt, roadCells, routeLengths, stepAt } from './routes.ts';
import type { Route } from './routes.ts';
import { byAdvance, byMight, densestGroup, isDiving, isWalking, livingEnemies } from './targets.ts';
import type { Candidate } from './targets.ts';
import { soulOf } from './souls.ts';
import type { SoulId } from './souls.ts';
import { burstSpores } from './spores.ts';
import { isTrickster, leaveTrail, tendTricks } from './tricks.ts';
import { blowOut, darkCells, fireOf, layTrail, layWisp, tendWisps } from './wisps.ts';
import type { Wisp } from './wisps.ts';
import { hurt, isBraced, isDoomed, overpower, swayFor, wound } from './wounds.ts';
import { coverRoad, grow, isInside, raiseWall, tendZones } from './zones.ts';
import type { Zone } from './zones.ts';

export const TICKS_PER_SECOND = 20;
export const MAX_TICKS = TICKS_PER_SECOND * 60 * 15;

const FIRST_ATTACK_DELAY = 10;
const ECHO_DELAY = 2;
const ECHO_SHARE = 8;
const SPAWN_JITTER = 5;
export const PACE = 100;
const BROOD_GAP = 220;
const STOP_BEFORE = 450;
const STEADY_BURN = 4;

export type Ranks = Partial<Record<DragonId, number>>;

export function sameRank(team: readonly DragonId[], rank: number): Ranks {
  return Object.fromEntries(team.map((id) => [id, rank]));
}

export function teamOf(ranks: Ranks): DragonId[] {
  return dragonIds.filter((id) => ranks[id] !== undefined);
}

export const starterRanks: Ranks = sameRank(starterIds, 1);

export type Command = { type: 'place'; dragon: Fighter; hex: Hex } | { type: 'retreat' | 'power' | 'free'; dragon: Fighter } | { type: 'call' };

export type PlacementCheck = 'ok' | 'blocked' | 'energy' | 'placed';

export type PowerCheck = 'ok' | 'absent' | 'sealed' | 'held' | 'recharging' | 'energy' | 'empty' | 'useless';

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
  burnedBy: Fighter | null;
  slowTicks: number;
  slowPercent: number;
  poisonTicks: number;
  poisonDamage: number;
  poisonStacks: number;
  poisonedBy: Fighter | null;
  stunTicks: number;
  swayed: number;
  barred: number;
  wall: number;
  shell: number;
  dropped: number;
  rust: number;
  bareTicks: number;
  markTicks: number;
  markPercent: number;
  spores: { dragon: Fighter; damage: number; radius: number; left: number } | null;
  trail: number[];
  heldBy: Fighter | null;
  born: number;
}

export interface PlacedDragon {
  id: Fighter;
  hex: Hex;
  cooldown: number;
  held: number;
  dulled: number;
  attacks: number;
  fury: number;
  focus: number;
  since: number;
  lead: number;
  arrived: number;
  felled: number;
  molting: number;
  trick: number;
  beats: number;
  rolling: number;
}

export type BattleEvent =
  | { type: 'wave'; wave: number }
  | { type: 'attack'; dragon: Fighter; targets: number[]; at: Point[]; fierce: boolean; model?: Fighter; breath?: number }
  | { type: 'impact'; kind: 'rock' | 'wisp' | 'snare' | 'spore'; dragon: Fighter; targets: number[]; at: Point[] }
  | { type: 'power'; dragon: Fighter; source: Fighter; targets: number[]; at: Point[]; rocks: Rock[]; strays: number }
  | { type: 'death'; enemy: number; kind: EnemyKind; at: Point; energy: number[] }
  | { type: 'leak'; enemy: number; isWarded: boolean }
  | { type: 'mend'; dragon: Fighter }
  | { type: 'revive'; dragon: Fighter }
  | { type: 'drum'; dragon: Fighter; targets: number[]; at: Point[] }
  | { type: 'swallow'; dragon: Fighter; enemy: number; from: Point; at: Point }
  | { type: 'rewind'; dragon: Fighter; targets: number[]; from: Point[]; at: Point[] }
  | { type: 'net'; dragon: Fighter; from: Point }
  | { type: 'free'; dragon: Fighter }
  | { type: 'vial'; dragons: Fighter[]; from: Point; at: Point }
  | { type: 'harpoon'; dragon: Fighter; from: Point; hex: Hex }
  | { type: 'forge'; enemies: number[]; from: Point }
  | { type: 'drop'; enemy: number; from: Point }
  | { type: 'end'; status: BattleStatus };

interface Spawn {
  tick: number;
  wave: number;
  kind: EnemyKind;
  route: Route;
  health: number;
  progress: number;
}

export interface Returned {
  dragon: Fighter;
  since: number;
}

export interface Encore {
  dragon: Fighter;
  tick: number;
  casting: Casting;
}

export interface BattleStats {
  placed: Fighter[];
  retreats: number;
  powers: number;
  widestPower: number;
  calls: number;
  freed: number;
  longestHold: number;
  widestVial: number;
  longestAway: number;
  widestForge: number;
  leaks: Record<EnemyKind, number>;
  dealt: Roster<number>;
  spared: Roster<number>;
}

export interface Battle {
  level: Level;
  fighters: Fighter[];
  ranks: Roster<number>;
  fusions: Roster<number>;
  souls: Roster<SoulId>;
  tick: number;
  wave: number;
  lives: number;
  energy: number[];
  status: BattleStatus;
  enemies: Enemy[];
  dragons: PlacedDragon[];
  returned: Returned[];
  splashes: Roster<number>;
  zones: Zone[];
  wisps: Wisp[];
  webs: Web[];
  ward: number;
  mended: Roster<number>;
  lastPower: { dragon: Fighter; tick: number; coins: number } | null;
  encores: Encore[];
  shelter: number;
  isRelit: boolean;
  isToppled: boolean;
  ghosts: Ghost[];
  volleys: Volley[];
  fallen: Fallen[];
  grown: number;
  haste: { percent: number; ticks: number };
  bloom: number[];
  recharge: Roster<number>;
  kills: Record<EnemyKind, number>;
  spawns: Spawn[];
  spawned: number;
  hatched: number;
  ahead: number;
  stats: BattleStats;
  buildable: Set<string>;
  road: Set<string>;
  guards: Fighter[];
  singers: Fighter[];
  nurses: Fighter[];
  drummers: Fighter[];
  guardians: Fighter[];
  patrons: Fighter[];
  tricksters: Fighter[];
  haunted: boolean;
  remembers: boolean;
  isSporing: boolean;
  isRefreshed: boolean;
  fingerprint: number;
}

const countEnemies = (): Record<EnemyKind, number> => Object.fromEntries(Object.keys(enemies).map((kind) => [kind, 0])) as Record<EnemyKind, number>;

function scheduleSpawns(level: Level, seed: number, players: number): Spawn[] {
  const random = createRandom(seed);
  const spawns: Spawn[] = [];
  const surge = level.spring ? progressAt(level, 'path', level.spring)! : 0;
  let start = 0;
  let walkers = 0;
  level.waves.forEach((wave, index) => {
    start += wave.delay;
    let end = start;
    for (const group of wave.groups) {
      for (let i = 0; i < group.count; i++) {
        const tick = start + i * group.every + random.below(SPAWN_JITTER);
        const health = enemies[group.enemy].health * (wave.health ?? 100) * players;
        const route: Route = enemies[group.enemy].flies ? 'air' : !group.ambush && level.detour && walkers++ % 2 === 1 ? 'detour' : 'path';
        spawns.push({ tick, wave: index + 1, kind: group.enemy, route, health, progress: group.ambush ? surge : 0 });
        end = Math.max(end, tick);
      }
    }
    start = end;
  });
  return spawns.map((spawn, order) => ({ spawn, order })).sort((a, b) => a.spawn.tick - b.spawn.tick || a.order - b.order).map(({ spawn }) => spawn);
}

function priceOf(souls: Roster<SoulId>, dragon: Fighter): number {
  return Math.ceil((dragonOf(dragon).cost * (100 + (soulOf({ souls }, dragon).toll ?? 0))) / 100);
}

function firstEnergy(level: Level, team: readonly Fighter[], souls: Roster<SoulId>): number {
  const cheapest = team.reduce((least, id) => Math.min(least, priceOf(souls, id)), Infinity);
  return team.length > 0 ? Math.max(level.startEnergy, cheapest) : level.startEnergy;
}

export function createBattle(level: Level, seed: number, ranks: Roster<number> = starterRanks, fusions: Roster<number> = {}, souls: Roster<SoulId> = {}): Battle {
  const fighters = fightersOf(ranks);
  const players = headcount(fighters);
  return {
    level,
    fighters,
    ranks,
    fusions,
    souls,
    tick: 0,
    wave: 0,
    lives: level.lives,
    energy: seats.slice(0, players).map((seat) => firstEnergy(level, fighters.filter((id) => seatOf(id) === seat), souls)),
    status: 'running',
    enemies: [],
    dragons: [],
    returned: [],
    splashes: {},
    zones: [],
    wisps: [],
    webs: [],
    ward: 0,
    mended: {},
    lastPower: null,
    encores: [],
    shelter: 0,
    isRelit: false,
    isToppled: false,
    ghosts: [],
    volleys: [],
    fallen: [],
    grown: 0,
    haste: { percent: 0, ticks: 0 },
    bloom: seats.slice(0, players).map(() => 0),
    recharge: Object.fromEntries(fighters.map((id) => [id, 0])),
    kills: countEnemies(),
    spawns: scheduleSpawns(level, seed, players),
    spawned: 0,
    hatched: 0,
    ahead: 0,
    stats: { placed: [], retreats: 0, powers: 0, widestPower: 0, calls: 0, freed: 0, longestHold: 0, widestVial: 0, longestAway: 0, widestForge: 0, leaks: countEnemies(), dealt: {}, spared: {} },
    buildable: new Set(buildableCells(level).map(hexKey)),
    road: new Set(roadCells(level).map(hexKey)),
    guards: fighters.filter((id) => dragonOf(id).holds),
    singers: fighters.filter((id) => dragonOf(id).aura),
    nurses: fighters.filter((id) => dragonOf(id).refreshes),
    drummers: fighters.filter((id) => dragonOf(id).drums),
    guardians: fighters.filter((id) => dragonOf(id).shelters),
    patrons: fighters.filter((id) => isPatron(soulOf({ souls }, id))),
    haunted: fighters.some((id) => dragonOf(id).haunting),
    tricksters: fighters.filter((id) => isTrickster(dragonOf(id))),
    remembers: fighters.some((id) => dragonOf(id).rewinds),
    isSporing: fighters.some((id) => dragonOf(id).spores),
    isRefreshed: fighters.some((id) => dragonOf(id).refreshes || soulOf({ souls }, id).refresh),
    fingerprint: mix(EMPTY_FINGERPRINT, seed),
  };
}

export function energyOf({ energy }: Pick<Battle, 'energy'>, dragon: Fighter): number {
  return energy[seatOf(dragon)] ?? 0;
}

function earn(battle: Battle, seat: Seat, energy: number): void {
  battle.energy[seat] = (battle.energy[seat] ?? 0) + energy;
}

export function costOf({ returned, souls }: Battle, dragon: Fighter): number {
  return returned.some((sent) => sent.dragon === dragon) ? 0 : priceOf(souls, dragon);
}

export function canPlace(battle: Battle, dragon: Fighter, hex: Hex): PlacementCheck {
  if (battle.dragons.some((d) => d.id === dragon)) return 'placed';
  const ground = dragonOf(dragon).holds ? battle.road : battle.buildable;
  if (battle.ranks[dragon] === undefined || !ground.has(hexKey(hex)) || battle.dragons.some((d) => sameHex(d.hex, hex))) return 'blocked';
  return energyOf(battle, dragon) < costOf(battle, dragon) ? 'energy' : 'ok';
}

export function refundOf({ souls }: Pick<Battle, 'souls'>, dragon: Fighter): number {
  return Math.trunc(priceOf(souls, dragon) / 2);
}

const isAimed = ({ haste, fury, bloom, raises, wisps, molt, ward, hastens, rolls, shelter }: PowerDefinition): boolean => !(haste || fury || bloom || raises || wisps || molt || ward || hastens || rolls || shelter);

function targetsOf(battle: Battle, { hex }: PlacedDragon, power: PowerDefinition): Candidate[] {
  if (!isAimed(power)) return [];
  const { damage, strikes, grounded, executes, crush, mark, skyward, mightiest } = power;
  const origin = toPlane(hex);
  const reach = squaredReach(castRangeOf(battle.level, power, hex));
  const inReach = livingEnemies(battle, Boolean(mark)).filter((c) => squaredDistance(origin, c.at) <= reach && (!grounded || isWalking(c)) && (damage > 0 || !executes || isDoomed(c.enemy, executes)));
  if (crush) return densestGroup(inReach, inReach, crush);
  const flying = skyward ? inReach.filter((c) => !isWalking(c)) : [];
  const chosen = flying.length > 0 ? flying : inReach;
  return chosen.sort(mightiest ? byMight : byAdvance).slice(0, flying.length > 0 ? undefined : (strikes ?? skyward));
}

export function powerTargets(battle: Battle, dragon: Fighter): Candidate[] {
  const placed = battle.dragons.find((d) => d.id === dragon);
  const casting = placed && castingOf(battle, dragon);
  return casting ? targetsOf(battle, placed, casting.power) : [];
}

function isPowerless(battle: Battle, dragon: Fighter): boolean {
  const { molt, echoes } = dragonOf(dragon).power;
  if (!molt && !echoes) return false;
  const casting = castingOf(battle, dragon);
  return !casting || (casting.power.molt !== undefined && battle.dragons.some((placed) => placed.id === casting.source && placed.molting === 0 && stageOf(battle, placed) === 2));
}

const canStop = ({ wall }: PowerDefinition, enemy: Enemy): boolean => !isBraced(enemy) && !enemies[enemy.kind].dauntless && !(wall && enemies[enemy.kind].steady);

function isPowerUseful(battle: Battle, dragon: Fighter): boolean {
  const { power } = castingOf(battle, dragon)!;
  if (power.wisps) return battle.dragons.some((placed) => placed.id === dragon && darkCells(battle, placed).length > 0);
  if (power.wall || power.halts) return powerTargets(battle, dragon).some(({ enemy }) => canStop(power, enemy));
  if (isAimed(power)) return powerTargets(battle, dragon).length > (power.binds ? 1 : 0);
  if (power.ward) return battle.enemies.some(({ kind }) => !enemies[kind].steady);
  if (power.raises && battle.fallen.length === 0) return false;
  if (power.hastens) return battle.fighters.some((id) => id !== dragon && rechargeOf(battle, id) > 0);
  return battle.enemies.length > 0;
}

export function canUnleash(battle: Battle, dragon: Fighter): PowerCheck {
  const placed = battle.dragons.find((d) => d.id === dragon);
  if (!placed) return 'absent';
  if (soulOf(battle, dragon).sealed) return 'sealed';
  if (placed.held > 0) return 'held';
  if (isPowerless(battle, dragon)) return 'useless';
  if (rechargeOf(battle, dragon) > 0) return 'recharging';
  if (energyOf(battle, dragon) < powerCostOf(battle, dragon)) return 'energy';
  return isPowerUseful(battle, dragon) ? 'ok' : 'empty';
}

export function canCall(battle: Battle): boolean {
  const next = battle.spawns[battle.spawned];
  return battle.status === 'running' && next !== undefined && next.wave > battle.wave && next.tick > battle.tick + battle.ahead + 1;
}

function place(battle: Battle, dragon: Fighter, hex: Hex): void {
  if (canPlace(battle, dragon, hex) !== 'ok') return;
  earn(battle, seatOf(dragon), -costOf(battle, dragon));
  battle.returned = battle.returned.filter((sent) => sent.dragon !== dragon);
  battle.dragons.push({ id: dragon, hex, cooldown: FIRST_ATTACK_DELAY * PACE, held: 0, dulled: 0, attacks: 0, fury: 0, focus: 0, since: 0, lead: 0, arrived: battle.tick, felled: 0, molting: 0, trick: FIRST_ATTACK_DELAY, beats: 0, rolling: 0 });
  if (!battle.stats.placed.includes(dragon)) battle.stats.placed.push(dragon);
  battle.fingerprint = mix(mix(battle.fingerprint, hex.q), hex.r);
}

function retreat(battle: Battle, dragon: Fighter): void {
  const index = battle.dragons.findIndex((d) => d.id === dragon);
  if (index < 0) return;
  battle.dragons.splice(index, 1);
  blowOut(battle, dragon);
  cutWebs(battle, dragon);
  earn(battle, seatOf(dragon), refundOf(battle, dragon));
  battle.stats.retreats += 1;
  battle.fingerprint = mix(battle.fingerprint, index);
}

function bolts(battle: Battle, targets: readonly Candidate[], count: number): Candidate[] {
  const random = createRandom(battle.fingerprint);
  return Array.from({ length: count }, () => targets[random.below(targets.length)]!);
}

function gather(battle: Battle, targets: readonly Candidate[]): void {
  const routes = routeLengths(battle.level);
  const movable = targets.filter(({ enemy }) => !enemies[enemy.kind].steady && !enemies[enemy.kind].dauntless);
  if (movable.length === 0) return;
  const shareOf = ({ enemy }: Candidate): number => Math.trunc((enemy.progress * 1000) / routes[enemy.route].length);
  const meeting = Math.trunc(movable.reduce((sum, target) => sum + shareOf(target), 0) / movable.length);
  for (const { enemy } of movable) {
    const goal = Math.trunc((routes[enemy.route].length * meeting) / 1000);
    enemy.progress += enemies[enemy.kind].heavy ? Math.trunc((goal - enemy.progress) / 2) : goal - enemy.progress;
    enemy.heldBy = null;
  }
}

function spare({ stats }: Battle, dragon: Fighter, energy: number): void {
  if (energy > 0) stats.spared[dragon] = (stats.spared[dragon] ?? 0) + energy;
}

export function spentBy(battle: Battle, dragon: Fighter): number {
  const price = powerCostOf(battle, dragon);
  const energy = energyOf(battle, dragon);
  return dragonOf(dragon).power.coins ? Math.max(price, Math.min(energy, discounted(battle, dragon, energy))) : price;
}

function unleash(battle: Battle, dragon: Fighter, events: BattleEvent[]): void {
  if (canUnleash(battle, dragon) !== 'ok') return;
  const casting = castingOf(battle, dragon)!;
  const placed = battle.dragons.find((d) => d.id === dragon)!;
  const { coins } = casting.power;
  const energy = energyOf(battle, dragon);
  const paid = spentBy(battle, dragon);
  earn(battle, seatOf(dragon), -paid);
  spare(battle, dragon, (coins ? energy : powerCostOf({ level: battle.level, souls: {} }, dragon)) - paid);
  battle.stats.powers += 1;
  battle.recharge[dragon] = dragonOf(dragon).power.recharge;
  const spell = coins ? { ...casting, power: { ...casting.power, bolts: energy } } : casting;
  cast(battle, placed, casting.source === dragon ? spell : lengthened(battle, placed, spell), events);
  if (casting.source === dragon) battle.lastPower = { dragon, tick: battle.tick, coins: energy };
  const { encore } = soulOf(battle, dragon);
  if (encore) battle.encores.push({ dragon, tick: battle.tick + encore, casting: spell });
}

const lengthened = (battle: Battle, placed: PlacedDragon, casting: Casting): Casting => ({ ...casting, power: prolonged(battle, placed, casting.power, casting.source) });

function cast(battle: Battle, placed: PlacedDragon, { power, source, share }: Casting, events: BattleEvent[]): void {
  const { id: dragon } = placed;
  const caster = battle.dragons.find((d) => d.id === source);
  const aimed = targetsOf(battle, placed, power);
  const targets = power.bolts && aimed.length > 0 ? bolts(battle, aimed, power.bolts) : aimed;
  battle.stats.widestPower = Math.max(battle.stats.widestPower, new Set(targets.map(({ enemy }) => enemy.id)).size);
  for (const { enemy } of targets) overpower(battle, placed, enemy, power);
  if (power.wall) raiseWall(battle, placed, power);
  if (power.thorns) coverRoad(battle, placed, power);
  const trail = power.wisps ? layTrail(battle, placed, power.wisps, fireOf(definitionOf(battle, source), share)) : [];
  if (power.haste && power.haste.ticks > battle.haste.ticks) battle.haste = { ...power.haste };
  if (power.fury && caster) caster.fury = Math.max(caster.fury, power.fury.ticks);
  if (power.molt && caster) caster.molting = Math.max(caster.molting, power.molt);
  if (power.bloom) battle.bloom[seatOf(dragon)] = Math.max(battle.bloom[seatOf(dragon)]!, power.bloom);
  if (power.ward) battle.ward = Math.max(battle.ward, power.ward);
  if (power.rolls && caster) caster.rolling = Math.max(caster.rolling, power.rolls);
  if (power.shelter) shelter(battle, power.shelter);
  if (power.hastens) for (const id of battle.fighters) if (id !== dragon) battle.recharge[id] = Math.max(0, rechargeOf(battle, id) - power.hastens);
  for (let healed = 0; healed < (power.heals ?? 0); healed++) mend(battle, dragon, Infinity, events);
  if (power.binds) weave(battle, dragon, targets.map(({ enemy }) => enemy), power.binds, true);
  if (power.raises) raiseFallen(battle, placed, power.raises, definitionOf(battle, source).haunting!, power.prolongs);
  if (power.gathers) gather(battle, targets);
  const { rocks, strays } = power.rocks ? throwRocks(battle, placed, targets, power.rocks) : { rocks: [], strays: 0 };
  battle.fingerprint = mix(battle.fingerprint, targets.length);
  events.push({ type: 'power', dragon, source, targets: targets.map((t) => t.enemy.id), at: [...targets.map((t) => t.at), ...trail.map(toPlane)], rocks, strays });
}

function shelter(battle: Battle, ticks: number): void {
  battle.shelter = Math.max(battle.shelter, ticks);
  for (const placed of battle.dragons) {
    placed.held = 0;
    placed.dulled = 0;
  }
}

function repeatPowers(battle: Battle, events: BattleEvent[]): void {
  if (battle.encores.length === 0) return;
  const due = battle.encores.filter(({ tick }) => tick <= battle.tick);
  battle.encores = battle.encores.filter(({ tick }) => tick > battle.tick);
  for (const { dragon, casting } of due) {
    const placed = battle.dragons.find((d) => d.id === dragon);
    if (!placed || (isAimed(casting.power) && targetsOf(battle, placed, casting.power).length === 0)) continue;
    cast(battle, placed, lengthened(battle, placed, casting), events);
  }
}

function free(battle: Battle, dragon: Fighter, events: BattleEvent[]): void {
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

export function rechargeOf({ recharge }: Pick<Battle, 'recharge'>, dragon: Fighter): number {
  return recharge[dragon] ?? 0;
}

const extraOf = (tick: number, percent: number): number => Math.trunc((tick * percent) / 100) - Math.trunc(((tick - 1) * percent) / 100);

function rechargePowers(battle: Battle): void {
  for (const id of battle.fighters) {
    const left = rechargeOf(battle, id);
    if (left > 0) battle.recharge[id] = Math.max(0, left - 1 - (battle.isRefreshed ? extraOf(battle.tick, refreshOf(battle, id)) : 0));
  }
}

function arrive(battle: Battle, id: number, { kind, route, health }: Pick<Spawn, 'kind' | 'route' | 'health'>, progress: number): Enemy {
  return {
    id,
    kind,
    route,
    health,
    maxHealth: health,
    progress,
    burnTicks: 0,
    burnDamage: 0,
    burnedBy: null,
    slowTicks: 0,
    slowPercent: 0,
    poisonTicks: 0,
    poisonDamage: 0,
    poisonStacks: 0,
    poisonedBy: null,
    stunTicks: 0,
    swayed: 0,
    barred: 0,
    wall: 0,
    shell: enemies[kind].shell?.hits ?? 0,
    dropped: 0,
    rust: 0,
    bareTicks: 0,
    markTicks: 0,
    markPercent: 0,
    spores: null,
    trail: [],
    heldBy: null,
    born: battle.tick,
  };
}

function spawnDue(battle: Battle, events: BattleEvent[]): void {
  let next = battle.spawns[battle.spawned];
  while (next && next.tick <= battle.tick + battle.ahead) {
    if (next.wave > battle.wave) {
      battle.wave = next.wave;
      events.push({ type: 'wave', wave: next.wave });
    }
    battle.spawned += 1;
    battle.enemies.push(arrive(battle, battle.spawned, next, next.progress));
    next = battle.spawns[battle.spawned];
  }
}

interface Barrier {
  dragon: Fighter;
  hex: Hex;
  room: number;
}

const weightOf = (enemy: Enemy): number => (enemies[enemy.kind].heavy ? 2 : 1);

function barriersOf(battle: Battle): Barrier[] {
  if (battle.guards.length === 0) return [];
  const barriers = battle.dragons.flatMap(({ id, hex, held }): Barrier[] => {
    const { holds } = definitionOf(battle, id);
    return holds && held === 0 ? [{ dragon: id, hex, room: holds }] : [];
  });
  for (const enemy of battle.enemies) {
    if (!enemy.heldBy) continue;
    const barrier = barriers.find(({ dragon }) => dragon === enemy.heldBy);
    if (barrier && enemy.health > 0 && enemy.progress >= stopAt(battle, enemy, barrier) && !isDiving(enemy, battle.tick)) barrier.room -= weightOf(enemy);
    else enemy.heldBy = null;
  }
  return barriers;
}

function stopAt(battle: Battle, enemy: Enemy, { hex }: Barrier): number {
  const progress = progressAt(battle.level, enemy.route, hex);
  return progress === null ? Infinity : progress - STOP_BEFORE;
}

function wallAt(battle: Battle, enemy: Enemy, walls: readonly Zone[]): Zone | undefined {
  const { flies, steady, dauntless } = enemies[enemy.kind];
  if (walls.length === 0 || flies || steady || dauntless || isDiving(enemy, battle.tick)) return undefined;
  const at = enemyPosition(battle.level, enemy.progress, enemy.route);
  return walls.find((wall) => isInside(wall, at));
}

function isStopped(battle: Battle, enemy: Enemy, walls: readonly Zone[]): boolean {
  if (enemy.stunTicks > 0 || enemy.heldBy) return true;
  const wall = wallAt(battle, enemy, walls);
  if (!wall) enemy.barred = 0;
  else if (wall.id !== enemy.wall) {
    enemy.wall = wall.id;
    enemy.barred = swayFor(enemy, wall.left);
    if (!isBraced(enemy)) enemy.swayed += 1;
  }
  if (enemy.barred === 0) return false;
  enemy.barred -= 1;
  return true;
}

function advance(battle: Battle, enemy: Enemy, pace: number, barriers: readonly Barrier[]): void {
  const { speed: base, steady, dauntless } = enemies[enemy.kind];
  const from = enemy.progress;
  const speed = Math.trunc((base * pace * footingOf(battle.level, from, enemy.route)) / 10_000);
  enemy.progress += enemy.slowTicks > 0 ? Math.trunc((speed * (100 - enemy.slowPercent)) / 100) : speed;
  if (steady || dauntless || isDiving(enemy, battle.tick)) return;
  for (const barrier of barriers) {
    const stop = stopAt(battle, enemy, barrier);
    if (from > stop || enemy.progress < stop || barrier.room < weightOf(enemy)) continue;
    enemy.progress = stop;
    enemy.heldBy = barrier.dragon;
    barrier.room -= weightOf(enemy);
    return;
  }
}

function sicken(battle: Battle, enemy: Enemy): void {
  if (enemy.slowTicks > 0) enemy.slowTicks -= 1;
  if (enemy.stunTicks > 0) enemy.stunTicks -= 1;
  if (enemy.bareTicks > 0) enemy.bareTicks -= 1;
  if (enemy.burnTicks > 0) {
    enemy.burnTicks -= 1;
    if (enemy.burnedBy) hurt(battle, enemy.burnedBy, enemy, enemy.burnDamage);
  }
  if (enemy.poisonTicks > 0) {
    enemy.poisonTicks -= 1;
    if (enemy.poisonedBy) hurt(battle, enemy.poisonedBy, enemy, enemy.poisonDamage * enemy.poisonStacks);
  }
  if (enemy.markTicks > 0) enemy.markTicks -= 1;
  if (enemy.spores) enemy.spores = enemy.spores.left > 1 ? { ...enemy.spores, left: enemy.spores.left - 1 } : null;
}

function scald(battle: Battle, enemy: Enemy): void {
  if (!isMolten(battle.level, stepAt(battle.level, enemy.progress, enemy.route), battle.tick)) return;
  enemy.health -= Math.trunc((enemy.maxHealth * LAVA.burn) / (enemies[enemy.kind].steady ? 10_000 * STEADY_BURN : 10_000));
}

function moveEnemies(battle: Battle, events: BattleEvent[]): void {
  const { speed } = ruleOf(battle.level.rule);
  const routes = routeLengths(battle.level);
  const barriers = barriersOf(battle);
  const walls = battle.zones.length > 0 ? battle.zones.filter(({ kind }) => kind === 'wall') : battle.zones;
  for (const enemy of battle.enemies) {
    if (!isStopped(battle, enemy, walls)) advance(battle, enemy, speed, barriers);
    sicken(battle, enemy);
    if (battle.level.lava) scald(battle, enemy);
    if (enemy.health > 0 && enemy.progress >= routes[enemy.route].length) {
      battle.stats.leaks[enemy.kind] += 1;
      const isWarded = battle.ward > 0 && !enemies[enemy.kind].steady;
      if (enemies[enemy.kind].steady) battle.isToppled = true;
      if (!isWarded) battle.lives = Math.max(0, battle.lives - enemies[enemy.kind].damage);
      events.push({ type: 'leak', enemy: enemy.id, isWarded });
    }
  }
  battle.enemies = battle.enemies.filter((e) => e.health <= 0 || e.progress < routes[e.route].length);
  if (battle.ward > 0) battle.ward -= 1;
  if (battle.shelter > 0) battle.shelter -= 1;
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

function nearestStep({ path }: Level, at: Point): number {
  const away = path.map((hex) => squaredDistance(toPlane(hex), at));
  return away.indexOf(Math.min(...away));
}

function dropSoldiers(battle: Battle, events: BattleEvent[]): void {
  const landed: Enemy[] = [];
  for (const carrier of battle.enemies) {
    const { drops } = enemies[carrier.kind];
    const age = battle.tick - carrier.born;
    if (!drops || carrier.health <= 0 || carrier.dropped === drops.most || age === 0 || age % drops.every !== 0) continue;
    const from = enemyPosition(battle.level, carrier.progress, carrier.route);
    const health = Math.trunc((carrier.maxHealth * enemies[drops.enemy].health) / enemies[carrier.kind].health);
    carrier.dropped += 1;
    battle.hatched += 1;
    landed.push(arrive(battle, battle.spawns.length + battle.hatched, { kind: drops.enemy, route: 'path', health }, nearestStep(battle.level, from) * CELL_LENGTH));
    events.push({ type: 'drop', enemy: landed.at(-1)!.id, from });
  }
  battle.enemies.push(...landed);
}

function struggle(battle: Battle, placed: PlacedDragon): void {
  placed.held -= 1;
  placed.focus = 0;
  battle.stats.longestHold = Math.max(battle.stats.longestHold, NET.hold - placed.held);
}

function hasteOf(battle: Battle, { hex, id, fury }: PlacedDragon): number {
  let bonus = fury > 0 ? (dragonOf(id).power.fury?.percent ?? 0) : 0;
  if (battle.singers.length === 0) return bonus;
  const at = toPlane(hex);
  if (battle.haste.ticks > 0) bonus = Math.max(bonus, battle.haste.percent);
  for (const other of battle.dragons) {
    const { aura } = definitionOf(battle, other.id);
    if (!aura || other.id === id || other.held > 0 || squaredDistance(toPlane(other.hex), at) > squaredReach(rangeOf(battle, other.id, other.hex))) continue;
    bonus = Math.max(bonus, aura);
  }
  return bonus;
}

export function paceOf(battle: Battle, placed: PlacedDragon): number {
  const pace = (PACE + hasteOf(battle, placed)) * (isStruck(battle.level, placed.hex, battle.tick) ? 2 : 1);
  return placed.dulled > 0 ? Math.trunc((pace * (100 - VIAL.percent)) / 100) : pace;
}

function keepFocus(battle: Battle, placed: PlacedDragon, first: Candidate, candidates: readonly Candidate[]): Candidate {
  const reach = squaredReach(rangeOf(battle, placed.id, placed.hex));
  const kept = candidates.find(({ enemy, at }) => enemy.id === placed.focus && enemy.health > 0 && squaredDistance(toPlane(placed.hex), at) <= reach);
  if (kept) return kept;
  placed.focus = first.enemy.id;
  placed.since = battle.tick;
  return first;
}

function shareOf({ beam, fade = 0 }: DragonDefinition, lasted: number, jump: number): number {
  if (beam) return 100 + Math.min(beam.limit, beam.step * Math.trunc(lasted / TICKS_PER_SECOND));
  let share = 100;
  for (let i = 0; i < jump; i++) share = Math.trunc((share * (100 - fade)) / 100);
  return share;
}

function restAfter(battle: Battle, placed: PlacedDragon, cooldown: number): number {
  const { pace: own = 0, repeating } = soulOf(battle, placed.id);
  const pace = own + sumOf(giftsTo(battle, placed.id, placed.hex, 'banner'));
  if (isLucky(battle, repeating)) return Math.min(ECHO_DELAY, Math.trunc(cooldown / ECHO_SHARE)) * PACE;
  placed.lead += Math.trunc((cooldown * PACE * pace) / (100 + pace));
  const gained = placed.lead - (placed.lead % paceOf(battle, placed));
  placed.lead -= gained;
  return cooldown * PACE - gained;
}

function bind(battle: Battle, placed: PlacedDragon, binds: Binds, range: number, candidates: readonly Candidate[]): void {
  const origin = toPlane(placed.hex);
  const inRange = candidates.filter(({ enemy, at }) => enemy.health > 0 && squaredDistance(origin, at) <= squaredReach(range));
  const leaders = inRange.sort((a, b) => a.remaining - b.remaining || a.enemy.id - b.enemy.id).slice(0, binds.most);
  weave(battle, placed.id, leaders.map(({ enemy }) => enemy), binds, false);
}

function attack(battle: Battle, events: BattleEvent[]): void {
  let candidates: Candidate[] | undefined;
  for (const placed of battle.dragons) {
    if (placed.fury > 0) placed.fury -= 1;
    if (placed.dulled > 0) placed.dulled -= 1;
    if (placed.molting > 0) placed.molting -= 1;
    if (placed.held > 0) {
      struggle(battle, placed);
      continue;
    }
    if (placed.rolling > 0) roll(battle, placed, (candidates ??= livingEnemies(battle)), events);
    if (placed.cooldown > 0) {
      const pace = paceOf(battle, placed);
      placed.lead += Math.max(0, pace - placed.cooldown);
      placed.cooldown = Math.max(0, placed.cooldown - pace);
      continue;
    }
    if (isHalted(battle.level, placed.hex, battle.tick) && !isSheltered(battle, placed)) continue;
    const own = definitionOf(battle, placed.id);
    if (own.wisps && !own.wisps.every) {
      const laid = layWisp(battle, placed, fireOf(own));
      if (!laid) continue;
      placed.cooldown = restAfter(battle, placed, own.cooldown);
      placed.attacks += 1;
      events.push({ type: 'attack', dragon: placed.id, targets: [], at: [toPlane(laid.hex)], fierce: false });
      keepBeat(battle, placed, (candidates ??= livingEnemies(battle)), events);
      continue;
    }
    candidates ??= livingEnemies(battle);
    const aim = aimOf(battle, placed, candidates, own);
    if (!aim) continue;
    const { dragon, strike, front, range, model } = aim;
    const targets = dragon.beam ? [keepFocus(battle, placed, aim.targets[0]!, candidates)] : aim.targets;
    const fierce = isLucky(battle, soulOf(battle, placed.id).doubling);
    const blow = fierce ? doubled(strike) : strike;
    const first = front && fierce ? doubled(front) : front;
    placed.cooldown = restAfter(battle, placed, dragon.cooldown);
    placed.attacks += 1;
    targets.forEach(({ enemy }, jump) => {
      const share = shareOf(dragon, battle.tick - placed.since, jump);
      const isFaint = first !== undefined && jump === 0 && blow.damage * share < first.damage * 100;
      wound(battle, placed, enemy, isFaint ? first : blow, isFaint ? 100 : share);
    });
    if (blow.binds) bind(battle, placed, blow.binds, range, candidates);
    if (blow.thorns) grow(battle, placed, targets[0]!.at, blow.thorns);
    events.push({ type: 'attack', dragon: placed.id, targets: targets.map((t) => t.enemy.id), at: targets.map((t) => t.at), fierce, ...(model && { model }), ...(dragon.breaths && { breath: (placed.attacks - 1) % dragon.breaths.cycle.length }) });
    keepBeat(battle, placed, candidates, events);
  }
  if (battle.haste.ticks > 0) battle.haste.ticks -= 1;
}

function harvest(battle: Battle, { kind }: Enemy, at: Point): number[] {
  const { energy, killsPerEnergy } = enemies[kind];
  if (battle.kills[kind] % killsPerEnergy !== 0) return battle.energy.map(() => 0);
  const worths = battle.bloom.map((ticks) => (ticks > 0 ? 2 : 1));
  const harvested = battle.energy.map(() => 0);
  const gleaned = battle.energy.map(() => 0);
  for (const { id, hex, held } of battle.dragons) {
    const { harvest: grown = 0 } = definitionOf(battle, id);
    const { gleaning } = soulOf(battle, id);
    if ((!grown && !gleaning) || held > 0 || squaredDistance(toPlane(hex), at) > squaredReach(rangeOf(battle, id, hex))) continue;
    const seat = seatOf(id);
    harvested[seat] = Math.max(harvested[seat]!, grown);
    if (!isLucky(battle, gleaning)) continue;
    gleaned[seat]! += 1;
    spare(battle, id, worths[seat]!);
  }
  return worths.map((worth, seat) => (energy + harvested[seat]! + gleaned[seat]!) * worth);
}

function release(battle: Battle, { kind, route, maxHealth, progress }: Enemy): Enemy[] {
  const { brood, health } = enemies[kind];
  if (!brood) return [];
  const share = Math.trunc((maxHealth * enemies[brood.enemy].health) / health);
  return Array.from({ length: brood.count * ruleOf(battle.level.rule).swarm }, (_, i) => {
    battle.hatched += 1;
    return arrive(battle, battle.spawns.length + battle.hatched, { kind: brood.enemy, route, health: share }, Math.max(0, progress - i * BROOD_GAP));
  });
}

function collectDefeated(battle: Battle, events: BattleEvent[]): void {
  const released: Enemy[] = [];
  for (const enemy of battle.enemies) {
    if (enemy.health > 0) continue;
    battle.kills[enemy.kind] += 1;
    const at = enemyPosition(battle.level, enemy.progress, enemy.route);
    const energy = harvest(battle, enemy, at);
    battle.energy = battle.energy.map((kept, seat) => kept + energy[seat]!);
    countFelled(battle, at, events);
    bury(battle, enemy, at);
    released.push(...release(battle, enemy));
    events.push({ type: 'death', enemy: enemy.id, kind: enemy.kind, at, energy });
  }
  battle.enemies = [...battle.enemies.filter((e) => e.health > 0), ...released];
  battle.bloom.forEach((ticks, seat) => (battle.bloom[seat] = Math.max(0, ticks - 1)));
}

function updateStatus(battle: Battle, events: BattleEvent[]): void {
  if (battle.lives === 0 && !relight(battle, events)) battle.status = 'lost';
  else if (battle.spawned === battle.spawns.length && battle.enemies.length === 0) battle.status = 'won';
  else if (battle.tick >= MAX_TICKS) battle.status = 'lost';
  if (battle.status !== 'running') events.push({ type: 'end', status: battle.status });
}

function updateFingerprint(battle: Battle): void {
  let fingerprint = battle.energy.reduce(mix, mix(battle.fingerprint, battle.lives));
  for (const enemy of battle.enemies) fingerprint = mix(mix(fingerprint, enemy.progress), enemy.health);
  battle.fingerprint = fingerprint;
}

export function step(battle: Battle, commands: readonly Command[]): BattleEvent[] {
  const events: BattleEvent[] = [];
  if (battle.status !== 'running') return events;
  for (const command of commands) applyCommand(battle, command, events);
  battle.tick += 1;
  rechargePowers(battle);
  repeatPowers(battle, events);
  spawnDue(battle, events);
  moveEnemies(battle, events);
  healEnemies(battle);
  tendZones(battle);
  tendWisps(battle, events);
  tendTricks(battle, events);
  leaveTrail(battle);
  tendWebs(battle);
  tendGhosts(battle);
  landRocks(battle, events);
  attack(battle, events);
  throwNets(battle, events);
  throwVials(battle, events);
  hurlHarpoons(battle, events);
  forgeShells(battle, events);
  dropSoldiers(battle, events);
  burstSpores(battle, events);
  collectDefeated(battle, events);
  updateStatus(battle, events);
  updateFingerprint(battle);
  return events;
}

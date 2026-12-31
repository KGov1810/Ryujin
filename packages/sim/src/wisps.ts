import type { Battle, BattleEvent, PlacedDragon } from './battle.ts';
import { doubled, ensouled, isLucky } from './blows.ts';
import type { DragonDefinition } from './dragons.ts';
import { enemies } from './enemies.ts';
import type { Fighter } from './fighters.ts';
import { definitionOf } from './fusions.ts';
import { sameHex, squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Hex } from './hex.ts';
import { rangeOf } from './reach.ts';
import { roadCells } from './routes.ts';
import { soulOf } from './souls.ts';
import { byAdvance, isWalking, livingEnemies } from './targets.ts';
import type { Candidate } from './targets.ts';
import { STEADY_SLOW, wound } from './wounds.ts';

const TOUCH = 800;

export interface Wisp {
  id: number;
  dragon: Fighter;
  hex: Hex;
  isStrewn: boolean;
  damage: number;
  radius: number;
  hold?: number;
}

type Fire = Pick<Wisp, 'damage' | 'radius' | 'hold'>;

export const fireOf = ({ damage, wisps }: Pick<DragonDefinition, 'damage' | 'wisps'>, share = 100): Fire => ({ damage: (damage * share) / 100, radius: wisps!.radius, ...(wisps!.hold && { hold: Math.trunc((wisps!.hold * share) / 100) }) });

function light(battle: Battle, { id }: PlacedDragon, hex: Hex, isStrewn: boolean, fire: Fire): Wisp {
  battle.grown += 1;
  const wisp = { id: battle.grown, dragon: id, hex, isStrewn, ...fire };
  battle.wisps.push(wisp);
  return wisp;
}

const litOn = ({ wisps }: Battle, { id }: PlacedDragon, hex: Hex): number => wisps.filter((wisp) => wisp.dragon === id && sameHex(wisp.hex, hex)).length;

export function nextWisp(battle: Battle, placed: PlacedDragon): Hex | null {
  const { most } = definitionOf(battle, placed.id).wisps!;
  if (battle.wisps.filter(({ dragon, isStrewn }) => dragon === placed.id && !isStrewn).length >= most) return null;
  const origin = toPlane(placed.hex);
  const away = (hex: Hex): number => squaredDistance(origin, toPlane(hex));
  const reach = squaredReach(rangeOf(battle, placed.id, placed.hex));
  const [darkest] = roadCells(battle.level).filter((hex) => away(hex) <= reach).sort((a, b) => litOn(battle, placed, a) - litOn(battle, placed, b) || away(a) - away(b));
  return darkest ?? null;
}

export function layWisp(battle: Battle, placed: PlacedDragon, fire: Fire): Wisp | null {
  const hex = nextWisp(battle, placed);
  return hex && light(battle, placed, hex, false, fire);
}

export const darkCells = (battle: Battle, placed: PlacedDragon): Hex[] => roadCells(battle.level).filter((hex) => litOn(battle, placed, hex) === 0);

export function layTrail(battle: Battle, placed: PlacedDragon, count: number, fire: Fire): Hex[] {
  const road = darkCells(battle, placed);
  const lit = Math.min(count, road.length);
  const cells = Array.from({ length: lit }, (_, i) => road[Math.trunc((i * (road.length - 1)) / Math.max(1, lit - 1))]!);
  for (const hex of cells) light(battle, placed, hex, true, fire);
  return cells;
}

export function blowOut(battle: Battle, dragon: Fighter): void {
  battle.wisps = battle.wisps.filter((wisp) => wisp.dragon !== dragon);
}

const isTouching = ({ hex }: Wisp, { enemy, at }: Candidate): boolean => enemy.health > 0 && squaredDistance(toPlane(hex), at) <= TOUCH * TOUCH;

function isStoppable({ enemy }: Candidate): boolean {
  const { dauntless, steady } = enemies[enemy.kind];
  return !dauntless && (steady ? enemy.slowTicks === 0 || enemy.slowPercent < STEADY_SLOW : enemy.stunTicks === 0);
}

function snare(battle: Battle, placed: PlacedDragon, wisp: Wisp, crowd: readonly Candidate[], events: BattleEvent[]): void {
  const [caught] = crowd.filter((near) => isTouching(wisp, near) && isStoppable(near)).sort(byAdvance);
  wound(battle, placed, caught!.enemy, { damage: 0, stun: wisp.hold! });
  events.push({ type: 'impact', kind: 'snare', dragon: wisp.dragon, targets: [caught!.enemy.id], at: [toPlane(wisp.hex)] });
}

function burst(battle: Battle, placed: PlacedDragon, wisp: Wisp, crowd: readonly Candidate[], events: BattleEvent[]): void {
  const { damage, radius } = wisp;
  const at = toPlane(wisp.hex);
  const strike = ensouled(battle, placed.id, { damage });
  const blow = isLucky(battle, soulOf(battle, placed.id).doubling) ? doubled(strike) : strike;
  const hit = crowd.filter(({ enemy, at: place }) => enemy.health > 0 && squaredDistance(at, place) <= radius * radius);
  for (const { enemy } of hit) wound(battle, placed, enemy, blow);
  events.push({ type: 'impact', kind: 'wisp', dragon: wisp.dragon, targets: hit.map(({ enemy }) => enemy.id), at: [at] });
}

export function tendWisps(battle: Battle, events: BattleEvent[]): void {
  if (battle.wisps.length === 0) return;
  let crowd: Candidate[] | undefined;
  battle.wisps = battle.wisps.filter((wisp) => {
    const placed = battle.dragons.find(({ id }) => id === wisp.dragon);
    if (!placed) return false;
    crowd ??= livingEnemies(battle).filter(isWalking);
    if (!crowd.some((near) => isTouching(wisp, near) && (!wisp.hold || isStoppable(near)))) return true;
    (wisp.hold ? snare : burst)(battle, placed, wisp, crowd, events);
    return false;
  });
}

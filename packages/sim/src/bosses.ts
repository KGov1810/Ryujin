import type { Battle, BattleEvent, Enemy, PlacedDragon } from './battle.ts';
import { cutWebs } from './bonds.ts';
import { isSheltered } from './company.ts';
import { enemies } from './enemies.ts';
import type { Beat, EnemyDefinition, Vial } from './enemies.ts';
import { mix } from './fingerprint.ts';
import { squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Point } from './hex.ts';
import { enemyPosition } from './routes.ts';
import { livingEnemies } from './targets.ts';
import { blowOut } from './wisps.ts';

export function beatOf({ net, vial, harpoon, forge }: EnemyDefinition): Beat | undefined {
  return net ?? vial ?? harpoon ?? forge;
}

export function ticksUntilSkill({ first, every }: Beat, age: number): number {
  return age < first ? first - age : every - ((age - first) % every);
}

function isDue({ health, born }: Enemy, tick: number, { first, every }: Beat): boolean {
  const age = tick - born;
  return health > 0 && age >= first && (age - first) % every === 0;
}

export function nearestTo(from: Point, placed: readonly PlacedDragon[]): PlacedDragon | undefined {
  const away = ({ hex }: PlacedDragon): number => squaredDistance(from, toPlane(hex));
  return placed.reduce<PlacedDragon | undefined>((best, d) => (!best || away(d) < away(best) ? d : best), undefined);
}

export function throwNets(battle: Battle, events: BattleEvent[]): void {
  for (const hunter of battle.enemies) {
    const { net } = enemies[hunter.kind];
    if (!net || !isDue(hunter, battle.tick, net)) continue;
    const from = enemyPosition(battle.level, hunter.progress, hunter.route);
    const caught = nearestTo(from, battle.dragons.filter((d) => d.held === 0 && !isSheltered(battle, d)));
    if (!caught) continue;
    caught.held = net.hold;
    battle.fingerprint = mix(battle.fingerprint, battle.dragons.indexOf(caught));
    events.push({ type: 'net', dragon: caught.id, from });
  }
}

export function splashOf({ dragons: placed, splashes }: Pick<Battle, 'dragons' | 'splashes'>, { range }: Vial): { at: Point; splashed: PlacedDragon[] } {
  let best = { at: { x: 0, z: 0 }, splashed: [] as PlacedDragon[] };
  const countOf = ({ id }: PlacedDragon): number => splashes[id] ?? 0;
  const fewest = Math.min(...placed.map(countOf));
  for (const target of placed) {
    if (countOf(target) > fewest) continue;
    const at = toPlane(target.hex);
    const splashed = placed.filter((other) => squaredDistance(at, toPlane(other.hex)) <= squaredReach(range));
    if (splashed.length > best.splashed.length) best = { at, splashed };
  }
  return best;
}

export function throwVials(battle: Battle, events: BattleEvent[]): void {
  for (const thrower of battle.enemies) {
    const { vial } = enemies[thrower.kind];
    if (!vial || !isDue(thrower, battle.tick, vial)) continue;
    const { at, splashed } = splashOf({ dragons: battle.dragons.filter((d) => !isSheltered(battle, d)), splashes: battle.splashes }, vial);
    if (splashed.length === 0) continue;
    for (const placed of splashed) {
      placed.dulled = Math.max(placed.dulled, Math.min(vial.most, vial.ticks * splashed.length));
      battle.splashes[placed.id] = (battle.splashes[placed.id] ?? 0) + 1;
    }
    battle.stats.widestVial = Math.max(battle.stats.widestVial, splashed.length);
    battle.fingerprint = mix(battle.fingerprint, splashed.length);
    events.push({ type: 'vial', dragons: splashed.map(({ id }) => id), from: enemyPosition(battle.level, thrower.progress, thrower.route), at });
  }
}

export function hurlHarpoons(battle: Battle, events: BattleEvent[]): void {
  for (const { since } of battle.returned) battle.stats.longestAway = Math.max(battle.stats.longestAway, battle.tick - since);
  for (const hunter of battle.enemies) {
    const { harpoon } = enemies[hunter.kind];
    if (!harpoon || !isDue(hunter, battle.tick, harpoon)) continue;
    const from = enemyPosition(battle.level, hunter.progress, hunter.route);
    const caught = nearestTo(from, battle.dragons.filter((d) => !isSheltered(battle, d)));
    if (!caught) continue;
    const index = battle.dragons.indexOf(caught);
    battle.dragons.splice(index, 1);
    blowOut(battle, caught.id);
    cutWebs(battle, caught.id);
    battle.returned.push({ dragon: caught.id, since: battle.tick });
    battle.fingerprint = mix(battle.fingerprint, index);
    events.push({ type: 'harpoon', dragon: caught.id, from, hex: caught.hex });
  }
}

export function forgeShells(battle: Battle, events: BattleEvent[]): void {
  for (const smith of battle.enemies) {
    const { forge } = enemies[smith.kind];
    if (!forge || !isDue(smith, battle.tick, forge)) continue;
    const from = enemyPosition(battle.level, smith.progress, smith.route);
    const escort = livingEnemies(battle).filter(({ enemy, at }) => enemy !== smith && squaredDistance(from, at) <= squaredReach(forge.range)).map(({ enemy }) => enemy);
    const armed = escort.length > 0 ? escort : [smith];
    for (const enemy of armed) if (enemy.bareTicks === 0) enemy.shell = Math.max(enemy.shell, forge.hits);
    battle.stats.widestForge = Math.max(battle.stats.widestForge, escort.length);
    battle.fingerprint = mix(battle.fingerprint, armed.length);
    events.push({ type: 'forge', enemies: armed.map(({ id }) => id), from });
  }
}

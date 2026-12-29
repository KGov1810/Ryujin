import type { Battle, BattleEvent, PlacedDragon } from './battle.ts';
import type { Rockfall } from './dragons.ts';
import type { Fighter } from './fighters.ts';
import { mix } from './fingerprint.ts';
import type { Point } from './hex.ts';
import { createRandom } from './random.ts';
import { enemyPosition } from './routes.ts';
import { isDiving } from './targets.ts';
import type { Candidate } from './targets.ts';
import { against, damageOf, hurt } from './wounds.ts';

export interface Rock {
  enemy: number;
  at: Point;
}

export interface Volley {
  dragon: Fighter;
  tick: number;
  damage: number;
  targets: number[];
}

export function throwRocks(battle: Battle, placed: PlacedDragon, targets: readonly Candidate[], { least, most, perEnemy, damage, delay }: Rockfall): { rocks: Rock[]; strays: number } {
  const random = createRandom(battle.fingerprint);
  const count = least + random.below(most - least + 1);
  const places = targets.filter(({ enemy }) => enemy.health > 0).map(({ enemy, at }) => ({ enemy: enemy.id, at, room: perEnemy }));
  const rocks: Rock[] = [];
  while (rocks.length < count) {
    const open = places.filter(({ room }) => room > 0);
    if (open.length === 0) break;
    const place = open[random.below(open.length)]!;
    place.room -= 1;
    rocks.push({ enemy: place.enemy, at: place.at });
  }
  battle.fingerprint = mix(battle.fingerprint, count);
  battle.volleys.push({ dragon: placed.id, tick: battle.tick + delay + 1, damage: damageOf(battle, placed, damage), targets: rocks.map(({ enemy }) => enemy) });
  return { rocks, strays: count - rocks.length };
}

export function landRocks(battle: Battle, events: BattleEvent[]): void {
  const landing = battle.volleys.filter(({ tick }) => tick <= battle.tick);
  if (landing.length === 0) return;
  battle.volleys = battle.volleys.filter(({ tick }) => tick > battle.tick);
  for (const { dragon, damage, targets } of landing) {
    const hit = targets.flatMap((target) => battle.enemies.filter((enemy) => enemy.id === target && enemy.health > 0 && !isDiving(enemy, battle.tick)));
    for (const enemy of hit) hurt(battle, dragon, enemy, against(battle, dragon, enemy, damage));
    events.push({ type: 'impact', kind: 'rock', dragon, targets: hit.map(({ id }) => id), at: hit.map(({ progress, route }) => enemyPosition(battle.level, progress, route)) });
  }
}

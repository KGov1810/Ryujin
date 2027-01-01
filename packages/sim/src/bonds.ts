import type { Battle, Enemy } from './battle.ts';
import type { Binds } from './dragons.ts';
import { enemies } from './enemies.ts';
import type { Fighter } from './fighters.ts';
import { isDiving } from './targets.ts';

export interface Web {
  dragon: Fighter;
  enemies: number[];
  share: number;
  left: number;
  rest: number;
  isWide: boolean;
}

const REST = 10;

export function weave(battle: Battle, dragon: Fighter, bound: readonly Enemy[], { share, ticks }: Pick<Binds, 'share' | 'ticks'>, isWide: boolean): void {
  const isRenewed = (web: Web): boolean => web.dragon === dragon && web.isWide === isWide;
  const rest = battle.webs.find(isRenewed)?.rest ?? 0;
  battle.webs = battle.webs.filter((web) => !isRenewed(web));
  if (bound.length > 1) battle.webs.push({ dragon, enemies: bound.map(({ id }) => id), share, left: ticks, rest, isWide });
}

export function cutWebs(battle: Battle, dragon: Fighter): void {
  battle.webs = battle.webs.filter((web) => web.dragon !== dragon);
}

export function tendWebs(battle: Battle): void {
  if (battle.webs.length === 0) return;
  for (const web of battle.webs) {
    web.left -= 1;
    if (web.rest > 0) web.rest -= 1;
  }
  battle.webs = battle.webs.filter(({ left }) => left > 0);
}

export function pullWebs({ webs, enemies: crowd, stats, tick }: Battle, wounded: Enemy, felt: number): void {
  const pulls = new Map<number, Web>();
  for (const web of webs) {
    if (web.rest > 0 || !web.enemies.includes(wounded.id)) continue;
    web.rest = REST;
    for (const id of web.enemies) if ((pulls.get(id)?.share ?? 0) < web.share) pulls.set(id, web);
  }
  if (pulls.size === 0) return;
  for (const enemy of crowd) {
    const web = pulls.get(enemy.id);
    if (!web || enemy === wounded || enemy.health <= 0 || isDiving(enemy, tick)) continue;
    const pulled = Math.trunc((felt * web.share) / (enemies[enemy.kind].steady ? 200 : 100));
    stats.dealt[web.dragon] = (stats.dealt[web.dragon] ?? 0) + Math.min(pulled, enemy.health);
    enemy.health -= pulled;
  }
}

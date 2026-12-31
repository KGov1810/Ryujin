import type { Battle, BattleEvent } from './battle.ts';
import { squaredDistance } from './hex.ts';
import { enemyPosition } from './routes.ts';
import { livingEnemies } from './targets.ts';
import { hurt, throughArmor } from './wounds.ts';

export function burstSpores(battle: Battle, events: BattleEvent[]): void {
  if (!battle.isSporing) return;
  let ripe = battle.enemies.filter(({ health, spores }) => health <= 0 && spores);
  while (ripe.length > 0) {
    for (const dead of ripe) {
      const { damage, radius, dragon } = dead.spores!;
      dead.spores = null;
      const at = enemyPosition(battle.level, dead.progress, dead.route);
      const hit = livingEnemies(battle).filter((near) => squaredDistance(at, near.at) <= radius * radius);
      for (const { enemy } of hit) hurt(battle, dragon, enemy, throughArmor(battle, dragon, enemy, damage));
      events.push({ type: 'impact', kind: 'spore', dragon, targets: hit.map(({ enemy }) => enemy.id), at: [at] });
    }
    ripe = battle.enemies.filter(({ health, spores }) => health <= 0 && spores);
  }
}

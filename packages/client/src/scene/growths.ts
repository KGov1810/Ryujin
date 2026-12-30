import { dragonOf, stageOf } from '@ryujin/sim';
import type { Battle, Fighter } from '@ryujin/sim';
import { hatch } from './casts/tatsuko.ts';
import type { DragonView } from './dragons.ts';
import type { Effects } from './effects.ts';
import { approach } from './ground.ts';
import { isCalm } from './motion.ts';

const SIZES = [0.55, 0.8, 1.08] as const;
const GROWING = 1.6;

export const sizeOf = (stage: number): number => SIZES[stage] ?? 1;

export class Growths {
  private readonly sizes = new Map<Fighter, number>();
  private readonly stages = new Map<Fighter, number>();

  update(battle: Battle, views: ReadonlyMap<Fighter, DragonView>, elapsed: number, effects: Effects): void {
    for (const id of this.stages.keys()) if (!views.has(id)) for (const kept of [this.sizes, this.stages]) kept.delete(id);
    for (const placed of battle.dragons) {
      const view = views.get(placed.id);
      if (!view || !dragonOf(placed.id).molts) continue;
      const stage = stageOf(battle, placed);
      const before = this.stages.get(placed.id);
      if (before !== undefined && stage > before && placed.molting === 0) hatch(effects, view.object.position, sizeOf(stage));
      const size = isCalm() ? sizeOf(stage) : approach(this.sizes.get(placed.id) ?? sizeOf(stage), sizeOf(stage), elapsed * GROWING);
      this.stages.set(placed.id, stage);
      this.sizes.set(placed.id, size);
      view.grow(size);
    }
  }
}

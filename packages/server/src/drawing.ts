import { drawDragon, dragons, fateOf, recycledShards } from '@ryujin/sim';
import type { DragonProgress, Draw } from './protocol.ts';

type Copies = Pick<DragonProgress, 'id' | 'fusions' | 'spares'>;

export function drawDragons(count: number, owned: readonly Copies[], below: (bound: number) => number): Omit<Draw, 'at'>[] {
  const copies = new Map(owned.map(({ id, fusions, spares }) => [id, { fusions, spares }]));
  return Array.from({ length: count }, () => {
    const dragon = drawDragon(below);
    const known = copies.get(dragon);
    const fate = fateOf(known);
    if (!known) copies.set(dragon, { fusions: 0, spares: 0 });
    else if (fate === 'spare') known.spares += 1;
    return { dragon, fate, shards: fate === 'shards' ? recycledShards[dragons[dragon].rarity] : 0 };
  });
}

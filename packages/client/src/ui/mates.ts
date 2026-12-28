import { HEALTH_UNIT, seatOf } from '@ryujin/sim';
import type { Battle } from '@ryujin/sim';
import type { LiveBattle, RoomState } from '@ryujin/server/protocol';
import { COLORS } from '../live/colors.ts';
import { element } from './dom.ts';
import { formatCount } from './summon-texts.ts';
import { create } from './summon-tiles.ts';

export function sharesOf({ energy, stats }: Pick<Battle, 'energy' | 'stats'>): number[] {
  const shares = energy.map(() => 0);
  for (const [id, dealt] of Object.entries(stats.dealt) as [Parameters<typeof seatOf>[0], number][]) shares[seatOf(id)]! += dealt;
  return shares.map((dealt) => Math.round(dealt / HEALTH_UNIT));
}

export function showMates({ names }: LiveBattle, room: RoomState | null): void {
  element('mates').replaceChildren(
    ...names.map((name, seat) => {
      const mate = room?.mates.find((other) => other.name === name);
      const row = create('li', mate?.isHere ? '' : 'is-away', mate?.isFast ? `${name}, ×2` : name);
      row.style.setProperty('--seat', COLORS[seat]!);
      return row;
    }),
  );
}

export function showShares(live: LiveBattle | null, battle: Battle): void {
  const report = element('mates-report');
  report.hidden = !live;
  if (!live) return;
  const shares = sharesOf(battle);
  const most = Math.max(1, ...shares);
  report.replaceChildren(
    ...live.names.map((name, seat) => {
      const [row, bar] = [create('li'), create('div', 'bar')];
      row.style.setProperty('--seat', COLORS[seat]!);
      bar.style.setProperty('--share', String(shares[seat]! / most));
      bar.append(create('i'));
      row.append(create('strong', '', name), create('span', '', `${formatCount(shares[seat]!)}\u00a0dégâts`), bar);
      return row;
    }),
  );
}

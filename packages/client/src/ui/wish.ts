import type { LiveBattle, RoomNews, RoomState, WishKind } from '@ryujin/server/protocol';
import { COLORS } from '../live/colors.ts';
import { listed } from './bestiary.ts';
import { element, setText } from './dom.ts';

type Asked = Extract<RoomNews, { type: 'wish' }>;
type Ended = Extract<RoomNews, { type: 'wished' }>;
type Names = Pick<LiveBattle, 'names' | 'seat'>;

const desires: Readonly<Record<WishKind, string>> = { wave: 'lancer la vague suivante', pace: 'passer en vitesse ×2' };

export function wishText({ kind, seat, yes }: Asked, { names, seat: mine }: Names, room: RoomState | null): string {
  if (!yes.includes(mine)) return `${names[seat]} veut ${desires[kind]}.`;
  const isHere = (name: string): boolean => room?.mates.some((mate) => mate.name === name && mate.isHere) ?? true;
  const awaited = names.filter((name, other) => !yes.some((agreed) => agreed === other) && isHere(name));
  return `Tu veux ${desires[kind]}. On attend ${listed(awaited)}.`;
}

export function endingText({ kind, seat, ending }: Ended, { names, seat: mine }: Names): string {
  if (ending === 'refused') return seat === mine ? '' : `${names[seat]} préfère attendre.`;
  if (ending === 'late') return 'Tout le monde n’a pas répondu : rien ne change.';
  return ending === 'granted' && kind === 'pace' ? 'Vitesse ×2 !' : '';
}

export class WishBox {
  private readonly box = element('wish');
  private readonly left = element('wish-left');

  private kind: WishKind = 'wave';

  constructor(answer: (kind: WishKind, isYes: boolean) => void) {
    element('wish-yes').addEventListener('click', () => answer(this.kind, true));
    element('wish-no').addEventListener('click', () => answer(this.kind, false));
  }

  show(wish: Asked, live: Names, room: RoomState | null): void {
    const wasHidden = this.box.hidden;
    this.box.hidden = false;
    this.kind = wish.kind;
    this.box.style.setProperty('--seat', COLORS[wish.seat]!);
    setText(element('wish-text'), wishText(wish, live, room));
    element('wish-answers').hidden = wish.yes.includes(live.seat);
    if (wasHidden) this.left.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-100%)' }], { duration: Math.max(0, wish.left), fill: 'forwards' });
  }

  hide(): void {
    this.box.hidden = true;
  }
}

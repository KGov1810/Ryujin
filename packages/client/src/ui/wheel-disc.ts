import { ODDS_UNIT, prizes } from '@ryujin/sim';
import type { PrizeId } from '@ryujin/sim';

export interface Slice {
  prize: PrizeId;
  from: number;
  to: number;
}

const TURN = 360;
const RADIUS = 90;
const RIM = 95;
const STUDS = 24;
const EDGE = 0.2;
const JEWEL = 7;
const order: readonly PrizeId[] = ['shards-10', 'shards-200', 'shards-15', 'summon', 'shards-10', 'shards-25', 'soul', 'experience', 'shards-10', 'shards-50', 'shards-15', 'shards-25'];

const marks: Readonly<Record<PrizeId, string>> = {
  'shards-10': '<b>10</b><i class="shard"></i>',
  'shards-15': '<b>15</b><i class="shard"></i>',
  'shards-25': '<b>25</b><i class="shard"></i>',
  'shards-50': '<b>50</b><i class="shard"></i>',
  'shards-200': '',
  experience: '<b>Exp.</b>',
  soul: '<i class="wheel-egg"></i>',
  summon: '<i class="wheel-gate"></i>',
};

function cut(): Slice[] {
  let at = 0;
  return order.map((prize) => {
    const from = at;
    at += (prizes[prize].odds / ODDS_UNIT / order.filter((other) => other === prize).length) * TURN;
    return { prize, from, to: at };
  });
}

export const slices: readonly Slice[] = cut();

export const middleOf = ({ from, to }: Slice): number => (from + to) / 2;

export const wrap = (angle: number): number => ((angle % TURN) + TURN) % TURN;

export function sliceUnder(rotation: number): Slice {
  const top = wrap(-rotation);
  return slices.find(({ to }) => top < to) ?? slices.at(-1)!;
}

export function restOf(prize: PrizeId, luck: () => number): number {
  const candidates = slices.filter((slice) => slice.prize === prize);
  const { from, to } = candidates[Math.floor(luck() * candidates.length)]!;
  return wrap(-(from + (to - from) * (EDGE + (1 - 2 * EDGE) * luck())));
}

function pointAt(angle: number, radius: number): string {
  const turned = (angle / TURN) * 2 * Math.PI;
  return `${(Math.sin(turned) * radius).toFixed(3)} ${(-Math.cos(turned) * radius).toFixed(3)}`;
}

const drawSlice = ({ prize, from, to }: Slice): string => `<path data-prize="${prize}" d="M0 0L${pointAt(from, RADIUS)}A${RADIUS} ${RADIUS} 0 0 1 ${pointAt(to, RADIUS)}Z"/>`;

const drawStud = (_: unknown, index: number): string => `<circle class="wheel-stud" cx="0" cy="${-RIM}" r="1.7" transform="rotate(${(index + 0.5) * (TURN / STUDS)})"/>`;

function drawJewel(): string {
  const middle = middleOf(slices.find(({ prize }) => prize === 'shards-200')!);
  return `<path class="wheel-jewel" d="M0 ${-JEWEL}L${JEWEL * 0.7} 0 0 ${JEWEL} ${-JEWEL * 0.7} 0Z" transform="translate(${pointAt(middle, RIM)}) rotate(${middle})"/>`;
}

const drawMark = ({ prize }: Slice): string => `<span class="wheel-mark" data-prize="${prize}">${marks[prize]}</span>`;

export const discMarkup = (): string => `<svg viewBox="-103 -103 206 206">${slices.map(drawSlice).join('')}<circle class="wheel-rim" r="${RIM}"/><circle class="wheel-lip" r="${RADIUS}"/>${Array.from({ length: STUDS }, drawStud).join('')}${drawJewel()}</svg>${slices.map(drawMark).join('')}`;

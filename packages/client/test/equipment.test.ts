import type { SoulId } from '@ryujin/sim';
import type { OwnedSoul, Player, WearRequest } from '@ryujin/server/protocol';
import { beforeEach, expect, it, vi } from 'vitest';
import { ServerError } from '../src/account.ts';
import type { Account } from '../src/account.ts';
import { Equipment } from '../src/ui/equipment.ts';
import { explain } from '../src/ui/messages.ts';
import type { SoulOffer, SoulPicker } from '../src/ui/soul-picker.ts';
import { noQuests } from './players.ts';

const owned: OwnedSoul[] = [{ id: 4, soul: 'fury', dragon: 'shizuku' }, { id: 5, soul: 'force', dragon: 'okibi' }, { id: 6, soul: 'force', dragon: null }];
const player: Player = { name: 'Kévin', rank: 9, experience: 0, shards: 0, dragons: [], team: [], sealed: 2, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: owned, won: [] };

let answers: ((error?: ServerError) => void)[];
let requests: WearRequest[];
let offers: SoulOffer[];
let account: Pick<Account, 'player' | 'load' | 'wearSoul'>;
let equipment: Equipment;

const attributes = new Map<string, string>();
const opener = { setAttribute: (name: string, value: string) => attributes.set(name, value), removeAttribute: (name: string) => attributes.delete(name) } as unknown as HTMLElement;
const fail = vi.fn<(message: string) => void>();
const settle = () => new Promise((resolve) => setTimeout(resolve));

function offer(): SoulOffer {
  equipment.open('okibi', opener, fail);
  return offers.at(-1)!;
}

beforeEach(() => {
  answers = [];
  requests = [];
  offers = [];
  attributes.clear();
  fail.mockClear();
  account = {
    player,
    load: vi.fn(async () => {}),
    wearSoul: (request) => {
      requests.push(request);
      return new Promise((resolve, reject) => answers.push((error) => (error ? reject(error) : resolve())));
    },
  };
  equipment = new Equipment(account as Account, { open: (shown: SoulOffer) => offers.push(shown) } as unknown as SoulPicker);
});

it('offers the souls of the player to one dragon', () => {
  const { receivers, lines, isBare, invitation } = offer();
  expect({ receivers, kinds: [...lines.keys()], isBare }).toEqual({ receivers: ['okibi'], kinds: ['fury', 'force'], isBare: false });
  expect(invitation).toContain('gratuit');
});

it.each<[SoulId | null, WearRequest]>([['fury', { dragon: 'okibi', soul: 4 }], [null, { dragon: 'okibi', soul: null }]])('sends the choice %s', (kind, request) => {
  offer().give(kind);
  expect(requests).toEqual([request]);
});

it('sends nothing when the dragon already wears this soul', () => {
  offer().give('force');
  expect(requests).toEqual([]);
  expect(attributes.size).toBe(0);
});

it('waits for the answer before another choice', async () => {
  offer().give('fury');
  expect(attributes.get('aria-busy')).toBe('true');
  offer();
  expect(offers).toHaveLength(1);
  answers[0]!();
  await settle();
  expect(attributes.size).toBe(0);
  offer().give(null);
  expect(requests).toHaveLength(2);
  expect(fail).not.toHaveBeenCalled();
});

it.each(['soul', 'offline'] as const)('explains the failure %s, and reads the account again unless the network is down', async (code) => {
  offer().give('fury');
  answers[0]!(new ServerError(code));
  await settle();
  expect(fail).toHaveBeenCalledExactlyOnceWith(explain(new ServerError(code)));
  expect(account.load).toHaveBeenCalledTimes(code === 'offline' ? 0 : 1);
  offer();
  expect(offers).toHaveLength(2);
});

it('tells how to get a soul when none is open, and stays shut without an account', () => {
  account.player = { ...player, souls: [] };
  const { lines, isBare, invitation } = offer();
  expect({ kinds: lines.size, isBare }).toEqual({ kinds: 0, isBare: true });
  expect(invitation).toContain('2\u00a0âmes scellées');
  account.player = null;
  offer();
  expect(offers).toHaveLength(1);
});

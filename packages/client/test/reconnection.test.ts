import type { DragonProgress, ErrorCode, FinishRequest, OpenRequest, Player, RecycleRequest, SummonRequest } from '@ryujin/server/protocol';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Account, RECONNECTION_DELAY } from '../src/account.ts';
import type { ServerError } from '../src/account.ts';
import { Collection } from '../src/ui/collection.ts';
import { Equipment } from '../src/ui/equipment.ts';
import { Hoard } from '../src/ui/hoard.ts';
import { explain, explainOutcome } from '../src/ui/messages.ts';
import { CONFIRMATION_DELAY } from '../src/ui/profile.ts';
import type { SoulPicker } from '../src/ui/soul-picker.ts';
import { Summon } from '../src/ui/summon.ts';
import { noQuests } from './players.ts';

vi.mock('../src/ui/summon-ceremony.ts', () => ({
  Ceremony: class {
    readonly isPlaying = false;

    play(_draws: unknown, shown: () => void): Promise<void> {
      shown();
      return Promise.resolve();
    }
  },
}));

vi.mock('../src/ui/soul-ceremony.ts', () => ({
  SoulCeremony: class {
    readonly isPlaying = false;

    play(_souls: unknown, shown: () => void): Promise<void> {
      shown();
      return Promise.resolve();
    }
  },
}));

class Part extends EventTarget {
  hidden = false;
  disabled = false;
  textContent = '';
  readonly dataset: Record<string, string> = {};
  readonly children: Part[] = [];
  readonly style = { getPropertyValue: () => '', setProperty: () => {} };
  readonly names = new Set<string>();
  readonly classList = {
    add: (name: string) => this.names.add(name),
    remove: (name: string) => this.names.delete(name),
    contains: (name: string) => this.names.has(name),
    toggle: (name: string, on: boolean) => (on ? this.names.add(name) : this.names.delete(name)),
  };
  private readonly attributes = new Map<string, string>();
  private readonly parts = new Map<string, Part>();

  get childElementCount(): number {
    return this.children.length;
  }

  append(...parts: Part[]): void {
    this.children.push(...parts);
  }

  replaceChildren(...parts: Part[]): void {
    this.children.splice(0, Infinity, ...parts);
  }

  after(): void {}

  focus(): void {}

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  querySelector(selector: string): Part {
    if (!this.parts.has(selector)) this.parts.set(selector, new Part());
    return this.parts.get(selector)!;
  }
}

interface Server {
  player: Player;
  isCut: boolean;
  refusal: ErrorCode | null;
  summons: SummonRequest[];
  openings: OpenRequest[];
  recycled: RecycleRequest[];
  finished: FinishRequest[];
}

const okibi = (fusions: number, spares: number): DragonProgress => ({ id: 'okibi', rank: 1, experience: 0, fusions, spares });
const playerOf = (dragon = okibi(1, 2)): Player => ({ name: 'Kévin', rank: 1, experience: 0, shards: 340, dragons: [dragon], team: ['okibi'], sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [] });
const wait = (delay = 0) => vi.advanceTimersByTimeAsync(delay);

let page: Part;
let view: EventTarget & { hidden: boolean };
let server: Server;
let storage: Map<string, string>;

const part = (id: string): Part => page.querySelector(id);
const click = (id: string): boolean => part(id).dispatchEvent(new Event('click'));

function answer(url: string, method: string, body: string): Response {
  if (server.isCut) throw new TypeError('Failed to fetch');
  if (method === 'GET') return Response.json(url.endsWith('/me') ? server.player : { total: 0, byRarity: {}, last: [] });
  if (server.refusal) return Response.json({ error: server.refusal }, { status: 409 });
  if (url.endsWith('/souls/open')) return Response.json({ player: server.player, souls: [] });
  return Response.json(url.endsWith('/summons') ? { player: server.player, draws: [] } : server.player, { status: body ? 200 : 400 });
}

beforeEach(() => {
  vi.useFakeTimers();
  page = new Part();
  view = Object.assign(new EventTarget(), { hidden: false, baseURI: 'http://localhost/', getElementById: part, createElement: () => new Part() });
  server = { player: playerOf(), isCut: false, refusal: null, summons: [], openings: [], recycled: [], finished: [] };
  storage = new Map();
  vi.stubGlobal('document', view);
  vi.stubGlobal('window', Object.assign(new EventTarget(), {
    setTimeout: (action: () => void, delay: number) => setTimeout(action, delay),
    clearTimeout: (timer: number) => clearTimeout(timer),
  }));
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string, { method, body = '' }: { method: string; body?: string }) => {
    if (method === 'POST' && url.endsWith('/summons')) server.summons.push(JSON.parse(body));
    if (url.endsWith('/souls/open')) server.openings.push(JSON.parse(body));
    if (url.endsWith('/souls/recycle')) server.recycled.push(JSON.parse(body));
    if (url.endsWith('/finish')) server.finished.push(JSON.parse(body));
    return answer(url, method, body);
  }));
  part('summon').hidden = true;
  part('hoard').hidden = true;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function openSummon() {
  const account: Account = new Account(() => summon.update(), () => {});
  const summon = new Summon(account);
  await account.load();
  part('summon').hidden = false;
  summon.open();
  await wait();
  return { account, summon };
}

async function openHoard(player: Partial<Player> = { sealed: 3 }) {
  server.player = { ...playerOf(), ...player };
  const account: Account = new Account(() => hoard.update(), () => {});
  const hoard = new Hoard(account, () => {});
  await account.load();
  part('hoard').hidden = false;
  hoard.open();
  await wait();
  return { account, hoard };
}

function chooseForce(): Part {
  part('hoard-lots').children[0]!.dispatchEvent(new Event('click'));
  return part('lot-recycle');
}

async function openOkibi() {
  const account: Account = new Account(() => collection.update(), () => {});
  const collection = new Collection(account, new Equipment(account, {} as SoulPicker), () => {});
  await account.load();
  const [common] = part('gallery').children;
  common!.querySelector('.shelf-tiles').children[0]!.dispatchEvent(new Event('click'));
  return { fuse: part('dossier-fuse'), error: part('dossier-error') };
}

it('sends a kept summon again by itself until the network is back', async () => {
  const { account } = await openSummon();
  server.isCut = true;
  click('summon-one');
  await wait();
  expect(part('summon-note').textContent).toContain('dès que la connexion revient');
  await wait(RECONNECTION_DELAY * 2);
  expect(server.summons).toHaveLength(3);
  server.isCut = false;
  await wait(RECONNECTION_DELAY);
  expect(server.summons).toHaveLength(4);
  expect(new Set(server.summons.map(({ id }) => id)).size).toBe(1);
  expect(account.pendingSummon).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

it('stops asking when the screen is closed, and starts again with it', async () => {
  const { summon } = await openSummon();
  server.isCut = true;
  click('summon-one');
  await wait();
  part('summon').hidden = true;
  await wait(RECONNECTION_DELAY * 3);
  expect(server.summons).toHaveLength(1);
  expect(vi.getTimerCount()).toBe(0);
  part('summon').hidden = false;
  summon.open();
  await wait();
  expect(server.summons).toHaveLength(2);
  expect(vi.getTimerCount()).toBe(1);
});

it('waits for the page to be visible before it sends a kept summon again', async () => {
  await openSummon();
  server.isCut = true;
  click('summon-one');
  await wait();
  view.hidden = true;
  await wait(RECONNECTION_DELAY * 3);
  expect(server.summons).toHaveLength(1);
  view.hidden = false;
  view.dispatchEvent(new Event('visibilitychange'));
  await wait();
  expect(server.summons).toHaveLength(2);
});

it('never insists after an error of the server', async () => {
  await openSummon();
  server.refusal = 'internal';
  click('summon-one');
  await wait();
  view.dispatchEvent(new Event('visibilitychange'));
  await wait(RECONNECTION_DELAY * 3);
  expect(server.summons).toHaveLength(1);
  click('summon-retry');
  await wait();
  expect(server.summons).toHaveLength(2);
});

it('shows on Home that a summon is waiting', async () => {
  const opener = part('open-summon');
  storage.set('ryujin.summon', JSON.stringify({ id: 'kept', count: 10, owner: 'Kévin' }));
  const account: Account = new Account(() => summon.update(), () => {});
  const summon = new Summon(account);
  await account.load();
  expect(opener.names).toContain('is-kept');
  expect(opener.getAttribute('aria-label')).toBe('Invoquer, une invocation en attente');
  part('summon').hidden = false;
  summon.open();
  await wait();
  expect(server.summons).toEqual([{ id: 'kept', count: 10 }]);
  expect(opener.names).not.toContain('is-kept');
  expect(opener.getAttribute('aria-label')).toBe('Invoquer');
});

it('disables the retry button while the account is read again', async () => {
  server.isCut = true;
  const { account } = await openSummon();
  const retry = part('summon-retry');
  expect([account.status, retry.hidden, retry.disabled]).toEqual(['offline', false, false]);
  click('summon-retry');
  expect(retry.disabled).toBe(true);
  await wait();
  expect(retry.disabled).toBe(false);
});

it('never pays twice when the storage is full', async () => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => {
      throw new DOMException('Full', 'QuotaExceededError');
    },
    removeItem: () => {},
  });
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { account } = await openSummon();
  server.isCut = true;
  click('summon-one');
  await wait();
  expect(account.pendingSummon).toEqual(server.summons[0]);
  expect(part('summon-one').disabled).toBe(true);
  server.isCut = false;
  click('summon-retry');
  await wait();
  expect(server.summons[1]).toEqual(server.summons[0]);
  expect(account.pendingSummon).toBeNull();
  expect(part('summon-one').disabled).toBe(false);
  warn.mockRestore();
});

it('tells how many duplicates the fusions need', async () => {
  await openSummon();
  expect(part('odds-note').textContent).toBe('Les 5 fusions d’un dragon demandent 1, 2, 4, 8 et 16 doublons. Ensuite, chaque doublon devient des éclats.');
});

it('sends a kept opening again by itself until the network is back', async () => {
  const { account } = await openHoard();
  server.isCut = true;
  click('hoard-many');
  await wait();
  expect(part('hoard-note').textContent).toBe('Pas de réseau. Ton ouverture est gardée. Elle reprendra dès que la connexion revient.');
  expect([part('hoard-one').disabled, part('hoard-many').disabled, part('hoard-retry').hidden]).toEqual([true, true, false]);
  await wait(RECONNECTION_DELAY * 2);
  expect(server.openings).toHaveLength(3);
  server.isCut = false;
  await wait(RECONNECTION_DELAY);
  expect(server.openings).toEqual(Array(4).fill({ id: server.openings[0]!.id, count: 3 }));
  expect(account.pendingOpening).toBeNull();
  expect(part('hoard-retry').hidden).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

it('waits for the souls screen and for the page before it sends a kept opening again', async () => {
  const { hoard } = await openHoard();
  server.isCut = true;
  click('hoard-one');
  await wait();
  view.hidden = true;
  await wait(RECONNECTION_DELAY * 2);
  expect(server.openings).toHaveLength(1);
  view.hidden = false;
  view.dispatchEvent(new Event('visibilitychange'));
  await wait();
  expect(server.openings).toHaveLength(2);
  part('hoard').hidden = true;
  await wait(RECONNECTION_DELAY * 2);
  expect(server.openings).toHaveLength(2);
  part('hoard').hidden = false;
  hoard.open();
  await wait();
  expect(server.openings).toHaveLength(3);
});

it('shows on Home the souls to open and the opening that waits', async () => {
  const opener = part('open-hoard');
  storage.set('ryujin.opening', JSON.stringify({ id: 'kept', count: 2, owner: 'Kévin' }));
  server.player = { ...playerOf(), sealed: 3 };
  const account: Account = new Account(() => hoard.update(), () => {});
  const hoard = new Hoard(account, () => {});
  await account.load();
  expect(server.openings).toEqual([]);
  expect([opener.names.has('is-kept'), opener.dataset['sealed'], opener.getAttribute('aria-label')]).toEqual([true, '', 'Mes âmes, une ouverture en attente']);
  part('hoard').hidden = false;
  hoard.open();
  await wait();
  expect(server.openings).toEqual([{ id: 'kept', count: 2 }]);
  expect([opener.names.has('is-kept'), opener.dataset['sealed'], opener.getAttribute('aria-label')]).toEqual([false, '3', 'Mes âmes, 3 à ouvrir']);
});

it('gives up an opening that the server refuses, and reads the account again', async () => {
  const { account } = await openHoard();
  server.refusal = 'sealed';
  server.player = { ...server.player, sealed: 0 };
  click('hoard-many');
  await wait();
  expect(account.pendingOpening).toBeNull();
  expect(account.player!.sealed).toBe(0);
  expect(part('hoard-note').textContent).toBe('Tu n’as plus assez d’âmes scellées à ouvrir.');
  expect(server.openings).toHaveLength(1);
});

it('recycles a free soul after a confirmation, and never the one a dragon wears', async () => {
  await openHoard({ souls: [{ id: 4, soul: 'force', dragon: 'okibi' }, { id: 5, soul: 'force', dragon: null }] });
  const button = chooseForce();
  button.dispatchEvent(new Event('click'));
  expect(button.textContent).toBe('Confirmer\u00a0: +10 éclats');
  await wait(CONFIRMATION_DELAY);
  expect(button.textContent).toBe('Recycler\u00a0: +10 éclats');
  button.dispatchEvent(new Event('click'));
  expect(server.recycled).toEqual([]);
  server.player = { ...server.player, shards: 350, souls: [server.player.souls[0]!] };
  button.dispatchEvent(new Event('click'));
  expect(button.disabled).toBe(true);
  await wait();
  expect(server.recycled).toEqual([{ soul: 5 }]);
  expect(part('hoard-gain').textContent).toBe('+10 éclats. Tu en as 350.');
  expect(part('hoard-shards').textContent).toBe('350 éclats');
  expect(button.hidden).toBe(true);
});

it('asks for the same soul again after a cut, and reads the account again after a refusal', async () => {
  const { account } = await openHoard({ souls: [{ id: 5, soul: 'force', dragon: null }, { id: 6, soul: 'force', dragon: null }] });
  const button = chooseForce();
  const recycle = async (): Promise<void> => {
    for (let tap = 0; tap < 2; tap++) button.dispatchEvent(new Event('click'));
    await wait();
  };
  server.isCut = true;
  await recycle();
  expect(part('hoard-error').textContent).toBe('Le serveur ne répond pas. Vérifie ta connexion et réessaie.');
  expect(account.player!.souls).toHaveLength(2);
  expect(button.disabled).toBe(false);
  server.isCut = false;
  server.refusal = 'soul';
  server.player = { ...server.player, souls: [server.player.souls[1]!] };
  await recycle();
  expect(server.recycled).toEqual([{ soul: 5 }, { soul: 5 }]);
  expect(part('hoard-error').textContent).toContain('Cette âme n’est plus disponible');
  expect(account.player!.souls).toHaveLength(1);
});

it('keeps the result of a recycling on screen while an opening waits', async () => {
  const { account } = await openHoard({ sealed: 1, souls: [{ id: 5, soul: 'force', dragon: null }] });
  server.isCut = true;
  click('hoard-one');
  await wait();
  expect(account.pendingOpening).not.toBeNull();
  const button = chooseForce();
  for (let tap = 0; tap < 2; tap++) button.dispatchEvent(new Event('click'));
  await wait();
  expect(server.openings).toHaveLength(2);
  expect(part('hoard-error').textContent).toBe('Le serveur ne répond pas. Vérifie ta connexion et réessaie.');
  click('hoard-one');
  expect(part('hoard-error').textContent).toBe('');
});

it('shows a fusion whose answer was lost, and only then allows another one', async () => {
  const { fuse, error } = await openOkibi();
  server.isCut = true;
  click('dossier-fuse');
  await wait();
  expect(error.textContent).toContain('Le serveur ne répond pas');
  expect(fuse.disabled).toBe(true);
  server.isCut = false;
  server.player = playerOf(okibi(2, 1));
  await wait(RECONNECTION_DELAY);
  expect(part('dossier-fusions').textContent).toContain('2 sur 5');
  expect(part('dossier').names).toContain('is-fusing');
  expect(error.textContent).toBe('');
  expect(fuse.disabled).toBe(false);
});

it('keeps the explanation when the lost fusion never happened', async () => {
  const { fuse, error } = await openOkibi();
  server.isCut = true;
  click('dossier-fuse');
  await wait();
  server.isCut = false;
  await wait(RECONNECTION_DELAY);
  expect(part('dossier-fusions').textContent).toContain('1 sur 5');
  expect(part('dossier').names).not.toContain('is-fusing');
  expect(error.textContent).toContain('réessaie');
  expect(fuse.disabled).toBe(false);
});

it('tells the player when an update drops a kept victory', async () => {
  storage.set('ryujin.pending', JSON.stringify([{ id: 'battle', rules: 'OLD', recording: [] }]));
  server.refusal = 'outdated';
  const dropped = vi.fn();
  await new Account(() => {}, dropped).load();
  expect(server.finished).toEqual([{ rules: 'OLD', recording: [] }]);
  expect(JSON.parse(storage.get('ryujin.pending')!)).toEqual([]);
  expect(dropped).toHaveBeenCalledOnce();
  const [battle, error] = dropped.mock.calls[0] as [string, ServerError];
  expect(battle).toBe('battle');
  expect(explainOutcome(error)).toBe('Ta victoire n’a pas pu être comptée : le jeu a été mis à jour. Tu peux rejouer la carte.');
  expect(explain(error)).toContain('Recharge la page');
});

it('sees no lesson and no tip in the answers of the server before them', async () => {
  const { lesson: _, tips: __, ...old } = playerOf();
  server.player = old as Player;
  const account = new Account(() => {}, () => {});
  await account.load();
  expect(account.player).toEqual(playerOf());
});

it('plays a kept lesson again only while it is the last one', async () => {
  const seen = async (step: number, lesson: Player['lesson']) => {
    storage.set('ryujin.lesson', JSON.stringify({ id: 'lesson', count: step, owner: 'Kévin' }));
    server.player = { ...playerOf(), lesson };
    const account = new Account(() => {}, () => {});
    await account.load();
    return account.pendingLesson;
  };
  expect([await seen(0, 0), await seen(0, 1), await seen(2, 2), await seen(2, null)]).toEqual([0, 0, 2, 2]);
  expect([await seen(2, 0), await seen(0, 2), await seen(0, null), await seen(7, null)]).toEqual([null, null, null, null]);
});

it('forgets a kept request whose number is not whole, or that has no owner', async () => {
  for (const broken of [{ id: 'kept', count: 1.5, owner: 'Kévin' }, { id: 'kept', count: '1', owner: 'Kévin' }, { id: 7, count: 1, owner: 'Kévin' }, { id: 'kept', count: 1 }]) {
    storage.set('ryujin.summon', JSON.stringify(broken));
    const account = new Account(() => {}, () => {});
    await account.load();
    expect(account.pendingSummon).toBeNull();
  }
});

it('shows the code of a new account after the sheet of a dragon that is missing', async () => {
  const account: Account = new Account(() => collection.update(), () => {});
  const collection = new Collection(account, new Equipment(account, {} as SoulPicker), () => {});
  server.player = { ...playerOf(), dragons: [okibi(0, 0), { ...okibi(0, 0), id: 'sango' }] };
  await account.load();
  part('gallery').children[1]!.querySelector('.shelf-tiles').children[4]!.dispatchEvent(new Event('click'));
  expect(part('dossier-name').textContent).toBe('Sango');
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  server.player = playerOf();
  await account.load();
  expect(error).not.toHaveBeenCalled();
  error.mockRestore();
  click('dossier-summon');
  expect([part('dossier').hidden, part('gallery').hidden]).toEqual([true, false]);
});

it('keeps a summon that waits for the network when the player changes name', async () => {
  const { account } = await openSummon();
  server.isCut = true;
  click('summon-one');
  await wait();
  const waiting = account.pendingSummon;
  expect(waiting).not.toBeNull();
  await expect(account.rename('Hana')).rejects.toMatchObject({ code: 'offline' });
  expect(account.pendingSummon).toEqual(waiting);
  server.isCut = false;
  server.player = { ...server.player, name: 'Hana' };
  await expect(account.rename('Hana')).resolves.toBe('Hana');
  expect(account.player?.name).toBe('Hana');
  expect(account.pendingSummon).toEqual(waiting);
  await wait(RECONNECTION_DELAY * 2);
  expect(account.pendingSummon).toBeNull();
  expect(new Set(server.summons.map(({ id }) => id))).toEqual(new Set([waiting!.id]));
});

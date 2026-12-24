import type { DragonProgress, ErrorCode, FinishRequest, Player, SummonRequest } from '@ryujin/server/protocol';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Account, RECONNECTION_DELAY } from '../src/account.ts';
import { Collection } from '../src/ui/collection.ts';
import { explain, explainOutcome } from '../src/ui/messages.ts';
import { Summon } from '../src/ui/summon.ts';

vi.mock('../src/ui/summon-ceremony.ts', () => ({
  Ceremony: class {
    readonly isPlaying = false;

    play(_draws: unknown, shown: () => void): Promise<void> {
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
  finished: FinishRequest[];
}

const okibi = (fusions: number, spares: number): DragonProgress => ({ id: 'okibi', rank: 1, experience: 0, fusions, spares });
const playerOf = (dragon = okibi(1, 2)): Player => ({ name: 'Kévin', rank: 1, experience: 0, shards: 340, dragons: [dragon], team: ['okibi'], won: [] });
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
  return Response.json(url.endsWith('/summons') ? { player: server.player, draws: [] } : server.player, { status: body ? 200 : 400 });
}

beforeEach(() => {
  vi.useFakeTimers();
  page = new Part();
  view = Object.assign(new EventTarget(), { hidden: false, getElementById: part, createElement: () => new Part() });
  server = { player: playerOf(), isCut: false, refusal: null, summons: [], finished: [] };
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
    if (url.endsWith('/finish')) server.finished.push(JSON.parse(body));
    return answer(url, method, body);
  }));
  part('summon').hidden = true;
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

async function openOkibi() {
  const account: Account = new Account(() => collection.update(), () => {});
  const collection = new Collection(account, () => {});
  await account.load();
  const [common] = part('gallery-shelves').children;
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

it('tells how many spare dragons are kept', async () => {
  await openSummon();
  expect(part('odds-note').textContent).toBe('Un dragon garde 5 doublons au maximum, fusionnés ou non. Les suivants deviennent des éclats.');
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
  const error: unknown = dropped.mock.calls[0]![0];
  expect(explainOutcome(error)).toBe('Ta victoire n’a pas pu être comptée\u00a0: le jeu a été mis à jour. Tu peux rejouer la carte.');
  expect(explain(error)).toContain('Recharge la page');
});

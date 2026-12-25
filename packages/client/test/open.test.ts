import { forestEdge } from '@ryujin/sim';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Order, Report } from '../src/theatre/orders.ts';
import type { Listener, Show } from '../src/theatre/play.ts';

vi.mock('../src/theatre/theatre.ts', () => ({ Theatre: class { isApart = false; } }));

const listener: Listener = { changed: () => undefined, event: () => undefined, lost: () => undefined, sanctuary: () => undefined };
const rates = { framesPerSecond: 60, sharpness: 2, isStill: false };
let hired: FakeWorker[] = [];
let kept = new Map<string, string>();
let reloads = 0;
let page: EventTarget & { hidden: boolean; baseURI: string };

class FakeWorker extends EventTarget {
  isTerminated = false;
  readonly received: (object | Order[])[] = [];

  constructor() {
    super();
    hired.push(this);
  }

  postMessage(message: object): void {
    this.received.push(message);
  }

  terminate(): void {
    this.isTerminated = true;
  }

  say(report: Report): void {
    this.dispatchEvent(Object.assign(new Event('message'), { data: report }));
  }

  fail(): void {
    this.dispatchEvent(Object.assign(new Event('error'), { message: 'Broken' }));
  }
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  hired = [];
  kept = new Map();
  reloads = 0;
  page = Object.assign(new EventTarget(), { hidden: false, baseURI: 'https://ryujin.test/' });
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', { matchMedia: () => Object.assign(new EventTarget(), { matches: false }), devicePixelRatio: 3, setInterval, clearInterval });
  vi.stubGlobal('location', { search: '', reload: () => (reloads += 1) });
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const canvas = () => ({ transferControlToOffscreen: () => ({}) }) as unknown as HTMLCanvasElement;
const isApart = (show: Show): boolean => !('isApart' in show);

async function open(answer: (worker: FakeWorker) => void): Promise<Show> {
  const { openShow } = await import('../src/theatre/open.ts');
  const opening = openShow(canvas(), forestEdge, listener);
  if (hired[0]) answer(hired[0]);
  return opening;
}

it('draws apart when the worker can draw, and sends the orders of one tap together', async () => {
  const show = await open((worker) => worker.say({ isAble: true }));
  const [worker] = hired;
  expect(isApart(show)).toBe(true);
  expect(worker!.received).toMatchObject([{ density: 3, isCalm: false }]);
  show.game.showMap(true);
  show.game.zoomBy(2);
  await Promise.resolve();
  show.game.showMap(false);
  await Promise.resolve();
  expect(worker!.received.slice(1)).toEqual([[{ game: ['showMap', true] }, { game: ['zoomBy', 2] }], [{ game: ['showMap', false] }]]);
});

it.each([
  ['cannot draw', (worker: FakeWorker) => worker.say({ isAble: false })],
  ['does not arrive', (worker: FakeWorker) => worker.fail()],
  ['never answers', () => vi.advanceTimersByTime(12_000)],
])('draws in the page when the worker %s', async (_name, answer) => {
  expect(isApart(await open(answer))).toBe(false);
  expect(hired[0]!.isTerminated).toBe(true);
  expect(reloads).toBe(0);
});

it('keeps drawing after an error once the first picture came', async () => {
  const show = await open((worker) => worker.say({ isAble: true }));
  const [worker] = hired;
  worker!.say({ rates });
  worker!.fail();
  vi.advanceTimersByTime(60_000);
  expect([show.isReady, worker!.isTerminated, reloads]).toEqual([true, false, 0]);
});

it.each([
  ['fails to draw', (worker: FakeWorker) => worker.say({ failure: 'No graphics' })],
  ['breaks before the first picture', (worker: FakeWorker) => worker.fail()],
  ['never draws', () => vi.advanceTimersByTime(12_000)],
])('starts again in the page when the worker %s', async (_name, act) => {
  await open((worker) => worker.say({ isAble: true }));
  act(hired[0]!);
  expect(reloads).toBe(1);
  vi.resetModules();
  hired = [];
  expect(isApart(await open(() => undefined))).toBe(false);
  expect(hired).toEqual([]);
});

it('does not count the time spent in another app', async () => {
  await open((worker) => worker.say({ isAble: true }));
  vi.advanceTimersByTime(2_000);
  page.hidden = true;
  vi.advanceTimersByTime(60_000);
  page.hidden = false;
  vi.advanceTimersByTime(9_000);
  expect(reloads).toBe(0);
  hired[0]!.say({ rates });
  vi.advanceTimersByTime(30_000);
  expect(reloads).toBe(0);
});

it('rests while the game is hidden', async () => {
  await open((worker) => worker.say({ isAble: true }));
  page.hidden = true;
  page.dispatchEvent(new Event('visibilitychange'));
  await Promise.resolve();
  expect(hired[0]!.received.at(-1)).toEqual([{ isAwake: false }]);
});

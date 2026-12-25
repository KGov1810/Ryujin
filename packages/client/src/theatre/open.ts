import type { Level } from '@ryujin/sim';
import { recall, retain } from '../session.ts';
import type { Opening, Order, Report } from './orders.ts';
import type { Listener, Show } from './play.ts';
import { RemoteShow } from './remote.ts';

const REFUSED_KEY = 'ryujin.drawing';
const PATIENCE = 12;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function isRefused(): boolean {
  return new URLSearchParams(location.search).get('drawing') === 'page' || recall(REFUSED_KEY) === 'page';
}

function refuse(reason: string): void {
  console.error(reason);
  if (retain(REFUSED_KEY, 'page')) return location.reload();
  const page = new URL(location.href);
  page.searchParams.set('drawing', 'page');
  location.replace(page);
}

function whenLate(act: () => void): () => void {
  let waited = 0;
  const timer = window.setInterval(() => {
    if (document.hidden) return;
    waited += 1;
    if (waited < PATIENCE) return;
    window.clearInterval(timer);
    act();
  }, 1000);
  return () => window.clearInterval(timer);
}

function hire(): Promise<Worker | null> {
  return new Promise((resolve) => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: document.baseURI });
    const settled = new AbortController();
    const settle = (isAble: boolean): void => {
      settled.abort();
      giveUpWaiting();
      if (!isAble) worker.terminate();
      resolve(isAble ? worker : null);
    };
    const giveUpWaiting = whenLate(() => settle(false));
    worker.addEventListener('error', () => settle(false), { signal: settled.signal });
    worker.addEventListener('message', ({ data }: MessageEvent<Report>) => settle('isAble' in data && data.isAble), { signal: settled.signal });
  });
}

function openApart(worker: Worker, canvas: HTMLCanvasElement, level: Level, listener: Listener): Show {
  let waiting: Order[] = [];
  const send = (order: Order): void => {
    if (waiting.push(order) > 1) return;
    queueMicrotask(() => {
      worker.postMessage(waiting);
      waiting = [];
    });
  };
  const show = new RemoteShow(level, listener, send);
  worker.addEventListener('message', ({ data }: MessageEvent<Report>) => {
    if ('failure' in data) refuse(data.failure);
    else show.hear(data);
  });
  worker.addEventListener('error', ({ message }) => {
    if (!show.isReady) refuse(message);
  });
  whenLate(() => {
    if (!show.isReady) refuse('The first picture never came');
  });
  const offscreen = canvas.transferControlToOffscreen();
  worker.postMessage({ canvas: offscreen, density: window.devicePixelRatio, level, isCalm: calm.matches } satisfies Opening, [offscreen]);
  calm.addEventListener('change', () => send({ isCalm: calm.matches }));
  document.addEventListener('visibilitychange', () => send({ isAwake: !document.hidden }));
  return show;
}

export async function openShow(canvas: HTMLCanvasElement, level: Level, listener: Listener): Promise<Show> {
  const canWork = !isRefused() && 'transferControlToOffscreen' in canvas && typeof Worker === 'function';
  const worker = canWork ? await hire() : null;
  if (worker) return openApart(worker, canvas, level, listener);
  const { Theatre } = await import('./theatre.ts');
  return new Theatre(canvas, window.devicePixelRatio, level, listener);
}

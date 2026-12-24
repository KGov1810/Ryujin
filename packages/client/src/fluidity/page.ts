import '@fontsource/grenze/latin-400.css';
import '@fontsource/grenze/latin-600.css';
import { createDemo } from './demo.ts';
import './fluidity.css';
import { Rate } from './rate.ts';
import type { Answer, Order } from './worker.ts';

const CAPPED = 40;
const chosen = new URLSearchParams(location.search).get('method') ?? '1';
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const gameRate = document.querySelector('#game-rate')!;
const pageRate = document.querySelector('#page-rate')!;
const advice = document.querySelector('#advice')!;

const written = (framesPerSecond: number): string => `${framesPerSecond} images par seconde`;
const showGame = (framesPerSecond: number): void => void (gameRate.textContent = written(framesPerSecond));
const showPage = (framesPerSecond: number): void => void (pageRate.textContent = `${written(framesPerSecond)}${chosen !== '1' && framesPerSecond < CAPPED ? ', limitée' : ''}`);

function fail(reason: string): void {
  console.error(reason);
  gameRate.textContent = 'impossible';
  advice.textContent = 'Cette méthode ne marche pas sur ce téléphone.';
}

function playApart(pace: Order['pace']): void {
  const name = new URL(`?ratio=${devicePixelRatio}`, document.baseURI).href;
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name });
  worker.addEventListener('message', ({ data }: MessageEvent<Answer>) => ('rate' in data ? showGame(data.rate) : fail(data.problem)));
  worker.addEventListener('error', ({ message }) => fail(message));
  const { clientWidth: width, clientHeight: height } = canvas;
  const offscreen = canvas.transferControlToOffscreen();
  worker.postMessage({ canvas: offscreen, view: { width, height }, pace } satisfies Order, [offscreen]);
}

function play(): void {
  document.querySelector(`[data-method="${chosen}"]`)?.setAttribute('aria-current', 'page');
  const page = new Rate(showPage);
  const game = new Rate(showGame);
  let draw: ((now: number) => void) | undefined;
  const loop = (now: number): void => {
    page.count(now);
    if (draw) {
      draw(now);
      game.count(now);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  if (chosen === '1') draw = createDemo(canvas, { width: canvas.clientWidth, height: canvas.clientHeight });
  else playApart(chosen === '2' ? 'frames' : 'timer');
}

try {
  play();
} catch (error) {
  fail(String(error));
}

import './outside-page.ts';
import { createDemo } from './demo.ts';
import type { View } from './demo.ts';
import { Rate } from './rate.ts';

export interface Order {
  canvas: OffscreenCanvas;
  view: View;
  pace: 'frames' | 'timer';
}

export type Answer = { rate: number } | { problem: string };

const FRAME = 1000 / 60;
const answer = (message: Answer): void => self.postMessage(message);

self.addEventListener('message', ({ data: { canvas, view, pace } }: MessageEvent<Order>) => {
  try {
    const draw = createDemo(canvas as unknown as HTMLCanvasElement, view);
    const rate = new Rate((framesPerSecond) => answer({ rate: framesPerSecond }));
    let due = performance.now();
    const loop = (now: number): void => {
      draw(now);
      rate.count(now);
      if (pace === 'frames') {
        requestAnimationFrame(loop);
        return;
      }
      due = Math.max(due + FRAME, performance.now());
      setTimeout(() => loop(performance.now()), due - performance.now());
    };
    loop(due);
  } catch (error) {
    answer({ problem: String(error) });
  }
});

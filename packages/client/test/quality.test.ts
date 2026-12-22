import { describe, expect, it } from 'vitest';
import { Quality } from '../src/scene/quality.ts';

const SECONDS = 30;

function run(quality: Quality, frameAt: (ratio: number) => number, seconds = SECONDS): void {
  for (let time = 0; time < seconds; ) {
    const elapsed = frameAt(quality.ratio);
    quality.update(elapsed);
    time += elapsed;
  }
}

describe('image quality', () => {
  it('stays sharp on a smooth phone', () => {
    const quality = new Quality(2);
    run(quality, () => 1 / 60);
    expect(quality.ratio).toBe(2);
  });

  it('stays sharp when frames drop to 50 per second', () => {
    const quality = new Quality(2);
    run(quality, () => 1 / 50);
    expect(quality.ratio).toBe(2);
  });

  it('lowers the resolution when that makes the game smoother', () => {
    const quality = new Quality(2);
    run(quality, (ratio) => (ratio > 1.4 ? 1 / 30 : 1 / 60));
    expect(quality.ratio).toBeLessThanOrEqual(1.4);
    expect(quality.framesPerSecond).toBe(60);
  });

  it('keeps the lowest resolution when it helps without being enough', () => {
    const quality = new Quality(2);
    run(quality, (ratio) => 0.02 * ratio + 0.01);
    expect(quality.ratio).toBe(1);
  });

  it('helps a very slow phone within ten seconds', () => {
    const quality = new Quality(2);
    run(quality, (ratio) => 0.04 * ratio + 0.06, 10);
    expect(quality.ratio).toBeLessThanOrEqual(1.3);
  });

  it('gets sharp again when the phone caps the frame rate to save battery', () => {
    const quality = new Quality(2);
    run(quality, () => 1 / 30);
    expect(quality.ratio).toBe(2);
    run(quality, () => 1 / 30, 120);
    expect(quality.ratio).toBe(2);
  });

  it('still reacts after the battery saver is turned off', () => {
    const quality = new Quality(2);
    run(quality, () => 1 / 30);
    run(quality, () => 1 / 60);
    run(quality, (ratio) => (ratio > 1.4 ? 1 / 30 : 1 / 60));
    expect(quality.ratio).toBeLessThanOrEqual(1.4);
  });

  it('ignores the pause left by a hidden tab', () => {
    const quality = new Quality(2);
    quality.update(12);
    expect(quality.framesPerSecond).toBe(60);
  });
});

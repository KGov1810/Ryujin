import { describe, expect, it } from 'vitest';
import { Quality } from '../src/scene/quality.ts';

const SECONDS = 30;

function run(quality: Quality, frameAt: (quality: Quality) => number, seconds = SECONDS): void {
  for (let time = 0; time < seconds; ) {
    const elapsed = frameAt(quality);
    quality.update(elapsed);
    time += elapsed;
  }
}

const looks = ({ ratio, isStill }: Quality) => ({ ratio, isStill });
const heavyScenery = ({ isStill }: Quality): number => (isStill ? 1 / 60 : 1 / 30);
const heavyPixels = ({ ratio }: Quality): number => (ratio > 1.4 ? 1 / 30 : 1 / 60);

describe('image quality', () => {
  it('stays sharp and alive on a smooth phone', () => {
    const quality = new Quality(2);
    run(quality, () => 1 / 60);
    expect(looks(quality)).toEqual({ ratio: 2, isStill: false });
  });

  it('stays sharp and alive when frames drop to 50 per second', () => {
    const quality = new Quality(2);
    run(quality, () => 1 / 50);
    expect(looks(quality)).toEqual({ ratio: 2, isStill: false });
  });

  it('stills the scenery before touching the sharpness', () => {
    const quality = new Quality(2);
    run(quality, heavyScenery);
    expect(looks(quality)).toEqual({ ratio: 2, isStill: true });
    expect(quality.framesPerSecond).toBe(60);
  });

  it('keeps the scenery still once the phone has struggled with it', () => {
    const quality = new Quality(2);
    run(quality, heavyScenery, 200);
    expect(looks(quality)).toEqual({ ratio: 2, isStill: true });
  });

  it('lowers the resolution when that makes the game smoother', () => {
    const quality = new Quality(2);
    run(quality, heavyPixels, 14);
    expect(quality.ratio).toBeLessThanOrEqual(1.4);
    expect(quality.framesPerSecond).toBe(60);
  });

  it('gets sharp again once the crowd is gone', () => {
    const quality = new Quality(2);
    run(quality, heavyPixels, 14);
    expect(quality.ratio).toBeLessThan(2);
    run(quality, () => 1 / 60, 60);
    expect(quality.ratio).toBe(2);
  });

  it('tries to sharpen less and less often while the crowd stays', () => {
    const quality = new Quality(2);
    let changes = 0;
    const watch = (seconds: number): number => {
      changes = 0;
      let before = quality.ratio;
      run(quality, (current) => {
        if (current.ratio !== before) changes += 1;
        before = current.ratio;
        return heavyPixels(current);
      }, seconds);
      return changes;
    };
    const early = watch(60);
    watch(240);
    expect(watch(60)).toBeLessThan(early);
  });

  it('never gets too blurry, even when that is not enough', () => {
    const quality = new Quality(2);
    run(quality, ({ ratio }) => 0.02 * ratio + 0.01);
    expect(quality.ratio).toBe(1.3);
  });

  it('helps a very slow phone within ten seconds', () => {
    const quality = new Quality(2);
    run(quality, ({ ratio }) => 0.04 * ratio + 0.06, 10);
    expect(quality.ratio).toBeLessThan(2);
    expect(quality.isStill).toBe(true);
  });

  it('gets sharp and alive again when the phone caps the frame rate to save battery', () => {
    const quality = new Quality(2);
    run(quality, () => 1 / 30);
    expect(looks(quality)).toEqual({ ratio: 2, isStill: false });
    run(quality, () => 1 / 30, 120);
    expect(looks(quality)).toEqual({ ratio: 2, isStill: false });
  });

  it('still reacts after the battery saver is turned off', () => {
    const quality = new Quality(2);
    run(quality, () => 1 / 30);
    run(quality, () => 1 / 60);
    run(quality, heavyScenery);
    expect(quality.isStill).toBe(true);
  });

  it('keeps the sharpness of a simple screen', () => {
    const quality = new Quality(1);
    run(quality, () => 1 / 20);
    expect(quality.ratio).toBe(1);
  });

  it('ignores the pause left by a hidden tab', () => {
    const quality = new Quality(2);
    quality.update(12);
    expect(quality.framesPerSecond).toBe(60);
  });
});

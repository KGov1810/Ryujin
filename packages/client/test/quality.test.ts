import { describe, expect, it } from 'vitest';
import { Quality } from '../src/scene/quality.ts';

const SECONDS = 30;
const CAPPED = 1 / 30;

function run(quality: Quality, frameAt: (quality: Quality) => number, seconds = SECONDS, screen = 1 / 60, onHeld: () => void = () => {}): void {
  for (let time = 0; time < seconds; ) {
    if (quality.isProbing) onHeld();
    const elapsed = quality.isProbing ? screen : Math.max(screen, frameAt(quality));
    quality.update(elapsed);
    time += elapsed;
  }
}

const looks = ({ ratio, isStill }: Quality) => ({ ratio, isStill });
const heavyScenery = ({ isStill }: Quality): number => (isStill ? 1 / 60 : 1 / 30);
const heavyPixels = ({ ratio }: Quality): number => (ratio > 1.6 ? 1 / 30 : 1 / 60);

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
    expect(quality.ratio).toBeLessThanOrEqual(1.6);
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

  it('stays blurry for a while after many crowds, unless a new battle starts', () => {
    const quality = new Quality(2);
    for (let crowds = 0; crowds < 5; crowds++) {
      run(quality, heavyPixels, 60);
      run(quality, () => 1 / 60, 15);
    }
    run(quality, heavyPixels, 60);
    run(quality, () => 1 / 60, 25);
    expect(quality.ratio).toBeLessThan(2);
    quality.renew();
    expect(quality.ratio).toBe(2);
    run(quality, () => 1 / 60, 25);
    expect(quality.ratio).toBe(2);
  });

  it('gets sharp again as fast as at first once renewed', () => {
    const [fresh, tired] = [new Quality(2), new Quality(2)];
    run(tired, heavyPixels, 400);
    tired.renew();
    for (const quality of [fresh, tired]) {
      run(quality, heavyPixels, 14);
      expect(quality.ratio).toBe(1.5);
      run(quality, () => 1 / 60, 30);
      expect(quality.ratio).toBe(2);
    }
  });

  it('keeps the scenery still and the battery saver known in the next battle', () => {
    const [heavy, capped] = [new Quality(2), new Quality(2)];
    run(heavy, heavyScenery);
    run(capped, () => 1 / 60, SECONDS, CAPPED);
    for (const quality of [heavy, capped]) quality.renew();
    expect(looks(heavy)).toEqual({ ratio: 2, isStill: true });
    expect([looks(capped), capped.isCapped]).toEqual([{ ratio: 2, isStill: false }, true]);
  });

  it('never gets too blurry, even when that is not enough', () => {
    const quality = new Quality(2);
    run(quality, ({ ratio }) => 0.02 * ratio + 0.01);
    expect(quality.ratio).toBe(1.5);
  });

  it('helps a very slow phone within ten seconds', () => {
    const quality = new Quality(2);
    run(quality, ({ ratio }) => 0.04 * ratio + 0.06, 10);
    expect(quality.ratio).toBeLessThan(2);
    expect(quality.isStill).toBe(true);
  });

  it('never touches the picture when the phone caps the frame rate to save battery', () => {
    const quality = new Quality(2);
    const seen = new Set<string>();
    run(quality, (current) => {
      seen.add(JSON.stringify(looks(current)));
      return 1 / 60;
    }, 120, CAPPED);
    expect([...seen]).toEqual([JSON.stringify({ ratio: 2, isStill: false })]);
    expect(quality.framesPerSecond).toBe(30);
  });

  it('holds the picture for three frames at most to recognise the battery saver', () => {
    const quality = new Quality(2);
    let held = 0;
    for (let time = 0; time < 120; time += CAPPED) {
      quality.update(CAPPED);
      if (quality.isProbing) held += 1;
    }
    expect(held).toBe(3);
  });

  it('recognises the battery saver even when one frame comes early', () => {
    const quality = new Quality(2);
    let held = 0;
    for (let time = 0; time < 30; time += CAPPED) {
      quality.update(quality.isProbing ? [0.034, 0.029, 0.037][held++]! : CAPPED);
      expect(looks(quality)).toEqual({ ratio: 2, isStill: false });
    }
    expect(held).toBe(3);
  });

  it('never holds the picture on a smooth phone', () => {
    const quality = new Quality(2);
    let held = 0;
    for (let time = 0; time < 60; time += 1 / 55) {
      quality.update(1 / 55);
      if (quality.isProbing) held += 1;
    }
    expect(held).toBe(0);
  });

  it('still helps a phone that cannot keep up with the battery saver', () => {
    const quality = new Quality(2);
    run(quality, ({ isStill }) => (isStill ? CAPPED : 1 / 18), 10, CAPPED);
    expect(looks(quality)).toEqual({ ratio: 2, isStill: true });
    expect(quality.framesPerSecond).toBe(30);
  });

  it('gets sharp again under the battery saver once the crowd is gone', () => {
    const quality = new Quality(2);
    run(quality, ({ ratio }) => (ratio > 1.6 ? 1 / 18 : CAPPED), 14, CAPPED);
    expect(quality.ratio).toBeLessThan(2);
    run(quality, () => CAPPED, 60, CAPPED);
    expect(quality.ratio).toBe(2);
  });

  it('gets sharp again when the battery saver starts on an already blurry picture', () => {
    const quality = new Quality(2);
    run(quality, ({ ratio }) => (ratio > 1.6 ? 1 / 30 : 1 / 60), 14);
    expect(quality.ratio).toBe(1.5);
    run(quality, () => 1 / 60, 60, CAPPED);
    expect(quality.ratio).toBe(2);
  });

  it('holds the picture only once when the lightest look is still too slow', () => {
    const quality = new Quality(2);
    let held = 0;
    run(quality, ({ ratio }) => 0.02 * ratio + 0.01, 120, 1 / 60, () => (held += 1));
    expect(quality.ratio).toBe(1.5);
    expect(held).toBe(3);
  });

  it('does not mistake a slow phone for a battery saver when a drawing ends late', () => {
    const quality = new Quality(2);
    let held = 0;
    for (let time = 0; time < 10; ) {
      const elapsed = quality.isProbing ? [0.06, 1 / 60, 1 / 60][held++]! : heavyScenery(quality);
      quality.update(elapsed);
      time += elapsed;
    }
    expect(held).toBe(3);
    expect(looks(quality)).toEqual({ ratio: 2, isStill: true });
  });

  it('stays at the lightest look while a growing crowd slows it down', () => {
    const quality = new Quality(2);
    run(quality, heavyPixels, 14);
    expect(quality.ratio).toBe(1.5);
    run(quality, () => 0.036, 120);
    expect(quality.ratio).toBe(1.5);
  });

  it('checks the screen again after a calm moment', () => {
    const quality = new Quality(2);
    run(quality, ({ ratio }) => 0.02 * ratio + 0.01);
    expect(quality.ratio).toBe(1.5);
    run(quality, () => 1 / 60, 4);
    run(quality, () => 1 / 60, 60, CAPPED);
    expect(quality.ratio).toBe(2);
  });

  it('tells apart a phone that caps its frames and a phone that is slow', () => {
    const [capped, slow] = [new Quality(2), new Quality(2)];
    run(capped, () => 1 / 60, 10, CAPPED);
    run(slow, ({ ratio }) => 0.02 * ratio + 0.01, 10);
    expect([capped.isCapped, slow.isCapped]).toEqual([true, false]);
    run(capped, () => 1 / 60, 10);
    expect(capped.isCapped).toBe(false);
  });

  it('still reacts after the battery saver is turned off', () => {
    const quality = new Quality(2);
    run(quality, () => 1 / 60, SECONDS, CAPPED);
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

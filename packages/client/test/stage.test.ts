import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { Stage } from '../src/scene/stage.ts';

let drawn = 0;

vi.mock('three', async (load) => {
  class WebGLRenderer {
    readonly shadowMap = {};
    private ratio = 1;
    getContext = () => ({ getExtension: () => null });
    getPixelRatio = () => this.ratio;
    setPixelRatio = (ratio: number) => void (this.ratio = ratio);
    render = () => void (drawn += 1);
  }
  return { ...(await load<typeof THREE>()), WebGLRenderer };
});

afterEach(() => void vi.unstubAllGlobals());

function capped(stage: Stage, frames: number, before: () => void = () => {}): number {
  const camera = new THREE.PerspectiveCamera();
  drawn = 0;
  for (let frame = 0; frame < frames; frame++) {
    before();
    stage.render(camera, 1 / 30);
  }
  return frames - drawn;
}

it('skips three drawings to recognise a phone that saves its battery, then draws every frame', () => {
  vi.stubGlobal('window', { devicePixelRatio: 2 });
  const stage = new Stage(new EventTarget() as HTMLCanvasElement);
  expect(capped(stage, 300)).toBe(3);
  expect(capped(stage, 300)).toBe(0);
  expect(stage.sharpness).toBe(2);
});

it('never leaves a cleared picture empty', () => {
  vi.stubGlobal('window', { devicePixelRatio: 2 });
  const stage = new Stage(new EventTarget() as HTMLCanvasElement);
  expect(capped(stage, 300, () => void (stage.isBlank = true))).toBe(0);
});

it('draws at once when another scene takes the picture', () => {
  vi.stubGlobal('window', { devicePixelRatio: 2 });
  const stage = new Stage(new EventTarget() as HTMLCanvasElement);
  const camera = new THREE.PerspectiveCamera();
  let skipped = 0;
  for (let frame = 0; frame < 300 && skipped === 0; frame++) skipped = capped(stage, 1);
  expect(skipped).toBe(1);
  drawn = 0;
  stage.renderAside(new THREE.Scene(), camera, 1 / 30);
  stage.render(camera, 1 / 30);
  expect(drawn).toBe(2);
});

it('keeps the terrain sharp after a slow scene was drawn aside', () => {
  vi.stubGlobal('window', { devicePixelRatio: 2 });
  const stage = new Stage(new EventTarget() as HTMLCanvasElement);
  const camera = new THREE.PerspectiveCamera();
  for (let frame = 0, elapsed = 1 / 20; frame < 150; frame++) {
    drawn = 0;
    stage.renderAside(new THREE.Scene(), camera, elapsed);
    elapsed = drawn ? 1 / 20 : 1 / 60;
  }
  expect(stage.sharpness).toBeLessThan(2);
  expect(stage.renderer.getPixelRatio()).toBe(stage.sharpness);
  stage.render(camera, 1 / 60);
  expect(stage.sharpness).toBe(2);
  expect(stage.renderer.getPixelRatio()).toBe(2);
});
